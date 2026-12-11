'use strict';

const { z } = require('zod');

const addressSchema = z.object({
  line1: z.string().trim().min(3, 'Street address is required').max(250),
  line2: z.string().trim().max(250).optional().default(''),
  city: z.string().trim().min(2, 'City is required').max(100),
  state: z.string().trim().min(2, 'State is required').max(100),
  pincode: z.string().trim().regex(/^\d{6}$/, 'Pincode must be 6 digits'),
});

const applySellerSchema = z.object({
  businessName: z.string().trim().min(2, 'Store name must be at least 2 characters').max(150),
  businessType: z.enum(['restaurant', 'grocery', 'both', 'commerce']).default('commerce'),
  ownerName: z.string().trim().min(2, 'Owner name is required').max(120),
  phone: z.string().trim().regex(/^\+?[1-9]\d{9,14}$/, 'Valid mobile number required'),
  email: z.string().trim().email('Valid business email is required'),
  description: z.string().trim().max(1000).optional().default(''),
  logo: z.string().trim().url('Invalid logo URL').optional().or(z.literal('')),
  address: addressSchema,
  gstNumber: z.string().trim().max(20).optional().or(z.literal('')),
  panNumber: z.string().trim().max(15).optional().or(z.literal('')),
  fssaiNumber: z.string().trim().max(20).optional().or(z.literal('')),
  bankDetails: z
    .object({
      accountName: z.string().trim().max(120).optional().or(z.literal('')),
      accountNumber: z.string().trim().max(24).optional().or(z.literal('')),
      ifsc: z.string().trim().max(15).optional().or(z.literal('')),
      upiId: z.string().trim().max(100).optional().or(z.literal('')),
    })
    .optional(),
});

const variantInputSchema = z.object({
  name: z.string().trim().min(1).max(80),
  pricePaise: z.coerce.number().int().positive('Variant price must be > 0'),
  mrpPaise: z.coerce.number().int().nonnegative().optional(),
  stock: z.coerce.number().int().nonnegative().default(0),
});

const createSellerProductSchema = z.object({
  name: z.string().trim().min(2, 'Product name is required').max(160),
  categoryId: z.string().trim().min(1, 'Category is required'),
  description: z.string().trim().max(2000).optional().default(''),
  pricePaise: z.coerce.number().int().positive('Price must be greater than zero'),
  mrpPaise: z.coerce.number().int().nonnegative().optional(),
  images: z.array(z.string().trim().min(1)).max(8).optional().default([]),
  image: z.string().trim().optional(),
  variants: z.array(variantInputSchema).max(25).optional().default([]),
  stock: z
    .object({
      track: z.boolean().default(true),
      available: z.coerce.number().int().nonnegative().default(0),
      reorderLevel: z.coerce.number().int().nonnegative().default(5),
    })
    .optional(),
  status: z.enum(['active', 'draft', 'archived']).optional().default('active'),
  isMadeToOrder: z.boolean().optional().default(false),
  leadTimeDays: z.coerce.number().int().min(0).max(60).optional().default(0),
  unit: z.string().trim().max(30).optional().default('piece'),
  gstPercent: z.coerce.number().min(0).max(28).optional().default(5),
  sku: z.string().trim().max(80).optional().default(''),
  weightGrams: z.coerce.number().nonnegative().optional(),
  dimensions: z
    .object({
      lengthCm: z.coerce.number().nonnegative().optional(),
      widthCm: z.coerce.number().nonnegative().optional(),
      heightCm: z.coerce.number().nonnegative().optional(),
    })
    .optional(),
  specifications: z
    .array(
      z.object({
        key: z.string().trim().min(1).max(60),
        value: z.string().trim().min(1).max(200),
      })
    )
    .max(20)
    .optional(),
  colors: z.array(z.string().trim().max(40)).max(15).optional(),
  tags: z.array(z.string().trim().max(40)).max(15).optional().default([]),
});

const updateSellerProductSchema = createSellerProductSchema.partial();

const sellerOrderStatusSchema = z.object({
  status: z.enum([
    'CONFIRMED',
    'ACCEPTED',
    'PREPARING',
    'PACKED',
    'READY_FOR_PICKUP',
    'READY',
    'SHIPPED',
    'OUT_FOR_DELIVERY',
    'DELIVERED',
    'CANCELLED',
    'REJECTED',
  ]),
  reason: z.string().trim().max(300).optional(),
  sellerNotes: z.string().trim().max(500).optional(),
  shipping: z
    .object({
      carrier: z.string().trim().max(80).optional(),
      trackingNumber: z.string().trim().max(100).optional(),
      trackingUrl: z.string().trim().url('Tracking URL must be valid').optional().or(z.literal('')),
    })
    .optional(),
});

const sellerOrderNotesSchema = z.object({
  sellerNotes: z.string().trim().max(500),
});

const sellerReturnDecisionSchema = z.object({
  action: z.enum(['APPROVE', 'REJECT']),
  reason: z.string().trim().max(300).optional(),
  notes: z.string().trim().max(500).optional(),
});

const sellerReviewReplySchema = z.object({
  text: z.string().trim().min(2, 'Reply must be at least 2 characters').max(500),
});

const updateSellerSettingsSchema = z.object({
  name: z.string().trim().min(2).max(150).optional(),
  description: z.string().trim().max(1000).optional(),
  isOpen: z.boolean().optional(),
  contact: z
    .object({
      phone: z.string().trim().max(20).optional(),
      email: z.string().trim().email().optional().or(z.literal('')),
    })
    .optional(),
  images: z
    .object({
      logo: z.string().trim().optional().or(z.literal('')),
      banner: z.string().trim().optional().or(z.literal('')),
    })
    .optional(),
  address: addressSchema.partial().optional(),
  policies: z
    .object({
      shippingPolicy: z.string().trim().max(1000).optional(),
      acceptsReturns: z.boolean().optional(),
      returnWindowDays: z.coerce.number().int().min(0).max(60).optional(),
      returnPolicy: z.string().trim().max(1000).optional(),
    })
    .optional(),
  kyc: z
    .object({
      panNumber: z.string().trim().max(15).optional().or(z.literal('')),
      gstNumber: z.string().trim().max(20).optional().or(z.literal('')),
      fssaiNumber: z.string().trim().max(20).optional().or(z.literal('')),
      bankAccountName: z.string().trim().max(120).optional().or(z.literal('')),
      bankAccountNumber: z.string().trim().max(24).optional().or(z.literal('')),
      bankIfsc: z.string().trim().max(15).optional().or(z.literal('')),
      upiId: z.string().trim().max(100).optional().or(z.literal('')),
    })
    .optional(),
});

const requestPayoutSchema = z.object({
  amountPaise: z.coerce.number().int().positive('Payout amount must be > 0').optional(),
  payoutMethod: z.enum(['BANK_TRANSFER', 'UPI']).default('BANK_TRANSFER'),
  notes: z.string().trim().max(300).optional().default(''),
});

module.exports = {
  applySellerSchema,
  createSellerProductSchema,
  updateSellerProductSchema,
  sellerOrderStatusSchema,
  sellerOrderNotesSchema,
  sellerReturnDecisionSchema,
  sellerReviewReplySchema,
  updateSellerSettingsSchema,
  requestPayoutSchema,
};
