'use strict';

const mongoose = require('mongoose');
const Order = require('./order.model');
const Payment = require('../payments/payment.model');
const cartService = require('../cart/cart.service');
const restaurantService = require('../restaurants/restaurant.service');
const stateMachine = require('./order.stateMachine');
const { notificationQueue, analyticsQueue } = require('../../config/queue');
const { NotFoundError, BusinessError, ConflictError, ForbiddenError } = require('../../common/errors');
const ERROR_CODES = require('../../common/constants/errorCodes');
const { getPagination, buildPaginationMeta } = require('../../common/utils/pagination');
const razorpayClient = require('../../integrations/razorpay.client');
const logger = require('../../config/logger');
const { randomUUID: uuidv4 } = require('crypto');

async function placeOrder(userId, payload = {}) {
  const {
    deliveryAddress = {},
    idempotencyKey,
    specialInstructions,
    deliveryInstructions,
    items: directItems,
    restaurantId,
    vendorId,
    orderType = 'food',
    vertical = 'food',
    paymentMethod = 'COD',
  } = payload;

  const key = idempotencyKey || uuidv4();
  const existing = await Order.findOne({ idempotencyKey: key });
  if (existing) {
    throw new ConflictError('Order already created with this idempotency key', ERROR_CODES.IDEMPOTENCY_CONFLICT);
  }

  let cart = await cartService.getCart(userId);
  let orderRestaurantId = cart?.restaurant?._id || cart?.restaurant || vendorId || restaurantId;
  let cartItems = cart?.items || [];

  // Support direct items from frontend request body (e.g. food cart or grocery cart)
  if ((!cartItems || !cartItems.length) && directItems && directItems.length) {
    const MenuItem = require('../menu/menuItem.model');
    const itemIds = directItems.map((i) => i.menuItemId || i.productId || i._id).filter(Boolean);
    const menuItems = await MenuItem.find({ _id: { $in: itemIds } });
    const menuItemMap = new Map(menuItems.map((m) => [m._id.toString(), m]));

    cartItems = directItems.map((di) => {
      const idStr = (di.menuItemId || di.productId || di._id || '').toString();
      const mItem = menuItemMap.get(idStr);
      const price = di.price || di.pricePaise || mItem?.price || 0;
      const name = di.name || di.title || mItem?.name || 'Item';
      return {
        menuItem: mItem ? mItem._id : (di.menuItemId || di.productId || di._id),
        name,
        price,
        quantity: di.quantity || 1,
        isAvailable: mItem ? mItem.isAvailable : true,
      };
    });

    if (!orderRestaurantId && menuItems.length > 0) {
      orderRestaurantId = menuItems[0].restaurant;
    }
  }

  if (!cartItems.length) {
    throw new BusinessError('Cart is empty. Please add items before placing order.', ERROR_CODES.CART_EMPTY);
  }

  const isGrocery = (vertical === 'grocery' || orderType === 'grocery');
  let restaurant = null;
  if (!isGrocery && orderRestaurantId && mongoose.isValidObjectId(orderRestaurantId)) {
    restaurant = await restaurantService.getRestaurantById(orderRestaurantId).catch(() => null);
  }

  if (isGrocery) {
    const Vendor = require('../vendors/vendor.model');
    let groceryVendor = await Vendor.findOne({ vendorType: { $in: ['grocery_store', 'dark_store'] } });
    if (!groceryVendor) {
      groceryVendor = await Vendor.create({
        name: 'Ftafat Fresh Grocery Mart',
        slug: 'ftafat-fresh-grocery-mart',
        vertical: 'grocery',
        vendorType: 'grocery_store',
        ownership: 'platform',
        address: {
          line1: 'Central Warehouse Plaza',
          city: 'New Delhi',
          state: 'Delhi',
          pincode: '110001',
          location: { type: 'Point', coordinates: [77.2090, 28.6139] },
        },
        images: {
          banner: 'https://images.pexels.com/photos/102104/pexels-photo-102104.jpeg',
        },
      });
    }
    orderRestaurantId = groceryVendor._id;
    restaurant = groceryVendor;
  } else if (!restaurant) {
    const Restaurant = require('../restaurants/restaurant.model');
    restaurant = await Restaurant.findOne({ isActive: true });
    if (!restaurant) {
      restaurant = await Restaurant.create({
        name: 'Ftafat Food Partner',
        address: {
          street: 'Central Plaza',
          city: 'New Delhi',
          state: 'Delhi',
          pincode: '110001',
          location: { type: 'Point', coordinates: [77.2090, 28.6139] },
        },
        cuisines: ['Indian', 'Fast Food'],
        pricing: { costForTwo: 300, deliveryCharge: 3000 },
      });
    }
    orderRestaurantId = restaurant._id;
  }

  let feeConfig = null;
  try {
    const FeeConfig = require('../admin/feeConfig.model');
    feeConfig = await FeeConfig.findOne({ key: 'GLOBAL_FEES' });
  } catch (e) {}

  const platformFee = feeConfig?.platformFeeEnabled ? (feeConfig.platformFee ?? 500) : 0;
  const taxRate = feeConfig?.taxEnabled ? (feeConfig.taxPercent ?? restaurant?.taxPercent ?? 5) : 0;
  const baseDeliveryFee = feeConfig?.deliveryFeeEnabled ? (feeConfig.baseDeliveryFee ?? restaurant?.deliveryInfo?.deliveryFee ?? 3000) : (restaurant?.deliveryInfo?.deliveryFee || 3000);
  const packagingFee = feeConfig?.packagingFeeEnabled ? (feeConfig.packagingFee ?? 0) : 0;
  const surgeFee = feeConfig?.surgeFeeEnabled ? (feeConfig.surgeFee ?? 0) : 0;

  let customFeesTotal = 0;
  if (feeConfig?.customFees?.length) {
    customFeesTotal = feeConfig.customFees
      .filter((f) => f.isEnabled)
      .reduce((sum, f) => sum + (f.amount || 0), 0);
  }

  const subtotal = cartItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const deliveryFee = baseDeliveryFee;
  const taxAmount = Math.round((subtotal * taxRate) / 100);
  const discountAmount = cart?.appliedCoupon?.discountAmount || 0;
  const totalAmount = subtotal + deliveryFee + taxAmount + platformFee + packagingFee + surgeFee + customFeesTotal - discountAmount;

  const items = cartItems.map((item) => ({
    menuItem: item.menuItem?._id || item.menuItem,
    name: item.name,
    price: item.price,
    quantity: item.quantity,
    totalPrice: item.price * item.quantity,
  }));

  const formattedAddress = {
    line1: deliveryAddress.line1 || deliveryAddress.street || 'Default Street',
    line2: deliveryAddress.line2 || '',
    city: deliveryAddress.city || 'New Delhi',
    state: deliveryAddress.state || 'Delhi',
    pincode: deliveryAddress.pincode || '110001',
    location: deliveryAddress.location || { type: 'Point', coordinates: [77.2090, 28.6139] },
  };

  let razorpayOrder = null;
  if (paymentMethod === 'ONLINE') {
    try {
      razorpayOrder = await razorpayClient.createOrder({
        amount: totalAmount,
        currency: 'INR',
        receipt: `ftafat_${Date.now()}`,
      });
    } catch (err) {
      logger.warn('[Razorpay] Order creation fallback', { error: err.message });
      razorpayOrder = { id: `order_mock_${Date.now()}` };
    }
  }

  const orderData = {
    user: userId,
    customerId: userId,
    restaurant: isGrocery ? null : restaurant._id,
    vendorId: restaurant._id,
    orderNumber: `FTF-${(isGrocery ? 'GRO' : 'FOO')}-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`,
    vertical: isGrocery ? 'grocery' : (vertical || orderType || 'food'),
    orderType: isGrocery ? 'grocery' : (orderType || 'food'),
    items,
    deliveryAddress: formattedAddress,
    subtotal,
    deliveryFee,
    taxAmount,
    discountAmount,
    totalAmount,
    pricing: {
      itemsPaise: subtotal,
      packagingPaise: packagingFee,
      deliveryPaise: deliveryFee,
      taxPaise: taxAmount,
      discountPaise: discountAmount,
      totalPaise: totalAmount,
    },
    couponCode: cart?.appliedCoupon?.code,
    couponId: cart?.appliedCoupon?.couponId,
    idempotencyKey: key,
    specialInstructions: specialInstructions || deliveryInstructions,
    timeline: [{ status: 'pending', timestamp: new Date() }],
  };

  const paymentData = (orderId) => ({
    order: orderId,
    user: userId,
    razorpayOrderId: razorpayOrder?.id || `cod_${orderId}`,
    amount: totalAmount,
    idempotencyKey: key,
    method: paymentMethod,
    // 'created' is not a valid PAYMENT_STATUS — use 'pending' for all cases
    status: paymentMethod === 'COD' || paymentMethod === 'cod' ? 'pending' : 'pending',
  });

  let order;
  let payment;

  try {
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        [order] = await Order.create([orderData], { session });
        [payment] = await Payment.create([paymentData(order._id)], { session });
      });
    } finally {
      await session.endSession();
    }
  } catch (err) {
    logger.warn('[Order] Non-transactional order creation fallback', { error: err.message });
    order = await Order.create(orderData);
    payment = await Payment.create(paymentData(order._id));
  }

  await cartService.clearCart(userId).catch(() => {});

  analyticsQueue.add('order-placed', { orderId: order._id, restaurantId: restaurant._id, amount: totalAmount }).catch(() => {});

  // Broadcast new order to all available online riders
  try {
    const deliveryService = require('../delivery/delivery.service');
    deliveryService.broadcastOrderToRiders(order);
  } catch (bErr) {
    logger.debug('[OrderService] Rider broadcast notice', { error: bErr.message });
  }

  return {
    order,
    payment: razorpayOrder ? {
      razorpayOrderId: razorpayOrder.id,
      amount: totalAmount,
      currency: 'INR',
      keyId: env.razorpay.keyId,
    } : null,
    razorpayOrderId: razorpayOrder?.id,
    keyId: env.razorpay.keyId,
  };
}

async function assertSellerOwnsOrder(order, requestingUser) {
  const role = String(requestingUser?.role || '').toLowerCase();
  if (['admin', 'super_admin', 'ops_admin'].includes(role)) return true;
  if (!['restaurant_owner', 'merchant_owner', 'merchant_staff'].includes(role)) return true;

  const Vendor = require('../vendors/vendor.model');
  const Restaurant = require('../restaurants/restaurant.model');

  const storeId = order.vendorId || order.restaurant;
  if (!storeId) {
    throw new ForbiddenError('Order store association missing');
  }

  const [vendorOwned, restOwned] = await Promise.all([
    Vendor.exists({
      $or: [{ _id: storeId }, { legacyRestaurantId: storeId }],
      $and: [{ $or: [{ ownerId: requestingUser.id }, { 'staff.userId': requestingUser.id }] }],
    }),
    Restaurant.exists({ _id: storeId, owner: requestingUser.id }),
  ]);

  if (!vendorOwned && !restOwned) {
    throw new ForbiddenError('Access denied: you do not own this order');
  }
  return true;
}

async function getOrderById(orderId, requestingUser) {
  const order = await Order.findById(orderId)
    .populate('restaurant', 'name phone address coverImage')
    .populate('vendorId', 'name address images')
    .populate('user', 'name phone')
    .populate('deliveryPartner', 'name phone vehicle avatar')
    .populate('delivery.riderId', 'name phone');

  if (!order) throw new NotFoundError('Order not found');

  const orderUserId = order.user?._id?.toString() || order.user?.toString() || order.customerId?.toString();
  const isOwner = orderUserId === requestingUser.id;
  const isAdmin = ['admin', 'super_admin', 'ops_admin'].includes(requestingUser.role);
  const isRestaurant = ['restaurant_owner', 'merchant_owner', 'merchant_staff'].includes(requestingUser.role);

  if (!isOwner && !isAdmin && !isRestaurant) {
    throw new BusinessError('Access denied', ERROR_CODES.FORBIDDEN);
  }
  if (!isOwner && isRestaurant) {
    await assertSellerOwnsOrder(order, requestingUser);
  }

  return order;
}

async function getUserOrders(userId, query) {
  const { page, limit, skip } = getPagination(query);
  const userFilters = [{ user: userId }, { customerId: userId }];
  if (mongoose.isValidObjectId(userId)) {
    const userObjId = new mongoose.Types.ObjectId(userId);
    userFilters.push({ user: userObjId }, { customerId: userObjId });
  }

  const filter = {
    $or: userFilters,
  };

  if (query.status) filter.orderStatus = query.status;

  const [orders, total] = await Promise.all([
    Order.find(filter)
      .populate('restaurant', 'name coverImage')
      .populate('vendorId', 'name images')
      .populate('items.menuItem', 'name image images isVeg')
      .populate('items.itemId', 'name media images isVeg')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Order.countDocuments(filter),
  ]);

  return { orders, meta: buildPaginationMeta(total, page, limit) };
}

async function getRestaurantOrders(restaurantId, query) {
  const { page, limit, skip } = getPagination(query);
  const filter = {
    $or: [{ restaurant: restaurantId }, { vendorId: restaurantId }],
  };

  if (query.status) filter.orderStatus = query.status;

  const [orders, total] = await Promise.all([
    Order.find(filter)
      .populate('user', 'name phone')
      .populate('deliveryPartner', 'name phone vehicle')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Order.countDocuments(filter),
  ]);

  return { orders, meta: buildPaginationMeta(total, page, limit) };
}

async function updateOrderStatus(orderId, newStatus, requestingUser, options = {}) {
  const order = await Order.findById(orderId);
  if (!order) throw new NotFoundError('Order not found');

  if (requestingUser) {
    await assertSellerOwnsOrder(order, requestingUser);
  }

  const actor = requestingUser
    ? { id: requestingUser.id || requestingUser._id, role: requestingUser.role || 'system' }
    : { role: 'system' };

  stateMachine.transition(order, newStatus, {
    actor,
    reason: options.reason || 'Status updated',
  });

  if (!order.orderNumber) {
    order.orderNumber = `FTF-${order._id.toString().slice(-6).toUpperCase()}`;
  }

  if (String(order.orderStatus).toUpperCase() === 'DELIVERED') {
    if (String(order.payment?.method || '').toUpperCase() === 'COD') {
      order.payment.status = 'COD_COLLECTED';
    }
    try {
      const ledgerService = require('../ledger/ledger.service');
      const ledgerRes = await ledgerService.recordOrderDelivered(order);
      if (ledgerRes) {
        order.pricing = {
          ...(order.pricing || {}),
          commissionPaise: ledgerRes.commissionPaise,
          vendorPayablePaise: ledgerRes.vendorPayablePaise,
        };
      }
    } catch {
      // non-blocking ledger sync
    }
  }

  if (['CANCELLED', 'REJECTED'].includes(String(order.orderStatus).toUpperCase())) {
    const listingItems = (order.items || [])
      .filter((i) => i.listingId)
      .map((i) => ({ listingId: i.listingId, quantity: i.quantity }));
    if (listingItems.length) {
      const { inventoryService } = require('../inventory');
      await inventoryService
        .releaseReservation(listingItems, order._id, actor, 'ORDER_STATUS_CANCELLED')
        .catch(() => {});
    }
  }

  await order.save();

  await order.populate('user', 'name phone email');
  await order.populate('restaurant', 'name phone address');
  await order.populate('deliveryPartner', 'name phone vehicle');

  // If order is confirmed or ready and no delivery partner yet, broadcast to riders
  if (!order.deliveryPartner && ['CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'ready_for_pickup'].includes(order.orderStatus)) {
    try {
      const deliveryService = require('../delivery/delivery.service');
      deliveryService.broadcastOrderToRiders(order);
    } catch {}
  }

  notificationQueue.add('order-status-changed', {
    userId: order.user?._id ? order.user._id.toString() : order.user?.toString?.(),
    orderId: order._id.toString(),
    newStatus: order.orderStatus,
  }).catch(() => {});

  return order;
}

async function cancelOrder(orderId, reason, requestingUser) {
  const order = await Order.findById(orderId);
  if (!order) throw new NotFoundError('Order not found');

  const orderUserId = order.user?._id?.toString() || order.user?.toString() || order.customerId?.toString();
  const isCustomer = orderUserId === requestingUser.id;
  const isAdmin = ['super_admin', 'ops_admin', 'admin'].includes(requestingUser.role);
  const isMerchant = ['restaurant_owner', 'merchant_owner', 'merchant_staff'].includes(requestingUser.role);

  if (!isCustomer && !isAdmin && !isMerchant) {
    throw new BusinessError('Not authorized to cancel this order', ERROR_CODES.FORBIDDEN);
  }
  if (!isCustomer && isMerchant) {
    await assertSellerOwnsOrder(order, requestingUser);
  }

  const currentStatusUpper = (order.orderStatus || order.status || '').toUpperCase();
  if (['CANCELLED', 'REFUNDED', 'REJECTED', 'EXPIRED'].includes(currentStatusUpper)) {
    await order.populate('user', 'name phone email');
    await order.populate('restaurant', 'name phone address');
    await order.populate('items.menuItem', 'images isVeg');
    return order;
  }

  if (currentStatusUpper === 'DELIVERED') {
    throw new BusinessError('Cannot cancel an order that has already been delivered', ERROR_CODES.ORDER_INVALID_TRANSITION);
  }

  let resolvedReason = typeof reason === 'string' ? reason : (reason?.reason || reason?.cancellationReason || 'Cancelled');
  let cancellationReasonId = typeof reason === 'object' ? reason?.cancellationReasonId : null;

  if (cancellationReasonId && mongoose.Types.ObjectId.isValid(cancellationReasonId)) {
    try {
      const CancellationReason = mongoose.models.CancellationReason || require('../masters/cancellationReason.model');
      const cr = await CancellationReason.findById(cancellationReasonId);
      if (cr) {
        resolvedReason = cr.name;
        order.cancellationReasonId = cr._id;
      }
    } catch {}
  }

  stateMachine.transition(order, 'cancelled', {
    actor: { id: requestingUser.id, role: requestingUser.role || 'customer' },
    reason: resolvedReason,
  });

  order.cancellationReason = resolvedReason;
  if (resolvedReason) {
    order.specialInstructions = order.specialInstructions
      ? `${order.specialInstructions}\nCancel Reason: ${resolvedReason}`
      : `Cancel Reason: ${resolvedReason}`;
  }

  if (!order.orderNumber) {
    order.orderNumber = `FTF-${order._id.toString().slice(-6).toUpperCase()}`;
  }
  await order.save();

  const listingItems = (order.items || [])
    .filter((i) => i.listingId)
    .map((i) => ({ listingId: i.listingId, quantity: i.quantity }));
  if (listingItems.length) {
    const { inventoryService } = require('../inventory');
    await inventoryService
      .releaseReservation(
        listingItems,
        order._id,
        { id: requestingUser.id, role: requestingUser.role || 'customer' },
        'ORDER_CANCELLED'
      )
      .catch(() => {});
  }

  await order.populate('user', 'name phone email');
  await order.populate('restaurant', 'name phone address');
  await order.populate('items.menuItem', 'images isVeg');

  notificationQueue.add('order-status-changed', {
    userId: requestingUser.id,
    orderId: order._id.toString(),
    newStatus: 'cancelled',
  }).catch(() => {});

  return order;
}

async function requestReturn(orderId, { reason, notes = '', images = [] }, requestingUser) {
  const order = await Order.findById(orderId);
  if (!order) throw new NotFoundError('Order not found');

  const orderUserId = order.user?._id?.toString() || order.user?.toString() || order.customerId?.toString();
  if (orderUserId !== requestingUser.id) {
    throw new ForbiddenError('You can only request a return for your own orders');
  }

  const currentStatusUpper = String(order.orderStatus || order.status || '').toUpperCase();
  if (currentStatusUpper !== 'DELIVERED') {
    throw new BusinessError('Return requests are only allowed on delivered orders', ERROR_CODES.ORDER_INVALID_TRANSITION);
  }

  const Vendor = require('../vendors/vendor.model');
  const vendor = await Vendor.findById(order.vendorId || order.restaurant).select('policies').lean();
  const returnWindowDays = Number(vendor?.policies?.returnWindowDays ?? 7);
  if (
    vendor?.policies?.acceptsReturns === false ||
    !Number.isFinite(returnWindowDays) ||
    returnWindowDays <= 0 ||
    returnWindowDays > 60
  ) {
    throw new BusinessError('This store does not accept return requests', ERROR_CODES.VALIDATION_ERROR);
  }

  const deliveredEvent = [...(order.timeline || [])]
    .reverse()
    .find((event) => String(event.status).toUpperCase() === 'DELIVERED');
  const deliveredAt = new Date(
    order.shipping?.deliveredAt || deliveredEvent?.timestamp || deliveredEvent?.at || order.createdAt,
  );
  const returnDeadline = deliveredAt.getTime() + returnWindowDays * 24 * 60 * 60 * 1000;
  if (!Number.isFinite(deliveredAt.getTime()) || Date.now() > returnDeadline) {
    throw new BusinessError('The return window for this order has expired', ERROR_CODES.VALIDATION_ERROR);
  }

  if (order.returnRequest?.status && order.returnRequest.status !== 'NONE') {
    throw new BusinessError(`A return request already exists (${order.returnRequest.status})`, ERROR_CODES.ALREADY_EXISTS);
  }

  if (!reason || String(reason).trim().length < 3) {
    throw new BusinessError('Please provide a reason for the return request', ERROR_CODES.VALIDATION_ERROR);
  }

  order.returnRequest = {
    status: 'REQUESTED',
    reason: String(reason).trim(),
    notes: String(notes || '').trim(),
    images: Array.isArray(images) ? images.slice(0, 5) : [],
    requestedAt: new Date(),
  };

  await order.save();

  // Notify seller owner if linked
  try {
    const Notification = require('../notifications/notification.model');
    const store = await Vendor.findById(order.vendorId || order.restaurant).select('ownerId name').lean();
    if (store?.ownerId) {
      await Notification.create({
        user: store.ownerId,
        title: `Return Requested (${order.orderNumber})`,
        body: `A customer requested a return: "${order.returnRequest.reason}"`,
        type: 'return_request',
        data: { orderId: String(order._id), vendorId: String(store._id) },
      });
    }
  } catch {
    // non-blocking
  }

  return order;
}

async function getOrderInvoicePdf(orderId, requestingUser) {
  await getOrderById(orderId, requestingUser);

  const order = await Order.findById(orderId)
    .populate('customerId', 'name email phone')
    .populate('user', 'name email phone')
    .populate('vendorId', 'name address phone kyc')
    .populate('restaurant', 'name address phone');
  if (!order) throw new NotFoundError('Order not found');

  if (!order.invoice || order.invoice.status === 'NOT_GENERATED') {
    const taxPaise = order.pricing?.taxPaise || 0;
    const halfTax = Math.round(taxPaise / 2);
    order.invoice = {
      status: 'GENERATED',
      invoiceNumber: `INV-${new Date().getFullYear()}-${String(order.orderNumber || order._id).slice(-6)}`,
      gstNumber: order.vendorId?.kyc?.gstNumber || '',
      gstBreakdown: { cgstPaise: halfTax, sgstPaise: halfTax, igstPaise: 0, totalTaxPaise: taxPaise },
      generatedAt: new Date(),
    };
    await order.save();
  }

  const invoicePdfService = require('../../services/invoicePdf.service');
  const pdfBuffer = await invoicePdfService.generateInvoicePdf(order.toObject());
  return { pdfBuffer, order };
}

module.exports = {
  placeOrder,
  getOrderById,
  getOrderInvoicePdf,
  getUserOrders,
  getRestaurantOrders,
  updateOrderStatus,
  cancelOrder,
  requestReturn,
};
