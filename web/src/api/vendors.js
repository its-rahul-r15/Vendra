import { api, unwrap } from './client'

function vendorHeader(vendorId) {
  return vendorId ? { headers: { 'x-vendor-id': vendorId } } : undefined
}

export const vendorsApi = {
  async list({ vertical, type, isOpen, page = 1, limit = 24, lat, lng, radiusM } = {}) {
    const { data, meta } = unwrap(
      await api.get('/vendors', {
        params: { vertical, type, isOpen, page, limit, lat, lng, radiusM },
      }),
    )
    return {
      vendors: data?.vendors || data?.items || [],
      meta,
    }
  },

  async get(id) {
    const { data } = unwrap(await api.get(`/vendors/${id}`))
    return data?.vendor || data
  },

  async apply(payload) {
    const { data, message } = unwrap(await api.post('/vendors/apply', payload))
    return { vendor: data?.vendor || data, message }
  },

  async myApplication() {
    const { data } = unwrap(await api.get('/vendors/my/application'))
    return data?.vendor || data?.application || null
  },

  async myStores() {
    const { data } = unwrap(await api.get('/vendors/my/stores'))
    return data?.stores || []
  },

  async myAnalytics(params = {}, vendorId) {
    const { data } = unwrap(
      await api.get('/vendors/my/analytics', { params, ...vendorHeader(vendorId) }),
    )
    return data
  },

  async myProducts(params = {}, vendorId) {
    const { data } = unwrap(
      await api.get('/vendors/my/products', { params, ...vendorHeader(vendorId) }),
    )
    return data
  },

  async createProduct(payload, vendorId) {
    const { data } = unwrap(
      await api.post('/vendors/my/products', payload, vendorHeader(vendorId)),
    )
    return data?.product
  },

  async updateProduct(listingId, payload, vendorId) {
    const { data } = unwrap(
      await api.patch(`/vendors/my/products/${listingId}`, payload, vendorHeader(vendorId)),
    )
    return data?.product
  },

  async deleteProduct(listingId, vendorId) {
    const { data } = unwrap(
      await api.delete(`/vendors/my/products/${listingId}`, vendorHeader(vendorId)),
    )
    return data
  },

  async uploadMedia(file, vendorId) {
    const formData = new FormData()
    formData.append('file', file)
    const { data } = unwrap(
      await api.post('/vendors/my/upload', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
          ...(vendorId ? { 'x-vendor-id': vendorId } : {}),
        },
      }),
    )
    return data
  },

  async myOrders(params = {}, vendorId) {
    const { data } = unwrap(
      await api.get('/vendors/my/orders', { params, ...vendorHeader(vendorId) }),
    )
    return data
  },

  async myOrderDetail(orderId, vendorId) {
    const { data } = unwrap(
      await api.get(`/vendors/my/orders/${orderId}`, vendorHeader(vendorId)),
    )
    return data?.order
  },

  async updateOrderStatus(orderId, payload, vendorId) {
    const { data } = unwrap(
      await api.patch(`/vendors/my/orders/${orderId}/status`, payload, vendorHeader(vendorId)),
    )
    return data?.order
  },

  async updateOrderNotes(orderId, sellerNotes, vendorId) {
    const { data } = unwrap(
      await api.patch(
        `/vendors/my/orders/${orderId}/notes`,
        { sellerNotes },
        vendorHeader(vendorId),
      ),
    )
    return data?.order
  },

  async myReturns(params = {}, vendorId) {
    const { data } = unwrap(
      await api.get('/vendors/my/returns', { params, ...vendorHeader(vendorId) }),
    )
    return data
  },

  async handleReturn(orderId, payload, vendorId) {
    const { data } = unwrap(
      await api.patch(`/vendors/my/returns/${orderId}`, payload, vendorHeader(vendorId)),
    )
    return data?.order
  },

  async myEarnings(params = {}, vendorId) {
    const { data } = unwrap(
      await api.get('/vendors/my/earnings', { params, ...vendorHeader(vendorId) }),
    )
    return data
  },

  async myPayouts(params = {}, vendorId) {
    const { data } = unwrap(
      await api.get('/vendors/my/payouts', { params, ...vendorHeader(vendorId) }),
    )
    return data
  },

  async requestPayout(payload, vendorId) {
    const { data } = unwrap(
      await api.post('/vendors/my/payouts/request', payload, vendorHeader(vendorId)),
    )
    return data?.settlement || data
  },

  async myReviews(params = {}, vendorId) {
    const { data } = unwrap(
      await api.get('/vendors/my/reviews', { params, ...vendorHeader(vendorId) }),
    )
    return data
  },

  async replyToReview(reviewId, text, vendorId) {
    const { data } = unwrap(
      await api.post(
        `/vendors/my/reviews/${reviewId}/reply`,
        { text },
        vendorHeader(vendorId),
      ),
    )
    return data?.review
  },

  async downloadOrderInvoice(orderId, vendorId) {
    const res = await api.get(`/vendors/my/orders/${orderId}/invoice`, {
      responseType: 'blob',
      ...vendorHeader(vendorId),
    })
    return res.data
  },

  async myInventoryMovements(params = {}, vendorId) {
    const { data } = unwrap(
      await api.get('/vendors/my/inventory/movements', { params, ...vendorHeader(vendorId) }),
    )
    return data
  },

  async myQuestions(params = {}, vendorId) {
    const { data } = unwrap(
      await api.get('/vendors/my/questions', { params, ...vendorHeader(vendorId) }),
    )
    return data
  },

  async answerQuestion(questionId, text, vendorId) {
    const { data } = unwrap(
      await api.post(
        `/vendors/my/questions/${questionId}/answer`,
        { text },
        vendorHeader(vendorId),
      ),
    )
    return data?.question
  },

  async updateSettings(payload, vendorId) {
    const { data } = unwrap(
      await api.patch('/vendors/my/settings', payload, vendorHeader(vendorId)),
    )
    return data?.vendor
  },

  // Legacy bridge helper
  async myRestaurants() {
    const { data } = unwrap(await api.get('/restaurants/owner/mine'))
    return data?.restaurants || []
  },
}
