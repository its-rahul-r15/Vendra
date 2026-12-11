'use strict';

const mongoose = require('mongoose');
const { ROLES } = require('../../common/constants/roles');

const addressSchema = new mongoose.Schema(
  {
    label: { type: String, trim: true, default: 'Home' },
    line1: { type: String, required: true, trim: true },
    line2: { type: String, trim: true },
    city: { type: String, required: true, trim: true },
    district: { type: String, trim: true },
    state: { type: String, required: true, trim: true },
    pincode: { type: String, required: true, trim: true },
    location: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number], default: [0, 0] },
    },
    isDefault: { type: Boolean, default: false },
  },
  { _id: true }
);

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      maxlength: [100, 'Name cannot exceed 100 characters'],
    },
    phone: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
      match: [/^\+?[1-9]\d{9,14}$/, 'Invalid phone number format'],
    },
    email: {
      type: String,
      unique: true,
      sparse: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Invalid email format'],
    },
    role: {
      type: String,
      enum: Object.values(ROLES),
      default: ROLES.CUSTOMER,
    },
    refreshTokenHash: { type: String, select: false },

    googleId: { type: String, sparse: true, index: true },
    firebaseUid: { type: String, sparse: true, index: true },
    authProvider: {
      type: String,
      enum: ['google', 'phone', 'email', 'otp'],
      default: 'google',
    },

    isVerified: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },

    avatar: { type: String },
    fcmToken: { type: String, select: false },

    addresses: [addressSchema],

    wishlist: [{ type: mongoose.Schema.Types.ObjectId, ref: 'VendorListing' }],

    restaurantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant' },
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

userSchema.index({ 'addresses.location': '2dsphere' });

const User = mongoose.model('User', userSchema);

module.exports = User;
