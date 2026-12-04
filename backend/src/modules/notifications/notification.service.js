'use strict';

const { notificationQueue, emailQueue } = require('../../config/queue');
const Notification = require('./notification.model');
const User = require('../users/user.model');
const logger = require('../../config/logger');

async function notifyOrderStatusChange(userId, orderId, newStatus) {
  const messages = {
    confirmed: 'Your order has been confirmed by the restaurant 🎉',
    preparing: 'The restaurant is preparing your food 👨‍🍳',
    ready_for_pickup: 'Your order is ready for pickup 📦',
    out_for_delivery: 'Your order is on the way! 🛵',
    delivered: 'Your order has been delivered. Enjoy! 🍽️',
    cancelled: 'Your order has been cancelled ❌',
  };

  const body = messages[newStatus] || `Order status updated to: ${newStatus}`;

  try {
    await Notification.create({
      user: userId,
      title: 'Order Update',
      body,
      type: 'order_status',
      data: { orderId: String(orderId), status: newStatus },
    });
  } catch (err) {
    logger.error('[NotificationService] Failed to persist order notification', { error: err.message });
  }

  await notificationQueue.add('order-status', {
    userId,
    orderId,
    newStatus,
    timestamp: new Date().toISOString(),
  });
}

async function notifyPaymentSuccess(userId, orderId, amount) {
  const formattedAmount = (amount / 100).toFixed(2);
  try {
    await Notification.create({
      user: userId,
      title: 'Payment Successful ✅',
      body: `Your payment of ₹${formattedAmount} was successful.`,
      type: 'payment',
      data: { orderId: String(orderId), amount: String(amount) },
    });
  } catch (err) {
    logger.error('[NotificationService] Failed to persist payment notification', { error: err.message });
  }

  await notificationQueue.add('payment-success', {
    userId,
    orderId,
    amount,
    timestamp: new Date().toISOString(),
  });
}

async function sendWelcomeEmail(userId, email, name) {
  await emailQueue.add('welcome', { userId, email, name });
}

async function getUserNotifications(userId, { page = 1, limit = 20 } = {}) {
  const skip = (page - 1) * limit;
  const [notifications, total, unreadCount] = await Promise.all([
    Notification.find({ user: userId }).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Notification.countDocuments({ user: userId }),
    Notification.countDocuments({ user: userId, isRead: false }),
  ]);

  return {
    notifications,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
      unreadCount,
    },
  };
}

async function markAsRead(userId, notificationId = null) {
  if (notificationId) {
    await Notification.findOneAndUpdate({ _id: notificationId, user: userId }, { isRead: true });
  } else {
    await Notification.updateMany({ user: userId, isRead: false }, { isRead: true });
  }
  return { success: true };
}

async function updateDeviceToken(userId, fcmToken) {
  await User.findByIdAndUpdate(userId, { fcmToken });
  return { success: true };
}

module.exports = {
  notifyOrderStatusChange,
  notifyPaymentSuccess,
  sendWelcomeEmail,
  getUserNotifications,
  markAsRead,
  updateDeviceToken,
};
