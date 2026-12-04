import { create } from 'zustand'
import { authApi, usersApi, vendorsApi, getAccessToken, clearTokens } from '@/api'
import { signInWithGoogle, signOutFirebase } from '@/lib/firebase'

export const useAuthStore = create((set, get) => ({
  user: null,
  vendorStatus: null, // null | 'none' | 'pending' | 'approved' | 'rejected' | 'suspended' | 'active_seller'
  bootstrapped: false,
  loading: false,
  error: null,

  async bootstrap() {
    if (!getAccessToken()) {
      set({ user: null, vendorStatus: null, bootstrapped: true })
      return null
    }
    try {
      const user = await usersApi.me()
      set({ user, bootstrapped: true, error: null })
      get().checkVendorStatus().catch(() => {})
      return user
    } catch {
      clearTokens()
      set({ user: null, vendorStatus: null, bootstrapped: true })
      return null
    }
  },

  async loginWithGoogle(googlePayload = null) {
    set({ loading: true, error: null })
    try {
      const idToken = googlePayload?.idToken || (await signInWithGoogle())
      const data = await authApi.loginWithGoogle({ idToken })
      set({ user: data.user, loading: false })
      await get().checkVendorStatus().catch(() => {})
      return data
    } catch (error) {
      set({ loading: false, error: error.message })
      throw error
    }
  },

  async checkVendorStatus() {
    const user = get().user
    if (!user) {
      set({ vendorStatus: null })
      return null
    }

    if (['restaurant_owner', 'merchant_owner'].includes(user.role)) {
      set({ vendorStatus: 'active_seller' })
      return 'active_seller'
    }

    try {
      const app = await vendorsApi.myApplication()
      if (app) {
        const status = app.approval?.status || app.status || 'pending'
        const sellerStatus = status === 'approved' ? 'active_seller' : status
        set({ vendorStatus: sellerStatus })
        return sellerStatus
      }
    } catch {
      // No application found
    }

    set({ vendorStatus: 'none' })
    return 'none'
  },

  async logout() {
    try {
      await signOutFirebase()
      await authApi.logout()
    } catch {
      // Ignore
    } finally {
      clearTokens()
      set({ user: null, vendorStatus: null })
    }
  },

  setUser(user) {
    set({ user })
  },
}))
