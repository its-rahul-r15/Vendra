import { api, unwrap } from './client'

export const paymentsApi = {
  async confirmPayment(payload) {
    const { data } = unwrap(await api.post('/payments/confirm', payload))
    return data?.payment || data
  },

  async getPaymentForOrder(orderId) {
    const { data } = unwrap(await api.get(`/payments/order/${orderId}`))
    return data?.payment || data
  },
}
