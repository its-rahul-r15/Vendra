import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, ShieldCheck, Store } from 'lucide-react'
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
      toast(data?.isNewUser ? 'Welcome to Vendra!' : 'Welcome back to Vendra', 'success')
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
    <div className="min-h-[82vh] bg-[#fcfbfa] py-14 sm:py-20 animate-rise flex items-center">
      <div className="container-app max-w-md w-full">
        <div className="text-center space-y-2">
          <span className="text-[10px] font-black uppercase tracking-widest text-[#990024] bg-[#fdf2f4] px-3 py-1 rounded-full inline-block">
            Secure Sign In
          </span>
          <h1 className="text-3xl font-black tracking-tight text-[#120b0d]">
            Welcome to vendra
          </h1>
          <p className="text-sm text-[#6e686a]">
            Sign in with your Google account to shop, track orders, or manage your store.
          </p>
        </div>

        <div className="mt-8 rounded-3xl bg-white p-7 sm:p-9 shadow-[0_12px_40px_-15px_rgba(18,11,13,0.08)] space-y-6">
          {error ? (
            <div className="rounded-2xl bg-rose-50 p-4 text-xs font-semibold text-rose-700 leading-relaxed">
              {error}
            </div>
          ) : null}

          {!isFirebaseAuthConfigured ? (
            <div className="rounded-2xl bg-amber-50 p-4 text-xs font-medium text-amber-800 leading-relaxed">
              Firebase Google Sign-In is not configured yet. Set `VITE_FIREBASE_*` variables in `web/.env`.
            </div>
          ) : null}

          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={submitting || !isFirebaseAuthConfigured}
            className="w-full h-13 rounded-2xl bg-[#120b0d] hover:bg-[#990024] text-white font-bold text-sm flex items-center justify-center gap-3 transition-all shadow-sm active:scale-[0.99] disabled:opacity-50 cursor-pointer"
          >
            {submitting ? (
              <>
                <Spinner className="size-4 text-white" />
                <span>Signing in with Google…</span>
              </>
            ) : (
              <>
                <span className="size-8 rounded-xl bg-white flex items-center justify-center">
                  <GoogleIcon />
                </span>
                <span>Continue with Google</span>
              </>
            )}
          </button>

          <div className="flex items-start gap-3 rounded-2xl bg-[#f7f6f3] p-4 text-xs text-[#5c5658] leading-relaxed">
            <ShieldCheck className="size-4 text-[#990024] shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-[#120b0d]">Existing password or phone user?</p>
              <p className="mt-0.5">
                Password and OTP login have been retired. Sign in using the Google account linked to your email to keep all your orders and addresses.
              </p>
            </div>
          </div>

          <div className="pt-2 border-t border-black/[0.06] flex items-center justify-between text-xs">
            <span className="text-[#6e686a] flex items-center gap-1.5 font-medium">
              <Store className="size-3.5 text-[#990024]" />
              Want to sell on Vendra?
            </span>
            <Link
              to="/vendor/register"
              className="inline-flex items-center gap-1 font-bold text-[#990024] hover:underline underline-offset-4"
            >
              <span>Become a Seller</span>
              <ArrowRight className="size-3" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
