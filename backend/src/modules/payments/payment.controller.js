'use strict';

const paymentService = require('./payment.service');
const { success } = require('../../common/response/apiResponse');

async function handleWebhook(req, res) {
  const event = req.body || {};
  const eventType = event.event || 'unknown';
  const eventId =
    req.headers['x-razorpay-event-id'] ||
    `${eventType}:${event.payload?.payment?.entity?.id || event.payload?.refund?.entity?.id || event.created_at || Date.now()}`;

  const result = await paymentService.processWebhookEvent({
    eventId: String(eventId),
    eventType,
    payload: event.payload || {},
    signatureHeader: req.headers['x-razorpay-signature'],
    rawBody: req.rawBody || JSON.stringify(event),
  });

  success(res, result, 'Webhook processed');
}

async function confirmPayment(req, res) {
  const payment = await paymentService.confirmPayment(req.body, req.user.id);
  success(res, { payment }, 'Payment confirmed');
}

async function getPaymentForOrder(req, res) {
  const payment = await paymentService.getPaymentByOrder(req.params.orderId, req.user);
  success(res, { payment });
}

module.exports = { handleWebhook, confirmPayment, getPaymentForOrder };
