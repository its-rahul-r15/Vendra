import { api, unwrap } from './client'

export const checkoutApi = {
  async createSession(payload) {
    const headers = {}
    if (payload?.idempotencyKey) {
      headers['x-idempotency-key'] = payload.idempotencyKey
    }
    const { data } = unwrap(await api.post('/checkout/sessions', payload, { headers }))
    return data
  },
}
