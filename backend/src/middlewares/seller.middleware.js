'use strict';

const mongoose = require('mongoose');
const Vendor = require('../modules/vendors/vendor.model');
const Restaurant = require('../modules/restaurants/restaurant.model');
const { ForbiddenError, NotFoundError } = require('../common/errors');
const ERROR_CODES = require('../common/constants/errorCodes');

const ADMIN_ROLES = ['admin', 'super_admin', 'ops_admin', 'catalog_admin', 'support_admin', 'finance_admin'];
const SELLER_ROLES = ['merchant_owner', 'merchant_staff', 'restaurant_owner'];

/**
 * Resolves and verifies that the logged-in user owns (or staffs) an approved, active Vendor store.
 * Bridges legacy approved Restaurant accounts if no Vendor record exists yet.
 */
async function requireApprovedSeller(req, _res, next) {
  if (!req.user?.id) {
    throw new ForbiddenError('Authentication required', ERROR_CODES.FORBIDDEN);
  }

  const userRole = String(req.user.role || '').toLowerCase();
  const isAdmin = ADMIN_ROLES.includes(userRole);
  const requestedVendorId = req.headers['x-vendor-id'] || req.query.vendorId;

  if (isAdmin && requestedVendorId && mongoose.isValidObjectId(requestedVendorId)) {
    const adminVendor = await Vendor.findById(requestedVendorId);
    if (!adminVendor) throw new NotFoundError('Vendor store not found', ERROR_CODES.NOT_FOUND);
    req.vendor = adminVendor;
    req.ownedVendors = [adminVendor];
    return next();
  }

  if (!SELLER_ROLES.includes(userRole) && !isAdmin) {
    throw new ForbiddenError('Approved seller account required', ERROR_CODES.FORBIDDEN);
  }

  let vendors = await Vendor.find({
    $or: [{ ownerId: req.user.id }, { 'staff.userId': req.user.id }],
  }).sort({ createdAt: -1 });

  // Seamless bridge for legacy Restaurant-only owners
  if (!vendors.length) {
    const legacyRestaurants = await Restaurant.find({ owner: req.user.id }).sort({ createdAt: -1 });
    if (legacyRestaurants.length > 0) {
      const createdVendors = [];
      for (const rest of legacyRestaurants) {
        const slugBase = (rest.name || 'store')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '');
        const existingByLegacy = await Vendor.findOne({ legacyRestaurantId: rest._id });
        if (existingByLegacy) {
          createdVendors.push(existingByLegacy);
          continue;
        }
        const bridged = await Vendor.create({
          name: rest.name,
          slug: `${slugBase}-${String(rest._id).slice(-6)}`,
          type: 'retail_store',
          vertical: 'commerce',
          ownerId: rest.owner,
          legacyRestaurantId: rest._id,
          description: rest.description || '',
          contact: { phone: rest.phone || '', email: rest.email || '' },
          location: rest.location || { type: 'Point', coordinates: [77.209, 28.6139] },
          address: {
            line1: rest.address?.line1 || 'Main Market',
            line2: rest.address?.line2 || '',
            city: rest.address?.city || 'New Delhi',
            state: rest.address?.state || 'Delhi',
            pincode: rest.address?.pincode || '110001',
          },
          images: { logo: rest.coverImage || rest.images?.[0] || '' },
          isOpen: rest.isOpen !== false,
          isActive: rest.isActive !== false,
          approval: { status: rest.isApproved === false ? 'pending' : 'approved' },
        });
        createdVendors.push(bridged);
      }
      vendors = createdVendors;
    }
  }

  if (!vendors.length) {
    throw new ForbiddenError('No seller store found for your account. Complete seller onboarding first.', ERROR_CODES.FORBIDDEN);
  }

  let selected = null;
  if (requestedVendorId) {
    selected = vendors.find((v) => String(v._id) === String(requestedVendorId));
    if (!selected) {
      throw new ForbiddenError('You do not own or manage this store', ERROR_CODES.FORBIDDEN);
    }
  } else {
    selected = vendors.find((v) => v.approval?.status === 'approved' && v.isActive) || vendors[0];
  }

  const approvalStatus = selected.approval?.status || 'pending';
  if (approvalStatus === 'suspended' || !selected.isActive) {
    throw new ForbiddenError('Your seller store is currently suspended or inactive.', ERROR_CODES.FORBIDDEN);
  }
  if (approvalStatus === 'rejected') {
    throw new ForbiddenError('Your seller application was rejected. Please re-apply with updated details.', ERROR_CODES.FORBIDDEN);
  }
  if (approvalStatus !== 'approved') {
    throw new ForbiddenError('Your seller application is still pending approval.', ERROR_CODES.FORBIDDEN);
  }

  req.vendor = selected;
  req.ownedVendors = vendors.filter((v) => v.approval?.status === 'approved' && v.isActive);
  return next();
}

/**
 * Verifies ownership on legacy /restaurants/:id, /restaurants/:restaurantId/menu, and /orders/restaurant/:restaurantId routes.
 */
function verifyStoreParamOwnership(paramName = 'restaurantId') {
  return async (req, _res, next) => {
    if (!req.user?.id) {
      throw new ForbiddenError('Authentication required', ERROR_CODES.FORBIDDEN);
    }
    const userRole = String(req.user.role || '').toLowerCase();
    if (ADMIN_ROLES.includes(userRole)) {
      return next();
    }

    const storeId = req.params[paramName] || req.params.id;
    if (!storeId || !mongoose.isValidObjectId(storeId)) {
      throw new NotFoundError('Store not found', ERROR_CODES.NOT_FOUND);
    }

    const [vendorMatch, restaurantMatch] = await Promise.all([
      Vendor.findOne({
        $or: [{ _id: storeId }, { legacyRestaurantId: storeId }],
        $and: [{ $or: [{ ownerId: req.user.id }, { 'staff.userId': req.user.id }] }],
      }).select('_id approval isActive'),
      Restaurant.findOne({ _id: storeId, owner: req.user.id }).select('_id'),
    ]);

    if (!vendorMatch && !restaurantMatch) {
      throw new ForbiddenError('Access denied: you do not own this store', ERROR_CODES.FORBIDDEN);
    }

    return next();
  };
}

module.exports = {
  requireApprovedSeller,
  verifyStoreParamOwnership,
  ADMIN_ROLES,
  SELLER_ROLES,
};
