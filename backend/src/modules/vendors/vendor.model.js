'use strict';

const mongoose = require('mongoose');
const { VENDOR_TYPES, VENDOR_OWNERSHIP, VERTICALS } = require('../../common/constants/orderStatuses');

const vendorStaffSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    role: { type: String, enum: ['manager', 'picker', 'cashier'], default: 'manager' },
  },
  { _id: false }
);

const vendorSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    type: {
      type: String,
      enum: Object.values(VENDOR_TYPES),
      required: true,
      default: VENDOR_TYPES.RESTAURANT,
    },
    vertical: {
      type: String,
      enum: Object.values(VERTICALS),
      required: true,
      index: true,
    },
    ownership: {
      type: String,
      enum: Object.values(VENDOR_OWNERSHIP),
      default: VENDOR_OWNERSHIP.MERCHANT,
    },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    legacyRestaurantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant', index: true },
    staff: [vendorStaffSchema],
    description: { type: String, trim: true, maxlength: 1000, default: '' },
    contact: {
      phone: { type: String, trim: true, default: '' },
      email: { type: String, trim: true, lowercase: true, default: '' },
    },

    location: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number], required: true }, // [longitude, latitude]
    },
    address: {
      line1: { type: String, required: true },
      line2: { type: String },
      city: { type: String, required: true },
      state: { type: String, required: true },
      pincode: { type: String, required: true },
    },
    zoneIds: [{ type: String }],
    serviceRadiusM: { type: Number, default: 5000 },

    images: {
      logo: { type: String },
      banner: { type: String },
    },

    hours: [
      {
        day: { type: Number, min: 0, max: 6 }, // 0 = Sunday
        open: { type: String, default: '09:00' },
        close: { type: String, default: '23:00' },
        isClosed: { type: Boolean, default: false },
      },
    ],

    isOpen: { type: Boolean, default: true },
    isActive: { type: Boolean, default: true },
    pausedUntil: { type: Date },
    pauseReason: { type: String },

    approval: {
      status: { type: String, enum: ['pending', 'approved', 'rejected', 'suspended'], default: 'approved' },
      kybDocs: [{ title: String, url: String }],
      reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      reviewedAt: { type: Date },
      adminNote: { type: String, trim: true },
    },

    kyc: {
      panNumber: { type: String, trim: true, uppercase: true, default: '' },
      gstNumber: { type: String, trim: true, uppercase: true, default: '' },
      fssaiNumber: { type: String, trim: true, default: '' },
      bankAccountName: { type: String, trim: true, default: '' },
      bankAccountLast4: { type: String, trim: true, default: '' },
      bankAccountNumber: { type: String, trim: true, select: false },
      bankIfsc: { type: String, trim: true, uppercase: true, default: '' },
      upiId: { type: String, trim: true, default: '' },
      kycStatus: { type: String, enum: ['unverified', 'pending', 'verified'], default: 'unverified' },
    },

    policies: {
      shippingPolicy: { type: String, trim: true, maxlength: 1000, default: 'Ships within 1-2 business days.' },
      acceptsReturns: { type: Boolean, default: true },
      returnWindowDays: { type: Number, default: 7, min: 0, max: 60 },
      returnPolicy: { type: String, trim: true, maxlength: 1000, default: 'Eligible items can be returned within 7 days of delivery.' },
    },

    sellerApplication: {
      businessName: { type: String, trim: true },
      businessType: { type: String, enum: ['restaurant', 'grocery', 'both', 'commerce'] },
      ownerName: { type: String, trim: true },
      businessPhone: { type: String, trim: true },
      businessEmail: { type: String, trim: true, lowercase: true },
      gstNumber: { type: String, trim: true },
      panNumber: { type: String, trim: true },
      fssaiNumber: { type: String, trim: true },
      businessAddress: {
        line1: { type: String, trim: true },
        city: { type: String, trim: true },
        state: { type: String, trim: true },
        pincode: { type: String, trim: true },
      },
      submittedAt: { type: Date },
    },

    commission: {
      percent: { type: Number, default: 15 },
      flatPaise: { type: Number, default: 0 },
    },

    prepTime: {
      avgMin: { type: Number, default: 20 },
      p90Min: { type: Number, default: 35 },
    },

    autoAccept: { type: Boolean, default: false },
    ratingAverage: { type: Number, default: 4.5, min: 1, max: 5 },
    ratingCount: { type: Number, default: 0 },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

vendorSchema.index({ location: '2dsphere' });
vendorSchema.index({ vertical: 1, isActive: 1, isOpen: 1 });
vendorSchema.index({ ownerId: 1, 'approval.status': 1 });
vendorSchema.index({ 'staff.userId': 1 });
vendorSchema.index({ 'approval.status': 1 });

const Vendor = mongoose.model('Vendor', vendorSchema);
module.exports = Vendor;
