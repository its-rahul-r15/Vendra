'use strict';

const User = require('../users/user.model');
const Restaurant = require('../restaurants/restaurant.model');
const Vendor = require('../vendors/vendor.model');
const VendorListing = require('../catalog/vendorListing.model');
require('../catalog/catalogItem.model');
const Order = require('../orders/order.model');
const DeliveryPartner = require('../delivery/delivery.model');
const AuditLog = require('./auditLog.model');
const HeroConfig = require('./heroConfig.model');
const { ORDER_STATUS, PAYMENT_STATUS } = require('../../common/constants/orderStatuses');
const { NotFoundError, BusinessError } = require('../../common/errors');
const logger = require('../../config/logger');
const { getPagination, buildPaginationMeta } = require('../../common/utils/pagination');

async function getDashboardOverview() {
  const LedgerEntry = require('../ledger/ledgerEntry.model');
  const [
    totalUsers,
    totalCustomers,
    activeSellers,
    pendingSellerApprovals,
    totalProducts,
    activeOrders,
    pendingOrdersCount,
    totalDeliveries,
    revenueAgg,
    commissionAgg,
  ] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ role: { $in: ['customer', 'user'] } }),
    Vendor.countDocuments({
      'approval.status': 'approved',
      isActive: true,
      vertical: { $nin: ['food', 'grocery'] },
    }),
    Vendor.countDocuments({ 'approval.status': 'pending' }),
    VendorListing.countDocuments({ status: { $ne: 'archived' } }),
    Order.countDocuments({
      orderStatus: {
        $in: [
          ORDER_STATUS.PENDING,
          ORDER_STATUS.PLACED,
          ORDER_STATUS.ACCEPTED,
          ORDER_STATUS.CONFIRMED,
          ORDER_STATUS.PREPARING,
          ORDER_STATUS.PACKED,
          ORDER_STATUS.READY_FOR_PICKUP,
          ORDER_STATUS.READY,
          ORDER_STATUS.SHIPPED,
          ORDER_STATUS.PICKED_UP,
          ORDER_STATUS.OUT_FOR_DELIVERY,
          'pending',
          'confirmed',
          'preparing',
          'ready_for_pickup',
          'out_for_delivery',
        ],
      },
    }),
    Order.countDocuments({
      orderStatus: { $in: [ORDER_STATUS.PENDING, ORDER_STATUS.PLACED, 'pending', 'placed'] },
    }),
    DeliveryPartner.countDocuments({ isOnline: true }),
    Order.aggregate([
      {
        $match: {
          orderStatus: { $nin: [ORDER_STATUS.CANCELLED, ORDER_STATUS.EXPIRED, ORDER_STATUS.REJECTED, 'cancelled', 'CANCELLED'] },
        },
      },
      {
        $group: {
          _id: null,
          totalRevenue: {
            $sum: { $ifNull: ['$pricing.totalPaise', { $ifNull: ['$totalAmount', 0] }] },
          },
          totalOrders: { $sum: 1 },
          totalDeliveryFees: {
            $sum: { $ifNull: ['$pricing.deliveryPaise', { $ifNull: ['$deliveryFee', 0] }] },
          },
        },
      },
    ]),
    LedgerEntry.aggregate([
      { $match: { accountType: 'PLATFORM_COMMISSION' } },
      { $group: { _id: null, total: { $sum: { $subtract: ['$creditPaise', '$debitPaise'] } } } },
    ]),
  ]);

  const platformStats = revenueAgg[0] || { totalRevenue: 0, totalOrders: 0, totalDeliveryFees: 0 };
  const totalCommissionPaise = commissionAgg[0]?.total || 0;

  return {
    users: { total: totalUsers, customers: totalCustomers },
    restaurants: { total: activeSellers },
    sellers: { active: activeSellers, total: activeSellers, pendingApprovals: pendingSellerApprovals },
    catalog: { totalProducts },
    orders: { active: activeOrders, pending: pendingOrdersCount, total: platformStats.totalOrders },
    riders: { online: totalDeliveries },
    logistics: { onlineRiders: totalDeliveries },
    finance: {
      totalRevenue: platformStats.totalRevenue,
      totalDeliveryFees: platformStats.totalDeliveryFees,
      totalCommissionPaise,
    },
    financials: {
      grossMerchandiseValue: platformStats.totalRevenue,
      totalDeliveryFees: platformStats.totalDeliveryFees,
      totalCommissionPaise,
    },
  };
}

async function logAudit({ adminId, action, resource, resourceId, changes, ipAddress, userAgent }) {
  return AuditLog.create({
    admin: adminId,
    actor: {
      id: adminId,
      role: 'admin',
      ip: ipAddress,
      userAgent,
    },
    action,
    resource,
    resourceId,
    entity: {
      type: resource || 'General',
      id: String(resourceId || 'N/A'),
    },
    changes,
    ipAddress,
    userAgent,
  }).catch((err) => {
    // Non-fatal logging notice
  });
}

async function listUsers(query) {
  const { page, limit, skip } = getPagination(query);
  const filter = {};

  if (query.role) filter.role = query.role;
  if (query.search) {
    filter.$or = [
      { name: { $regex: query.search, $options: 'i' } },
      { phone: { $regex: query.search, $options: 'i' } },
      { email: { $regex: query.search, $options: 'i' } },
    ];
  }

  const [users, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    User.countDocuments(filter),
  ]);

  return { users, meta: buildPaginationMeta(total, page, limit) };
}

async function updateUserStatus(adminId, targetUserId, { role, isActive }, meta = {}) {
  const user = await User.findById(targetUserId);
  if (!user) throw new NotFoundError('User not found');

  const before = { role: user.role, isActive: user.isActive };
  if (role !== undefined) user.role = role;
  if (isActive !== undefined) user.isActive = isActive;
  await user.save();

  await logAudit({
    adminId,
    action: 'USER_UPDATE',
    resource: 'User',
    resourceId: String(targetUserId),
    changes: { before, after: { role: user.role, isActive: user.isActive } },
    ipAddress: meta.ip,
    userAgent: meta.userAgent,
  });

  return user;
}

async function listSellersAdmin(query = {}) {
  const { page, limit, skip } = getPagination(query);
  const filter = {
    vertical: { $nin: ['food', 'grocery'] },
  };
  if (query.approvalStatus && query.approvalStatus !== 'all') {
    filter['approval.status'] = query.approvalStatus;
  } else if (!query.approvalStatus) {
    filter['approval.status'] = { $in: ['approved', 'suspended'] };
  }

  if (query.isActive !== undefined) {
    filter.isOpen = query.isActive === 'true' || query.isActive === true;
  }

  if (query.search) {
    filter.$or = [
      { name: { $regex: query.search, $options: 'i' } },
      { 'address.city': { $regex: query.search, $options: 'i' } },
      { 'sellerApplication.ownerName': { $regex: query.search, $options: 'i' } },
      { 'contact.email': { $regex: query.search, $options: 'i' } },
    ];
  }

  const [vendors, total, listingStats] = await Promise.all([
    Vendor.find(filter)
      .populate('ownerId', 'name phone email avatar')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Vendor.countDocuments(filter),
    VendorListing.aggregate([
      { $match: { status: { $ne: 'archived' } } },
      {
        $group: {
          _id: '$vendorId',
          itemCount: { $sum: 1 },
          totalStock: { $sum: { $ifNull: ['$stock.available', 0] } },
        },
      },
    ]),
  ]);

  const statsMap = new Map(
    listingStats.map((s) => [String(s._id), { itemCount: s.itemCount || 0, totalStock: s.totalStock || 0 }])
  );

  const restaurants = vendors.map((v) => {
    const stat = statsMap.get(String(v._id)) || { itemCount: 0, totalStock: 0 };
    const owner = v.ownerId && typeof v.ownerId === 'object' ? v.ownerId : {};
    const app = v.sellerApplication || {};
    return {
      ...v,
      owner,
      email: v.contact?.email || owner.email || app.businessEmail || '',
      phone: v.contact?.phone || owner.phone || app.businessPhone || '',
      isOpen: v.isOpen !== false,
      isAcceptingOrders: v.isOpen !== false && v.isActive !== false,
      isApproved: v.approval?.status === 'approved',
      isVerified: v.kyc?.kycStatus === 'verified' || v.approval?.status === 'approved',
      commissionRate: v.commission?.percent ?? 15,
      rating: {
        average: typeof v.ratingAverage === 'number' ? v.ratingAverage : 4.5,
        count: v.ratingCount || 0,
      },
      itemCount: stat.itemCount,
      totalStock: stat.totalStock,
    };
  });

  return {
    restaurants,
    meta: buildPaginationMeta(total, page, limit),
  };
}

async function getSellerProductsAdmin(vendorId) {
  const vendor = await Vendor.findById(vendorId).select('_id name').lean();
  if (!vendor) {
    const menuService = require('../menu/menu.service');
    return menuService.getMenuByRestaurant(vendorId, true);
  }

  const listings = await VendorListing.find({
    vendorId,
    status: { $ne: 'archived' },
  })
    .populate({
      path: 'itemId',
      populate: { path: 'categoryId', select: 'name slug' },
    })
    .sort({ sortOrder: 1, createdAt: -1 })
    .lean();

  const catMap = new Map();
  for (const listing of listings) {
    const item = listing.itemId || {};
    const catName = item.categoryId?.name || 'General';
    const catId = String(item.categoryId?._id || catName);
    if (!catMap.has(catId)) {
      catMap.set(catId, {
        _id: catId,
        name: catName,
        category: catName,
        items: [],
      });
    }
    const images = (item.media || []).map((m) => m.url).filter(Boolean);
    catMap.get(catId).items.push({
      _id: listing._id,
      listingId: listing._id,
      catalogItemId: item._id,
      name: item.name || 'Product',
      description: item.description || '',
      price: listing.pricePaise || 0,
      pricePaise: listing.pricePaise || 0,
      mrpPaise: listing.mrpPaise || 0,
      stockQty: listing.stock?.available ?? 0,
      trackStock: Boolean(listing.stock?.track),
      isAvailable: listing.isAvailable !== false,
      isVeg: item.attributes?.isVeg !== false,
      images,
      createdAt: listing.createdAt,
    });
  }

  return Array.from(catMap.values());
}

async function toggleSellerProductAvailabilityAdmin(adminId, vendorId, listingId, meta = {}) {
  const listing = await VendorListing.findOne({ _id: listingId, vendorId });
  if (!listing) throw new NotFoundError('Seller product listing not found');

  const before = { isAvailable: listing.isAvailable };
  listing.isAvailable = !listing.isAvailable;
  await listing.save();

  await logAudit({
    adminId,
    action: 'SELLER_PRODUCT_TOGGLE',
    resource: 'VendorListing',
    resourceId: String(listingId),
    changes: { before, after: { isAvailable: listing.isAvailable } },
    ipAddress: meta.ip,
    userAgent: meta.userAgent,
  });

  return listing;
}

async function deleteSellerProductAdmin(adminId, vendorId, listingId, meta = {}) {
  const listing = await VendorListing.findOneAndDelete({ _id: listingId, vendorId });
  if (!listing) throw new NotFoundError('Seller product listing not found');

  await logAudit({
    adminId,
    action: 'SELLER_PRODUCT_DELETE',
    resource: 'VendorListing',
    resourceId: String(listingId),
    changes: { before: listing.toObject() },
    ipAddress: meta.ip,
    userAgent: meta.userAgent,
  });

  return { success: true };
}

async function updateRestaurantStatus(adminId, restaurantId, { isActive, isVerified, isAcceptingOrders }, meta = {}) {
  const vendor = await Vendor.findById(restaurantId);
  if (vendor) {
    const before = {
      isOpen: vendor.isOpen,
      isActive: vendor.isActive,
      kycStatus: vendor.kyc?.kycStatus,
    };
    if (isAcceptingOrders !== undefined) {
      vendor.isOpen = Boolean(isAcceptingOrders);
    } else if (isActive !== undefined) {
      vendor.isOpen = Boolean(isActive);
    }
    if (isVerified !== undefined) {
      vendor.kyc = vendor.kyc || {};
      vendor.kyc.kycStatus = isVerified ? 'verified' : 'unverified';
    }
    await vendor.save();

    await logAudit({
      adminId,
      action: 'SELLER_STATUS_UPDATE',
      resource: 'Vendor',
      resourceId: String(restaurantId),
      changes: {
        before,
        after: {
          isOpen: vendor.isOpen,
          isActive: vendor.isActive,
          kycStatus: vendor.kyc?.kycStatus,
        },
      },
      ipAddress: meta.ip,
      userAgent: meta.userAgent,
    });

    return vendor;
  }

  const restaurant = await Restaurant.findById(restaurantId);
  if (!restaurant) throw new NotFoundError('Seller not found');

  const before = { isActive: restaurant.isActive, isVerified: restaurant.isVerified };
  if (isActive !== undefined) restaurant.isActive = isActive;
  if (isVerified !== undefined) restaurant.isVerified = isVerified;
  await restaurant.save();

  await logAudit({
    adminId,
    action: 'RESTAURANT_STATUS_UPDATE',
    resource: 'Restaurant',
    resourceId: String(restaurantId),
    changes: { before, after: { isActive: restaurant.isActive, isVerified: restaurant.isVerified } },
    ipAddress: meta.ip,
    userAgent: meta.userAgent,
  });

  return restaurant;
}

async function getAuditLogs(query) {
  const { page, limit, skip } = getPagination(query);
  const filter = {};

  if (query.action) filter.action = query.action;
  if (query.resource) filter.resource = query.resource;

  const [logs, total] = await Promise.all([
    AuditLog.find(filter).populate('admin', 'name email').sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    AuditLog.countDocuments(filter),
  ]);

  return { logs, meta: buildPaginationMeta(total, page, limit) };
}

const FeeConfig = require('./feeConfig.model');

async function getFeeConfig() {
  let config = await FeeConfig.findOne({ key: 'GLOBAL_FEES' });
  if (!config) {
    config = await FeeConfig.create({ key: 'GLOBAL_FEES' });
  }
  return config;
}

async function updateFeeConfig(adminId, payload, meta = {}) {
  let config = await FeeConfig.findOne({ key: 'GLOBAL_FEES' });
  if (!config) {
    config = new FeeConfig({ key: 'GLOBAL_FEES' });
  }

  const before = config.toObject ? config.toObject() : config;

  if (payload.platformFee !== undefined) config.platformFee = Math.max(0, Number(payload.platformFee));
  if (payload.platformFeeEnabled !== undefined) config.platformFeeEnabled = Boolean(payload.platformFeeEnabled);

  if (payload.taxPercent !== undefined) config.taxPercent = Math.min(100, Math.max(0, Number(payload.taxPercent)));
  if (payload.taxEnabled !== undefined) config.taxEnabled = Boolean(payload.taxEnabled);

  if (payload.baseDeliveryFee !== undefined) config.baseDeliveryFee = Math.max(0, Number(payload.baseDeliveryFee));
  if (payload.deliveryFeeEnabled !== undefined) config.deliveryFeeEnabled = Boolean(payload.deliveryFeeEnabled);

  if (payload.packagingFee !== undefined) config.packagingFee = Math.max(0, Number(payload.packagingFee));
  if (payload.packagingFeeEnabled !== undefined) config.packagingFeeEnabled = Boolean(payload.packagingFeeEnabled);

  if (payload.surgeFee !== undefined) config.surgeFee = Math.max(0, Number(payload.surgeFee));
  if (payload.surgeFeeEnabled !== undefined) config.surgeFeeEnabled = Boolean(payload.surgeFeeEnabled);

  if (payload.defaultCommissionPercent !== undefined) {
    config.defaultCommissionPercent = Math.min(100, Math.max(0, Number(payload.defaultCommissionPercent)));
  }
  if (payload.defaultCommissionFlatPaise !== undefined) {
    config.defaultCommissionFlatPaise = Math.max(0, Number(payload.defaultCommissionFlatPaise));
  }
  if (payload.minPayoutPaise !== undefined) {
    config.minPayoutPaise = Math.max(0, Number(payload.minPayoutPaise));
  }

  if (Array.isArray(payload.customFees)) {
    config.customFees = payload.customFees.map((f) => ({
      name: f.name || 'Custom Fee',
      amount: Math.max(0, Number(f.amount || 0)),
      isEnabled: f.isEnabled !== false,
      description: f.description || '',
    }));
  }

  config.updatedBy = adminId;
  await config.save();

  await logAudit({
    adminId,
    action: 'FEE_CONFIG_UPDATE',
    resource: 'FeeConfig',
    resourceId: String(config._id),
    changes: { before, after: config.toObject ? config.toObject() : config },
    ipAddress: meta.ip,
    userAgent: meta.userAgent,
  });

  return config;
}

const Category = require('./category.model');

async function getCategories(onlyActive = false) {
  const filter = onlyActive ? { isActive: true } : {};
  return Category.find(filter).populate('parentId', 'name slug').sort({ order: 1, createdAt: 1 }).lean();
}

async function createCategory(adminId, payload, meta = {}) {
  const count = await Category.countDocuments();
  const category = await Category.create({
    name: payload.name,
    image: payload.image,
    parentId: payload.parentId || null,
    order: payload.order !== undefined ? Number(payload.order) : count + 1,
    isActive: payload.isActive !== false,
    description: payload.description || '',
  });

  await logAudit({
    adminId,
    action: 'CATEGORY_CREATE',
    resource: 'Category',
    resourceId: String(category._id),
    changes: { after: category.toObject() },
    ipAddress: meta.ip,
    userAgent: meta.userAgent,
  });

  return category;
}

async function updateCategory(adminId, categoryId, payload, meta = {}) {
  const category = await Category.findById(categoryId);
  if (!category) throw new NotFoundError('Category not found');

  const before = category.toObject();

  if (payload.name !== undefined) category.name = payload.name;
  if (payload.image !== undefined) category.image = payload.image;
  if (payload.parentId !== undefined) category.parentId = payload.parentId || null;
  if (payload.order !== undefined) category.order = Number(payload.order);
  if (payload.isActive !== undefined) category.isActive = Boolean(payload.isActive);
  if (payload.description !== undefined) category.description = payload.description;

  await category.save();

  await logAudit({
    adminId,
    action: 'CATEGORY_UPDATE',
    resource: 'Category',
    resourceId: String(categoryId),
    changes: { before, after: category.toObject() },
    ipAddress: meta.ip,
    userAgent: meta.userAgent,
  });

  return category;
}

async function deleteCategory(adminId, categoryId, meta = {}) {
  await Category.updateMany({ parentId: categoryId }, { $set: { parentId: null } });
  const category = await Category.findByIdAndDelete(categoryId);
  if (!category) throw new NotFoundError('Category not found');

  await logAudit({
    adminId,
    action: 'CATEGORY_DELETE',
    resource: 'Category',
    resourceId: String(categoryId),
    changes: { before: category.toObject() },
    ipAddress: meta.ip,
    userAgent: meta.userAgent,
  });

  return category;
}

async function purgeFoodCategories(adminId, meta = {}) {
  const foodKeywords = ['pizza', 'burger', 'paratha', 'biryani', 'noodles', 'desserts', 'rolls', 'thali', 'chai', 'coffee', 'ice cream', 'chinese', 'south indian', 'north indian', 'beverages'];
  const regex = new RegExp(`(${foodKeywords.join('|')})`, 'i');
  const result = await Category.deleteMany({ name: regex });

  await logAudit({
    adminId,
    action: 'CATEGORY_PURGE_FOOD',
    resource: 'Category',
    resourceId: 'bulk',
    changes: { deletedCount: result.deletedCount },
    ipAddress: meta.ip,
    userAgent: meta.userAgent,
  });

  return { deletedCount: result.deletedCount };
}

async function reorderCategories(adminId, items = [], meta = {}) {
  const operations = items.map((item, index) => ({
    updateOne: {
      filter: { _id: item.id || item._id },
      update: { $set: { order: item.order !== undefined ? Number(item.order) : index + 1 } },
    },
  }));

  if (operations.length > 0) {
    await Category.bulkWrite(operations);
  }

  await logAudit({
    adminId,
    action: 'CATEGORIES_REORDER',
    resource: 'Category',
    resourceId: 'BULK',
    changes: { items },
    ipAddress: meta.ip,
    userAgent: meta.userAgent,
  });

  return Category.find().sort({ order: 1, createdAt: 1 }).lean();
}

const Notification = require('../notifications/notification.model');
const { sendPushNotification, sendMulticastNotification } = require('../../integrations/firebase.client');

async function sendNotificationBroadcast(adminId, payload = {}, meta = {}) {
  const {
    title,
    body,
    targetAudience = 'all',
    type = 'announcement',
    imageUrl = '',
    userId = null,
  } = payload;

  if (!title || !title.trim()) {
    throw new BusinessError('Notification title is required', 'VALIDATION_ERROR');
  }
  if (!body || !body.trim()) {
    throw new BusinessError('Notification message is required', 'VALIDATION_ERROR');
  }

  const userFilter = { isActive: { $ne: false } };

  if (userId) {
    userFilter._id = userId;
  } else if (targetAudience === 'customers' || targetAudience === 'users') {
    userFilter.role = { $in: ['customer', 'user'] };
  } else if (targetAudience === 'riders') {
    userFilter.role = { $in: ['rider', 'delivery_partner'] };
  } else if (targetAudience === 'owners') {
    userFilter.role = { $in: ['restaurant_owner', 'merchant_owner', 'merchant_staff'] };
  }

  const targetUsers = await User.find(userFilter).select('_id fcmToken role name phone email').lean();

  if (targetUsers.length === 0) {
    throw new BusinessError('No active recipients found for selected audience', 'NO_RECIPIENTS');
  }

  // Create In-App Notification records in MongoDB
  const notificationDocs = targetUsers.map((u) => ({
    user: u._id,
    title: title.trim(),
    body: body.trim(),
    type: ['order_status', 'payment', 'promotion', 'system', 'delivery', 'announcement', 'alert', 'offer'].includes(type)
      ? type
      : 'announcement',
    data: {
      targetAudience,
      imageUrl: imageUrl || '',
      broadcast: 'true',
      sentAt: new Date().toISOString(),
    },
    isRead: false,
  }));

  try {
    await Notification.insertMany(notificationDocs, { ordered: false });
  } catch (err) {
    logger.warn('[NotificationBroadcast] Bulk insert warning', { error: err.message });
  }

  // Real-time In-App Socket Emission
  try {
    const { getIO } = require('../../config/socket');
    const io = getIO();
    if (io) {
      if (targetAudience === 'user' && userId) {
        io.to(`user:${userId}`).emit('notification:new', {
          title: title.trim(),
          body: body.trim(),
          type,
          data: { imageUrl: imageUrl || '', broadcast: 'true' },
        });
      } else {
        io.emit('broadcast:received', {
          title: title.trim(),
          body: body.trim(),
          type,
          targetAudience,
          data: { imageUrl: imageUrl || '', broadcast: 'true' },
        });
      }
    }
  } catch (socketErr) {
    logger.warn('[NotificationBroadcast] Socket broadcast error:', { error: socketErr.message });
  }

  // Collect FCM tokens for Push Notification
  const validTokens = targetUsers.map((u) => u.fcmToken).filter((token) => typeof token === 'string' && token.length > 10);

  let fcmResult = { successCount: 0, failureCount: 0 };

  if (validTokens.length === 1) {
    try {
      await sendPushNotification(validTokens[0], {
        title: title.trim(),
        body: body.trim(),
        data: { type, imageUrl: imageUrl || '', broadcast: 'true' },
      });
      fcmResult.successCount = 1;
    } catch (err) {
      fcmResult.failureCount = 1;
      logger.warn('[NotificationBroadcast] Single push notification failed', { error: err.message });
    }
  } else if (validTokens.length > 1) {
    try {
      // Chunk tokens in groups of 500 for Firebase Multicast
      for (let i = 0; i < validTokens.length; i += 500) {
        const chunk = validTokens.slice(i, i + 500);
        const res = await sendMulticastNotification(chunk, {
          title: title.trim(),
          body: body.trim(),
          data: { type, imageUrl: imageUrl || '', broadcast: 'true' },
        });
        if (res) {
          fcmResult.successCount += res.successCount || 0;
          fcmResult.failureCount += res.failureCount || 0;
        }
      }
    } catch (err) {
      logger.warn('[NotificationBroadcast] Multicast push notification failed', { error: err.message });
    }
  }

  // Audit log the broadcast
  await logAudit({
    adminId,
    action: 'NOTIFICATION_BROADCAST',
    resource: 'Notification',
    resourceId: 'BROADCAST',
    changes: {
      title,
      body,
      targetAudience,
      type,
      recipientCount: targetUsers.length,
      fcmTokensCount: validTokens.length,
      fcmSuccessCount: fcmResult.successCount,
    },
    ipAddress: meta.ip,
    userAgent: meta.userAgent,
  });

  return {
    title,
    body,
    targetAudience,
    type,
    recipientCount: targetUsers.length,
    fcmTokensCount: validTokens.length,
    fcmSuccessCount: fcmResult.successCount,
    sentAt: new Date().toISOString(),
  };
}

async function getNotificationHistory(query = {}) {
  const { page, limit, skip } = getPagination(query);

  const filter = { 'data.broadcast': 'true' };

  const [notifications, total] = await Promise.all([
    Notification.find(filter)
      .populate('user', 'name phone role email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Notification.countDocuments(filter),
  ]);

  return {
    notifications,
    meta: buildPaginationMeta(total, page, limit),
  };
}

async function listOrdersAdmin(query) {
  const { page, limit, skip } = getPagination(query);
  const filter = {};

  if (query.vertical) filter.vertical = query.vertical;
  if (query.status) {
    const s = query.status.toLowerCase();
    const S = query.status.toUpperCase();
    filter.$or = [{ orderStatus: s }, { orderStatus: S }, { status: s }, { status: S }];
  }
  if (query.search) {
    filter.$or = [
      { orderNumber: { $regex: query.search, $options: 'i' } },
      { 'deliveryAddress.line1': { $regex: query.search, $options: 'i' } },
      { 'deliveryAddress.city': { $regex: query.search, $options: 'i' } },
    ];
  }

  const [orders, total] = await Promise.all([
    Order.find(filter)
      .populate('user', 'name phone email role')
      .populate('customerId', 'name phone email role')
      .populate('restaurant', 'name coverImage phone')
      .populate('vendorId', 'name images phone')
      .populate('deliveryPartner', 'name phone vehicle')
      .populate('items.menuItem', 'images isVeg')
      .populate('items.itemId', 'images isVeg')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Order.countDocuments(filter),
  ]);

  return { orders, meta: buildPaginationMeta(total, page, limit) };
}

async function updateOrderStatusAdmin(adminId, orderId, { status, reason }, meta = {}) {
  const orderService = require('../orders/order.service');
  const user = await User.findById(adminId);
  const order = await orderService.updateOrderStatus(
    orderId,
    status,
    user || { id: adminId, role: 'super_admin' },
    { reason }
  );
  await logAudit({
    adminId,
    action: 'ADMIN_ORDER_STATUS_OVERRIDE',
    resource: 'Order',
    resourceId: String(orderId),
    changes: { status, reason },
    ipAddress: meta.ip,
    userAgent: meta.userAgent,
  });
  return order;
}

// ===== Order Detail, Refund & Invoice =====

async function getOrderDetailAdmin(orderId) {
  const order = await Order.findById(orderId)
    .populate('user', 'name phone email role')
    .populate('customerId', 'name phone email role')
    .populate('restaurant', 'name coverImage phone address')
    .populate('vendorId', 'name images phone address')
    .populate('deliveryPartner', 'name phone vehicle')
    .populate('items.menuItem', 'name price images isVeg')
    .populate('items.itemId', 'name price images isVeg')
    .lean();
  if (!order) throw new NotFoundError('Order not found');
  return order;
}

async function processRefundAdmin(adminId, orderId, { amountPaise, reason, reasonCode, refundTo, notes }, meta = {}) {
  const order = await Order.findById(orderId);
  if (!order) throw new NotFoundError('Order not found');

  const Refund = require('../payments/refund.model');
  const ledgerService = require('../ledger/ledger.service');
  const razorpayClient = require('../../integrations/razorpay.client');

  const orderTotalPaise =
    Number(order.pricing?.totalPaise) ||
    (Number(order.totalAmount) ? Math.round(Number(order.totalAmount) * 100) : 0);
  const resolvedAmountPaise = Number(amountPaise) || orderTotalPaise;
  if (resolvedAmountPaise <= 0) {
    throw new BusinessError('Refund amount must be greater than zero');
  }

  let gatewayRefundId = `REF-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const rzpPaymentId = order.payment?.razorpayPaymentId || order.payment?.transactionId;
  if (
    String(order.payment?.method || '').toUpperCase() === 'ONLINE' &&
    rzpPaymentId &&
    String(rzpPaymentId).startsWith('pay_') &&
    (refundTo || 'ORIGINAL') === 'ORIGINAL'
  ) {
    const rzpRefund = await razorpayClient.createRefund(rzpPaymentId, resolvedAmountPaise);
    if (rzpRefund?.id) gatewayRefundId = rzpRefund.id;
  }

  const refundDoc = await Refund.create({
    orderId: order._id,
    amountPaise: resolvedAmountPaise,
    reason: reason || 'Admin processed refund',
    status: 'PROCESSED',
    razorpayRefundId: gatewayRefundId,
    initiatedBy: { id: adminId, role: 'admin' },
    approvedBy: { id: adminId, role: 'admin' },
  });

  order.payment = order.payment || {};
  order.payment.refundedPaise = (order.payment.refundedPaise || 0) + resolvedAmountPaise;
  order.payment.status =
    order.payment.refundedPaise >= orderTotalPaise
      ? PAYMENT_STATUS.REFUNDED
      : PAYMENT_STATUS.PARTIALLY_REFUNDED;

  if (order.returnRequest?.status === 'APPROVED' || order.returnRequest?.status === 'REQUESTED') {
    order.returnRequest.status = 'COMPLETED';
    order.returnRequest.reviewedAt = order.returnRequest.reviewedAt || new Date();
    order.returnRequest.reviewedBy = order.returnRequest.reviewedBy || adminId;
  }

  order.refund = {
    status: 'COMPLETED',
    amountPaise: resolvedAmountPaise,
    reason: reason || '',
    reasonCode: reasonCode || 'OTHER',
    refundTo: refundTo || 'ORIGINAL',
    processedAt: new Date(),
    processedBy: adminId,
    transactionId: gatewayRefundId,
    notes: notes || '',
  };

  await order.save();
  await ledgerService.recordOrderRefund(order, resolvedAmountPaise).catch(() => {});

  await logAudit({
    adminId,
    action: 'ADMIN_ORDER_REFUND',
    resource: 'Order',
    resourceId: String(orderId),
    changes: { refund: order.refund, refundId: refundDoc._id },
    ipAddress: meta.ip,
    userAgent: meta.userAgent,
  });

  return order;
}

async function updateSellerCommissionAdmin(adminId, vendorId, { percent, flatPaise }, meta = {}) {
  const vendor = await Vendor.findById(vendorId);
  if (!vendor) throw new NotFoundError('Seller not found');
  const before = vendor.commission ? { ...vendor.commission } : {};
  vendor.commission = {
    percent: percent !== undefined ? Math.min(100, Math.max(0, Number(percent))) : (vendor.commission?.percent ?? 15),
    flatPaise: flatPaise !== undefined ? Math.max(0, Number(flatPaise)) : (vendor.commission?.flatPaise ?? 0),
  };
  await vendor.save();

  await logAudit({
    adminId,
    action: 'SELLER_COMMISSION_UPDATED',
    resource: 'Vendor',
    resourceId: String(vendorId),
    changes: { before, after: vendor.commission },
    ipAddress: meta.ip,
    userAgent: meta.userAgent,
  });

  return vendor;
}

async function getSellerEarningsAdmin(vendorId, query = {}) {
  const vendor = await Vendor.findById(vendorId).lean();
  if (!vendor) throw new NotFoundError('Seller not found');
  const vendorService = require('../vendors/vendor.service');
  return vendorService.getSellerEarnings(vendor, query);
}

async function listSellerOrdersAdmin(vendorId, query = {}) {
  const { page, limit, skip } = getPagination(query);
  const filter = { $or: [{ vendorId }, { restaurant: vendorId }] };
  if (query.status && query.status !== 'all') {
    filter.orderStatus = { $in: [String(query.status).toUpperCase(), String(query.status).toLowerCase()] };
  }
  const [orders, total] = await Promise.all([
    Order.find(filter)
      .populate('customerId', 'name phone email')
      .populate('user', 'name phone email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Order.countDocuments(filter),
  ]);
  return { orders, meta: buildPaginationMeta(total, page, limit) };
}

async function suspendSellerAdmin(adminId, vendorId, reason = 'Suspended by platform admin', meta = {}) {
  const vendor = await Vendor.findById(vendorId);
  if (!vendor) throw new NotFoundError('Seller not found');
  const before = { approvalStatus: vendor.approval?.status, isActive: vendor.isActive, isOpen: vendor.isOpen };
  vendor.approval = {
    ...(vendor.approval || {}),
    status: 'suspended',
    reviewedBy: adminId,
    reviewedAt: new Date(),
    adminNote: reason,
  };
  vendor.isActive = false;
  vendor.isOpen = false;
  await vendor.save();

  await logAudit({
    adminId,
    action: 'SELLER_SUSPENDED',
    resource: 'Vendor',
    resourceId: String(vendorId),
    changes: { before, after: { approvalStatus: 'suspended', isActive: false, reason } },
    ipAddress: meta.ip,
    userAgent: meta.userAgent,
  });
  return vendor;
}

async function reactivateSellerAdmin(adminId, vendorId, meta = {}) {
  const vendor = await Vendor.findById(vendorId);
  if (!vendor) throw new NotFoundError('Seller not found');
  vendor.approval = {
    ...(vendor.approval || {}),
    status: 'approved',
    reviewedBy: adminId,
    reviewedAt: new Date(),
  };
  vendor.isActive = true;
  vendor.isOpen = true;
  await vendor.save();

  await logAudit({
    adminId,
    action: 'SELLER_REACTIVATED',
    resource: 'Vendor',
    resourceId: String(vendorId),
    changes: { approvalStatus: 'approved', isActive: true },
    ipAddress: meta.ip,
    userAgent: meta.userAgent,
  });
  return vendor;
}

async function listPaymentsAdmin(query = {}) {
  const Payment = require('../payments/payment.model');
  const { page, limit, skip } = getPagination(query);
  const filter = {};
  if (query.status && query.status !== 'all') filter.status = query.status;
  if (query.method && query.method !== 'all') filter.method = query.method;

  const [payments, total] = await Promise.all([
    Payment.find(filter)
      .populate('order', 'orderNumber orderStatus pricing vendorId')
      .populate('user', 'name email phone')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Payment.countDocuments(filter),
  ]);
  return { payments, meta: buildPaginationMeta(total, page, limit) };
}

async function listReturnsAdmin(query = {}) {
  const { page, limit, skip } = getPagination(query);
  const filter = {
    'returnRequest.status':
      query.status && query.status !== 'all' ? String(query.status).toUpperCase() : { $ne: 'NONE' },
  };
  const [orders, total] = await Promise.all([
    Order.find(filter)
      .populate('customerId', 'name phone email')
      .populate('user', 'name phone email')
      .populate('vendorId', 'name')
      .sort({ 'returnRequest.requestedAt': -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Order.countDocuments(filter),
  ]);
  return { returns: orders, meta: buildPaginationMeta(total, page, limit) };
}

async function getUserDetailAdmin(userId) {
  const user = await User.findById(userId).lean();
  if (!user) throw new NotFoundError('User not found');
  const orders = await Order.find({ $or: [{ customerId: userId }, { user: userId }] })
    .populate('vendorId', 'name')
    .populate('restaurant', 'name')
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
  return { user, orders };
}

async function listReviewsAdmin(query = {}) {
  const Review = require('../reviews/review.model');
  const { page, limit, skip } = getPagination(query);
  const filter = {};
  if (query.visibility === 'visible') filter.isVisible = true;
  if (query.visibility === 'hidden') filter.isVisible = false;

  const [reviews, total] = await Promise.all([
    Review.find(filter)
      .populate('user', 'name email avatar')
      .populate('vendorId', 'name')
      .populate('order', 'orderNumber')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Review.countDocuments(filter),
  ]);
  return { reviews, meta: buildPaginationMeta(total, page, limit) };
}

async function toggleReviewVisibilityAdmin(adminId, reviewId, isVisible, meta = {}) {
  const Review = require('../reviews/review.model');
  const review = await Review.findById(reviewId);
  if (!review) throw new NotFoundError('Review not found');
  review.isVisible = isVisible !== undefined ? Boolean(isVisible) : !review.isVisible;
  await review.save();
  await logAudit({
    adminId,
    action: 'REVIEW_VISIBILITY_UPDATED',
    resource: 'Review',
    resourceId: String(reviewId),
    changes: { isVisible: review.isVisible },
    ipAddress: meta.ip,
    userAgent: meta.userAgent,
  });
  return review;
}

async function generateInvoiceAdmin(adminId, orderId, { gstNumber }, meta = {}) {
  const order = await Order.findById(orderId);
  if (!order) throw new NotFoundError('Order not found');

  const totalPaise = order.pricing?.totalPaise || (order.totalAmount ? order.totalAmount * 100 : 0);
  const taxPaise = order.pricing?.taxPaise || 0;
  const halfTax = Math.round(taxPaise / 2);

  order.invoice = {
    status: 'GENERATED',
    invoiceNumber: order.invoice?.invoiceNumber || `INV-${new Date().getFullYear()}-${String(order.orderNumber || order._id).slice(-6)}`,
    gstNumber: gstNumber || '',
    gstBreakdown: {
      cgstPaise: halfTax,
      sgstPaise: halfTax,
      igstPaise: 0,
      totalTaxPaise: taxPaise,
    },
    generatedAt: new Date(),
  };

  await order.save();

  await logAudit({
    adminId,
    action: 'ADMIN_GENERATE_INVOICE',
    resource: 'Order',
    resourceId: String(orderId),
    changes: { invoice: order.invoice },
    ipAddress: meta.ip,
    userAgent: meta.userAgent,
  });

  return order;
}

async function sendInvoiceAdmin(adminId, orderId, meta = {}) {
  const order = await Order.findById(orderId);
  if (!order) throw new NotFoundError('Order not found');
  if (!order.invoice || order.invoice.status === 'NOT_GENERATED') {
    throw new BusinessError('Invoice has not been generated yet');
  }

  order.invoice.status = 'SENT';
  order.invoice.sentAt = new Date();
  await order.save();

  await logAudit({
    adminId,
    action: 'ADMIN_SEND_INVOICE',
    resource: 'Order',
    resourceId: String(orderId),
    changes: { sentAt: order.invoice.sentAt },
    ipAddress: meta.ip,
    userAgent: meta.userAgent,
  });

  return order;
}

async function bulkUpdateOrderStatusAdmin(adminId, orderIds, status, reason, meta = {}) {
  const orderService = require('../orders/order.service');
  const user = await User.findById(adminId);
  const success = [];
  const failed = [];

  for (const id of orderIds) {
    try {
      await orderService.updateOrderStatus(id, status, user || { id: adminId, role: 'super_admin' }, { reason });
      success.push(id);
    } catch (err) {
      failed.push({ id, error: err.message });
    }
  }

  await logAudit({
    adminId,
    action: 'ADMIN_BULK_ORDER_STATUS_UPDATE',
    resource: 'Order',
    resourceId: 'BULK',
    changes: { orderIds, status, reason, successCount: success.length, failedCount: failed.length },
    ipAddress: meta.ip,
    userAgent: meta.userAgent,
  });

  return { success, failed };
}

// ===== Hero Config Services =====

const DEFAULT_HERO_CONFIGS = [
  {
    key: 'electronics',
    name: 'Luxury Headphones',
    description: 'Wireless noise-cancelling luxury audio',
    themeName: 'Velvet Carmine',
    radialGlow: 'radial-gradient(ellipse at center, #ba2249 0%, #990f30 50%, #6e0820 100%)',
    heroPng: '/hero/headphones-wireless.png',
    options: ['30mm', '40mm', '50mm'],
    matchRules: {
      nameKeywords: ['headphone', 'earphone', 'audio', 'speaker', 'earbud'],
      tags: ['headphones', 'audio', 'electronics'],
      categorySlug: 'electronics',
    },
    sortOrder: 1,
    isActive: true,
    isDefault: true,
  },
  {
    key: 'footwear',
    name: 'Designer Sneakers',
    description: 'Handcrafted luxury footwear',
    themeName: 'Imperial Emerald',
    radialGlow: 'radial-gradient(ellipse at center, #1b4938 0%, #113627 50%, #0a2118 100%)',
    heroPng: '/hero/luxe-sneaker.png',
    options: ['UK 8', 'UK 9', 'UK 10'],
    matchRules: {
      nameKeywords: ['runner', 'shoe', 'sneaker', 'boot', 'footwear'],
      tags: ['shoes', 'footwear', 'sneakers'],
      categorySlug: 'shoes',
    },
    sortOrder: 2,
    isActive: true,
  },
  {
    key: 'cosmetics',
    name: 'Artisan Fragrance',
    description: 'Haute perfumery & beauty essentials',
    themeName: 'Velvet Amber',
    radialGlow: 'radial-gradient(ellipse at center, #6b213b 0%, #441124 50%, #200510 100%)',
    heroPng: '/hero/luxe-perfume.png',
    options: ['50ml', '100ml', '200ml'],
    matchRules: {
      nameKeywords: ['parfum', 'perfume', 'amber', 'serum', 'fragrance', 'cosmetic'],
      tags: ['cosmetics', 'fragrance', 'beauty'],
      categorySlug: 'cosmetics',
    },
    sortOrder: 3,
    isActive: true,
  },
];

async function listHeroConfigs(query = {}) {
  const filter = {};
  if (query.isActive !== undefined) filter.isActive = query.isActive === 'true';
  const configs = await HeroConfig.find(filter).sort({ sortOrder: 1, createdAt: 1 }).lean();
  return { configs };
}

async function getHeroConfig(id) {
  const config = await HeroConfig.findById(id).lean();
  if (!config) throw new NotFoundError('Hero config not found');
  return config;
}

async function createHeroConfig(adminId, data, meta = {}) {
  const config = await HeroConfig.create({
    ...data,
    createdBy: adminId,
    updatedBy: adminId,
  });

  await logAudit({
    adminId,
    action: 'CREATE_HERO_CONFIG',
    resource: 'HeroConfig',
    resourceId: String(config._id),
    changes: { after: config.toObject() },
    ipAddress: meta.ip,
    userAgent: meta.userAgent,
  });

  return config;
}

async function updateHeroConfig(adminId, id, data, meta = {}) {
  const config = await HeroConfig.findById(id);
  if (!config) throw new NotFoundError('Hero config not found');

  const before = config.toObject();
  Object.assign(config, data, { updatedBy: adminId });
  await config.save();

  await logAudit({
    adminId,
    action: 'UPDATE_HERO_CONFIG',
    resource: 'HeroConfig',
    resourceId: String(config._id),
    changes: { before, after: config.toObject() },
    ipAddress: meta.ip,
    userAgent: meta.userAgent,
  });

  return config;
}

async function deleteHeroConfig(adminId, id, meta = {}) {
  const config = await HeroConfig.findById(id);
  if (!config) throw new NotFoundError('Hero config not found');

  await HeroConfig.findByIdAndDelete(id);

  await logAudit({
    adminId,
    action: 'DELETE_HERO_CONFIG',
    resource: 'HeroConfig',
    resourceId: String(id),
    changes: { before: config.toObject() },
    ipAddress: meta.ip,
    userAgent: meta.userAgent,
  });

  return true;
}

async function reorderHeroConfigs(adminId, items, meta = {}) {
  if (Array.isArray(items)) {
    const bulkOps = items.map((item, index) => ({
      updateOne: {
        filter: { _id: item.id || item._id },
        update: { $set: { sortOrder: item.sortOrder !== undefined ? item.sortOrder : index } },
      },
    }));
    if (bulkOps.length > 0) {
      await HeroConfig.bulkWrite(bulkOps);
    }
  }

  await logAudit({
    adminId,
    action: 'REORDER_HERO_CONFIGS',
    resource: 'HeroConfig',
    resourceId: 'BULK',
    changes: { items },
    ipAddress: meta.ip,
    userAgent: meta.userAgent,
  });

  return { success: true };
}

async function seedDefaultHeroConfigs(adminId, meta = {}) {
  const seeded = [];
  for (const item of DEFAULT_HERO_CONFIGS) {
    const existing = await HeroConfig.findOne({ key: item.key });
    if (!existing) {
      const created = await HeroConfig.create({
        ...item,
        createdBy: adminId,
        updatedBy: adminId,
      });
      seeded.push(created);
    }
  }

  await logAudit({
    adminId,
    action: 'SEED_DEFAULT_HERO_CONFIGS',
    resource: 'HeroConfig',
    resourceId: 'BULK',
    changes: { seededCount: seeded.length },
    ipAddress: meta.ip,
    userAgent: meta.userAgent,
  });

  return { seededCount: seeded.length, configs: seeded };
}

async function getPublicHeroConfigs() {
  const configs = await HeroConfig.getActiveThemes().lean();
  return configs.map((c) => ({
    _id: c._id,
    key: c.key,
    name: c.name,
    themeName: c.themeName,
    radialGlow: c.radialGlow,
    heroPng: c.heroPng,
    options: c.options,
    matchRules: c.matchRules,
    sortOrder: c.sortOrder,
  }));
}

module.exports = {
  getDashboardOverview,
  logAudit,
  listUsers,
  updateUserStatus,
  listSellersAdmin,
  getSellerProductsAdmin,
  toggleSellerProductAvailabilityAdmin,
  deleteSellerProductAdmin,
  updateRestaurantStatus,
  getAuditLogs,
  getFeeConfig,
  updateFeeConfig,
  getCategories,
  createCategory,
  updateCategory,
  deleteCategory,
  purgeFoodCategories,
  reorderCategories,
  sendNotificationBroadcast,
  getNotificationHistory,
  listOrdersAdmin,
  updateOrderStatusAdmin,
  // New admin order functions
  processRefundAdmin,
  generateInvoiceAdmin,
  sendInvoiceAdmin,
  getOrderDetailAdmin,
  bulkUpdateOrderStatusAdmin,
  updateSellerCommissionAdmin,
  getSellerEarningsAdmin,
  listSellerOrdersAdmin,
  suspendSellerAdmin,
  reactivateSellerAdmin,
  listPaymentsAdmin,
  listReturnsAdmin,
  getUserDetailAdmin,
  listReviewsAdmin,
  toggleReviewVisibilityAdmin,
  // Hero config functions
  listHeroConfigs,
  getHeroConfig,
  createHeroConfig,
  updateHeroConfig,
  deleteHeroConfig,
  reorderHeroConfigs,
  seedDefaultHeroConfigs,
  getPublicHeroConfigs,
};
