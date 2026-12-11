import { api, unwrap } from './client'

export const cartApi = {
  async get() {
    const { data } = unwrap(await api.get('/cart'))
    return data?.cart || { items: [], subtotal: 0 }
  },

  async addItem(payload) {
    const body = typeof payload === 'string' ? { listingId: payload, quantity: 1 } : payload
    const { data } = unwrap(await api.post('/cart/items', body))
    return data?.cart
  },

  async sync(items) {
    const { data } = unwrap(await api.put('/cart/sync', { items }))
    return data?.cart
  },

  async updateItem(keyOrId, quantity) {
    const { data } = unwrap(
      await api.patch(`/cart/items/${encodeURIComponent(String(keyOrId))}`, { quantity }),
    )
    return data?.cart
  },

  async removeItem(keyOrId) {
    const { data } = unwrap(await api.delete(`/cart/items/${encodeURIComponent(String(keyOrId))}`))
    return data?.cart
  },

  async clear() {
    await api.delete('/cart')
  },
}
