'use strict';

const Razorpay = require('razorpay');
const crypto = require('crypto');
const env = require('../config/env');
const { PaymentError } = require('../common/errors');
const ERROR_CODES = require('../common/constants/errorCodes');

let razorpayClient = null;

function getRazorpayClient() {
  if (!razorpayClient) {
    if (!env.razorpay.keyId || !env.razorpay.keySecret) {
      throw new PaymentError('Razorpay credentials are not configured', ERROR_CODES.PAYMENT_FAILED);
    }
    razorpayClient = new Razorpay({
      key_id: env.razorpay.keyId,
      key_secret: env.razorpay.keySecret,
    });
  }
  return razorpayClient;
}

async function createOrder({ amount, currency = 'INR', receipt, notes = {} }) {
  try {
    const order = await getRazorpayClient().orders.create({ amount, currency, receipt, notes });
    return order;
  } catch (err) {
    if (err instanceof PaymentError) throw err;
    throw new PaymentError(`Failed to create payment order: ${err.message}`, ERROR_CODES.PAYMENT_FAILED);
  }
}

function safeHexCompare(expectedHex, receivedHex) {
  if (!receivedHex || typeof receivedHex !== 'string' || !/^[0-9a-fA-F]+$/.test(receivedHex)) {
    return false;
  }
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const receivedBuf = Buffer.from(receivedHex, 'hex');
  if (expectedBuf.length === 0 || expectedBuf.length !== receivedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

function verifyPaymentSignature({ razorpayOrderId, razorpayPaymentId, signature }) {
  if (!env.razorpay.keySecret || !razorpayOrderId || !razorpayPaymentId || !signature) {
    throw new PaymentError('Payment signature verification failed', ERROR_CODES.INVALID_SIGNATURE);
  }
  const expectedSignature = crypto
    .createHmac('sha256', env.razorpay.keySecret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest('hex');

  if (!safeHexCompare(expectedSignature, signature)) {
    throw new PaymentError('Payment signature verification failed', ERROR_CODES.INVALID_SIGNATURE);
  }

  return true;
}

function verifyWebhookSignature(rawBody, receivedSig) {
  if (!env.razorpay.webhookSecret || !rawBody || !receivedSig) {
    throw new PaymentError('Webhook signature verification failed', ERROR_CODES.INVALID_SIGNATURE);
  }
  const expectedSig = crypto
    .createHmac('sha256', env.razorpay.webhookSecret)
    .update(rawBody)
    .digest('hex');

  if (!safeHexCompare(expectedSig, receivedSig)) {
    throw new PaymentError('Webhook signature verification failed', ERROR_CODES.INVALID_SIGNATURE);
  }

  return true;
}

async function createRefund(paymentId, amount = null) {
  try {
    const options = amount ? { amount } : {};
    const refund = await getRazorpayClient().payments.refund(paymentId, options);
    return refund;
  } catch (err) {
    if (err instanceof PaymentError) throw err;
    throw new PaymentError(`Refund failed: ${err.message}`, ERROR_CODES.PAYMENT_FAILED);
  }
}

module.exports = { createOrder, verifyPaymentSignature, verifyWebhookSignature, createRefund };
