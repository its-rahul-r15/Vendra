import { api, unwrap, saveTokens, clearTokens } from './client'

export const authApi = {
  async loginWithGoogle(payload) {
    const { data } = unwrap(await api.post('/auth/google', payload))
    if (data?.accessToken) saveTokens(data.accessToken, data.refreshToken)
    return data
  },

  async logout() {
    try {
      await api.post('/auth/logout')
    } catch {
      // Ignore network / auth errors during logout
    } finally {
      clearTokens()
    }
  },
}
