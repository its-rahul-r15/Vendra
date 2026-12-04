'use strict';

const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    body: {
      type: String,
      required: true,
      trim: true,
    },
    type: {
      type: String,
      enum: [
        'order_status',
        'payment',
        'promotion',
        'system',
        'delivery',
        'announcement',
        'alert',
        'offer',
        'seller_approved',
        'seller_rejected',
        'new_order',
        'low_stock',
        'return_request',
        'payout',
      ],
      default: 'system',
    },
    data: {
      type: Map,
      of: String,
      default: {},
    },
    isRead: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

notificationSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model('Notification', notificationSchema);
