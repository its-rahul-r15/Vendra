'use strict';

const mongoose = require('mongoose');

const cartItemSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['menu_item', 'listing'], default: 'menu_item' },
    cartKey: { type: String },
    menuItem: { type: mongoose.Schema.Types.ObjectId, ref: 'MenuItem' },
    listingId: { type: mongoose.Schema.Types.ObjectId, ref: 'VendorListing' },
    vendorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor' },
    vendorName: { type: String },
    name: { type: String, required: true },
    variantName: { type: String },
    color: { type: String },
    unit: { type: String, default: 'unit' },
    image: { type: String, default: '' },
    price: { type: Number, required: true }, // paise for V2 listings; legacy units for menuItem
    pricePaise: { type: Number },
    mrpPaise: { type: Number },
    quantity: { type: Number, required: true, min: 1, max: 50 },
  },
  { _id: true }
);

const cartSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    restaurant: { type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant' },
    items: [cartItemSchema],
    appliedCoupon: {
      couponId: { type: mongoose.Schema.Types.ObjectId, ref: 'Coupon' },
      code: String,
      discountAmount: Number,
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform(_doc, ret) { delete ret.__v; return ret; },
    },
  }
);

cartSchema.virtual('subtotal').get(function () {
  return this.items.reduce((sum, item) => sum + (item.pricePaise ?? item.price ?? 0) * item.quantity, 0);
});

cartSchema.index({ user: 1 });

const Cart = mongoose.model('Cart', cartSchema);
module.exports = Cart;
