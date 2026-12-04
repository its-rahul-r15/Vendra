import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CheckCircle2, Clock, AlertCircle, ArrowRight, Store } from 'lucide-react'
import { useAuthStore } from '@/stores/auth.store'
import { useUiStore } from '@/stores/ui.store'
import { vendorsApi } from '@/api'
import { isFirebaseAuthConfigured } from '@/lib/firebase'
import { Spinner } from '@/components/ui/Spinner'

export function VendorLoginPage() {
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
  const loginWithGoogle = useAuthStore((s) => s.loginWithGoogle)
  const logout = useAuthStore((s) => s.logout)
  const toast = useUiStore((s) => s.toast)

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [application, setApplication] = useState(null)
  const [loadingStatus, setLoadingStatus] = useState(false)

  const isSellerRole = ['restaurant_owner', 'merchant_owner', 'merchant_staff'].includes(user?.role)

  useEffect(() => {
    let active = true
    if (!user) return
    if (isSellerRole) {
      navigate('/vendor/dashboard', { replace: true })
      return
    }
    setLoadingStatus(true)
    vendorsApi
      .myApplication()
      .then((app) => {
        if (active) setApplication(app || null)
      })
      .catch(() => {
        if (active) setApplication(null)
      })
      .finally(() => {
        if (active) setLoadingStatus(false)
      })
    return () => {
      active = false
    }
  }, [user, isSellerRole, navigate])

  async function handleGoogleLogin() {
    setError('')
    setSubmitting(true)
    try {
      await loginWithGoogle()
      toast('Signed in with Google', 'success')
    } catch (err) {
      const msg = err?.message || 'Google sign-in failed'
      setError(msg)
      toast(msg, 'error')
    } finally {
      setSubmitting(false)
    }
  }

  const appStatus = application?.approval?.status

  return (
    <div className="min-h-[82vh] bg-[#fcfbfa] text-[#120b0d] py-14 sm:py-20 animate-rise flex items-center">
      <div className="container-app max-w-lg w-full">
        <div className="text-center space-y-2 pb-6">
          <span className="text-[10px] font-black uppercase tracking-widest text-[#990024] bg-[#fdf2f4] px-3 py-1 rounded-full inline-block">
            Seller Portal
          </span>
          <h1 className="text-3xl font-black text-[#120b0d] tracking-tight">
            Vendra Seller Center
          </h1>
          <p className="text-xs text-[#736c6e] font-medium max-w-sm mx-auto">
            Manage your catalog, orders, returns, and payouts from one workspace.
          </p>
        </div>

        <div className="rounded-3xl bg-white p-7 sm:p-9 shadow-[0_12px_40px_-15px_rgba(18,11,13,0.08)]">
          {user ? (
            loadingStatus ? (
              <div className="flex justify-center py-10">
                <Spinner className="size-7 text-[#120b0d]" />
              </div>
            ) : isSellerRole || appStatus === 'approved' ? (
              <div className="space-y-5 text-center">
                <div className="size-12 mx-auto rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <CheckCircle2 className="size-6" />
                </div>
                <p className="text-sm font-bold text-[#120b0d]">
                  Signed in as {user.name} ({user.email})
                </p>
                <Link
                  to="/vendor/dashboard"
                  className="w-full flex items-center justify-center gap-2 rounded-2xl bg-[#120b0d] hover:bg-[#990024] text-white py-3.5 text-xs font-bold uppercase tracking-wider transition"
                >
                  <span>Open Seller Dashboard</span>
                  <ArrowRight className="size-3.5" />
                </Link>
              </div>
            ) : (
              <div className="space-y-5 text-center">
                <div className="size-12 mx-auto rounded-2xl bg-[#f7f6f3] text-[#120b0d] flex items-center justify-center">
                  {appStatus === 'pending' ? (
                    <Clock className="size-6 text-amber-600" />
                  ) : appStatus === 'rejected' || appStatus === 'suspended' ? (
                    <AlertCircle className="size-6 text-rose-600" />
                  ) : (
                    <Store className="size-6 text-[#990024]" />
                  )}
                </div>

                <div>
                  <p className="text-sm font-bold text-[#120b0d]">
                    {appStatus === 'pending'
                      ? 'Your seller application is under review'
                      : appStatus === 'rejected'
                      ? 'Your previous seller application needs updates'
                      : appStatus === 'suspended'
                      ? 'Your seller store is currently suspended'
                      : `Signed in as ${user.email || user.name}`}
                  </p>
                  <p className="mt-1 text-xs text-[#6e686a]">
                    {appStatus === 'pending'
                      ? `Store "${application?.name}" is awaiting operations approval.`
                      : 'Complete seller onboarding to start listing products and receiving orders.'}
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-3 pt-2">
                  <Link
                    to="/vendor/register"
                    className="flex-1 rounded-2xl bg-[#120b0d] hover:bg-[#990024] text-white px-5 py-3 text-xs font-bold uppercase tracking-wider transition text-center"
                  >
                    {appStatus ? 'View Onboarding Status' : 'Become a Seller'}
                  </Link>
                  <button
                    type="button"
                    onClick={() => logout()}
                    className="rounded-2xl bg-[#f4f3f0] hover:bg-black/10 text-[#120b0d] px-5 py-3 text-xs font-bold transition cursor-pointer"
                  >
                    Switch Google Account
                  </button>
                </div>
              </div>
            )
          ) : (
            <div className="space-y-5">
              {error ? (
                <div className="rounded-2xl bg-rose-50 p-3.5 text-xs font-bold text-rose-700">
                  {error}
                </div>
              ) : null}

              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={submitting || !isFirebaseAuthConfigured}
                className="w-full h-12 rounded-2xl bg-[#120b0d] hover:bg-[#990024] text-white text-xs font-bold uppercase tracking-wider transition flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50"
              >
                {submitting ? <Spinner className="size-4 text-white" /> : null}
                <span>{submitting ? 'Signing in…' : 'Continue with Google'}</span>
              </button>

              <p className="text-center text-xs text-[#736c6e]">
                Sign in with the Google account linked to your store. New sellers can apply right after signing in.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
