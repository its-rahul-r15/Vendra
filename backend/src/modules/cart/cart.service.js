'use strict';

const Cart = require('./cart.model');
const menuService = require('../menu/menu.service');
const VendorListing = require('../catalog/vendorListing.model');
const { NotFoundError, BusinessError } = require('../../common/errors');
const ERROR_CODES = require('../../common/constants/errorCodes');

function buildCartKey(id, variantName = null, color = null) {
  return `${id}::${variantName || ''}::${color || ''}`;
}

function formatCartResponse(cartDoc) {
  if (!cartDoc) {
    return { items: [], subtotal: 0, subtotalPaise: 0, sellerGroups: [] };
  }
  const plain = cartDoc.toObject ? cartDoc.toObject({ virtuals: true }) : cartDoc;
  const items = Array.isArray(plain.items) ? plain.items : [];
  const subtotalPaise = items.reduce(
    (sum, it) => sum + (Number(it.pricePaise ?? it.price) || 0) * (it.quantity || 1),
    0
  );

  const groupMap = {};
  for (const it of items) {
    const vKey = String(it.vendorId || plain.restaurant?._id || plain.restaurant || 'store');
    if (!groupMap[vKey]) {
      groupMap[vKey] = {
        vendorId: vKey,
        vendorName: it.vendorName || plain.restaurant?.name || 'Verified Seller',
        items: [],
        subtotalPaise: 0,
      };
    }
    groupMap[vKey].items.push(it);
    groupMap[vKey].subtotalPaise += (Number(it.pricePaise ?? it.price) || 0) * (it.quantity || 1);
  }

  return {
    ...plain,
    items,
    subtotal: subtotalPaise,
    subtotalPaise,
    sellerGroups: Object.values(groupMap),
  };
}

async function getOrCreateCart(userId) {
  let cart = await Cart.findOne({ user: userId }).populate('restaurant', 'name isOpen isActive');
  if (!cart) {
    cart = await Cart.create({ user: userId, items: [] });
  }
  return cart;
}

async function addItem(userId, payload) {
  const { listingId, menuItemId, quantity = 1, variantName = null, color = null } = payload || {};
  const qty = Math.max(1, Math.min(50, Number(quantity) || 1));

  if (listingId) {
    const listing = await VendorListing.findById(listingId)
      .populate('itemId', 'name media attributes')
      .populate('vendorId', 'name isOpen isActive');

    if (!listing || !listing.isAvailable) {
      throw new BusinessError('This item is currently unavailable', ERROR_CODES.ITEM_UNAVAILABLE);
    }

    const cart = await getOrCreateCart(userId);
    // Clear legacy food items when switching to V2 commerce multi-seller cart
    if (cart.restaurant || cart.items.some((i) => i.type === 'menu_item' || (i.menuItem && !i.listingId))) {
      cart.items = [];
      cart.restaurant = undefined;
      cart.appliedCoupon = undefined;
    }

    const matchedVariant = variantName && Array.isArray(listing.variants)
      ? listing.variants.find((v) => String(v.name) === String(variantName))
      : null;

    const pricePaise = Number(matchedVariant?.pricePaise ?? listing.pricePaise ?? 0);
    const mrpPaise = Number(matchedVariant?.mrpPaise ?? listing.mrpPaise ?? pricePaise);
    const cartKey = buildCartKey(String(listing._id), variantName, color);
    const image =
      listing.itemId?.media?.find((m) => m.isPrimary)?.url ||
      listing.itemId?.media?.[0]?.url ||
      '';

    const existingItem = cart.items.find(
      (i) => i.cartKey === cartKey || (!i.cartKey && String(i.listingId) === String(listing._id))
    );

    if (existingItem) {
      existingItem.quantity = Math.min(existingItem.quantity + qty, 50);
      existingItem.price = pricePaise;
      existingItem.pricePaise = pricePaise;
      existingItem.mrpPaise = mrpPaise;
    } else {
      cart.items.push({
        type: 'listing',
        cartKey,
        listingId: listing._id,
        vendorId: listing.vendorId?._id || listing.vendorId,
        vendorName: listing.vendorId?.name || 'Verified Seller',
        name: listing.itemId?.name || 'Product',
        variantName: variantName || undefined,
        color: color || undefined,
        unit: listing.itemId?.attributes?.unit || 'unit',
        image,
        price: pricePaise,
        pricePaise,
        mrpPaise,
        quantity: qty,
      });
    }

    await cart.save();
    return formatCartResponse(cart);
  }

  // Legacy restaurant food item flow (backward compatible)
  const menuItem = await menuService.getMenuItem(menuItemId);

  if (!menuItem.isAvailable) {
    throw new BusinessError('This item is currently unavailable', ERROR_CODES.ITEM_UNAVAILABLE);
  }

  const restaurantId = menuItem.restaurant.toString();
  const cart = await getOrCreateCart(userId);

  const cartRestaurantId = cart.restaurant?.toString();
  if (cartRestaurantId && cartRestaurantId !== restaurantId) {
    throw new BusinessError(
      'Your cart has items from another restaurant. Clear the cart to add items from a new restaurant.',
      ERROR_CODES.CART_MIXED_RESTAURANT
    );
  }

  cart.restaurant = menuItem.restaurant;

  const existingItem = cart.items.find((i) => i.menuItem && i.menuItem.toString() === menuItemId);

  if (existingItem) {
    existingItem.quantity = Math.min(existingItem.quantity + qty, 50);
  } else {
    cart.items.push({
      type: 'menu_item',
      menuItem: menuItem._id,
      name: menuItem.name,
      price: menuItem.price,
      quantity: qty,
    });
  }

  await cart.save();
  return formatCartResponse(cart);
}

async function syncCart(userId, items = []) {
  const cart = await getOrCreateCart(userId);
  if (!Array.isArray(items) || items.length === 0) {
    return formatCartResponse(cart);
  }

  for (const raw of items) {
    if (raw.listingId) {
      await addItem(userId, {
        listingId: raw.listingId,
        quantity: raw.quantity || 1,
        variantName: raw.variantName || null,
        color: raw.color || null,
      }).catch(() => {});
    }
  }

  const updated = await Cart.findOne({ user: userId }).populate('restaurant', 'name isOpen deliveryInfo');
  return formatCartResponse(updated);
}

async function updateItemQuantity(userId, itemKeyOrId, quantity) {
  const cart = await Cart.findOne({ user: userId });
  if (!cart) throw new NotFoundError('Cart not found');

  const decoded = decodeURIComponent(String(itemKeyOrId));
  if (quantity === 0) {
    return removeItem(userId, decoded);
  }

  const item = cart.items.find(
    (i) =>
      i.cartKey === decoded ||
      String(i._id) === decoded ||
      (i.listingId && String(i.listingId) === decoded) ||
      (i.menuItem && String(i.menuItem) === decoded)
  );
  if (!item) throw new NotFoundError('Item not found in cart');

  item.quantity = Math.max(1, Math.min(Number(quantity) || 1, 50));
  await cart.save();
  return formatCartResponse(cart);
}

async function removeItem(userId, itemKeyOrId) {
  const cart = await Cart.findOne({ user: userId });
  if (!cart) throw new NotFoundError('Cart not found');

  const decoded = decodeURIComponent(String(itemKeyOrId));
  const before = cart.items.length;
  cart.items = cart.items.filter(
    (i) =>
      i.cartKey !== decoded &&
      String(i._id) !== decoded &&
      String(i.listingId || '') !== decoded &&
      String(i.menuItem || '') !== decoded
  );

  if (cart.items.length === before) {
    throw new NotFoundError('Item not found in cart');
  }

  if (!cart.items.length) {
    cart.restaurant = undefined;
    cart.appliedCoupon = undefined;
  }

  await cart.save();
  return formatCartResponse(cart);
}

async function clearCart(userId) {
  const cart = await Cart.findOne({ user: userId });
  if (!cart) return { items: [], subtotal: 0, subtotalPaise: 0, sellerGroups: [] };

  cart.items = [];
  cart.restaurant = undefined;
  cart.appliedCoupon = undefined;
  await cart.save();
  return formatCartResponse(cart);
}

async function getCart(userId) {
  const cart = await Cart.findOne({ user: userId })
    .populate('restaurant', 'name isOpen deliveryInfo')
    .populate('items.menuItem', 'name price isAvailable images');

  return formatCartResponse(cart);
}

module.exports = {
  getOrCreateCart,
  addItem,
  syncCart,
  updateItemQuantity,
  removeItem,
  clearCart,
  getCart,
};
