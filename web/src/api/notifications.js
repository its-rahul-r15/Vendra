import { api, unwrap } from './client'

export const notificationsApi = {
  async list(params = {}) {
    const { data } = unwrap(await api.get('/notifications', { params }))
    return data
  },

  async markRead(id) {
    const { data } = unwrap(await api.patch(`/notifications/${id}/read`))
    return data
  },

  async markAllRead() {
    const { data } = unwrap(await api.patch('/notifications/read-all'))
    return data
  },
}
