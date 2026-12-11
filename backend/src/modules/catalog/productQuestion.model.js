'use strict';

const mongoose = require('mongoose');

const productQuestionSchema = new mongoose.Schema(
  {
    listingId: { type: mongoose.Schema.Types.ObjectId, ref: 'VendorListing', required: true, index: true },
    vendorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor', required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    question: { type: String, required: true, trim: true, maxlength: 500 },
    answer: {
      text: { type: String, trim: true, maxlength: 1000 },
      answeredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      answeredAt: { type: Date },
    },
    isVisible: { type: Boolean, default: true },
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

productQuestionSchema.index({ listingId: 1, createdAt: -1 });
productQuestionSchema.index({ vendorId: 1, createdAt: -1 });

const ProductQuestion =
  mongoose.models.ProductQuestion || mongoose.model('ProductQuestion', productQuestionSchema);
module.exports = ProductQuestion;
