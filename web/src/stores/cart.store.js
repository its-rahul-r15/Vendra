import { create } from 'zustand'
import { catalogApi } from '@/api/catalog'
import { cartApi } from '@/api/cart'
import { getAccessToken } from '@/api/client'

const STORAGE_KEY = 'vendra_cart_v2'

function buildCartKey(id, variantName = null, color = null) {
  return `${id}::${variantName || ''}::${color || ''}`
}

function normalizeServerCart(serverCart) {
  const rawItems = Array.isArray(serverCart?.items) ? serverCart.items : []
  const items = rawItems.map((it) => {
    const id = String(it.listingId || it.menuItem?._id || it.menuItem || it.id || it._id)
    const variantName = it.variantName || null
    const color = it.color || null
    return {
      ...it,
      id,
      cartKey: it.cartKey || buildCartKey(id, variantName, color),
      listingId: it.listingId ? String(it.listingId) : undefined,
      menuItemId: it.menuItem ? String(it.menuItem?._id || it.menuItem) : undefined,
      pricePaise: Number(it.pricePaise ?? it.price ?? 0),
    }
  })
  const subtotal = items.reduce((sum, item) => sum + (Number(item.pricePaise) || 0) * (item.quantity || 1), 0)
  return {
    items,
    subtotal,
    vendorId: items[0]?.vendorId ? String(items[0].vendorId) : null,
    vendorName: items[0]?.vendorName || null,
  }
}

function readCart() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { items: [], subtotal: 0, vendorId: null, vendorName: null }
    const parsed = JSON.parse(raw)
    const items = (Array.isArray(parsed.items) ? parsed.items : []).map((it) => ({
      ...it,
      cartKey: it.cartKey || buildCartKey(it.listingId || it.menuItemId || it.id, it.variantName, it.color),
    }))
    const subtotal = items.reduce((sum, item) => sum + (Number(item.pricePaise) || 0) * (item.quantity || 1), 0)
    return {
      items,
      subtotal,
      vendorId: parsed.vendorId || null,
      vendorName: parsed.vendorName || null,
    }
  } catch {
    return { items: [], subtotal: 0, vendorId: null, vendorName: null }
  }
}

function persistCart(data, set) {
  const items = data.items || []
  const subtotal = items.reduce((sum, item) => sum + (Number(item.pricePaise) || 0) * (item.quantity || 1), 0)
  const cartData = {
    items,
    subtotal,
    vendorId: items.length ? data.vendorId : null,
    vendorName: items.length ? data.vendorName : null,
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(cartData))
  set({
    cart: cartData,
    itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
    loading: false,
  })
}

const initialCart = readCart()

export const useCartStore = create((set, get) => ({
  cart: initialCart,
  itemCount: initialCart.items.reduce((sum, item) => sum + item.quantity, 0),
  loading: false,

  async refresh() {
    if (!getAccessToken()) return get().cart
    try {
      const localItems = (get().cart?.items || []).filter((i) => i.type === 'listing' || i.listingId)
      const serverCart = localItems.length
        ? await cartApi.sync(
            localItems.map((i) => ({
              listingId: i.listingId || i.id,
              quantity: i.quantity,
              variantName: i.variantName || undefined,
              color: i.color || undefined,
            }))
          )
        : await cartApi.get()
      const normalized = normalizeServerCart(serverCart)
      if (normalized.items.length > 0 || localItems.length === 0) {
        persistCart(normalized, set)
      }
      return get().cart
    } catch {
      return get().cart
    }
  },

  /**
   * Adds an item to the cart.
   * Can accept either a catalog listing or a restaurant menu item.
   */
  async addItem(productOrItem, quantity = 1, options = {}) {
    let itemToProcess = productOrItem
    if (typeof productOrItem === 'string') {
      try {
        const fetched = await catalogApi.product(productOrItem)
        if (fetched) {
          itemToProcess = fetched
        } else {
          itemToProcess = { _id: productOrItem, id: productOrItem }
        }
      } catch {
        itemToProcess = { _id: productOrItem, id: productOrItem }
      }
    }

    const isListing = Boolean(itemToProcess.pricePaise !== undefined || itemToProcess.itemId)
    const id = String(itemToProcess._id || itemToProcess.id || itemToProcess.listingId || itemToProcess.menuItemId)
    const variantName = options.variant || null
    const color = options.color || null
    const cartKey = buildCartKey(id, variantName, color)

    const currentCart = get().cart
    const items = [...currentCart.items]

    if (isListing) {
      const itemData = itemToProcess.itemId || itemToProcess.product || {}
      const matchedVariant = variantName && Array.isArray(itemToProcess.variants)
        ? itemToProcess.variants.find((v) => String(v.name) === String(variantName))
        : null
      const pricePaise = Number(matchedVariant?.pricePaise ?? itemToProcess.pricePaise ?? 0)
      const mrpPaise = Number(matchedVariant?.mrpPaise ?? itemToProcess.mrpPaise ?? pricePaise)
      const vendor = itemToProcess.vendorId || {}
      const vendorId = vendor._id || vendor.id || currentCart.vendorId
      const vendorName = vendor.name || currentCart.vendorName || 'Vendra Marketplace'

      const existingIndex = items.findIndex(
        (it) => (it.cartKey || buildCartKey(it.listingId || it.id, it.variantName, it.color)) === cartKey
      )
      if (existingIndex > -1) {
        items[existingIndex] = {
          ...items[existingIndex],
          quantity: Math.min(items[existingIndex].quantity + quantity, 20),
        }
      } else {
        items.push({
          cartKey,
          id,
          listingId: id,
          type: 'listing',
          name: itemData.name || itemToProcess.name || 'Product',
          variantName,
          color,
          pricePaise,
          mrpPaise,
          quantity,
          unit: itemData.attributes?.unit || 'unit',
          image: itemData.media?.find((m) => m.isPrimary)?.url || itemData.media?.[0]?.url || itemToProcess.image || '',
          vendorId,
          vendorName,
        })
      }
      persistCart({ items, vendorId, vendorName }, set)
      if (getAccessToken()) {
        cartApi
          .addItem({
            listingId: id,
            quantity,
            variantName: variantName || undefined,
            color: color || undefined,
          })
          .then((sc) => {
            if (sc) persistCart(normalizeServerCart(sc), set)
          })
          .catch(() => {})
      }
    } else {
      const rawPrice = productOrItem.price || 0
      const pricePaise = rawPrice > 5000 ? rawPrice : Math.round(rawPrice * 100)
      const restaurantId = options.restaurantId || productOrItem.restaurant || currentCart.vendorId
      const restaurantName = options.restaurantName || currentCart.vendorName || 'Partner Store'

      const existingIndex = items.findIndex(
        (it) => (it.cartKey || buildCartKey(it.menuItemId || it.id, it.variantName, it.color)) === cartKey
      )
      if (existingIndex > -1) {
        items[existingIndex] = {
          ...items[existingIndex],
          quantity: Math.min(items[existingIndex].quantity + quantity, 20),
        }
      } else {
        items.push({
          cartKey,
          id,
          menuItemId: id,
          type: 'menu_item',
          name: productOrItem.name || 'Item',
          variantName,
          color,
          pricePaise,
          mrpPaise: pricePaise,
          quantity,
          unit: 'portion',
          image: productOrItem.image || productOrItem.imageUrl || '',
          isVeg: productOrItem.isVeg ?? true,
          vendorId: restaurantId,
          vendorName: restaurantName,
        })
      }
      persistCart({ items, vendorId: restaurantId, vendorName: restaurantName }, set)
      if (getAccessToken()) {
        cartApi.addItem({ menuItemId: id, quantity }).catch(() => {})
      }
    }

    return get().cart
  },

  async setQuantity(keyOrId, quantity) {
    const current = get().cart
    const target = String(keyOrId)
    const items = current.items
      .map((item) => {
        const key = item.cartKey || buildCartKey(item.listingId || item.menuItemId || item.id, item.variantName, item.color)
        if (key === target || item.id === target || item.listingId === target || item.menuItemId === target) {
          return { ...item, quantity: Math.min(quantity, 20) }
        }
        return item
      })
      .filter((item) => item.quantity > 0)

    persistCart({ items, vendorId: current.vendorId, vendorName: current.vendorName }, set)
    if (getAccessToken()) {
      const apiCall = quantity <= 0 ? cartApi.removeItem(target) : cartApi.updateItem(target, quantity)
      apiCall
        .then((sc) => {
          if (sc) persistCart(normalizeServerCart(sc), set)
        })
        .catch(() => {})
    }
    return get().cart
  },

  async removeItem(keyOrId) {
    return get().setQuantity(keyOrId, 0)
  },

  async clear() {
    localStorage.removeItem(STORAGE_KEY)
    set({
      cart: { items: [], subtotal: 0, vendorId: null, vendorName: null },
      itemCount: 0,
      loading: false,
    })
    if (getAccessToken()) {
      cartApi.clear().catch(() => {})
    }
  },

  async clearCart() {
    return get().clear()
  },
}))
