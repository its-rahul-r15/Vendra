'use strict';

const orderService = require('./order.service');
const { success } = require('../../common/response/apiResponse');
const { StatusCodes } = require('http-status-codes');

async function placeOrder(req, res) {
  const result = await orderService.placeOrder(req.user.id, req.body);
  success(res, result, 'Order placed successfully', StatusCodes.CREATED);
}

async function getOrder(req, res) {
  const order = await orderService.getOrderById(req.params.id, req.user);
  success(res, { order });
}

async function getMyOrders(req, res) {
  const { orders, meta } = await orderService.getUserOrders(req.user.id, req.query);
  success(res, { orders }, 'Orders retrieved', StatusCodes.OK, meta);
}

async function getRestaurantOrders(req, res) {
  const { orders, meta } = await orderService.getRestaurantOrders(req.params.restaurantId, req.query);
  success(res, { orders }, 'Restaurant orders retrieved', StatusCodes.OK, meta);
}

async function updateStatus(req, res) {
  const reason =
    req.body.cancellationReason ||
    req.body.reason ||
    (String(req.body.status).toUpperCase() === 'CANCELLED' ? 'Cancelled by restaurant' : 'Status updated');
  const order = await orderService.updateOrderStatus(req.params.id, req.body.status, req.user, { reason });
  success(res, { order }, 'Order status updated');
}

async function getCurrentFees(req, res) {
  const FeeConfig = require('../admin/feeConfig.model');
  let config = await FeeConfig.findOne({ key: 'GLOBAL_FEES' });
  if (!config) {
    config = await FeeConfig.create({ key: 'GLOBAL_FEES' });
  }
  success(res, { config }, 'Current fee configuration retrieved');
}

async function cancelOrder(req, res) {
  const reasonPayload = {
    reason: req.body.cancellationReason || req.body.reason || 'Cancelled by user',
    cancellationReasonId: req.body.cancellationReasonId || null,
  };
  const order = await orderService.cancelOrder(req.params.id, reasonPayload, req.user);
  success(res, { order }, 'Order cancelled successfully');
}

async function requestReturn(req, res) {
  const order = await orderService.requestReturn(req.params.id, req.body, req.user);
  success(res, { order }, 'Return request submitted');
}

async function downloadInvoice(req, res) {
  const { pdfBuffer, order } = await orderService.getOrderInvoicePdf(req.params.id, req.user);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="invoice-${order.invoice?.invoiceNumber || order.orderNumber}.pdf"`
  );
  res.setHeader('Content-Length', pdfBuffer.length);
  return res.send(pdfBuffer);
}

module.exports = {
  placeOrder,
  getOrder,
  getMyOrders,
  getRestaurantOrders,
  updateStatus,
  cancelOrder,
  requestReturn,
  downloadInvoice,
  getCurrentFees,
};
