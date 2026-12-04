'use strict';

const Payment = require('./payment.model');
const WebhookEvent = require('./webhookEvent.model');
const Refund = require('./refund.model');
const CheckoutSession = require('../checkout/checkoutSession.model');
const Order = require('../orders/order.model');
const { transition } = require('../orders/order.stateMachine');
const { inventoryService } = require('../inventory');
const razorpayClient = require('../../integrations/razorpay.client');
const { ORDER_STATUS, PAYMENT_STATUS } = require('../../common/constants/orderStatuses');
const { BusinessError } = require('../../common/errors');
const ERROR_CODES = require('../../common/constants/errorCodes');
const logger = require('../../config/logger');

class PaymentService {
  /**
   * Process Razorpay Webhook Event with deduplication and state machine transition
   */
  async processWebhookEvent({ eventId, eventType, payload, signatureHeader, rawBody }) {
    // 1. Check if event was already processed (deduplication)
    const existing = await WebhookEvent.findOne({ eventId });
    if (existing) {
      logger.info('[Payment Webhook] Duplicate event ignored', { eventId, eventType });
      return { status: 'DUPLICATE_IGNORED' };
    }

    // 2. Verify signature
    const isValid = razorpayClient.verifyWebhookSignature(rawBody, signatureHeader);
    if (!isValid) {
      logger.error('[Payment Webhook] Invalid webhook signature', { eventId });
      throw new BusinessError('Invalid webhook signature', ERROR_CODES.INVALID_SIGNATURE, 400);
    }

    const webhookRecord = new WebhookEvent({
      eventId,
      eventType,
      payload,
      status: 'PROCESSED',
    });

    try {
      if (eventType === 'payment.captured' || eventType === 'order.paid') {
        const paymentEntity = payload.payment?.entity || payload.entity;
        const razorpayOrderId = paymentEntity?.order_id;
        const transactionId = paymentEntity?.id;

        // Locate CheckoutSession by razorpayOrderId
        const session = await CheckoutSession.findOne({ razorpayOrderId }).populate('orders');
        if (session && session.status !== 'PAID') {
          session.status = 'PAID';
          await session.save();

          // Transition each order to PLACED
          for (const order of session.orders) {
            if (order.orderStatus === ORDER_STATUS.PAYMENT_PENDING) {
              order.payment.status = PAYMENT_STATUS.PAID;
              order.payment.transactionId = transactionId;
              await transition(order, ORDER_STATUS.PLACED, {
                actor: { role: 'webhook' },
                reason: 'Razorpay payment captured',
                meta: { transactionId, razorpayOrderId },
              });

              // Commit reserved stock
              const items = order.items.map((i) => ({ listingId: i.listingId, quantity: i.quantity }));
              await inventoryService.commitReservation(items, order._id);
            }
          }
        }
      }

      await webhookRecord.save();
      return { status: 'PROCESSED' };
    } catch (err) {
      webhookRecord.status = 'FAILED';
      webhookRecord.error = err.message;
      await webhookRecord.save();
      throw err;
    }
  }

  /**
   * Confirm payment from client after Razorpay checkout
   */
  async confirmPayment(payload, userId) {
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      orderId,
      sessionId,
    } = payload;

    // Verify signature
    try {
      if (razorpay_signature && razorpay_order_id && razorpay_payment_id) {
        razorpayClient.verifyPaymentSignature({
          razorpayOrderId: razorpay_order_id,
          razorpayPaymentId: razorpay_payment_id,
          signature: razorpay_signature,
        });
      }
    } catch (err) {
      logger.warn('[Payment Confirm] Signature verification error', { error: err.message });
      throw new BusinessError(err.message || 'Payment signature verification failed', ERROR_CODES.INVALID_SIGNATURE);
    }

    let order = null;
    if (orderId) {
      order = await Order.findById(orderId);
    }
    if (!order && razorpay_order_id) {
      order = await Order.findOne({ 'payment.razorpayOrderId': razorpay_order_id });
    }

    // Check CheckoutSession
    let session = null;
    if (sessionId) {
      session = await CheckoutSession.findById(sessionId).populate('orders');
    } else if (razorpay_order_id) {
      session = await CheckoutSession.findOne({ razorpayOrderId: razorpay_order_id }).populate('orders');
    }

    if (session) {
      session.status = 'PAID';
      await session.save();

      if (Array.isArray(session.orders)) {
        for (const sessOrder of session.orders) {
          sessOrder.orderStatus = ORDER_STATUS.PLACED;
          sessOrder.payment = {
            ...sessOrder.payment,
            method: 'ONLINE',
            status: PAYMENT_STATUS.PAID,
            transactionId: razorpay_payment_id,
            razorpayOrderId: razorpay_order_id,
            razorpayPaymentId: razorpay_payment_id,
          };
          sessOrder.timeline = sessOrder.timeline || [];
          sessOrder.timeline.push({
            status: ORDER_STATUS.PLACED,
            at: new Date(),
            actor: { id: userId, role: 'customer' },
            note: 'Payment confirmed via Razorpay',
          });
          await sessOrder.save();

          if (sessOrder.items?.length) {
            const items = sessOrder.items.map((i) => ({ listingId: i.listingId, quantity: i.quantity }));
            await inventoryService.commitReservation(items, sessOrder._id).catch(() => {});
          }

          try {
            const Vendor = require('../vendors/vendor.model');
            const Notification = require('../notifications/notification.model');
            const vendor = await Vendor.findById(sessOrder.vendorId).select('ownerId').lean();
            if (vendor?.ownerId) {
              await Notification.create({
                user: vendor.ownerId,
                title: `New Paid Order ${sessOrder.orderNumber}`,
                body: `Online payment confirmed for ${sessOrder.items?.length || 1} item(s).`,
                type: 'new_order',
                data: { orderId: String(sessOrder._id), vendorId: String(sessOrder.vendorId) },
              });
            }
          } catch {
            // non-blocking
          }
        }
        if (!order && session.orders.length) {
          order = session.orders[0];
        }
      }
    }

    if (order) {
      order.orderStatus = ORDER_STATUS.PLACED;
      order.payment = {
        ...order.payment,
        method: 'ONLINE',
        status: PAYMENT_STATUS.PAID,
        transactionId: razorpay_payment_id,
        razorpayOrderId: razorpay_order_id,
        razorpayPaymentId: razorpay_payment_id,
      };
      order.timeline = order.timeline || [];
      order.timeline.push({
        status: ORDER_STATUS.PLACED,
        at: new Date(),
        actor: { id: userId, role: 'customer' },
        note: 'Payment confirmed via Razorpay',
      });
      await order.save();

      let paymentRecord = await Payment.findOne({ order: order._id });
      if (!paymentRecord) {
        paymentRecord = new Payment({
          order: order._id,
          user: userId,
          method: 'ONLINE',
          razorpayOrderId: razorpay_order_id,
          razorpayPaymentId: razorpay_payment_id,
          amount: order.pricing?.totalPaise || order.totalAmount || 0,
          status: PAYMENT_STATUS.PAID,
        });
      } else {
        paymentRecord.status = PAYMENT_STATUS.PAID;
        paymentRecord.razorpayPaymentId = razorpay_payment_id;
        paymentRecord.razorpayOrderId = razorpay_order_id;
      }
      await paymentRecord.save();
      return paymentRecord;
    }

    return { status: 'PAID', razorpay_payment_id, razorpay_order_id };
  }

  async getPaymentByOrder(orderId) {
    const payment = await Payment.findOne({ order: orderId });
    if (!payment) {
      const order = await Order.findById(orderId).select('payment');
      return order?.payment || null;
    }
    return payment;
  }

  /**
   * Issue a full or partial refund
   */
  async processRefund({ orderId, amountPaise, reason, actor }) {
    const order = await Order.findById(orderId);
    if (!order) throw new BusinessError('Order not found', ERROR_CODES.NOT_FOUND);

    const refund = new Refund({
      orderId: order._id,
      amountPaise,
      reason,
      initiatedBy: { id: actor.id, role: actor.role },
      status: 'PROCESSED',
    });

    order.payment.refundedPaise = (order.payment.refundedPaise || 0) + amountPaise;
    if (order.payment.refundedPaise >= order.pricing.totalPaise) {
      order.payment.status = PAYMENT_STATUS.REFUNDED;
    } else {
      order.payment.status = PAYMENT_STATUS.PARTIALLY_REFUNDED;
    }

    await Promise.all([refund.save(), order.save()]);
    return refund;
  }
}

module.exports = new PaymentService();
