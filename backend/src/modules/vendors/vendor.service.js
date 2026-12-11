'use strict';

const mongoose = require('mongoose');
const Vendor = require('./vendor.model');
const User = require('../users/user.model');
const CatalogItem = require('../catalog/catalogItem.model');
const VendorListing = require('../catalog/vendorListing.model');
const Category = require('../catalog/category.model');
const Order = require('../orders/order.model');
const Refund = require('../payments/refund.model');
const Review = require('../reviews/review.model');
const LedgerEntry = require('../ledger/ledgerEntry.model');
const Settlement = require('../ledger/settlement.model');
const Notification = require('../notifications/notification.model');
const stateMachine = require('../orders/order.stateMachine');
const ledgerService = require('../ledger/ledger.service');
const { inventoryService } = require('../inventory');
const { NotFoundError, BusinessError, ForbiddenError, ValidationError } = require('../../common/errors');
const ERROR_CODES = require('../../common/constants/errorCodes');
const { VERTICALS } = require('../../common/constants/orderStatuses');
const { ROLES } = require('../../common/constants/roles');
const auditService = require('../audit');

function buildStoreOrderMatch(vendor) {
  const filters = [{ vendorId: vendor._id }];
  if (vendor.legacyRestaurantId) {
    filters.push({ restaurant: vendor.legacyRestaurantId });
  } else {
    filters.push({ restaurant: vendor._id });
  }
  return { $or: filters };
}

function maskAccountNumber(num) {
  const clean = String(num || '').replace(/\s+/g, '');
  if (!clean) return '';
  if (clean.length <= 4) return clean;
  return `****${clean.slice(-4)}`;
}

class VendorService {
  async getById(vendorId) {
    const vendor = await Vendor.findById(vendorId).lean();
    if (!vendor) throw new NotFoundError(`Vendor not found: ${vendorId}`, ERROR_CODES.NOT_FOUND);
    return vendor;
  }

  async list({ vertical, type, isOpen, isActive = true, page = 1, limit = 20, lat, lng, radiusM = 10000 }) {
    const query = { isActive };
    if (vertical) query.vertical = vertical;
    if (type) query.type = type;
    if (typeof isOpen === 'boolean') query.isOpen = isOpen;

    if (lat && lng) {
      query.location = {
        $near: {
          $geometry: { type: 'Point', coordinates: [parseFloat(lng), parseFloat(lat)] },
          $maxDistance: parseInt(radiusM, 10),
        },
      };
    }

    const skip = (page - 1) * limit;
    const [vendors, total] = await Promise.all([
      Vendor.find(query).skip(skip).limit(limit).lean(),
      Vendor.countDocuments(query),
    ]);

    return { vendors, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async create(data, actor = null) {
    const vendor = new Vendor(data);
    await vendor.save();

    if (actor) {
      await auditService.log({
        actor,
        action: 'VENDOR_CREATED',
        entity: { type: 'Vendor', id: vendor._id },
        after: vendor.toObject(),
      });
    }

    return vendor;
  }

  async update(vendorId, updates, actor = null, reason = null) {
    const existing = await Vendor.findById(vendorId);
    if (!existing) throw new NotFoundError('Vendor not found', ERROR_CODES.NOT_FOUND);

    const before = existing.toObject();
    Object.assign(existing, updates);
    await existing.save();

    if (actor) {
      await auditService.log({
        actor,
        action: 'VENDOR_UPDATED',
        entity: { type: 'Vendor', id: vendorId },
        before,
        after: existing.toObject(),
        reason,
      });
    }

    return existing;
  }

  async pauseVendor(vendorId, { pausedUntil, pauseReason, actor }) {
    return this.update(
      vendorId,
      {
        isOpen: false,
        pausedUntil: pausedUntil ? new Date(pausedUntil) : null,
        pauseReason,
      },
      actor,
      `Vendor paused: ${pauseReason}`
    );
  }

  async resumeVendor(vendorId, actor) {
    return this.update(
      vendorId,
      {
        isOpen: true,
        pausedUntil: null,
        pauseReason: null,
      },
      actor,
      'Vendor resumed'
    );
  }

  // ── Seller Onboarding & Approval ──────────────────────────────────

  async applyAsSeller(userId, applicationData) {
    const user = await User.findById(userId);
    if (!user) throw new NotFoundError('User not found', ERROR_CODES.NOT_FOUND);
    if (['merchant_owner', 'restaurant_owner'].includes(user.role)) {
      throw new BusinessError('You are already registered as a seller', ERROR_CODES.ALREADY_EXISTS, 409);
    }

    const existingPending = await Vendor.findOne({ ownerId: userId, 'approval.status': 'pending' });
    if (existingPending) {
      throw new BusinessError('You already have a pending seller application under review', ERROR_CODES.ALREADY_EXISTS, 409);
    }

    const businessName = applicationData.businessName?.trim();
    const businessType = applicationData.businessType || 'commerce';
    const ownerName = applicationData.ownerName?.trim() || user.name;
    const contactPhone = applicationData.phone || applicationData.businessPhone;
    const contactEmail = (applicationData.email || applicationData.businessEmail || user.email || '').toLowerCase();
    const addr = applicationData.address || applicationData.businessAddress || {};
    const gstNumber = applicationData.gstNumber?.trim() || '';
    const panNumber = applicationData.panNumber?.trim() || '';
    const fssaiNumber = applicationData.fssaiNumber?.trim() || '';
    const bank = applicationData.bankDetails || {};

    const verticalMap = {
      restaurant: 'food',
      grocery: 'grocery',
      both: 'commerce',
      commerce: 'commerce',
    };
    const typeMap = {
      restaurant: 'restaurant',
      grocery: 'grocery_store',
      both: 'retail_store',
      commerce: 'retail_store',
    };

    const slug =
      (businessName || 'seller')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') +
      '-' +
      Date.now().toString(36);

    const kycData = {
      gstNumber: gstNumber.toUpperCase(),
      panNumber: panNumber.toUpperCase(),
      fssaiNumber,
      bankAccountName: bank.accountName?.trim() || '',
      bankAccountLast4: bank.accountNumber ? bank.accountNumber.replace(/\s+/g, '').slice(-4) : '',
      bankAccountNumber: bank.accountNumber?.trim() || '',
      bankIfsc: bank.ifsc?.trim().toUpperCase() || '',
      upiId: bank.upiId?.trim() || '',
      kycStatus: gstNumber || panNumber || bank.accountNumber ? 'pending' : 'unverified',
    };

    const vendor = new Vendor({
      name: businessName,
      slug,
      type: typeMap[businessType] || 'retail_store',
      vertical: verticalMap[businessType] || 'commerce',
      ownerId: userId,
      description: applicationData.description?.trim() || '',
      contact: { phone: contactPhone || '', email: contactEmail || '' },
      images: {
        logo: applicationData.logo?.trim() || '',
      },
      location: { type: 'Point', coordinates: [77.209, 28.6139] },
      address: {
        line1: addr.line1?.trim() || 'Main Market',
        line2: addr.line2?.trim() || '',
        city: addr.city?.trim() || 'New Delhi',
        state: addr.state?.trim() || 'Delhi',
        pincode: addr.pincode?.trim() || '110001',
      },
      kyc: kycData,
      isActive: false,
      isOpen: false,
      approval: { status: 'pending' },
      sellerApplication: {
        businessName,
        businessType,
        ownerName,
        businessPhone: contactPhone,
        businessEmail: contactEmail,
        gstNumber: gstNumber.toUpperCase(),
        panNumber: panNumber.toUpperCase(),
        fssaiNumber,
        businessAddress: {
          line1: addr.line1?.trim() || '',
          city: addr.city?.trim() || '',
          state: addr.state?.trim() || '',
          pincode: addr.pincode?.trim() || '',
        },
        submittedAt: new Date(),
      },
    });

    await vendor.save();

    await auditService.log({
      actor: { id: userId, role: user.role || 'customer' },
      action: 'SELLER_APPLICATION_SUBMITTED',
      entity: { type: 'Vendor', id: vendor._id },
      after: { name: vendor.name, vertical: vendor.vertical },
    });

    return vendor;
  }

  async listApplications({ status = 'pending', page = 1, limit = 20 } = {}) {
    const filter = status === 'all' ? {} : { 'approval.status': status };
    const skip = (page - 1) * limit;
    const [vendors, total] = await Promise.all([
      Vendor.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('ownerId', 'name phone email avatar')
        .lean(),
      Vendor.countDocuments(filter),
    ]);
    return { vendors, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async getMyApplication(userId) {
    return Vendor.findOne({ ownerId: userId }).sort({ createdAt: -1 }).lean();
  }

  async getMyStores(userId) {
    return Vendor.find({
      $or: [{ ownerId: userId }, { 'staff.userId': userId }],
      'approval.status': 'approved',
      isActive: true,
    })
      .sort({ createdAt: -1 })
      .lean();
  }

  async approveVendor(vendorId, adminUser) {
    const vendor = await Vendor.findById(vendorId);
    if (!vendor) throw new NotFoundError('Vendor not found', ERROR_CODES.NOT_FOUND);
    if (vendor.approval.status === 'approved') {
      throw new BusinessError('Vendor already approved', ERROR_CODES.ALREADY_EXISTS);
    }

    vendor.approval.status = 'approved';
    vendor.approval.reviewedBy = adminUser.id;
    vendor.approval.reviewedAt = new Date();
    vendor.isActive = true;
    vendor.isOpen = true;
    if (vendor.kyc?.kycStatus === 'pending') {
      vendor.kyc.kycStatus = 'verified';
    }
    await vendor.save();

    const owner = await User.findById(vendor.ownerId);
    if (owner) {
      if (owner.role === ROLES.CUSTOMER) {
        owner.role = ROLES.MERCHANT_OWNER;
      }
      owner.restaurantId = vendor._id;
      await owner.save();
    }

    try {
      await Notification.create({
        user: vendor.ownerId,
        title: 'Seller Application Approved',
        body: `Your store "${vendor.name}" is now live. Open your Seller Dashboard to list products and receive orders.`,
        type: 'seller_approved',
        data: { vendorId: String(vendor._id) },
      });
    } catch {
      // non-blocking
    }

    await auditService.log({
      actor: adminUser,
      action: 'SELLER_APPLICATION_APPROVED',
      entity: { type: 'Vendor', id: vendorId },
      after: { status: 'approved' },
    });

    return vendor;
  }

  async rejectVendor(vendorId, adminUser, reason) {
    const vendor = await Vendor.findById(vendorId);
    if (!vendor) throw new NotFoundError('Vendor not found', ERROR_CODES.NOT_FOUND);

    vendor.approval.status = 'rejected';
    vendor.approval.reviewedBy = adminUser.id;
    vendor.approval.reviewedAt = new Date();
    vendor.approval.adminNote = reason || 'Application did not meet verification requirements';
    vendor.isActive = false;
    vendor.isOpen = false;
    await vendor.save();

    try {
      await Notification.create({
        user: vendor.ownerId,
        title: 'Seller Application Update',
        body: `Your application was not approved: ${vendor.approval.adminNote}. You may update your details and re-apply.`,
        type: 'seller_rejected',
        data: { vendorId: String(vendor._id), reason: vendor.approval.adminNote },
      });
    } catch {
      // non-blocking
    }

    await auditService.log({
      actor: adminUser,
      action: 'SELLER_APPLICATION_REJECTED',
      entity: { type: 'Vendor', id: vendorId },
      reason,
    });

    return vendor;
  }

  // ── Seller Dashboard: Overview & Analytics ────────────────────────

  async getSellerAnalytics(vendor, { range = '30d', from, to } = {}) {
    const now = new Date();
    let sinceDate = new Date();
    if (from) {
      sinceDate = new Date(from);
    } else {
      const daysMap = { '7d': 7, '30d': 30, '90d': 90 };
      const days = daysMap[range] || 30;
      sinceDate.setDate(now.getDate() - days);
    }
    const untilDate = to ? new Date(to) : now;

    const storeMatch = buildStoreOrderMatch(vendor);
    const dateMatch = { createdAt: { $gte: sinceDate, $lte: untilDate } };

    const [
      ordersInPeriod,
      lowStockListings,
      activeProductCount,
      totalProductCount,
      pendingReturnsCount,
      recentOrders,
      balanceInfo,
    ] = await Promise.all([
      Order.find({ ...storeMatch, ...dateMatch })
        .select('orderStatus status pricing totalAmount subtotal items createdAt payment returnRequest')
        .lean(),
      VendorListing.find({
        vendorId: vendor._id,
        status: { $ne: 'archived' },
        'stock.track': true,
        $expr: { $lte: ['$stock.available', '$stock.reorderLevel'] },
      })
        .populate('itemId', 'name media')
        .limit(10)
        .lean(),
      VendorListing.countDocuments({ vendorId: vendor._id, status: 'active' }),
      VendorListing.countDocuments({ vendorId: vendor._id, status: { $ne: 'archived' } }),
      Order.countDocuments({ ...storeMatch, 'returnRequest.status': 'REQUESTED' }),
      Order.find(storeMatch)
        .populate('customerId', 'name')
        .populate('user', 'name')
        .sort({ createdAt: -1 })
        .limit(5)
        .select('orderNumber orderStatus status pricing totalAmount items createdAt customerId user')
        .lean(),
      ledgerService.getVendorBalance(vendor._id).catch(() => ({
        availableForPayoutPaise: 0,
        reservedForPendingPayoutsPaise: 0,
      })),
    ]);

    let grossRevenuePaise = 0;
    let deliveredOrders = 0;
    let pendingActionOrders = 0;
    let cancelledOrders = 0;
    const dailyMap = new Map();
    const productStats = new Map();

    for (const order of ordersInPeriod) {
      const st = String(order.orderStatus || order.status || '').toUpperCase();
      const orderTotalPaise =
        Number(order.pricing?.totalPaise) ||
        (Number(order.totalAmount) ? Math.round(Number(order.totalAmount) * 100) : 0);

      if (st === 'DELIVERED') {
        deliveredOrders += 1;
        grossRevenuePaise += orderTotalPaise;
      } else if (['CANCELLED', 'REJECTED', 'EXPIRED'].includes(st)) {
        cancelledOrders += 1;
      } else if (['PLACED', 'PENDING', 'ACCEPTED', 'CONFIRMED', 'PREPARING', 'PACKED'].includes(st)) {
        pendingActionOrders += 1;
      }

      if (!['CANCELLED', 'REJECTED', 'EXPIRED'].includes(st)) {
        const dayKey = new Date(order.createdAt).toISOString().slice(0, 10);
        const existingDay = dailyMap.get(dayKey) || { date: dayKey, revenuePaise: 0, orders: 0 };
        existingDay.orders += 1;
        if (st === 'DELIVERED' || order.payment?.status === 'paid') {
          existingDay.revenuePaise += orderTotalPaise;
        }
        dailyMap.set(dayKey, existingDay);

        for (const item of order.items || []) {
          const itemKey = String(item.listingId || item.itemId || item.name);
          const linePaise =
            Number(item.totalPaise) ||
            (Number(item.totalPrice) ? Math.round(Number(item.totalPrice) * 100) : 0) ||
            (Number(item.pricePaise) || 0) * (item.quantity || 1);
          const prev = productStats.get(itemKey) || {
            name: item.name || 'Item',
            quantity: 0,
            revenuePaise: 0,
          };
          prev.quantity += item.quantity || 1;
          prev.revenuePaise += linePaise;
          productStats.set(itemKey, prev);
        }
      }
    }

    const salesTrend = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));
    const topProducts = Array.from(productStats.values())
      .sort((a, b) => b.revenuePaise - a.revenuePaise)
      .slice(0, 5);

    const totalOrders = ordersInPeriod.length;
    const avgOrderValuePaise = deliveredOrders > 0 ? Math.round(grossRevenuePaise / deliveredOrders) : 0;

    return {
      range,
      summary: {
        totalOrders,
        deliveredOrders,
        pendingActionOrders,
        cancelledOrders,
        grossRevenuePaise,
        avgOrderValuePaise,
        activeProducts: activeProductCount,
        totalProducts: totalProductCount,
        lowStockCount: lowStockListings.length,
        pendingReturnsCount,
        availableBalancePaise: balanceInfo.availableForPayoutPaise || 0,
        pendingPayoutsPaise: balanceInfo.reservedForPendingPayoutsPaise || 0,
      },
      salesTrend,
      topProducts,
      lowStockItems: lowStockListings,
      recentOrders,
    };
  }

  // ── Seller Dashboard: Products / Catalog ──────────────────────────

  async listSellerProducts(vendor, { q = '', categoryId = '', status = 'all', stockState = 'all', page = 1, limit = 20 } = {}) {
    const query = { vendorId: vendor._id };
    if (status && status !== 'all') {
      query.status = status;
    } else {
      query.status = { $ne: 'archived' };
    }

    if (stockState === 'out') {
      query['stock.track'] = true;
      query['stock.available'] = { $lte: 0 };
    } else if (stockState === 'low') {
      query['stock.track'] = true;
      query.$expr = { $lte: ['$stock.available', '$stock.reorderLevel'] };
    }

    const itemMatch = {};
    if (categoryId && mongoose.isValidObjectId(categoryId)) {
      itemMatch.categoryId = categoryId;
    }

    const listings = await VendorListing.find(query)
      .populate({
        path: 'itemId',
        match: Object.keys(itemMatch).length ? itemMatch : undefined,
        populate: { path: 'categoryId', select: 'name slug vertical' },
      })
      .sort({ createdAt: -1 })
      .lean();

    const searchLower = q.trim().toLowerCase();
    const filtered = listings.filter((listing) => {
      if (!listing.itemId) return false;
      if (!searchLower) return true;
      const nameMatch = String(listing.itemId.name || '').toLowerCase().includes(searchLower);
      const descMatch = String(listing.itemId.description || '').toLowerCase().includes(searchLower);
      return nameMatch || descMatch;
    });

    const p = Math.max(1, Number(page) || 1);
    const l = Math.min(50, Math.max(1, Number(limit) || 20));
    const total = filtered.length;
    const paginated = filtered.slice((p - 1) * l, p * l);

    return {
      products: paginated,
      total,
      page: p,
      limit: l,
      totalPages: Math.max(1, Math.ceil(total / l)),
    };
  }

  async createSellerProduct(vendor, data, actor) {
    const category = await Category.findById(data.categoryId).lean();
    if (!category) throw new ValidationError('Selected category does not exist');

    const imageList = Array.isArray(data.images) && data.images.length
      ? data.images
      : data.image
      ? [data.image]
      : [];

    const media = imageList.map((url, idx) => ({
      url,
      type: 'image',
      isPrimary: idx === 0,
    }));

    const slug = `${data.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')}-${Date.now().toString(36)}`;

    const vertical = vendor.vertical || VERTICALS.COMMERCE;
    const item = await CatalogItem.create({
      name: data.name,
      slug,
      kind: vertical === 'food' ? 'dish' : 'sku',
      vertical,
      scope: 'vendor',
      vendorId: vendor._id,
      categoryId: data.categoryId,
      description: data.description || '',
      media,
      tags: data.tags || [],
      searchTerms: data.tags || [],
      attributes: {
        unit: data.unit || 'piece',
        ...(data.sku ? { sku: data.sku, barcode: data.sku } : {}),
        ...(Array.isArray(data.colors) ? { colors: data.colors } : {}),
        ...(data.weightGrams !== undefined ? { weightGrams: Number(data.weightGrams) } : {}),
        ...(data.dimensions ? { dimensions: data.dimensions } : {}),
      },
      specifications: Array.isArray(data.specifications) ? data.specifications : [],
      tax: { gstPercent: Number(data.gstPercent ?? 5) },
      status: data.status === 'draft' ? 'draft' : 'active',
      createdBy: { userId: actor.id, role: actor.role },
    });

    const track = data.stock?.track !== false;
    const available = Number(data.stock?.available ?? 0);
    const reorderLevel = Number(data.stock?.reorderLevel ?? 5);
    const isMadeToOrder = Boolean(data.isMadeToOrder);
    const status = data.status || 'active';

    const listing = await VendorListing.create({
      vendorId: vendor._id,
      itemId: item._id,
      vertical,
      pricePaise: Number(data.pricePaise),
      mrpPaise: Number(data.mrpPaise || data.pricePaise),
      variants: data.variants || [],
      stock: { track, available, reserved: 0, reorderLevel },
      status,
      isMadeToOrder,
      leadTimeDays: Number(data.leadTimeDays || 0),
      isAvailable: status === 'active' && (isMadeToOrder || !track || available > 0),
    });

    await auditService.log({
      actor,
      action: 'SELLER_PRODUCT_CREATED',
      entity: { type: 'VendorListing', id: listing._id },
      after: { name: item.name, pricePaise: listing.pricePaise, vendorId: vendor._id },
    });

    return VendorListing.findById(listing._id)
      .populate({ path: 'itemId', populate: { path: 'categoryId', select: 'name slug' } })
      .lean();
  }

  async updateSellerProduct(vendor, listingId, data, actor) {
    const listing = await VendorListing.findOne({ _id: listingId, vendorId: vendor._id }).populate('itemId');
    if (!listing || !listing.itemId) {
      throw new NotFoundError('Product not found in your store', ERROR_CODES.NOT_FOUND);
    }

    if (listing.lockedFields?.length) {
      for (const field of listing.lockedFields) {
        if (data[field] !== undefined) {
          throw new ForbiddenError(`Field '${field}' is regulated and locked by platform admin`, ERROR_CODES.FORBIDDEN);
        }
      }
    }

    if (data.categoryId) {
      const catExists = await Category.exists({ _id: data.categoryId });
      if (!catExists) throw new ValidationError('Selected category does not exist');
    }

    const item = listing.itemId;
    if (data.name !== undefined) item.name = data.name;
    if (data.description !== undefined) item.description = data.description;
    if (data.categoryId !== undefined) item.categoryId = data.categoryId;
    if (data.unit !== undefined) item.attributes.unit = data.unit;
    if (data.sku !== undefined) {
      item.attributes.sku = data.sku;
      item.attributes.barcode = data.sku;
    }
    if (data.colors !== undefined) item.attributes.colors = data.colors;
    if (data.weightGrams !== undefined) item.attributes.weightGrams = Number(data.weightGrams);
    if (data.dimensions !== undefined) item.attributes.dimensions = data.dimensions;
    if (data.specifications !== undefined) item.specifications = data.specifications;
    if (data.gstPercent !== undefined) item.tax.gstPercent = Number(data.gstPercent);
    if (data.tags !== undefined) {
      item.tags = data.tags;
      item.searchTerms = data.tags;
    }

    if (data.images !== undefined || data.image !== undefined) {
      const imageList = Array.isArray(data.images)
        ? data.images
        : data.image
        ? [data.image]
        : [];
      item.media = imageList.map((url, idx) => ({ url, type: 'image', isPrimary: idx === 0 }));
    }

    if (data.status !== undefined) {
      item.status = data.status;
      listing.status = data.status;
    }

    await item.save();

    if (data.pricePaise !== undefined) listing.pricePaise = Number(data.pricePaise);
    if (data.mrpPaise !== undefined) listing.mrpPaise = Number(data.mrpPaise);
    if (data.variants !== undefined) listing.variants = data.variants;
    if (data.isMadeToOrder !== undefined) listing.isMadeToOrder = Boolean(data.isMadeToOrder);
    if (data.leadTimeDays !== undefined) listing.leadTimeDays = Number(data.leadTimeDays);

    const prevAvailable = Number(listing.stock?.available ?? 0);
    if (data.stock !== undefined) {
      if (data.stock.track !== undefined) listing.stock.track = Boolean(data.stock.track);
      if (data.stock.available !== undefined) listing.stock.available = Number(data.stock.available);
      if (data.stock.reorderLevel !== undefined) listing.stock.reorderLevel = Number(data.stock.reorderLevel);
    }

    listing.isAvailable =
      listing.status === 'active' &&
      (listing.isMadeToOrder || !listing.stock?.track || (listing.stock?.available || 0) > 0);
    listing.version += 1;
    await listing.save();

    if (data.stock?.available !== undefined && Number(data.stock.available) !== prevAvailable) {
      const InventoryMovement = require('../inventory/inventoryMovement.model');
      await InventoryMovement.create({
        listingId: listing._id,
        vendorId: vendor._id,
        delta: Number(data.stock.available) - prevAvailable,
        reason: 'SELLER_ADJUST',
        actor: { id: actor.id, role: actor.role || 'merchant_owner' },
        snapshot: {
          availableBefore: prevAvailable,
          availableAfter: Number(data.stock.available),
          reservedBefore: listing.stock?.reserved || 0,
          reservedAfter: listing.stock?.reserved || 0,
        },
      }).catch(() => {});
    }

    await auditService.log({
      actor,
      action: 'SELLER_PRODUCT_UPDATED',
      entity: { type: 'VendorListing', id: listing._id },
      after: { pricePaise: listing.pricePaise, status: listing.status },
    });

    return VendorListing.findById(listing._id)
      .populate({ path: 'itemId', populate: { path: 'categoryId', select: 'name slug' } })
      .lean();
  }

  async deleteSellerProduct(vendor, listingId, actor) {
    const listing = await VendorListing.findOne({ _id: listingId, vendorId: vendor._id }).populate('itemId');
    if (!listing) throw new NotFoundError('Product not found in your store', ERROR_CODES.NOT_FOUND);

    listing.status = 'archived';
    listing.isAvailable = false;
    await listing.save();

    if (listing.itemId) {
      listing.itemId.status = 'archived';
      await listing.itemId.save();
    }

    await auditService.log({
      actor,
      action: 'SELLER_PRODUCT_ARCHIVED',
      entity: { type: 'VendorListing', id: listing._id },
    });

    return { archived: true };
  }

  // ── Seller Dashboard: Orders ──────────────────────────────────────

  async listSellerOrders(vendor, { status = 'all', paymentMethod = 'all', q = '', from, to, page = 1, limit = 20 } = {}) {
    const storeMatch = buildStoreOrderMatch(vendor);
    const andConditions = [storeMatch];

    if (status && status !== 'all') {
      const upper = String(status).toUpperCase();
      andConditions.push({
        $or: [{ orderStatus: upper }, { orderStatus: upper.toLowerCase() }, { status: upper }],
      });
    }

    if (paymentMethod && paymentMethod !== 'all') {
      const pmUpper = String(paymentMethod).toUpperCase();
      andConditions.push({
        $or: [{ 'payment.method': pmUpper }, { 'payment.method': pmUpper.toLowerCase() }],
      });
    }

    if (from || to) {
      const range = {};
      if (from) range.$gte = new Date(from);
      if (to) range.$lte = new Date(to);
      andConditions.push({ createdAt: range });
    }

    if (q && q.trim()) {
      const regex = new RegExp(q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      andConditions.push({
        $or: [{ orderNumber: regex }, { 'deliveryAddress.city': regex }, { 'items.name': regex }],
      });
    }

    const filter = andConditions.length === 1 ? andConditions[0] : { $and: andConditions };
    const p = Math.max(1, Number(page) || 1);
    const l = Math.min(50, Math.max(1, Number(limit) || 20));
    const skip = (p - 1) * l;

    const [orders, total] = await Promise.all([
      Order.find(filter)
        .populate('customerId', 'name email phone')
        .populate('user', 'name email phone')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(l)
        .lean(),
      Order.countDocuments(filter),
    ]);

    return {
      orders,
      total,
      page: p,
      limit: l,
      totalPages: Math.max(1, Math.ceil(total / l)),
    };
  }

  async getSellerOrderDetail(vendor, orderId) {
    const storeMatch = buildStoreOrderMatch(vendor);
    const order = await Order.findOne({ _id: orderId, ...storeMatch })
      .populate('customerId', 'name email phone avatar')
      .populate('user', 'name email phone avatar')
      .populate('deliveryPartner', 'name phone')
      .lean();
    if (!order) throw new NotFoundError('Order not found in your store', ERROR_CODES.NOT_FOUND);
    return order;
  }

  async getSellerOrderInvoicePdf(vendor, orderId) {
    const storeMatch = buildStoreOrderMatch(vendor);
    const order = await Order.findOne({ _id: orderId, ...storeMatch })
      .populate('customerId', 'name email phone')
      .populate('user', 'name email phone')
      .populate('vendorId', 'name address phone kyc')
      .populate('restaurant', 'name address phone');
    if (!order) throw new NotFoundError('Order not found in your store', ERROR_CODES.NOT_FOUND);

    if (!order.invoice || order.invoice.status === 'NOT_GENERATED') {
      const taxPaise = order.pricing?.taxPaise || 0;
      const halfTax = Math.round(taxPaise / 2);
      order.invoice = {
        status: 'GENERATED',
        invoiceNumber: `INV-${new Date().getFullYear()}-${String(order.orderNumber || order._id).slice(-6)}`,
        gstNumber: vendor.kyc?.gstNumber || '',
        gstBreakdown: { cgstPaise: halfTax, sgstPaise: halfTax, igstPaise: 0, totalTaxPaise: taxPaise },
        generatedAt: new Date(),
      };
      await order.save();
    }

    const invoicePdfService = require('../../services/invoicePdf.service');
    const pdfBuffer = await invoicePdfService.generateInvoicePdf(order.toObject());
    return { pdfBuffer, order };
  }

  async getSellerInventoryMovements(vendor, { listingId = null, page = 1, limit = 30 } = {}) {
    const InventoryMovement = require('../inventory/inventoryMovement.model');
    const filter = { vendorId: vendor._id };
    if (listingId) filter.listingId = listingId;
    const p = Math.max(1, Number(page) || 1);
    const l = Math.min(100, Math.max(1, Number(limit) || 30));
    const [movements, total] = await Promise.all([
      InventoryMovement.find(filter)
        .populate({ path: 'listingId', populate: { path: 'itemId', select: 'name' } })
        .populate('orderId', 'orderNumber')
        .sort({ createdAt: -1 })
        .skip((p - 1) * l)
        .limit(l)
        .lean(),
      InventoryMovement.countDocuments(filter),
    ]);
    return { movements, total, page: p, limit: l, totalPages: Math.max(1, Math.ceil(total / l)) };
  }

  async updateSellerOrderStatus(vendor, orderId, { status, reason, shipping, sellerNotes }, actor) {
    const storeMatch = buildStoreOrderMatch(vendor);
    const order = await Order.findOne({ _id: orderId, ...storeMatch });
    if (!order) throw new NotFoundError('Order not found in your store', ERROR_CODES.NOT_FOUND);

    stateMachine.transition(order, status, {
      actor: { id: actor.id, role: actor.role || 'merchant_owner' },
      reason: reason || `Updated by seller to ${status}`,
    });

    if (sellerNotes !== undefined) {
      order.sellerNotes = sellerNotes;
    }

    const upperTarget = String(order.orderStatus).toUpperCase();
    if (shipping) {
      order.shipping = {
        ...(order.shipping || {}),
        carrier: shipping.carrier !== undefined ? shipping.carrier : order.shipping?.carrier,
        trackingNumber:
          shipping.trackingNumber !== undefined ? shipping.trackingNumber : order.shipping?.trackingNumber,
        trackingUrl: shipping.trackingUrl !== undefined ? shipping.trackingUrl : order.shipping?.trackingUrl,
        shippedAt:
          ['SHIPPED', 'OUT_FOR_DELIVERY'].includes(upperTarget) && !order.shipping?.shippedAt
            ? new Date()
            : order.shipping?.shippedAt,
        deliveredAt: upperTarget === 'DELIVERED' ? new Date() : order.shipping?.deliveredAt,
      };
    } else if (['SHIPPED', 'OUT_FOR_DELIVERY'].includes(upperTarget) && !order.shipping?.shippedAt) {
      order.shipping = { ...(order.shipping || {}), shippedAt: new Date() };
    } else if (upperTarget === 'DELIVERED') {
      order.shipping = { ...(order.shipping || {}), deliveredAt: new Date() };
    }

    if (upperTarget === 'DELIVERED') {
      if (String(order.payment?.method || '').toUpperCase() === 'COD') {
        order.payment.status = 'COD_COLLECTED';
      }
      const ledgerRes = await ledgerService.recordOrderDelivered(order);
      if (ledgerRes) {
        order.pricing = {
          ...(order.pricing || {}),
          commissionPaise: ledgerRes.commissionPaise,
          vendorPayablePaise: ledgerRes.vendorPayablePaise,
        };
      }
    }

    if (['CANCELLED', 'REJECTED'].includes(upperTarget)) {
      order.cancellationReason = reason || order.cancellationReason || 'Cancelled by seller';
      const listingItems = (order.items || [])
        .filter((i) => i.listingId)
        .map((i) => ({ listingId: i.listingId, quantity: i.quantity }));
      if (listingItems.length) {
        await inventoryService
          .releaseReservation(listingItems, order._id, actor, 'ORDER_CANCELLED_BY_SELLER')
          .catch(() => {});
      }
    }

    await order.save();

    const customerId = order.customerId || order.user;
    if (customerId) {
      Notification.create({
        user: customerId,
        title: `Order ${order.orderNumber || ''} ${upperTarget.replace(/_/g, ' ')}`,
        body: `Your order from ${vendor.name} is now ${upperTarget.replace(/_/g, ' ').toLowerCase()}.`,
        type: 'order_status',
        data: { orderId: String(order._id), status: upperTarget },
      }).catch(() => {});
    }

    return order;
  }

  async updateSellerOrderNotes(vendor, orderId, sellerNotes) {
    const storeMatch = buildStoreOrderMatch(vendor);
    const order = await Order.findOneAndUpdate(
      { _id: orderId, ...storeMatch },
      { $set: { sellerNotes } },
      { new: true }
    ).lean();
    if (!order) throw new NotFoundError('Order not found in your store', ERROR_CODES.NOT_FOUND);
    return order;
  }

  // ── Seller Dashboard: Returns & Refunds ───────────────────────────

  async listSellerReturns(vendor, { status = 'all', page = 1, limit = 20 } = {}) {
    const storeMatch = buildStoreOrderMatch(vendor);
    const filter = {
      ...storeMatch,
      'returnRequest.status':
        status && status !== 'all' ? String(status).toUpperCase() : { $ne: 'NONE' },
    };

    const p = Math.max(1, Number(page) || 1);
    const l = Math.min(50, Math.max(1, Number(limit) || 20));
    const skip = (p - 1) * l;

    const [orders, total] = await Promise.all([
      Order.find(filter)
        .populate('customerId', 'name email phone')
        .populate('user', 'name email phone')
        .sort({ 'returnRequest.requestedAt': -1, updatedAt: -1 })
        .skip(skip)
        .limit(l)
        .lean(),
      Order.countDocuments(filter),
    ]);

    return { returns: orders, total, page: p, limit: l, totalPages: Math.max(1, Math.ceil(total / l)) };
  }

  async handleSellerReturnDecision(vendor, orderId, { action, reason, notes }, actor) {
    const storeMatch = buildStoreOrderMatch(vendor);
    const order = await Order.findOne({ _id: orderId, ...storeMatch });
    if (!order) throw new NotFoundError('Order not found in your store', ERROR_CODES.NOT_FOUND);

    if (order.returnRequest?.status !== 'REQUESTED') {
      throw new BusinessError('No pending return request on this order', ERROR_CODES.VALIDATION_ERROR);
    }

    order.returnRequest.reviewedAt = new Date();
    order.returnRequest.reviewedBy = actor.id;

    if (action === 'APPROVE') {
      order.returnRequest.status = 'APPROVED';
      const refundPaise =
        Number(order.pricing?.totalPaise) ||
        (Number(order.totalAmount) ? Math.round(Number(order.totalAmount) * 100) : 0);

      order.refund = {
        ...(order.refund || {}),
        status: 'PENDING',
        amountPaise: refundPaise,
        reason: order.returnRequest.reason || 'Customer return approved by seller',
        reasonCode: 'CUSTOMER_REQUEST',
        notes: notes || reason || 'Approved by seller',
      };

      await Refund.create({
        orderId: order._id,
        amountPaise: refundPaise,
        reason: order.returnRequest.reason || 'Customer return approved by seller',
        status: 'PENDING',
        initiatedBy: { id: actor.id, role: actor.role || 'merchant_owner' },
      });
    } else {
      order.returnRequest.status = 'REJECTED';
      order.returnRequest.rejectionReason = reason || 'Return request declined by seller';
    }

    await order.save();

    const customerId = order.customerId || order.user;
    if (customerId) {
      Notification.create({
        user: customerId,
        title: action === 'APPROVE' ? 'Return Request Approved' : 'Return Request Update',
        body:
          action === 'APPROVE'
            ? `Your return request for order ${order.orderNumber} was approved. Refund is being processed.`
            : `Your return request for order ${order.orderNumber} was declined: ${order.returnRequest.rejectionReason}`,
        type: 'order_status',
        data: { orderId: String(order._id), returnStatus: order.returnRequest.status },
      }).catch(() => {});
    }

    await auditService.log({
      actor,
      action: `SELLER_RETURN_${action}`,
      entity: { type: 'Order', id: order._id },
      reason: reason || notes,
    });

    return order;
  }

  // ── Seller Dashboard: Earnings & Payouts ──────────────────────────

  async getSellerEarnings(vendor, { from, to, page = 1, limit = 20 } = {}) {
    const ledgerMatch = { vendorId: vendor._id };
    if (from || to) {
      ledgerMatch.at = {};
      if (from) ledgerMatch.at.$gte = new Date(from);
      if (to) ledgerMatch.at.$lte = new Date(to);
    }

    const [allEntries, settledAgg, pendingSettlementAgg] = await Promise.all([
      LedgerEntry.find(ledgerMatch).sort({ at: -1 }).populate('orderId', 'orderNumber pricing payment createdAt').lean(),
      Settlement.aggregate([
        { $match: { vendorId: vendor._id, status: 'PAID' } },
        { $group: { _id: null, total: { $sum: '$netPayablePaise' } } },
      ]),
      Settlement.aggregate([
        { $match: { vendorId: vendor._id, status: { $in: ['REQUESTED', 'DRAFT', 'APPROVED'] } } },
        { $group: { _id: null, total: { $sum: '$netPayablePaise' } } },
      ]),
    ]);

    let vendorCreditPaise = 0;
    let commissionPaise = 0;
    let refundsPaise = 0;

    for (const entry of allEntries) {
      if (entry.account === 'VENDOR_PAYABLE') {
        if (entry.type === 'ORDER_REVENUE') vendorCreditPaise += entry.creditPaise || 0;
        if (entry.type === 'REFUND') refundsPaise += entry.debitPaise || 0;
      } else if (entry.account === 'PLATFORM_COMMISSION' && entry.type === 'COMMISSION') {
        commissionPaise += entry.creditPaise || 0;
      }
    }

    const netEarningsPaise = Math.max(0, vendorCreditPaise - refundsPaise);
    const grossSalesPaise = vendorCreditPaise + commissionPaise;
    const settledPaise = settledAgg[0]?.total || 0;
    const inProcessingPaise = pendingSettlementAgg[0]?.total || 0;
    const availableBalancePaise = Math.max(0, netEarningsPaise - settledPaise - inProcessingPaise);

    const vendorEntries = allEntries.filter((e) => e.account === 'VENDOR_PAYABLE');
    const p = Math.max(1, Number(page) || 1);
    const l = Math.min(50, Math.max(1, Number(limit) || 20));
    const entries = vendorEntries.slice((p - 1) * l, p * l);

    return {
      summary: {
        grossSalesPaise,
        commissionPaise,
        commissionPercent: vendor.commission?.percent ?? 15,
        refundsPaise,
        netEarningsPaise,
        settledPaise,
        inProcessingPaise,
        availableBalancePaise,
      },
      entries,
      total: vendorEntries.length,
      page: p,
      limit: l,
      totalPages: Math.max(1, Math.ceil(vendorEntries.length / l)),
    };
  }

  async getSellerPayouts(vendor, { page = 1, limit = 20 } = {}) {
    return ledgerService.getVendorSettlements(vendor._id, {
      page: Number(page) || 1,
      limit: Number(limit) || 20,
    });
  }

  async requestSellerPayout(vendor, payload, actor) {
    const settlement = await ledgerService.requestSellerPayout(vendor, payload, actor);
    await auditService.log({
      actor,
      action: 'SELLER_PAYOUT_REQUESTED',
      entity: { type: 'Settlement', id: settlement._id },
      after: settlement.toObject(),
    });
    return settlement;
  }

  // ── Seller Dashboard: Reviews & Replies ───────────────────────────

  async listSellerReviews(vendor, { rating, replied, page = 1, limit = 20 } = {}) {
    const storeFilters = [{ vendorId: vendor._id }];
    if (vendor.legacyRestaurantId) storeFilters.push({ restaurant: vendor.legacyRestaurantId });
    else storeFilters.push({ restaurant: vendor._id });

    const filter = { $or: storeFilters, isVisible: true };
    if (rating) filter.rating = Number(rating);
    if (replied === 'true') filter['sellerReply.text'] = { $exists: true, $ne: '' };
    if (replied === 'false') {
      filter.$and = [
        ...(filter.$and || []),
        { $or: [{ 'sellerReply.text': { $exists: false } }, { 'sellerReply.text': '' }] },
      ];
    }

    const p = Math.max(1, Number(page) || 1);
    const l = Math.min(50, Math.max(1, Number(limit) || 20));
    const skip = (p - 1) * l;

    const [reviews, total] = await Promise.all([
      Review.find(filter)
        .populate('user', 'name avatar')
        .populate('order', 'orderNumber items')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(l)
        .lean(),
      Review.countDocuments(filter),
    ]);

    const enrichedReviews = reviews.map((rev) => ({
      ...rev,
      productName: rev.order?.items?.[0]?.name || null,
    }));

    return {
      reviews: enrichedReviews,
      ratingAverage: vendor.ratingAverage || 0,
      ratingCount: vendor.ratingCount || 0,
      total,
      page: p,
      limit: l,
      totalPages: Math.max(1, Math.ceil(total / l)),
    };
  }

  async listSellerQuestions(vendor, { page = 1, limit = 30 } = {}) {
    const ProductQuestion = require('../catalog/productQuestion.model');
    const p = Math.max(1, Number(page) || 1);
    const l = Math.min(50, Math.max(1, Number(limit) || 30));
    const [questions, total] = await Promise.all([
      ProductQuestion.find({ vendorId: vendor._id, isVisible: true })
        .populate('userId', 'name avatar')
        .populate({ path: 'listingId', populate: { path: 'itemId', select: 'name media' } })
        .sort({ createdAt: -1 })
        .skip((p - 1) * l)
        .limit(l)
        .lean(),
      ProductQuestion.countDocuments({ vendorId: vendor._id, isVisible: true }),
    ]);
    return { questions, total, page: p, limit: l, totalPages: Math.max(1, Math.ceil(total / l)) };
  }

  async answerSellerQuestion(vendor, questionId, text, actor) {
    const ProductQuestion = require('../catalog/productQuestion.model');
    const q = await ProductQuestion.findOne({ _id: questionId, vendorId: vendor._id });
    if (!q) throw new NotFoundError('Question not found', ERROR_CODES.NOT_FOUND);
    const answerText = String(text || '').trim();
    if (answerText.length < 2) throw new ValidationError('Answer cannot be empty');
    q.answer = {
      text: answerText,
      answeredBy: actor.id,
      answeredAt: new Date(),
    };
    await q.save();
    return q;
  }

  async replyToReview(vendor, reviewId, text, actor) {
    const storeFilters = [{ vendorId: vendor._id }];
    if (vendor.legacyRestaurantId) storeFilters.push({ restaurant: vendor.legacyRestaurantId });
    else storeFilters.push({ restaurant: vendor._id });

    const review = await Review.findOne({ _id: reviewId, $or: storeFilters });
    if (!review) throw new NotFoundError('Review not found for your store', ERROR_CODES.NOT_FOUND);

    review.sellerReply = {
      text: text.trim(),
      repliedAt: new Date(),
      repliedBy: actor.id,
    };
    await review.save();
    return review;
  }

  // ── Seller Dashboard: Settings ────────────────────────────────────

  async updateSellerSettings(vendor, updates, actor) {
    const doc = await Vendor.findById(vendor._id);
    if (!doc) throw new NotFoundError('Store not found', ERROR_CODES.NOT_FOUND);

    if (updates.name !== undefined) doc.name = updates.name;
    if (updates.description !== undefined) doc.description = updates.description;
    if (updates.isOpen !== undefined) doc.isOpen = Boolean(updates.isOpen);

    if (updates.contact) {
      doc.contact = {
        phone: updates.contact.phone !== undefined ? updates.contact.phone : doc.contact?.phone,
        email: updates.contact.email !== undefined ? updates.contact.email : doc.contact?.email,
      };
    }

    if (updates.images) {
      doc.images = {
        logo: updates.images.logo !== undefined ? updates.images.logo : doc.images?.logo,
        banner: updates.images.banner !== undefined ? updates.images.banner : doc.images?.banner,
      };
    }

    if (updates.address) {
      doc.address = {
        line1: updates.address.line1 ?? doc.address?.line1,
        line2: updates.address.line2 ?? doc.address?.line2,
        city: updates.address.city ?? doc.address?.city,
        state: updates.address.state ?? doc.address?.state,
        pincode: updates.address.pincode ?? doc.address?.pincode,
      };
    }

    if (updates.policies) {
      doc.policies = {
        shippingPolicy: updates.policies.shippingPolicy ?? doc.policies?.shippingPolicy,
        acceptsReturns: updates.policies.acceptsReturns ?? doc.policies?.acceptsReturns,
        returnWindowDays: updates.policies.returnWindowDays ?? doc.policies?.returnWindowDays,
        returnPolicy: updates.policies.returnPolicy ?? doc.policies?.returnPolicy,
      };
    }

    if (updates.kyc) {
      const kyc = updates.kyc;
      doc.kyc = {
        ...(doc.kyc?.toObject?.() || doc.kyc || {}),
        panNumber: kyc.panNumber !== undefined ? kyc.panNumber.toUpperCase() : doc.kyc?.panNumber,
        gstNumber: kyc.gstNumber !== undefined ? kyc.gstNumber.toUpperCase() : doc.kyc?.gstNumber,
        fssaiNumber: kyc.fssaiNumber !== undefined ? kyc.fssaiNumber : doc.kyc?.fssaiNumber,
        bankAccountName: kyc.bankAccountName !== undefined ? kyc.bankAccountName : doc.kyc?.bankAccountName,
        bankIfsc: kyc.bankIfsc !== undefined ? kyc.bankIfsc.toUpperCase() : doc.kyc?.bankIfsc,
        upiId: kyc.upiId !== undefined ? kyc.upiId : doc.kyc?.upiId,
      };
      if (kyc.bankAccountNumber && !kyc.bankAccountNumber.startsWith('****')) {
        doc.kyc.bankAccountNumber = kyc.bankAccountNumber;
        doc.kyc.bankAccountLast4 = maskAccountNumber(kyc.bankAccountNumber).replace('****', '');
      }
    }

    await doc.save();

    await auditService.log({
      actor,
      action: 'SELLER_SETTINGS_UPDATED',
      entity: { type: 'Vendor', id: doc._id },
    });

    return doc;
  }
}

module.exports = new VendorService();
