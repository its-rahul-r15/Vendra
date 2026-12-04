import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  RefreshCw,
  ShieldCheck,
  Store,
} from 'lucide-react'
import { useAuthStore } from '@/stores/auth.store'
import { useUiStore } from '@/stores/ui.store'
import { vendorsApi } from '@/api'
import { isFirebaseAuthConfigured } from '@/lib/firebase'
import { Spinner } from '@/components/ui/Spinner'
import {
  validatePhone,
  validateEmail,
  validateRequired,
  validatePincode,
  validateGst,
  validatePan,
  validateIfsc,
  normalizePhone,
} from '@/utils/validators'

export function VendorRegisterPage() {
  const navigate = useNavigate()
  const currentUser = useAuthStore((s) => s.user)
  const loginWithGoogle = useAuthStore((s) => s.loginWithGoogle)
  const checkVendorStatus = useAuthStore((s) => s.checkVendorStatus)
  const toast = useUiStore((s) => s.toast)

  const [loadingStatus, setLoadingStatus] = useState(false)
  const [application, setApplication] = useState(null)
  const [showReapplyForm, setShowReapplyForm] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [googleSigningIn, setGoogleSigningIn] = useState(false)
  const [errors, setErrors] = useState({})

  const [form, setForm] = useState({
    businessName: '',
    ownerName: currentUser?.name || '',
    phone: currentUser?.phone || '',
    email: currentUser?.email || '',
    businessType: 'commerce',
    description: '',
    logo: '',
    line1: '',
    city: 'New Delhi',
    state: 'Delhi',
    pincode: '110001',
    gstNumber: '',
    panNumber: '',
    bankAccountName: '',
    bankAccountNumber: '',
    bankIfsc: '',
    upiId: '',
  })

  const isSellerRole = ['restaurant_owner', 'merchant_owner', 'merchant_staff'].includes(currentUser?.role)

  useEffect(() => {
    if (!currentUser) return
    setForm((prev) => ({
      ...prev,
      ownerName: prev.ownerName || currentUser.name || '',
      email: prev.email || currentUser.email || '',
      phone: prev.phone || currentUser.phone || '',
    }))

    if (isSellerRole) return
    let active = true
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
  }, [currentUser, isSellerRole])

  function updateField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }))
    if (errors[key]) {
      setErrors((prev) => {
        const next = { ...prev }
        delete next[key]
        return next
      })
    }
  }

  async function handleGoogleContinue() {
    setGoogleSigningIn(true)
    try {
      await loginWithGoogle()
      toast('Signed in with Google. Complete your store application below.', 'success')
    } catch (err) {
      toast(err?.message || 'Google sign-in failed', 'error')
    } finally {
      setGoogleSigningIn(false)
    }
  }

  async function handleSubmitApplication(e) {
    e.preventDefault()
    setErrors({})

    const newErrors = {}
    const bErr = validateRequired(form.businessName, 'Store name')
    if (bErr) newErrors.businessName = bErr
    const oErr = validateRequired(form.ownerName, 'Owner name')
    if (oErr) newErrors.ownerName = oErr
    const pErr = validatePhone(form.phone)
    if (pErr) newErrors.phone = pErr
    const eErr = validateEmail(form.email, true)
    if (eErr) newErrors.email = eErr
    const lErr = validateRequired(form.line1, 'Address line')
    if (lErr) newErrors.line1 = lErr
    const cErr = validateRequired(form.city, 'City')
    if (cErr) newErrors.city = cErr
    const sErr = validateRequired(form.state, 'State')
    if (sErr) newErrors.state = sErr
    const pinErr = validatePincode(form.pincode)
    if (pinErr) newErrors.pincode = pinErr
    const gstErr = validateGst(form.gstNumber)
    if (gstErr) newErrors.gstNumber = gstErr
    const panErr = validatePan(form.panNumber)
    if (panErr) newErrors.panNumber = panErr
    const ifscErr = validateIfsc(form.bankIfsc)
    if (ifscErr) newErrors.bankIfsc = ifscErr

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors)
      toast('Please fix the highlighted fields', 'error')
      return
    }

    setSubmitting(true)
    try {
      const payload = {
        businessName: form.businessName.trim(),
        businessType: form.businessType,
        ownerName: form.ownerName.trim(),
        phone: normalizePhone(form.phone),
        email: form.email.trim(),
        description: form.description.trim(),
        logo: form.logo.trim() || '',
        address: {
          line1: form.line1.trim(),
          city: form.city.trim(),
          state: form.state.trim(),
          pincode: form.pincode.trim(),
        },
        gstNumber: form.gstNumber.trim().toUpperCase(),
        panNumber: form.panNumber.trim().toUpperCase(),
        bankDetails: {
          accountName: form.bankAccountName.trim(),
          accountNumber: form.bankAccountNumber.trim(),
          ifsc: form.bankIfsc.trim().toUpperCase(),
          upiId: form.upiId.trim(),
        },
      }

      const res = await vendorsApi.apply(payload)
      setApplication(res.vendor)
      setShowReapplyForm(false)
      await checkVendorStatus().catch(() => {})
      toast('Seller application submitted for approval!', 'success')
    } catch (err) {
      setErrors({ form: err.message || 'Could not submit application' })
      toast(err.message || 'Submission failed', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  const appStatus = application?.approval?.status

  return (
    <div className="min-h-screen bg-[#fcfbfa] text-[#120b0d] py-12 sm:py-16 animate-rise">
      <div className="container-app max-w-3xl">
        <div className="text-center space-y-2 max-w-xl mx-auto pb-8">
          <span className="text-[10px] font-black uppercase tracking-widest text-[#990024] bg-[#fdf2f4] px-3 py-1 rounded-full inline-block">
            Seller Onboarding
          </span>
          <h1 className="text-3xl sm:text-4xl font-black text-[#120b0d] tracking-tight">
            Sell on vendra
          </h1>
          <p className="text-xs sm:text-sm text-[#6e686a] leading-relaxed">
            Launch your verified storefront, manage inventory, and settle payouts directly to your bank account.
          </p>
        </div>

        {/* Step 1: Must Sign In With Google */}
        {!currentUser ? (
          <div className="rounded-3xl bg-white p-8 sm:p-10 shadow-[0_12px_40px_-15px_rgba(18,11,13,0.08)] max-w-lg mx-auto text-center space-y-5">
            <div className="size-14 mx-auto rounded-2xl bg-[#fdf2f4] text-[#990024] flex items-center justify-center">
              <Store className="size-7" />
            </div>
            <div>
              <h2 className="text-xl font-black text-[#120b0d]">Sign in with Google first</h2>
              <p className="mt-1.5 text-xs text-[#6e686a] leading-relaxed">
                Your seller store will be securely linked to your verified Google account.
              </p>
            </div>
            <button
              type="button"
              onClick={handleGoogleContinue}
              disabled={googleSigningIn || !isFirebaseAuthConfigured}
              className="w-full h-12 rounded-2xl bg-[#120b0d] hover:bg-[#990024] text-white text-xs font-bold uppercase tracking-wider transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {googleSigningIn ? <Spinner className="size-4 text-white" /> : null}
              <span>{googleSigningIn ? 'Signing in…' : 'Continue with Google'}</span>
            </button>
          </div>
        ) : loadingStatus ? (
          <div className="flex justify-center py-16">
            <Spinner className="size-8 text-[#120b0d]" />
          </div>
        ) : isSellerRole || application?.approval?.status === 'approved' ? (
          <div className="rounded-3xl bg-white p-8 sm:p-10 shadow-[0_12px_40px_-15px_rgba(18,11,13,0.08)] max-w-lg mx-auto text-center space-y-5">
            <div className="size-14 mx-auto rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="size-7" />
            </div>
            <h2 className="text-2xl font-black text-[#120b0d]">Your Seller Account is Active</h2>
            <p className="text-xs text-[#6e686a]">
              Open your Seller Dashboard to manage products, orders, returns, and payouts.
            </p>
            <button
              type="button"
              onClick={() => navigate('/vendor/dashboard')}
              className="rounded-2xl bg-[#120b0d] hover:bg-[#990024] text-white px-6 py-3 text-xs font-bold uppercase tracking-wider transition cursor-pointer"
            >
              Open Seller Dashboard →
            </button>
          </div>
        ) : appStatus === 'pending' ? (
          <div className="rounded-3xl bg-white p-8 sm:p-10 shadow-[0_12px_40px_-15px_rgba(18,11,13,0.08)] max-w-xl mx-auto text-center space-y-5">
            <div className="size-14 mx-auto rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Clock className="size-7" />
            </div>
            <div>
              <span className="text-[10px] font-black uppercase tracking-widest text-amber-700 bg-amber-50 px-3 py-1 rounded-full">
                Pending Verification
              </span>
              <h2 className="mt-3 text-2xl font-black text-[#120b0d]">Application Under Review</h2>
              <p className="mt-2 text-xs text-[#6e686a] leading-relaxed">
                Our operations team is reviewing <strong>{application?.name}</strong>. You will receive a notification as soon as it is approved.
              </p>
            </div>

            <div className="rounded-2xl bg-[#f7f6f3] p-5 text-left text-xs space-y-1.5 text-[#5c5658]">
              <p><strong className="text-[#120b0d]">Store Name:</strong> {application?.name}</p>
              <p><strong className="text-[#120b0d]">Email:</strong> {application?.contact?.email || currentUser.email}</p>
              <p><strong className="text-[#120b0d]">City:</strong> {application?.address?.city}, {application?.address?.pincode}</p>
              {application?.kyc?.gstNumber ? (
                <p><strong className="text-[#120b0d]">GSTIN:</strong> {application.kyc.gstNumber}</p>
              ) : null}
            </div>

            <div className="flex justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={async () => {
                  const app = await vendorsApi.myApplication().catch(() => null)
                  setApplication(app)
                  await checkVendorStatus().catch(() => {})
                  toast('Status refreshed', 'info')
                }}
                className="inline-flex items-center gap-2 rounded-2xl bg-[#f4f2ee] hover:bg-black/10 px-5 py-2.5 text-xs font-bold text-[#120b0d] cursor-pointer"
              >
                <RefreshCw className="size-3.5" />
                <span>Refresh Status</span>
              </button>
              <Link
                to="/"
                className="rounded-2xl bg-[#120b0d] hover:bg-[#990024] text-white px-5 py-2.5 text-xs font-bold"
              >
                Back to Marketplace
              </Link>
            </div>
          </div>
        ) : (appStatus === 'rejected' || appStatus === 'suspended') && !showReapplyForm ? (
          <div className="rounded-3xl bg-white p-8 sm:p-10 shadow-[0_12px_40px_-15px_rgba(18,11,13,0.08)] max-w-xl mx-auto text-center space-y-5">
            <div className="size-14 mx-auto rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <AlertCircle className="size-7" />
            </div>
            <div>
              <h2 className="text-2xl font-black text-[#120b0d]">
                {appStatus === 'suspended' ? 'Store Suspended' : 'Application Not Approved'}
              </h2>
              <p className="mt-2 text-xs text-rose-700 bg-rose-50 rounded-2xl p-4 font-medium">
                {application?.approval?.adminNote || 'Please verify your business details and try again.'}
              </p>
            </div>
            {appStatus === 'rejected' ? (
              <button
                type="button"
                onClick={() => setShowReapplyForm(true)}
                className="rounded-2xl bg-[#120b0d] hover:bg-[#990024] text-white px-6 py-3 text-xs font-bold uppercase tracking-wider transition cursor-pointer"
              >
                Update Details & Re-apply
              </button>
            ) : null}
          </div>
        ) : (
          /* Onboarding Application Form */
          <form
            onSubmit={handleSubmitApplication}
            className="rounded-3xl bg-white p-6 sm:p-10 shadow-[0_12px_40px_-15px_rgba(18,11,13,0.08)] space-y-8"
          >
            {errors.form ? (
              <div className="rounded-2xl bg-rose-50 p-4 text-xs font-bold text-rose-700">
                {errors.form}
              </div>
            ) : null}

            {/* Store Details */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-black uppercase tracking-wider text-[#120b0d]">
                  1. Store Profile
                </h2>
                <span className="text-[11px] font-medium text-[#6e686a]">
                  Signed in as {currentUser.email}
                </span>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-bold text-[#120b0d]">Store / Brand Name *</label>
                  <input
                    type="text"
                    value={form.businessName}
                    onChange={(e) => updateField('businessName', e.target.value)}
                    placeholder="e.g. Aura Studio"
                    className="mt-1.5 w-full rounded-xl bg-[#f7f6f3] px-3.5 py-2.5 text-xs font-semibold text-[#120b0d] outline-none focus:ring-2 focus:ring-[#120b0d]/15"
                  />
                  {errors.businessName && <p className="text-[11px] text-rose-600 mt-1">{errors.businessName}</p>}
                </div>

                <div>
                  <label className="text-xs font-bold text-[#120b0d]">Store Category *</label>
                  <select
                    value={form.businessType}
                    onChange={(e) => updateField('businessType', e.target.value)}
                    className="mt-1.5 w-full rounded-xl bg-[#f7f6f3] px-3.5 py-2.5 text-xs font-semibold text-[#120b0d] outline-none focus:ring-2 focus:ring-[#120b0d]/15"
                  >
                    <option value="commerce">Retail & Lifestyle Brand</option>
                    <option value="grocery">Groceries & Essentials</option>
                    <option value="restaurant">Gourmet & Food Kitchen</option>
                    <option value="both">Multi-Category Store</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-[#120b0d]">Store Description</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => updateField('description', e.target.value)}
                  placeholder="Tell customers what makes your products special..."
                  className="mt-1.5 w-full rounded-xl bg-[#f7f6f3] px-3.5 py-2.5 text-xs font-medium text-[#120b0d] outline-none focus:ring-2 focus:ring-[#120b0d]/15"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-[#120b0d]">Store Logo URL (Optional)</label>
                <input
                  type="url"
                  value={form.logo}
                  onChange={(e) => updateField('logo', e.target.value)}
                  placeholder="https://..."
                  className="mt-1.5 w-full rounded-xl bg-[#f7f6f3] px-3.5 py-2.5 text-xs font-medium text-[#120b0d] outline-none focus:ring-2 focus:ring-[#120b0d]/15"
                />
              </div>
            </div>

            {/* Contact & Address */}
            <div className="space-y-4 pt-6 border-t border-black/[0.06]">
              <h2 className="text-sm font-black uppercase tracking-wider text-[#120b0d]">
                2. Contact & Pickup Address
              </h2>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="text-xs font-bold text-[#120b0d]">Owner Name *</label>
                  <input
                    type="text"
                    value={form.ownerName}
                    onChange={(e) => updateField('ownerName', e.target.value)}
                    className="mt-1.5 w-full rounded-xl bg-[#f7f6f3] px-3.5 py-2.5 text-xs font-semibold text-[#120b0d] outline-none"
                  />
                  {errors.ownerName && <p className="text-[11px] text-rose-600 mt-1">{errors.ownerName}</p>}
                </div>
                <div>
                  <label className="text-xs font-bold text-[#120b0d]">Business Phone *</label>
                  <input
                    type="tel"
                    value={form.phone}
                    onChange={(e) => updateField('phone', e.target.value)}
                    placeholder="10-digit mobile"
                    className="mt-1.5 w-full rounded-xl bg-[#f7f6f3] px-3.5 py-2.5 text-xs font-semibold text-[#120b0d] outline-none"
                  />
                  {errors.phone && <p className="text-[11px] text-rose-600 mt-1">{errors.phone}</p>}
                </div>
                <div>
                  <label className="text-xs font-bold text-[#120b0d]">Business Email *</label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => updateField('email', e.target.value)}
                    className="mt-1.5 w-full rounded-xl bg-[#f7f6f3] px-3.5 py-2.5 text-xs font-semibold text-[#120b0d] outline-none"
                  />
                  {errors.email && <p className="text-[11px] text-rose-600 mt-1">{errors.email}</p>}
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-[#120b0d]">Warehouse / Store Address *</label>
                <input
                  type="text"
                  value={form.line1}
                  onChange={(e) => updateField('line1', e.target.value)}
                  placeholder="Floor, building, market, street"
                  className="mt-1.5 w-full rounded-xl bg-[#f7f6f3] px-3.5 py-2.5 text-xs font-semibold text-[#120b0d] outline-none"
                />
                {errors.line1 && <p className="text-[11px] text-rose-600 mt-1">{errors.line1}</p>}
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="text-xs font-bold text-[#120b0d]">City *</label>
                  <input
                    type="text"
                    value={form.city}
                    onChange={(e) => updateField('city', e.target.value)}
                    className="mt-1.5 w-full rounded-xl bg-[#f7f6f3] px-3.5 py-2.5 text-xs font-semibold text-[#120b0d] outline-none"
                  />
                  {errors.city && <p className="text-[11px] text-rose-600 mt-1">{errors.city}</p>}
                </div>
                <div>
                  <label className="text-xs font-bold text-[#120b0d]">State *</label>
                  <input
                    type="text"
                    value={form.state}
                    onChange={(e) => updateField('state', e.target.value)}
                    className="mt-1.5 w-full rounded-xl bg-[#f7f6f3] px-3.5 py-2.5 text-xs font-semibold text-[#120b0d] outline-none"
                  />
                  {errors.state && <p className="text-[11px] text-rose-600 mt-1">{errors.state}</p>}
                </div>
                <div>
                  <label className="text-xs font-bold text-[#120b0d]">Pincode *</label>
                  <input
                    type="text"
                    value={form.pincode}
                    onChange={(e) => updateField('pincode', e.target.value)}
                    className="mt-1.5 w-full rounded-xl bg-[#f7f6f3] px-3.5 py-2.5 text-xs font-semibold text-[#120b0d] outline-none"
                  />
                  {errors.pincode && <p className="text-[11px] text-rose-600 mt-1">{errors.pincode}</p>}
                </div>
              </div>
            </div>

            {/* KYC & Payout Details */}
            <div className="space-y-4 pt-6 border-t border-black/[0.06]">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-black uppercase tracking-wider text-[#120b0d]">
                  3. Tax & Payout Details (Optional during review)
                </h2>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-bold text-[#120b0d]">GSTIN</label>
                  <input
                    type="text"
                    value={form.gstNumber}
                    onChange={(e) => updateField('gstNumber', e.target.value.toUpperCase())}
                    placeholder="22AAAAA0000A1Z5"
                    className="mt-1.5 w-full rounded-xl bg-[#f7f6f3] px-3.5 py-2.5 text-xs font-semibold text-[#120b0d] outline-none"
                  />
                  {errors.gstNumber && <p className="text-[11px] text-rose-600 mt-1">{errors.gstNumber}</p>}
                </div>
                <div>
                  <label className="text-xs font-bold text-[#120b0d]">PAN Number</label>
                  <input
                    type="text"
                    value={form.panNumber}
                    onChange={(e) => updateField('panNumber', e.target.value.toUpperCase())}
                    placeholder="ABCDE1234F"
                    className="mt-1.5 w-full rounded-xl bg-[#f7f6f3] px-3.5 py-2.5 text-xs font-semibold text-[#120b0d] outline-none"
                  />
                  {errors.panNumber && <p className="text-[11px] text-rose-600 mt-1">{errors.panNumber}</p>}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="text-xs font-bold text-[#120b0d]">Account Holder Name</label>
                  <input
                    type="text"
                    value={form.bankAccountName}
                    onChange={(e) => updateField('bankAccountName', e.target.value)}
                    className="mt-1.5 w-full rounded-xl bg-[#f7f6f3] px-3.5 py-2.5 text-xs font-semibold text-[#120b0d] outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-[#120b0d]">Account Number</label>
                  <input
                    type="text"
                    value={form.bankAccountNumber}
                    onChange={(e) => updateField('bankAccountNumber', e.target.value)}
                    className="mt-1.5 w-full rounded-xl bg-[#f7f6f3] px-3.5 py-2.5 text-xs font-semibold text-[#120b0d] outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-[#120b0d]">IFSC Code</label>
                  <input
                    type="text"
                    value={form.bankIfsc}
                    onChange={(e) => updateField('bankIfsc', e.target.value.toUpperCase())}
                    placeholder="HDFC0001234"
                    className="mt-1.5 w-full rounded-xl bg-[#f7f6f3] px-3.5 py-2.5 text-xs font-semibold text-[#120b0d] outline-none"
                  />
                  {errors.bankIfsc && <p className="text-[11px] text-rose-600 mt-1">{errors.bankIfsc}</p>}
                </div>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-2xl bg-[#f7f6f3] p-4 text-xs text-[#5c5658]">
              <ShieldCheck className="size-4 text-[#990024] shrink-0 mt-0.5" />
              <p>
                Once submitted, our team verifies your store details before activating seller tools.
              </p>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-12 rounded-2xl bg-[#120b0d] hover:bg-[#990024] text-white text-xs font-bold uppercase tracking-wider transition shadow-sm cursor-pointer disabled:opacity-50"
            >
              {submitting ? 'Submitting Application…' : 'Submit Seller Application'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
