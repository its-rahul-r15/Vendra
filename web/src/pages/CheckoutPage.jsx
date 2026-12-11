import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  MapPin,
  ShieldCheck,
  Plus,
  Tag,
  CheckCircle2,
  ArrowRight,
  Truck,
  CreditCard,
  Banknote,
  Smartphone,
  Lock,
} from 'lucide-react'
import { checkoutApi, ordersApi, usersApi, couponsApi, paymentsApi } from '@/api'
import { useRequireAuth } from '@/hooks/useRequireAuth'
import { useCartStore } from '@/stores/cart.store'
import { useUiStore } from '@/stores/ui.store'
import { formatINRFromPaise } from '@/utils/money'
import { Button } from '@/components/ui/Button'
import { Spinner } from '@/components/ui/Spinner'
import { EmptyState } from '@/components/ui/EmptyState'
import { AddressForm } from '@/components/address/AddressForm'

// Helper to dynamically load Razorpay script
function loadRazorpayScript() {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true)
      return
    }
    const script = document.createElement('script')
    script.src = 'https://checkout.razorpay.com/v1/checkout.js'
    script.async = true
    script.onload = () => resolve(true)
    script.onerror = () => resolve(false)
    document.body.appendChild(script)
  })
}

export function CheckoutPage() {
  const { ready, user } = useRequireAuth()
  const navigate = useNavigate()
  const cart = useCartStore((state) => state.cart)
  const clearCart = useCartStore((state) => state.clear)
  const toast = useUiStore((state) => state.toast)

  const [addresses, setAddresses] = useState([])
  const [selectedAddress, setSelectedAddress] = useState(null)
  const [loadingAddress, setLoadingAddress] = useState(true)
  const [feeConfig, setFeeConfig] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  // Address creation form
  const [showAddressForm, setShowAddressForm] = useState(false)
  const [savingAddress, setSavingAddress] = useState(false)

  // Coupon
  const [couponCode, setCouponCode] = useState('')
  const [appliedCoupon, setAppliedCoupon] = useState(null)
  const [couponLoading, setCouponLoading] = useState(false)

  // Payment method: 'COD' | 'ONLINE'
  const [paymentMethod, setPaymentMethod] = useState('ONLINE')
  const [deliveryInstructions, setDeliveryInstructions] = useState('')

  useEffect(() => {
    if (!ready) return
    let active = true

    // Preload Razorpay script in background for fast online checkout
    loadRazorpayScript()

    Promise.allSettled([usersApi.addresses(), ordersApi.fees()]).then(
      ([addrRes, feeRes]) => {
        if (!active) return
        if (addrRes.status === 'fulfilled') {
          const list = addrRes.value || []
          setAddresses(list)
          setSelectedAddress(list.find((a) => a.isDefault) || list[0] || null)
        }
        if (feeRes.status === 'fulfilled') {
          setFeeConfig(feeRes.value || null)
        }
        setLoadingAddress(false)
      },
    )

    return () => {
      active = false
    }
  }, [ready])

  if (!ready || loadingAddress) {
    return (
      <div className="container-app flex min-h-[50vh] items-center justify-center py-24">
        <Spinner className="size-8 text-[#990024]" />
      </div>
    )
  }

  if (!cart.items.length) {
    return (
      <div className="container-app py-16">
        <EmptyState
          title="Your cart is empty"
          description="Please add items to your cart before proceeding to checkout."
          actionLabel="Explore catalog"
          onAction={() => navigate('/categories')}
        />
      </div>
    )
  }

  async function handleSaveAddress(addressPayload) {
    setSavingAddress(true)
    try {
      const newAddress = await usersApi.addAddress({
        ...addressPayload,
        location: { type: 'Point', coordinates: [77.209, 28.6139] },
      })
      setAddresses((prev) => [...prev, newAddress])
      setSelectedAddress(newAddress)
      setShowAddressForm(false)
      toast('Delivery address saved', 'success')
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setSavingAddress(false)
    }
  }

  async function handleApplyCoupon(e) {
    e.preventDefault()
    if (!couponCode.trim()) return

    setCouponLoading(true)
    try {
      const res = await couponsApi.validate({
        code: couponCode.trim(),
        cartTotal: cart.subtotal,
      })
      setAppliedCoupon(res)
      toast('Coupon applied!', 'success')
    } catch (err) {
      toast(err.message || 'Invalid coupon code', 'error')
    } finally {
      setCouponLoading(false)
    }
  }

  // Fees calculation directly from admin feeConfig
  const deliveryFeePaise = feeConfig?.deliveryFeeEnabled !== false
    ? (feeConfig?.baseDeliveryFee ?? feeConfig?.deliveryFeePaise ?? 3000)
    : 0
  const platformFeePaise = feeConfig?.platformFeeEnabled !== false
    ? (feeConfig?.platformFee ?? feeConfig?.platformFeePaise ?? 500)
    : 0
  const packagingFeePaise = feeConfig?.packagingFeeEnabled
    ? (feeConfig?.packagingFee ?? 0)
    : 0

  const discountPaise = appliedCoupon?.discountAmount || 0
  const grandTotalPaise = Math.max(
    0,
    cart.subtotal + deliveryFeePaise + platformFeePaise + packagingFeePaise - discountPaise,
  )

  async function handlePlaceOrder() {
    if (!selectedAddress) {
      toast('Please select or add a delivery address', 'error')
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }

    setSubmitting(true)
    try {
      const hasListings = cart.items.some((i) => i.type === 'listing' || i.listingId)
      let orderResult = null

      const commonAddress = {
        line1: selectedAddress.line1,
        line2: selectedAddress.line2 || '',
        city: selectedAddress.city,
        state: selectedAddress.state,
        pincode: selectedAddress.pincode,
        location: selectedAddress.location || {
          type: 'Point',
          coordinates: [77.209, 28.6139],
        },
      }

      if (hasListings) {
        // V2 Commerce Session Checkout
        const idempotencyKey = `chk_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`
        orderResult = await checkoutApi.createSession({
          items: cart.items.map((item) => ({
            listingId: item.listingId || item.id,
            quantity: item.quantity,
            variantName: item.variantName || undefined,
            color: item.color || undefined,
          })),
          paymentMethod,
          address: commonAddress,
          deliveryInstructions: deliveryInstructions.trim() || undefined,
          couponCode: appliedCoupon?.coupon?.code || undefined,
          idempotencyKey,
        })
      } else {
        // Restaurant / Food Order
        orderResult = await ordersApi.place({
          restaurantId: cart.vendorId,
          paymentMethod,
          couponCode: appliedCoupon?.coupon?.code || undefined,
          deliveryInstructions,
          deliveryAddress: commonAddress,
          items: cart.items.map((i) => ({
            menuItemId: i.menuItemId || i.id,
            quantity: i.quantity,
          })),
        })
      }

      const ordersCount = orderResult?.orders?.length || (orderResult?.order ? 1 : 0)
      const sessionId = orderResult?.session?._id
      const orderId =
        orderResult?.orders?.[0]?._id ||
        orderResult?.order?._id ||
        orderResult?._id
      const destinationUrl =
        ordersCount > 1 && sessionId
          ? `/orders?checkout=${sessionId}`
          : orderId
            ? `/orders/${orderId}`
            : '/orders'

      // ── Handle Online Payment (Razorpay Popup) ──
      if (paymentMethod === 'ONLINE') {
        const razorpayOrderId =
          orderResult?.razorpayOrderId ||
          orderResult?.payment?.razorpayOrderId ||
          orderResult?.session?.razorpayOrderId

        const razorpayKey =
          orderResult?.keyId ||
          orderResult?.payment?.keyId ||
          import.meta.env.VITE_RAZORPAY_KEY_ID

        const payableAmount = orderResult?.amountPaise ?? grandTotalPaise
        const scriptLoaded = await loadRazorpayScript()

        if (scriptLoaded && window.Razorpay && razorpayOrderId) {
          const options = {
            key: razorpayKey,
            amount: payableAmount,
            currency: 'INR',
            name: 'Vendra',
            description:
              ordersCount > 1
                ? `Checkout (${ordersCount} Seller Orders)`
                : `Order Payment (#${orderResult?.orders?.[0]?.orderNumber || orderResult?.order?.orderNumber || 'New'})`,
            order_id: razorpayOrderId,
            prefill: {
              name: user?.name || '',
              email: user?.email || '',
              contact: user?.phone || '',
            },
            theme: {
              color: '#990024',
            },
            modal: {
              ondismiss: () => {
                setSubmitting(false)
                toast('Payment cancelled. You can complete it anytime from My Orders.', 'info')
                navigate(destinationUrl)
              },
            },
            handler: async (response) => {
              try {
                await paymentsApi.confirmPayment({
                  razorpay_order_id: response.razorpay_order_id,
                  razorpay_payment_id: response.razorpay_payment_id,
                  razorpay_signature: response.razorpay_signature,
                  orderId,
                  sessionId,
                })
                await clearCart()
                toast(
                  ordersCount > 1
                    ? `Payment verified! ${ordersCount} seller orders placed.`
                    : 'Payment verified! Order placed successfully.',
                  'success'
                )
                navigate(destinationUrl)
              } catch (confirmErr) {
                toast(confirmErr.message || 'Payment verification failed', 'error')
                navigate(destinationUrl)
              }
            },
          }

          const rzp = new window.Razorpay(options)
          rzp.on('payment.failed', function (resp) {
            setSubmitting(false)
            toast(`Payment failed: ${resp.error.description || resp.error.reason}`, 'error')
            navigate(destinationUrl)
          })
          rzp.open()
          return
        } else {
          await clearCart()
          toast('Order registered! Please complete payment.', 'info')
          navigate(destinationUrl)
        }
      } else {
        // ── Handle COD (Cash / Pay on Delivery) ──
        await clearCart()
        toast(
          ordersCount > 1
            ? `${ordersCount} seller orders placed! Pay on delivery.`
            : 'Order placed successfully! Pay on delivery.',
          'success'
        )
        navigate(destinationUrl)
      }
    } catch (err) {
      toast(err.message || 'Failed to place order', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="container-app py-5 sm:py-10 pb-28 lg:pb-10 overflow-x-hidden animate-rise">
      <div className="mb-5 sm:mb-8 border-b border-[#e7e5df] pb-4 sm:pb-6">
        <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-[#737069]">
          Secure Checkout
        </span>
        <h1 className="mt-1 text-2xl sm:text-3xl font-black text-[#0a0a0a]">
          Review & Place Order
        </h1>
      </div>

      <div className="grid grid-cols-1 gap-6 sm:gap-8 lg:gap-10 lg:grid-cols-[1.3fr_0.7fr] items-start">
        {/* Left Column: Address, Payment, Instructions */}
        <div className="min-w-0 space-y-5 sm:space-y-8">
          {/* Delivery Address Section */}
          <section className="rounded-2xl sm:rounded-3xl border border-[#e7e5df] bg-white p-4 sm:p-6 lg:p-8 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e7e5df] pb-3 sm:pb-4">
              <div className="flex items-center gap-2">
                <MapPin className="size-4 sm:size-5 text-[#0a0a0a] shrink-0" />
                <h2 className="text-base sm:text-lg font-bold text-[#0a0a0a]">
                  Delivery Address
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowAddressForm(!showAddressForm)}
                className="py-1 text-xs font-bold text-[#990024] hover:underline uppercase tracking-wider cursor-pointer shrink-0"
              >
                {showAddressForm ? 'Cancel' : '+ Add New Address'}
              </button>
            </div>

            {/* Address Creation Form */}
            {showAddressForm ? (
              <div className="mt-4 sm:mt-6 rounded-xl sm:rounded-2xl bg-slate-50/80 border border-slate-200/80 p-3.5 sm:p-5 space-y-4">
                <h3 className="text-sm font-bold text-slate-900">New Address Details</h3>
                <AddressForm
                  onSubmit={handleSaveAddress}
                  onCancel={() => setShowAddressForm(false)}
                  submitting={savingAddress}
                  submitLabel="Save and Use Address"
                />
              </div>
            ) : null}

            {/* Existing Addresses List */}
            <div className="mt-4 sm:mt-5 space-y-3">
              {addresses.map((addr) => {
                const addrId = addr._id || addr.id
                const isSelected = (selectedAddress?._id || selectedAddress?.id) === addrId

                return (
                  <button
                    key={addrId}
                    type="button"
                    onClick={() => setSelectedAddress(addr)}
                    className={`w-full rounded-xl sm:rounded-2xl border p-3.5 sm:p-4 text-left transition cursor-pointer ${
                      isSelected
                        ? 'border-[#990024] bg-[#fdf2f4]/40 ring-1 ring-[#990024]'
                        : 'border-[#e7e5df] bg-white hover:border-[#737069]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-bold text-sm text-[#0a0a0a] flex items-center gap-1.5 sm:gap-2">
                        <MapPin className="size-4 text-[#990024] shrink-0" />
                        <span>{addr.label || 'Delivery Address'}</span>
                      </p>
                      {isSelected ? (
                        <span className="flex items-center gap-1 text-xs font-bold text-[#990024] shrink-0">
                          <CheckCircle2 className="size-4" /> Selected
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1.5 text-xs sm:text-sm text-[#575550] break-words leading-relaxed">
                      {addr.line1}
                      {addr.line2 ? `, ${addr.line2}` : ''}, {addr.city}
                      {addr.district ? `, ${addr.district}` : ''}, {addr.state} — {addr.pincode}
                    </p>
                  </button>
                )
              })}

              {!addresses.length && !showAddressForm ? (
                <div className="rounded-xl border border-dashed border-[#e7e5df] p-5 sm:p-6 text-center text-xs sm:text-sm text-[#737069]">
                  No addresses saved yet. Tap "+ Add New Address" above.
                </div>
              ) : null}
            </div>
          </section>

          {/* Payment Method Selection: Online vs COD */}
          <section className="rounded-2xl sm:rounded-3xl border border-[#e7e5df] bg-white p-4 sm:p-6 lg:p-8 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e7e5df] pb-3 sm:pb-4">
              <h2 className="text-base sm:text-lg font-bold text-[#0a0a0a]">
                Select Payment Method
              </h2>
              <span className="flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200/60 shrink-0">
                <ShieldCheck className="size-3.5" /> 100% Secure
              </span>
            </div>

            <div className="mt-4 sm:mt-5 space-y-3">
              {/* Option 1: Online Payment (UPI, Cards, NetBanking via Razorpay) */}
              <label
                className={`flex cursor-pointer items-start gap-3 sm:gap-4 rounded-xl sm:rounded-2xl border p-3.5 sm:p-5 transition ${
                  paymentMethod === 'ONLINE'
                    ? 'border-[#990024] bg-[#fdf2f4]/40 ring-1 ring-[#990024]'
                    : 'border-[#e7e5df] bg-white hover:border-[#737069]'
                }`}
              >
                <input
                  type="radio"
                  name="payment"
                  checked={paymentMethod === 'ONLINE'}
                  onChange={() => setPaymentMethod('ONLINE')}
                  className="mt-1 shrink-0 accent-[#990024]"
                />
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <p className="text-xs sm:text-sm font-bold text-[#0a0a0a] flex items-center gap-1.5 sm:gap-2">
                      <CreditCard className="size-4 text-[#990024] shrink-0" />
                      <span>Online Payment (UPI, Cards, NetBanking)</span>
                    </p>
                    <span className="text-[10px] font-black uppercase tracking-wider text-[#990024] bg-[#990024]/10 px-2 py-0.5 rounded-full shrink-0">
                      Recommended
                    </span>
                  </div>
                  <p className="text-xs text-[#737069] leading-relaxed">
                    Instant payment via Google Pay, PhonePe, Paytm, UPI, Credit/Debit Cards, or NetBanking. Fast dispatch & priority handling.
                  </p>
                  <div className="pt-0.5 flex flex-wrap items-center gap-1.5 sm:gap-2 text-[10px] font-semibold text-[#5c5658]">
                    <span className="rounded bg-black/5 px-1.5 py-0.5">UPI</span>
                    <span className="rounded bg-black/5 px-1.5 py-0.5">Google Pay</span>
                    <span className="rounded bg-black/5 px-1.5 py-0.5">PhonePe</span>
                    <span className="rounded bg-black/5 px-1.5 py-0.5">Visa / MC</span>
                    <span className="rounded bg-black/5 px-1.5 py-0.5">NetBanking</span>
                  </div>
                </div>
              </label>

              {/* Option 2: Cash on Delivery (COD) */}
              <label
                className={`flex cursor-pointer items-start gap-3 sm:gap-4 rounded-xl sm:rounded-2xl border p-3.5 sm:p-5 transition ${
                  paymentMethod === 'COD'
                    ? 'border-[#990024] bg-[#fdf2f4]/40 ring-1 ring-[#990024]'
                    : 'border-[#e7e5df] bg-white hover:border-[#737069]'
                }`}
              >
                <input
                  type="radio"
                  name="payment"
                  checked={paymentMethod === 'COD'}
                  onChange={() => setPaymentMethod('COD')}
                  className="mt-1 shrink-0 accent-[#990024]"
                />
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <p className="text-xs sm:text-sm font-bold text-[#0a0a0a] flex items-center gap-1.5 sm:gap-2">
                      <Banknote className="size-4 text-emerald-600 shrink-0" />
                      <span>Cash on Delivery (COD)</span>
                    </p>
                    <span className="text-[10px] font-bold text-[#737069] bg-black/5 px-2 py-0.5 rounded-full shrink-0">
                      Pay at Doorstep
                    </span>
                  </div>
                  <p className="text-xs text-[#737069] leading-relaxed">
                    Pay cash or UPI scan when your order arrives at your doorstep.
                  </p>
                </div>
              </label>
            </div>
          </section>

          {/* Delivery Instructions */}
          <section className="rounded-2xl sm:rounded-3xl border border-[#e7e5df] bg-white p-4 sm:p-6 lg:p-8 shadow-sm">
            <h2 className="text-base sm:text-lg font-bold text-[#0a0a0a] border-b border-[#e7e5df] pb-3 sm:pb-4">
              Delivery Notes (Optional)
            </h2>
            <div className="mt-3.5 sm:mt-4">
              <textarea
                value={deliveryInstructions}
                onChange={(e) => setDeliveryInstructions(e.target.value)}
                placeholder="e.g. Leave with security guard, gate code #1234, ring doorbell twice"
                rows={2}
                className="w-full rounded-xl border border-[#e7e5df] p-3 text-xs sm:text-sm text-[#121212] outline-none transition focus:border-[#990024]"
              />
            </div>
          </section>
        </div>

        {/* Right Column: Order Summary & Coupon */}
        <aside className="min-w-0 space-y-5 sm:space-y-6 lg:sticky lg:top-24">
          {/* Coupon Code Section */}
          <div className="rounded-2xl sm:rounded-3xl border border-[#e7e5df] bg-white p-4 sm:p-6 shadow-sm">
            <h3 className="text-sm sm:text-base font-bold text-[#0a0a0a] flex items-center gap-2">
              <Tag className="size-4 text-[#990024] shrink-0" /> Promotional Coupon
            </h3>

            <form onSubmit={handleApplyCoupon} className="mt-3.5 sm:mt-4 flex items-center gap-2">
              <input
                type="text"
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                placeholder="Enter promo code (e.g. SAVE50)"
                className="h-10 sm:h-11 min-w-0 flex-1 rounded-xl border border-[#e7e5df] bg-white px-3 text-xs uppercase font-semibold outline-none focus:border-[#990024]"
              />
              <Button
                type="submit"
                variant="primary"
                size="sm"
                className="h-10 sm:h-11 px-4 shrink-0"
                disabled={couponLoading || !couponCode.trim()}
              >
                {couponLoading ? 'Checking…' : 'Apply'}
              </Button>
            </form>

            {appliedCoupon ? (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#edf7ed] border border-[#c8e6c9] p-3 text-xs text-[#1e7041]">
                <span>
                  Code <strong>{appliedCoupon.coupon?.code}</strong> applied!
                </span>
                <span className="font-bold">
                  -{formatINRFromPaise(discountPaise)}
                </span>
              </div>
            ) : null}
          </div>

          {/* Pricing Summary */}
          <div className="rounded-2xl sm:rounded-3xl border border-[#e7e5df] bg-white p-4 sm:p-6 lg:p-8 shadow-sm">
            <h3 className="text-base sm:text-lg font-black text-[#0a0a0a]">Order Breakdown</h3>

            <div className="mt-4 sm:mt-5 space-y-2.5 sm:space-y-3 border-b border-[#e7e5df] pb-4 sm:pb-5 text-xs sm:text-sm">
              <div className="flex justify-between gap-2 text-[#575550]">
                <span>Items Subtotal ({cart.items.length})</span>
                <span className="font-semibold text-[#0a0a0a] shrink-0">
                  {formatINRFromPaise(cart.subtotal)}
                </span>
              </div>

              <div className="flex justify-between gap-2 text-[#575550]">
                <span>Delivery & Logistics</span>
                <span className="font-semibold text-[#0a0a0a] shrink-0">
                  {deliveryFeePaise > 0 ? formatINRFromPaise(deliveryFeePaise) : 'FREE'}
                </span>
              </div>

              {platformFeePaise > 0 && (
                <div className="flex justify-between gap-2 text-[#575550]">
                  <span>Marketplace Handling Fee</span>
                  <span className="font-semibold text-[#0a0a0a] shrink-0">
                    {formatINRFromPaise(platformFeePaise)}
                  </span>
                </div>
              )}

              {packagingFeePaise > 0 && (
                <div className="flex justify-between gap-2 text-[#575550]">
                  <span>Packaging Charges</span>
                  <span className="font-semibold text-[#0a0a0a] shrink-0">
                    {formatINRFromPaise(packagingFeePaise)}
                  </span>
                </div>
              )}

              {discountPaise > 0 && (
                <div className="flex justify-between gap-2 text-[#1e7041] font-semibold">
                  <span>Promotional Discount</span>
                  <span className="shrink-0">-{formatINRFromPaise(discountPaise)}</span>
                </div>
              )}
            </div>

            <div className="mt-4 sm:mt-5 flex justify-between items-baseline gap-2 text-lg sm:text-xl font-black text-[#0a0a0a]">
              <span>Final Total</span>
              <span className="shrink-0">{formatINRFromPaise(grandTotalPaise)}</span>
            </div>

            <Button
              variant="primary"
              size="lg"
              className="mt-5 sm:mt-6 w-full h-12 sm:h-13 text-sm sm:text-base font-bold shadow-md cursor-pointer"
              disabled={submitting}
              onClick={handlePlaceOrder}
            >
              {submitting
                ? 'Processing…'
                : paymentMethod === 'ONLINE'
                ? `Pay ${formatINRFromPaise(grandTotalPaise)} Online`
                : 'Confirm & Place COD Order'}
            </Button>

            <div className="mt-3.5 sm:mt-4 flex items-center justify-center gap-1.5 text-[11px] sm:text-xs text-[#737069]">
              <Lock className="size-3.5 text-[#0a0a0a] shrink-0" />
              <span>Certified 256-bit encrypted checkout</span>
            </div>
          </div>
        </aside>
      </div>

      {/* Mobile Sticky Bottom Checkout Bar */}
      <div className="fixed bottom-0 inset-x-0 z-40 lg:hidden bg-white/95 backdrop-blur-md border-t border-[#e7e5df] px-4 py-3 shadow-[0_-4px_16px_rgba(0,0,0,0.08)]">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#737069]">
              Total Payable
            </p>
            <p className="text-lg font-black text-[#0a0a0a] leading-tight">
              {formatINRFromPaise(grandTotalPaise)}
            </p>
          </div>
          <Button
            variant="primary"
            size="md"
            className="h-11 px-5 text-xs sm:text-sm font-bold shadow-md shrink-0 cursor-pointer"
            disabled={submitting}
            onClick={handlePlaceOrder}
          >
            {submitting
              ? 'Processing…'
              : paymentMethod === 'ONLINE'
              ? `Pay ${formatINRFromPaise(grandTotalPaise)}`
              : 'Place COD Order'}
          </Button>
        </div>
      </div>
    </div>
  )
}
