'use strict';

const { v4: uuidv4 } = require('uuid');
const CheckoutSession = require('./checkoutSession.model');
const Order = require('../orders/order.model');
const VendorListing = require('../catalog/vendorListing.model');
const FeeConfig = require('../admin/feeConfig.model');
const { vendorService } = require('../vendors');
const { settingsService } = require('../settings');
const { inventoryService } = require('../inventory');
const couponService = require('../coupons/coupon.service');
const { transition } = require('../orders/order.stateMachine');
const razorpayClient = require('../../integrations/razorpay.client');
const { BusinessError, ForbiddenError } = require('../../common/errors');
const ERROR_CODES = require('../../common/constants/errorCodes');
const { ORDER_STATUS, PAYMENT_STATUS } = require('../../common/constants/orderStatuses');
const logger = require('../../config/logger');

function allocateProportional(totalPaise, weights, eligibleIndices = null) {
  const result = new Array(weights.length).fill(0);
  if (!totalPaise || weights.length === 0) return result;

  const indices = eligibleIndices && eligibleIndices.length > 0
    ? eligibleIndices
    : weights.map((_, i) => i);

  const weightSum = indices.reduce((sum, idx) => sum + Math.max(0, weights[idx] || 0), 0);
  if (weightSum <= 0) {
    result[indices[0]] = totalPaise;
    return result;
  }

  let allocated = 0;
  indices.forEach((idx, pos) => {
    if (pos === indices.length - 1) {
      result[idx] = totalPaise - allocated;
    } else {
      const share = Math.round((totalPaise * Math.max(0, weights[idx] || 0)) / weightSum);
      result[idx] = share;
      allocated += share;
    }
  });
  return result;
}

class CheckoutService {
  /**
   * Create a checkout session, reserve stock, and prepare pre-payment orders
   */
  async createSession({
    userId,
    items, // [{ listingId, quantity, variantName, color, variants, addons }]
    address,
    couponCode = null,
    paymentMethod = 'ONLINE',
    deliveryInstructions = '',
    idempotencyKey = null,
    actor = null,
  }) {
    if (!items || items.length === 0) {
      throw new BusinessError('Cart is empty', ERROR_CODES.CART_EMPTY);
    }

    const key =
      idempotencyKey && String(idempotencyKey).trim() !== 'null' && String(idempotencyKey).trim() !== 'undefined'
        ? String(idempotencyKey).trim()
        : `chk_${uuidv4()}`;

    if (idempotencyKey && String(idempotencyKey).trim() !== 'null' && String(idempotencyKey).trim() !== 'undefined') {
      const existing = await CheckoutSession.findOne({ idempotencyKey: key, userId }).populate('orders');
      if (existing) {
        return {
          session: existing,
          orders: existing.orders || [],
          razorpayOrderId: existing.razorpayOrderId,
          amountPaise: existing.pricing?.totalPaise,
          keyId: require('../../config/env').razorpay.keyId,
        };
      }
    }

    // 1. Fetch listings and validate availability (deduplicate listing IDs for multi-variant carts)
    const uniqueListingIds = [...new Set(items.map((i) => String(i.listingId)))];
    const listings = await VendorListing.find({ _id: { $in: uniqueListingIds } })
      .populate('itemId')
      .populate('vendorId');

    if (listings.length !== uniqueListingIds.length) {
      throw new BusinessError('Some items in the cart were not found', ERROR_CODES.NOT_FOUND);
    }

    const listingMap = new Map(listings.map((l) => [String(l._id), l]));

    // 2. Load FeeConfig early so per-item tax respects global settings
    let deliveryFeePaise = 3000;
    let packagingFeePaise = 0;
    let defaultTaxPercent = 5;
    let taxEnabled = true;

    try {
      const feeConfig = await FeeConfig.findOne({ key: 'GLOBAL_FEES' }).lean();
      if (feeConfig) {
        if (feeConfig.deliveryFeeEnabled !== false && typeof feeConfig.baseDeliveryFee === 'number') {
          deliveryFeePaise = feeConfig.baseDeliveryFee;
        } else if (feeConfig.deliveryFeeEnabled === false) {
          deliveryFeePaise = 0;
        }
        if (feeConfig.packagingFeeEnabled && typeof feeConfig.packagingFee === 'number') {
          packagingFeePaise = feeConfig.packagingFee;
        } else if (feeConfig.packagingFeeEnabled === false) {
          packagingFeePaise = 0;
        }
        if (feeConfig.taxEnabled === false) {
          taxEnabled = false;
          defaultTaxPercent = 0;
        } else if (typeof feeConfig.taxPercent === 'number') {
          defaultTaxPercent = feeConfig.taxPercent;
        }
      }
    } catch {
      // Non-blocking fallback
    }

    // 3. Check vertical availability and group by vendor
    const vendorGroups = {};
    let sessionItemsTotalPaise = 0;
    let sessionTaxPaise = 0;

    for (const item of items) {
      const listing = listingMap.get(String(item.listingId));
      if (!listing || !listing.isAvailable || !listing.vendorId) {
        throw new BusinessError(
          `Item '${listing?.itemId?.name || item.listingId}' is not available`,
          ERROR_CODES.ITEM_UNAVAILABLE
        );
      }

      const vCheck = await settingsService.isVerticalAvailable(listing.vertical, {
        vendorId: listing.vendorId._id,
      });
      if (!vCheck.available) {
        throw new BusinessError(
          vCheck.message?.body || `${listing.vertical} is unavailable`,
          ERROR_CODES.VERTICAL_UNAVAILABLE
        );
      }

      const qty = Math.max(1, Number(item.quantity || 1));
      const requestedVariantName = item.variantName || item.variants?.[0]?.name || null;
      const matchedVariant = requestedVariantName && Array.isArray(listing.variants)
        ? listing.variants.find((v) => String(v.name).toLowerCase() === String(requestedVariantName).toLowerCase())
        : null;

      const unitPricePaise = matchedVariant?.pricePaise > 0 ? matchedVariant.pricePaise : listing.pricePaise;
      const lineTotalPaise = unitPricePaise * qty;
      const itemGstPercent = taxEnabled
        ? (typeof listing.itemId?.tax?.gstPercent === 'number' ? listing.itemId.tax.gstPercent : defaultTaxPercent)
        : 0;
      const itemTaxPaise = Math.round(lineTotalPaise * (itemGstPercent / 100));

      const vendorId = String(listing.vendorId._id);
      if (!vendorGroups[vendorId]) {
        vendorGroups[vendorId] = {
          vendor: listing.vendorId,
          vertical: listing.vertical,
          items: [],
          subtotalPaise: 0,
          taxPaise: 0,
        };
      }

      sessionItemsTotalPaise += lineTotalPaise;
      sessionTaxPaise += itemTaxPaise;
      vendorGroups[vendorId].subtotalPaise += lineTotalPaise;
      vendorGroups[vendorId].taxPaise += itemTaxPaise;

      const variantsSnapshot = matchedVariant
        ? [{ name: matchedVariant.name, pricePaise: matchedVariant.pricePaise }]
        : (item.variants || []);
      const modifiersSnapshot = item.color ? [{ name: `Color: ${item.color}`, price: 0 }] : [];

      vendorGroups[vendorId].items.push({
        listingId: listing._id,
        itemId: listing.itemId._id,
        name: listing.itemId.name,
        unit: listing.itemId.attributes?.unit || 'piece',
        pricePaise: unitPricePaise,
        quantity: qty,
        totalPaise: lineTotalPaise,
        taxPaise: itemTaxPaise,
        variants: variantsSnapshot,
        addons: item.addons || [],
        selectedModifiers: modifiersSnapshot,
      });
    }

    // 4. Validate real coupon (if provided) and allocate discount across eligible vendors
    const groupList = Object.values(vendorGroups);
    let discountPaise = 0;
    let validatedCoupon = null;
    let eligibleDiscountIndices = null;

    if (couponCode && String(couponCode).trim()) {
      const scopedVendorIds = Object.keys(vendorGroups);
      // Validate against first matching vendor if store-scoped, else cart total
      const { coupon, discountAmount } = await couponService.validateCoupon(
        String(couponCode).trim(),
        String(userId),
        sessionItemsTotalPaise,
        scopedVendorIds.length === 1 ? scopedVendorIds[0] : null
      );

      const couponStoreId = coupon.vendorId || coupon.restaurantId;
      if (couponStoreId) {
        const matchIdx = groupList.findIndex((g) => String(g.vendor._id) === String(couponStoreId));
        if (matchIdx === -1) {
          throw new BusinessError('Coupon is not valid for any seller in your cart', ERROR_CODES.COUPON_INVALID);
        }
        const storeResult = await couponService.validateCoupon(
          String(couponCode).trim(),
          String(userId),
          groupList[matchIdx].subtotalPaise,
          String(couponStoreId)
        );
        discountPaise = storeResult.discountAmount;
        validatedCoupon = storeResult.coupon;
        eligibleDiscountIndices = [matchIdx];
      } else {
        discountPaise = discountAmount;
        validatedCoupon = coupon;
      }
    }

    // 5. Atomically reserve inventory stock
    const reservationItems = items.map((i) => ({
      listingId: i.listingId,
      quantity: Math.max(1, Number(i.quantity || 1)),
      ...(i.variantName || i.variants?.[0]?.name
        ? { variantName: i.variantName || i.variants?.[0]?.name }
        : {}),
    }));
    await inventoryService.reserveStock(reservationItems, null, actor);

    const totalPaise = Math.max(
      0,
      sessionItemsTotalPaise + deliveryFeePaise + packagingFeePaise + sessionTaxPaise - discountPaise
    );

    const groupWeights = groupList.map((g) => g.subtotalPaise);
    const allocatedDelivery = allocateProportional(deliveryFeePaise, groupWeights);
    const allocatedPackaging = allocateProportional(packagingFeePaise, groupWeights);
    const allocatedDiscounts = allocateProportional(discountPaise, groupWeights, eligibleDiscountIndices);

    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes TTL

    const session = new CheckoutSession({
      userId,
      addressSnapshot: address,
      pricing: {
        itemsPaise: sessionItemsTotalPaise,
        packagingPaise: packagingFeePaise,
        deliveryPaise: deliveryFeePaise,
        taxPaise: sessionTaxPaise,
        discountPaise,
        totalPaise,
      },
      couponCode: validatedCoupon ? validatedCoupon.code : couponCode || undefined,
      paymentMethod,
      expiresAt,
      idempotencyKey: key,
      status: 'PAYMENT_PENDING',
    });

    const createdOrders = [];
    const timestampStr = Date.now().toString().slice(-6);

    try {
      await session.save();

      for (let i = 0; i < groupList.length; i++) {
        const group = groupList[i];
        const subDeliveryPaise = allocatedDelivery[i];
        const subPackagingPaise = allocatedPackaging[i];
        const subDiscountPaise = allocatedDiscounts[i];
        const subTotalPaise = Math.max(
          0,
          group.subtotalPaise + subDeliveryPaise + subPackagingPaise + group.taxPaise - subDiscountPaise
        );

        const pct = group.vendor?.commission?.percent ?? 15;
        const flatPaise = group.vendor?.commission?.flatPaise ?? 0;
        const commissionPaise = Math.round(group.subtotalPaise * (pct / 100)) + flatPaise;
        const vendorPayablePaise = Math.max(0, group.subtotalPaise - subDiscountPaise - commissionPaise);

        const orderNumber = `FTF-${group.vertical.toUpperCase().slice(0, 3)}-${timestampStr}-${Math.floor(100 + Math.random() * 900)}`;

        const order = new Order({
          orderNumber,
          checkoutId: session._id,
          customerId: userId,
          user: userId,
          vendorId: group.vendor._id,
          vertical: group.vertical,
          items: group.items,
          deliveryAddress: address,
          specialInstructions: deliveryInstructions || undefined,
          pricing: {
            itemsPaise: group.subtotalPaise,
            packagingPaise: subPackagingPaise,
            deliveryPaise: subDeliveryPaise,
            taxPaise: group.taxPaise,
            discountPaise: subDiscountPaise,
            totalPaise: subTotalPaise,
            commissionPaise,
            vendorPayablePaise,
          },
          orderStatus: paymentMethod === 'COD' ? ORDER_STATUS.PLACED : ORDER_STATUS.PAYMENT_PENDING,
          status: paymentMethod === 'COD' ? ORDER_STATUS.PLACED : ORDER_STATUS.PAYMENT_PENDING,
          payment: {
            method: paymentMethod,
            status: paymentMethod === 'COD' ? PAYMENT_STATUS.COD_PENDING : PAYMENT_STATUS.PENDING,
          },
          timeline: [
            {
              status: paymentMethod === 'COD' ? ORDER_STATUS.PLACED : ORDER_STATUS.PAYMENT_PENDING,
              at: new Date(),
              actor: { id: userId, role: 'customer' },
            },
          ],
        });

        await order.save();
        createdOrders.push(order);
      }

      session.orders = createdOrders.map((o) => o._id);

      // 6. Handle payment provider setup
      if (paymentMethod === 'ONLINE') {
        const razorpayOrder = await razorpayClient.createOrder({
          amount: totalPaise,
          receipt: session._id.toString(),
          notes: {
            sessionId: session._id.toString(),
            userId: String(userId),
          },
        });
        session.razorpayOrderId = razorpayOrder.id;
        await session.save();
        await Order.updateMany(
          { _id: { $in: session.orders } },
          { $set: { 'payment.razorpayOrderId': razorpayOrder.id } }
        );
      } else if (paymentMethod === 'COD') {
        await inventoryService.commitReservation(reservationItems, null, actor);
        session.status = 'PAID';
        await session.save();
        if (validatedCoupon?._id) {
          await couponService.redeemCoupon(validatedCoupon._id, userId).catch(() => {});
        }

        // Notify sellers of incoming COD orders
        try {
          const Notification = require('../notifications/notification.model');
          for (const order of createdOrders) {
            const group = vendorGroups[String(order.vendorId)];
            const ownerId = group?.vendor?.ownerId;
            if (ownerId) {
              await Notification.create({
                user: ownerId,
                title: `New Order ${order.orderNumber}`,
                body: `You received a new COD order with ${order.items?.length || 1} item(s).`,
                type: 'new_order',
                data: { orderId: String(order._id), vendorId: String(order.vendorId) },
              });
            }
          }
        } catch {
          // non-blocking
        }
      }

      if (paymentMethod === 'ONLINE' && validatedCoupon?._id) {
        await couponService.redeemCoupon(validatedCoupon._id, userId).catch(() => {});
      }

      return {
        session,
        orders: createdOrders,
        razorpayOrderId: session.razorpayOrderId,
        amountPaise: totalPaise,
        keyId: require('../../config/env').razorpay.keyId,
      };
    } catch (err) {
      logger.error('[Checkout] Session creation failed, rolling back stock & orders', { err: err.message });
      await inventoryService.releaseReservation(reservationItems, null, actor, 'CHECKOUT_ROLLBACK').catch(() => {});
      if (createdOrders.length > 0) {
        await Order.deleteMany({ _id: { $in: createdOrders.map((o) => o._id) } }).catch(() => {});
      }
      if (session._id) {
        await CheckoutSession.findByIdAndUpdate(session._id, { status: 'FAILED' }).catch(() => {});
      }
      throw err;
    }
  }

  async getSession(sessionId, requestingUser = null) {
    const session = await CheckoutSession.findById(sessionId).populate('orders');
    if (session && requestingUser) {
      const role = String(requestingUser.role || '').toLowerCase();
      const isAdmin = ['admin', 'super_admin', 'ops_admin'].includes(role);
      if (!isAdmin && String(session.userId) !== String(requestingUser.id)) {
        throw new ForbiddenError('Access denied: checkout session belongs to another user');
      }
    }
    return session;
  }
}

module.exports = new CheckoutService();
