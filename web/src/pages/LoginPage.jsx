import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ShoppingBag, ShieldCheck, Store } from 'lucide-react'
import { useAuthStore } from '@/stores/auth.store'
import { useCartStore } from '@/stores/cart.store'
import { useUiStore } from '@/stores/ui.store'
import { isFirebaseAuthConfigured } from '@/lib/firebase'
import { Spinner } from '@/components/ui/Spinner'

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  )
}

export function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const user = useAuthStore((s) => s.user)
  const loginWithGoogle = useAuthStore((s) => s.loginWithGoogle)
  const refreshCart = useCartStore((s) => s.refresh)
  const toast = useUiStore((s) => s.toast)

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const redirectTo = location.state?.from || '/'

  useEffect(() => {
    if (user) {
      navigate(redirectTo, { replace: true })
    }
  }, [user, navigate, redirectTo])

  async function handleGoogleLogin() {
    setError('')
    setSubmitting(true)
    try {
      const data = await loginWithGoogle()
      try {
        await refreshCart()
      } catch {
        /* empty cart is fine */
      }
      toast(data?.isNewUser ? 'Welcome to Vendra!' : 'Signed in successfully', 'success')
      navigate(redirectTo, { replace: true })
    } catch (err) {
      const msg = err?.message || 'Could not complete Google sign-in'
      setError(msg)
      toast(msg, 'error')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-[82vh] bg-white py-10 sm:py-16 flex items-center justify-center">
      <div className="container-app max-w-3xl w-full">
        <div className="grid md:grid-cols-12 rounded-2xl overflow-hidden border border-slate-200/80 shadow-[0_8px_30px_rgba(15,23,42,0.06)] bg-white">
          {/* Left Flipkart-style Brand Panel */}
          <div className="md:col-span-5 bg-[#2874f0] text-white p-8 flex flex-col justify-between min-h-[200px] md:min-h-[420px]">
            <div className="space-y-3">
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                Login
              </h1>
              <p className="text-sm text-blue-100 leading-relaxed font-medium">
                Get access to your Orders, Saved Addresses and Cart.
              </p>
            </div>

            <div className="hidden md:flex items-center gap-3 pt-8 text-blue-100">
              <div className="size-12 rounded-xl bg-white/15 flex items-center justify-center">
                <ShoppingBag className="size-6 text-white" />
              </div>
              <div className="text-xs leading-snug">
                <p className="font-bold text-white">Fast &amp; Secure</p>
                <p>One-tap sign in with Google</p>
              </div>
            </div>
          </div>

          {/* Right Sign-In Action Panel */}
          <div className="md:col-span-7 p-6 sm:p-10 flex flex-col justify-between space-y-8">
            <div className="space-y-5 my-auto">
              <div className="space-y-1">
                <h2 className="text-xl font-extrabold text-slate-900">
                  Sign in to Vendra
                </h2>
                <p className="text-xs text-slate-500">
                  Continue with your Google account
                </p>
              </div>

              {error ? (
                <div className="rounded-xl bg-rose-50 p-3.5 text-xs font-semibold text-rose-700 leading-relaxed">
                  {error}
                </div>
              ) : null}

              {!isFirebaseAuthConfigured ? (
                <div className="rounded-xl bg-amber-50 p-3.5 text-xs font-medium text-amber-800 leading-relaxed">
                  Google Sign-In is not configured yet. Set `VITE_FIREBASE_*` variables in `web/.env`.
                </div>
              ) : null}

              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={submitting || !isFirebaseAuthConfigured}
                className="w-full h-12 rounded-xl border border-slate-300 bg-white hover:border-[#2874f0] hover:bg-blue-50/40 text-slate-800 font-bold text-sm flex items-center justify-center gap-3 transition shadow-2xs active:scale-[0.99] disabled:opacity-50 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Spinner className="size-4 text-[#2874f0]" />
                    <span>Signing in with Google...</span>
                  </>
                ) : (
                  <>
                    <GoogleIcon />
                    <span>Continue with Google</span>
                  </>
                )}
              </button>

              <p className="text-[11px] text-slate-500 leading-relaxed">
                By continuing, you agree to Vendra&apos;s{' '}
                <Link to="/categories" className="text-[#2874f0] font-semibold hover:underline">
                  Terms of Use
                </Link>{' '}
                and{' '}
                <Link to="/categories" className="text-[#2874f0] font-semibold hover:underline">
                  Privacy Policy
                </Link>
                .
              </p>
            </div>

            <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs">
              <span className="text-slate-500 flex items-center gap-1.5 font-medium">
                <ShieldCheck className="size-3.5 text-emerald-600" />
                Protected by Google Auth
              </span>
              <Link
                to="/vendor/register"
                className="inline-flex items-center gap-1 font-bold text-[#2874f0] hover:underline"
              >
                <Store className="size-3.5" />
                <span>Become a Seller</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
