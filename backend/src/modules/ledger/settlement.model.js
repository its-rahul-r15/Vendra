'use strict';

const mongoose = require('mongoose');

const settlementSchema = new mongoose.Schema(
  {
    vendorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor', required: true, index: true },
    windowStart: { type: Date, required: true },
    windowEnd: { type: Date, required: true },
    grossSalesPaise: { type: Number, required: true },
    commissionPaise: { type: Number, required: true },
    refundsPaise: { type: Number, default: 0 },
    netPayablePaise: { type: Number, required: true },
    status: {
      type: String,
      enum: ['REQUESTED', 'DRAFT', 'APPROVED', 'PAID', 'REJECTED'],
      default: 'DRAFT',
    },
    requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    approvedAt: { type: Date },
    rejectionReason: { type: String },
    payoutTransactionId: { type: String },
    payoutMethod: { type: String, enum: ['BANK_TRANSFER', 'UPI', 'RAZORPAY_ROUTE'], default: 'BANK_TRANSFER' },
    bankSnapshot: {
      accountName: String,
      accountLast4: String,
      ifsc: String,
    },
    notes: { type: String },
  },
  {
    timestamps: true,
  }
);

settlementSchema.index({ vendorId: 1, windowEnd: -1 });
settlementSchema.index({ vendorId: 1, status: 1, createdAt: -1 });

const Settlement = mongoose.model('Settlement', settlementSchema);
module.exports = Settlement;
