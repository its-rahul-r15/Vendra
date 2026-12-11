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
const { BusinessError, ForbiddenError } = require('../../common/errors');
const ERROR_CODES = require('../../common/constants/errorCodes');
const logger = require('../../config/logger');

class PaymentService {
  async _upsertPaidPaymentRecord({ order, userId, razorpayOrderId, razorpayPaymentId }) {
    let paymentRecord = await Payment.findOne({ order: order._id });
    if (!paymentRecord) {
      paymentRecord = new Payment({
        order: order._id,
        user: userId || order.customerId || order.user,
        method: 'ONLINE',
        razorpayOrderId,
        razorpayPaymentId,
        amount: order.pricing?.totalPaise || order.totalAmount || 0,
        status: PAYMENT_STATUS.PAID,
      });
    } else {
      paymentRecord.status = PAYMENT_STATUS.PAID;
      if (razorpayPaymentId) paymentRecord.razorpayPaymentId = razorpayPaymentId;
      if (razorpayOrderId) paymentRecord.razorpayOrderId = razorpayOrderId;
    }
    await paymentRecord.save();
    return paymentRecord;
  }

  async _notifyVendorPaidOrder(order) {
    try {
      const Vendor = require('../vendors/vendor.model');
      const Notification = require('../notifications/notification.model');
      const vendor = await Vendor.findById(order.vendorId).select('ownerId').lean();
      if (vendor?.ownerId) {
        await Notification.create({
          user: vendor.ownerId,
          title: `New Paid Order ${order.orderNumber}`,
          body: `Online payment confirmed for ${order.items?.length || 1} item(s).`,
          type: 'new_order',
          data: { orderId: String(order._id), vendorId: String(order.vendorId) },
        });
      }
    } catch {
      // non-blocking
    }
  }

  async _markOrderPaidAndCommit({ order, userId, actorRole, razorpayOrderId, razorpayPaymentId }) {
    const currentStatus = String(order.orderStatus || order.status || '').toUpperCase();
    const alreadyPaid =
      order.payment?.status === PAYMENT_STATUS.PAID ||
      (currentStatus && currentStatus !== ORDER_STATUS.PAYMENT_PENDING);

    if (currentStatus === ORDER_STATUS.PAYMENT_PENDING) {
      transition(order, ORDER_STATUS.PLACED, {
        actor: { id: userId || null, role: actorRole || 'system' },
        reason: 'Razorpay payment captured',
        meta: { transactionId: razorpayPaymentId, razorpayOrderId },
      });
    }

    order.payment = {
      ...(order.payment?.toObject ? order.payment.toObject() : order.payment || {}),
      method: 'ONLINE',
      status: PAYMENT_STATUS.PAID,
      transactionId: razorpayPaymentId || order.payment?.transactionId,
      razorpayOrderId: razorpayOrderId || order.payment?.razorpayOrderId,
      razorpayPaymentId: razorpayPaymentId || order.payment?.razorpayPaymentId,
    };
    await order.save();

    // Commit reserved stock only once when transitioning out of PAYMENT_PENDING
    if (!alreadyPaid && order.items?.length) {
      const items = order.items
        .filter((i) => i.listingId)
        .map((i) => ({ listingId: i.listingId, quantity: i.quantity, variantName: i.variants?.[0]?.name }));
      if (items.length) {
        await inventoryService.commitReservation(items, order._id);
      }
    }

    const paymentRecord = await this._upsertPaidPaymentRecord({
      order,
      userId,
      razorpayOrderId,
      razorpayPaymentId,
    });

    if (!alreadyPaid) {
      await this._notifyVendorPaidOrder(order);
    }

    return paymentRecord;
  }

  /**
   * Process Razorpay Webhook Event with deduplication and state machine transition
   */
  async processWebhookEvent({ eventId, eventType, payload, signatureHeader, rawBody }) {
    // 1. Verify signature first before persisting any WebhookEvent
    try {
      razorpayClient.verifyWebhookSignature(rawBody, signatureHeader);
    } catch (err) {
      logger.error('[Payment Webhook] Invalid webhook signature', { eventId, error: err.message });
      throw new BusinessError('Invalid webhook signature', ERROR_CODES.INVALID_SIGNATURE, 400);
    }

    // 2. Check if event was already processed (idempotent deduplication)
    const existing = await WebhookEvent.findOne({ eventId });
    if (existing && existing.status === 'PROCESSED') {
      logger.info('[Payment Webhook] Duplicate event ignored', { eventId, eventType });
      return { status: 'DUPLICATE_IGNORED' };
    }

    const webhookRecord =
      existing ||
      new WebhookEvent({
        eventId,
        eventType,
        payload,
        status: 'PROCESSED',
      });
    webhookRecord.status = 'PROCESSED';
    webhookRecord.error = undefined;

    try {
      if (eventType === 'payment.captured' || eventType === 'order.paid') {
        const paymentEntity = payload.payment?.entity || payload.entity;
        const razorpayOrderId = paymentEntity?.order_id;
        const transactionId = paymentEntity?.id;

        const session = razorpayOrderId
          ? await CheckoutSession.findOne({ razorpayOrderId }).populate('orders')
          : null;

        if (session) {
          if (session.status !== 'PAID') {
            session.status = 'PAID';
            await session.save();
          }
          for (const order of session.orders || []) {
            await this._markOrderPaidAndCommit({
              order,
              userId: session.userId,
              actorRole: 'webhook',
              razorpayOrderId,
              razorpayPaymentId: transactionId,
            });
          }
        } else if (razorpayOrderId) {
          // Legacy single-order / Payment fallback
          const legacyPayment = await Payment.findOne({ razorpayOrderId });
          const legacyOrder = legacyPayment
            ? await Order.findById(legacyPayment.order)
            : await Order.findOne({ 'payment.razorpayOrderId': razorpayOrderId });
          if (legacyOrder) {
            await this._markOrderPaidAndCommit({
              order: legacyOrder,
              userId: legacyOrder.customerId || legacyOrder.user,
              actorRole: 'webhook',
              razorpayOrderId,
              razorpayPaymentId: transactionId,
            });
          }
        }
      } else if (eventType === 'payment.failed') {
        const paymentEntity = payload.payment?.entity || payload.entity;
        const razorpayOrderId = paymentEntity?.order_id;
        if (razorpayOrderId) {
          await Payment.updateMany(
            { razorpayOrderId, status: { $ne: PAYMENT_STATUS.PAID } },
            { $set: { status: PAYMENT_STATUS.FAILED } }
          );
          const session = await CheckoutSession.findOne({ razorpayOrderId });
          if (session && session.status === 'PAYMENT_PENDING') {
            await Order.updateMany(
              { checkoutId: session._id, 'payment.status': { $ne: PAYMENT_STATUS.PAID } },
              { $set: { 'payment.status': PAYMENT_STATUS.FAILED } }
            );
          }
        }
      } else if (eventType === 'refund.created' || eventType === 'refund.processed') {
        const refundEntity = payload.refund?.entity || payload.entity;
        if (refundEntity?.payment_id) {
          const payment = await Payment.findOne({ razorpayPaymentId: refundEntity.payment_id });
          if (payment) {
            payment.razorpayRefundId = refundEntity.id;
            payment.refundAmount = refundEntity.amount;
            payment.status = PAYMENT_STATUS.REFUNDED;
            payment.refundedAt = new Date();
            await payment.save();
            await Order.findByIdAndUpdate(payment.order, {
              $set: { 'payment.status': PAYMENT_STATUS.REFUNDED },
            });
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
    } = payload || {};

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      throw new BusinessError(
        'razorpay_order_id, razorpay_payment_id, and razorpay_signature are required',
        ERROR_CODES.INVALID_SIGNATURE,
        400
      );
    }

    try {
      razorpayClient.verifyPaymentSignature({
        razorpayOrderId: razorpay_order_id,
        razorpayPaymentId: razorpay_payment_id,
        signature: razorpay_signature,
      });
    } catch (err) {
      logger.warn('[Payment Confirm] Signature verification error', { error: err.message });
      throw new BusinessError(err.message || 'Payment signature verification failed', ERROR_CODES.INVALID_SIGNATURE, 400);
    }

    let order = null;
    if (orderId) {
      order = await Order.findById(orderId);
    }
    if (!order && razorpay_order_id) {
      order = await Order.findOne({ 'payment.razorpayOrderId': razorpay_order_id });
    }

    let session = null;
    if (sessionId) {
      session = await CheckoutSession.findById(sessionId).populate('orders');
    } else if (razorpay_order_id) {
      session = await CheckoutSession.findOne({ razorpayOrderId: razorpay_order_id }).populate('orders');
    }

    if (!session && !order) {
      throw new BusinessError('Order or checkout session not found for payment', ERROR_CODES.NOT_FOUND, 404);
    }

    // Verify customer ownership (prevent cross-user payment confirmation)
    if (session && String(session.userId) !== String(userId)) {
      throw new ForbiddenError('Access denied: checkout session belongs to another user');
    }
    if (order) {
      const ownerId = order.customerId || order.user;
      if (ownerId && String(ownerId) !== String(userId)) {
        throw new ForbiddenError('Access denied: order belongs to another user');
      }
    }

    let primaryPayment = null;

    if (session) {
      if (session.status !== 'PAID') {
        session.status = 'PAID';
        await session.save();
      }
      if (Array.isArray(session.orders)) {
        for (const sessOrder of session.orders) {
          const paymentRec = await this._markOrderPaidAndCommit({
            order: sessOrder,
            userId,
            actorRole: 'customer',
            razorpayOrderId: razorpay_order_id,
            razorpayPaymentId: razorpay_payment_id,
          });
          if (!primaryPayment) primaryPayment = paymentRec;
        }
      }
    } else if (order) {
      primaryPayment = await this._markOrderPaidAndCommit({
        order,
        userId,
        actorRole: 'customer',
        razorpayOrderId: razorpay_order_id,
        razorpayPaymentId: razorpay_payment_id,
      });
    }

    return primaryPayment || { status: 'PAID', razorpay_payment_id, razorpay_order_id };
  }

  async getPaymentByOrder(orderId, requestingUser = null) {
    const order = await Order.findById(orderId).select('payment customerId user vendorId restaurant');
    if (!order) {
      throw new BusinessError('Order not found', ERROR_CODES.NOT_FOUND, 404);
    }

    if (requestingUser) {
      const role = String(requestingUser.role || '').toLowerCase();
      const isAdmin = ['admin', 'super_admin', 'ops_admin', 'finance_admin'].includes(role);
      const ownerId = order.customerId || order.user;
      const isCustomer = ownerId && String(ownerId) === String(requestingUser.id);
      if (!isAdmin && !isCustomer) {
        const Vendor = require('../vendors/vendor.model');
        const ownsStore = await Vendor.exists({
          _id: order.vendorId,
          $or: [{ ownerId: requestingUser.id }, { 'staff.userId': requestingUser.id }],
        });
        if (!ownsStore) {
          throw new ForbiddenError('Access denied to payment details for this order');
        }
      }
    }

    const payment = await Payment.findOne({ order: orderId });
    if (!payment) {
      return order.payment || null;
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
