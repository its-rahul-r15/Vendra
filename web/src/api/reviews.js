import { api, unwrap } from './client'

export const reviewsApi = {
  async byProduct(listingId, params = {}) {
    const { data, meta } = unwrap(
      await api.get(`/reviews/product/${listingId}`, { params }),
    )
    return {
      reviews: data?.reviews || [],
      stats: data?.stats || { average: 0, count: 0 },
      meta,
    }
  },

  async create(payload) {
    const { data } = unwrap(await api.post('/reviews', payload))
    return data?.review
  },

  async mine(params = {}) {
    const { data, meta } = unwrap(await api.get('/reviews/mine', { params }))
    return { reviews: data?.reviews || [], meta }
  },
}
