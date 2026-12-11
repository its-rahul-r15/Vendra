'use strict';

const mongoose = require('mongoose');

const sectionConfigSchema = new mongoose.Schema(
  {
    enabled: { type: Boolean, default: true },
    title: { type: String, default: '' },
    subtitle: { type: String, default: '' },
    limit: { type: Number, default: 10, min: 1, max: 50 },
    sortOrder: { type: Number, default: 0 },
  },
  { _id: false }
);

const valuePropSchema = new mongoose.Schema(
  {
    icon: { type: String, default: 'Truck' }, // 'Truck', 'ShieldCheck', 'RotateCcw', 'Sparkles'
    title: { type: String, required: true },
    desc: { type: String, required: true },
    color: { type: String, default: 'text-[#990024]' },
    enabled: { type: Boolean, default: true },
  },
  { _id: true }
);

const defaultCompanyInfo = {
  brandName: 'vendra',
  email: 'concierge@vendra.io',
  phone: '+91 99999 99999',
  address: 'Vendra Technologies Pvt Ltd, One Horizon Center, Golf Course Rd, DLF Phase 5, Gurugram, 122002',
  socials: {
    instagram: 'https://instagram.com',
    linkedin: 'https://linkedin.com',
    twitter: 'https://x.com',
  },
  legal: {
    termsUrl: '/terms',
    privacyUrl: '/privacy',
  },
  trustBadges: {
    deliveryText: 'Free Express Delivery',
    warrantyText: '100% Genuine Guaranteed',
    partnerNotice: 'We work in close partnership with verified independent creators and certified global suppliers.',
  },
};

const defaultProps = [
  {
    icon: 'Truck',
    title: 'Free Express Shipping',
    desc: 'Across India on orders over ₹499',
    color: 'text-[#990024]',
    enabled: true,
  },
  {
    icon: 'ShieldCheck',
    title: '100% Genuine Guarantee',
    desc: 'Verified brand sellers with warranty',
    color: 'text-emerald-600',
    enabled: true,
  },
  {
    icon: 'RotateCcw',
    title: '7-Day Easy Returns',
    desc: 'Instant doorstep pickup & refund',
    color: 'text-amber-500',
    enabled: true,
  },
  {
    icon: 'Sparkles',
    title: 'Curated Artisan Goods',
    desc: 'Bespoke independent collections',
    color: 'text-rose-600',
    enabled: true,
  },
];

const homeConfigSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'default', unique: true },
    sections: {
      heroBanners: {
        type: sectionConfigSchema,
        default: () => ({ enabled: true, title: 'Hero Banners', subtitle: '', limit: 10, sortOrder: 1 }),
      },
      categories: {
        type: sectionConfigSchema,
        default: () => ({ enabled: true, title: "What's on your mind?", subtitle: '', limit: 12, sortOrder: 2 }),
      },
      recommended: {
        type: sectionConfigSchema,
        default: () => ({ enabled: true, title: 'Recommended for You', subtitle: 'Handpicked dishes based on popular cravings', limit: 15, sortOrder: 3 }),
      },
      stealDeals: {
        type: sectionConfigSchema,
        default: () => ({ enabled: true, title: 'Steal Deals for You', subtitle: 'Unbeatable discounts & pocket-friendly feasts', limit: 10, sortOrder: 4 }),
      },
      under99: {
        type: sectionConfigSchema,
        default: () => ({ enabled: true, title: '99 Store', subtitle: 'Meals at ₹99 + Free Delivery', limit: 18, sortOrder: 5 }),
      },
      restaurants: {
        type: sectionConfigSchema,
        default: () => ({ enabled: true, title: 'Restaurants Near You', subtitle: 'Handpicked spots around your location', limit: 10, sortOrder: 6 }),
      },
      trending: {
        type: sectionConfigSchema,
        default: () => ({ enabled: true, title: 'Trending Dishes', subtitle: 'Local favourites everyone is loving', limit: 15, sortOrder: 7 }),
      },
      frequentlyBought: {
        type: sectionConfigSchema,
        default: () => ({ enabled: true, title: 'Frequently bought', subtitle: 'Top picks, ready for your basket', limit: 10, sortOrder: 8 }),
      },
      spotlight: {
        type: sectionConfigSchema,
        default: () => ({ enabled: true, title: 'Spotlight Deals', subtitle: 'Curated dining specials', limit: 10, sortOrder: 9 }),
      },
      mustTry: {
        type: sectionConfigSchema,
        default: () => ({ enabled: true, title: 'Must-Try Products', subtitle: 'Handpicked dishes from top restaurants', limit: 15, sortOrder: 10 }),
      },
    },
    valueProps: {
      type: [valuePropSchema],
      default: defaultProps,
    },
    companyInfo: {
      type: mongoose.Schema.Types.Mixed,
      default: defaultCompanyInfo,
    },
    remoteSettings: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({
        versioning: {
          minSupportedVersion: '1.0.0',
          latestVersion: '1.2.0',
          playStoreUrl: 'market://details?id=com.vendra.app',
        },
        maintenance: {
          isUnderMaintenance: false,
          message: 'Vendra platform par scheduled maintenance chal rahi hai. Hum jald wapas aayenge.',
        },
        featureFlags: {
          enableCOD: true,
          enableWallet: false,
        },
      }),
    },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('HomeConfig', homeConfigSchema);
