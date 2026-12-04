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
  Sparkles,
} from 'lucide-react'
import { checkoutApi, ordersApi, usersApi, couponsApi, paymentsApi } from '@/api'
import { useRequireAuth } from '@/hooks/useRequireAuth'
import { useCartStore } from '@/stores/cart.store'
import { useUiStore } from '@/stores/ui.store'
import { formatINRFromPaise } from '@/utils/money'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Spinner } from '@/components/ui/Spinner'
import { EmptyState } from '@/components/ui/EmptyState'
import { validatePincode, validateRequired } from '@/utils/validators'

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
  const [addressForm, setAddressForm] = useState({
    label: 'Home',
    line1: '',
    line2: '',
    city: 'New Delhi',
    state: 'Delhi',
    pincode: '110001',
  })
  const [addressErrors, setAddressErrors] = useState({})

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

  async function handleSaveAddress(e) {
    e.preventDefault()
    setAddressErrors({})

    const errors = {}
    const lineErr = validateRequired(addressForm.line1, 'Address line')
    if (lineErr) errors.line1 = lineErr

    const cityErr = validateRequired(addressForm.city, 'City')
    if (cityErr) errors.city = cityErr

    const pinErr = validatePincode(addressForm.pincode)
    if (pinErr) errors.pincode = pinErr

    if (Object.keys(errors).length > 0) {
      setAddressErrors(errors)
      return
    }

    try {
      const newAddress = await usersApi.addAddress({
        label: addressForm.label,
        line1: addressForm.line1.trim(),
        line2: addressForm.line2.trim(),
        city: addressForm.city.trim(),
        state: addressForm.state.trim(),
        pincode: addressForm.pincode.trim(),
        location: { type: 'Point', coordinates: [77.209, 28.6139] },
      })
      setAddresses((prev) => [...prev, newAddress])
      setSelectedAddress(newAddress)
      setShowAddressForm(false)
      toast('Delivery address saved', 'success')
    } catch (err) {
      toast(err.message, 'error')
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
          })),
          paymentMethod,
          address: commonAddress,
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

      const orderId =
        orderResult?.orders?.[0]?._id ||
        orderResult?.order?._id ||
        orderResult?._id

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

        const scriptLoaded = await loadRazorpayScript()

        if (scriptLoaded && window.Razorpay && razorpayOrderId) {
          const options = {
            key: razorpayKey,
            amount: grandTotalPaise,
            currency: 'INR',
            name: 'Vendra',
            description: `Order Payment (#${orderResult?.orders?.[0]?.orderNumber || orderResult?.order?.orderNumber || 'New'})`,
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
                if (orderId) navigate(`/orders/${orderId}`)
                else navigate('/orders')
              },
            },
            handler: async (response) => {
              try {
                await paymentsApi.confirmPayment({
                  razorpay_order_id: response.razorpay_order_id,
                  razorpay_payment_id: response.razorpay_payment_id,
                  razorpay_signature: response.razorpay_signature,
                  orderId,
                  sessionId: orderResult?.session?._id,
                })
                await clearCart()
                toast('Payment verified! Order placed successfully.', 'success')
                if (orderId) navigate(`/orders/${orderId}`)
                else navigate('/orders')
              } catch (confirmErr) {
                toast(confirmErr.message || 'Payment verification failed', 'error')
                if (orderId) navigate(`/orders/${orderId}`)
                else navigate('/orders')
              }
            },
          }

          const rzp = new window.Razorpay(options)
          rzp.on('payment.failed', function (resp) {
            setSubmitting(false)
            toast(`Payment failed: ${resp.error.description || resp.error.reason}`, 'error')
            if (orderId) navigate(`/orders/${orderId}`)
            else navigate('/orders')
          })
          rzp.open()
          return
        } else {
          // If Razorpay SDK not available (e.g. adblocker or test mode), still place order
          await clearCart()
          toast('Order registered! Please complete payment.', 'info')
          if (orderId) navigate(`/orders/${orderId}`)
          else navigate('/orders')
        }
      } else {
        // ── Handle COD (Cash / Pay on Delivery) ──
        await clearCart()
        toast('Order placed successfully! Pay on delivery.', 'success')
        if (orderId) {
          navigate(`/orders/${orderId}`)
        } else {
          navigate('/orders')
        }
      }
    } catch (err) {
      toast(err.message || 'Failed to place order', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="container-app py-10 animate-rise">
      <div className="mb-8 border-b border-[#e7e5df] pb-6">
        <span className="text-xs font-bold uppercase tracking-wider text-[#737069]">
          Secure Checkout
        </span>
        <h1 className="mt-1 text-3xl font-black text-[#0a0a0a]">
          Review & Place Order
        </h1>
      </div>

      <div className="grid gap-10 lg:grid-cols-[1.3fr_0.7fr]">
        {/* Left Column: Address, Payment, Instructions */}
        <div className="space-y-8">
          {/* Delivery Address Section */}
          <section className="rounded-3xl border border-[#e7e5df] bg-white p-6 sm:p-8 shadow-sm">
            <div className="flex items-center justify-between border-b border-[#e7e5df] pb-4">
              <div className="flex items-center gap-2">
                <MapPin className="size-5 text-[#0a0a0a]" />
                <h2 className="text-lg font-bold text-[#0a0a0a]">
                  Delivery Address
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowAddressForm(!showAddressForm)}
                className="text-xs font-bold text-[#990024] hover:underline uppercase tracking-wider cursor-pointer"
              >
                {showAddressForm ? 'Cancel' : '+ Add New Address'}
              </button>
            </div>

            {/* Address Creation Form */}
            {showAddressForm ? (
              <form onSubmit={handleSaveAddress} className="mt-6 space-y-4 rounded-2xl bg-[#faf9f5] border border-[#e7e5df] p-5">
                <h3 className="text-sm font-bold text-[#0a0a0a]">New Address Details</h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label="Label"
                    value={addressForm.label}
                    onChange={(e) => setAddressForm({ ...addressForm, label: e.target.value })}
                    placeholder="Home, Office, Studio"
                  />
                  <Input
                    label="Pincode"
                    value={addressForm.pincode}
                    onChange={(e) => setAddressForm({ ...addressForm, pincode: e.target.value })}
                    placeholder="6-digit pincode"
                    error={addressErrors.pincode}
                    required
                  />
                </div>
                <Input
                  label="Street Address / Building"
                  value={addressForm.line1}
                  onChange={(e) => setAddressForm({ ...addressForm, line1: e.target.value })}
                  placeholder="House/Flat No., Road, Landmark"
                  error={addressErrors.line1}
                  required
                />
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label="City"
                    value={addressForm.city}
                    onChange={(e) => setAddressForm({ ...addressForm, city: e.target.value })}
                    error={addressErrors.city}
                    required
                  />
                  <Input
                    label="State"
                    value={addressForm.state}
                    onChange={(e) => setAddressForm({ ...addressForm, state: e.target.value })}
                    required
                  />
                </div>
                <Button type="submit" variant="primary" size="md">
                  Save and Use Address
                </Button>
              </form>
            ) : null}

            {/* Existing Addresses List */}
            <div className="mt-5 space-y-3">
              {addresses.map((addr) => {
                const addrId = addr._id || addr.id
                const isSelected = (selectedAddress?._id || selectedAddress?.id) === addrId

                return (
                  <button
                    key={addrId}
                    type="button"
                    onClick={() => setSelectedAddress(addr)}
                    className={`w-full rounded-2xl border p-4 text-left transition cursor-pointer ${
                      isSelected
                        ? 'border-[#990024] bg-[#fdf2f4]/40 ring-1 ring-[#990024]'
                        : 'border-[#e7e5df] bg-white hover:border-[#737069]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <p className="font-bold text-sm text-[#0a0a0a] flex items-center gap-2">
                        <MapPin className="size-4 text-[#990024]" />
                        {addr.label || 'Delivery Address'}
                      </p>
                      {isSelected ? (
                        <span className="flex items-center gap-1 text-xs font-bold text-[#990024]">
                          <CheckCircle2 className="size-4" /> Selected
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-sm text-[#575550]">
                      {addr.line1}
                      {addr.line2 ? `, ${addr.line2}` : ''}, {addr.city}, {addr.state} — {addr.pincode}
                    </p>
                  </button>
                )
              })}

              {!addresses.length && !showAddressForm ? (
                <div className="rounded-xl border border-dashed border-[#e7e5df] p-6 text-center text-sm text-[#737069]">
                  No addresses saved yet. Click "+ Add New Address" above.
                </div>
              ) : null}
            </div>
          </section>

          {/* Payment Method Selection: Online vs COD */}
          <section className="rounded-3xl border border-[#e7e5df] bg-white p-6 sm:p-8 shadow-sm">
            <div className="flex items-center justify-between border-b border-[#e7e5df] pb-4">
              <h2 className="text-lg font-bold text-[#0a0a0a]">
                Select Payment Method
              </h2>
              <span className="flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200/60">
                <ShieldCheck className="size-3.5" /> 100% Secure
              </span>
            </div>

            <div className="mt-5 space-y-3.5">
              {/* Option 1: Online Payment (UPI, Cards, NetBanking via Razorpay) */}
              <label
                className={`flex cursor-pointer items-start gap-4 rounded-2xl border p-4 sm:p-5 transition ${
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
                  className="mt-1 accent-[#990024]"
                />
                <div className="flex-1 space-y-1">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-bold text-[#0a0a0a] flex items-center gap-2">
                      <CreditCard className="size-4 text-[#990024]" />
                      Online Payment (UPI, Cards, NetBanking)
                    </p>
                    <span className="text-[10px] font-black uppercase tracking-wider text-[#990024] bg-[#990024]/10 px-2 py-0.5 rounded-full">
                      Recommended
                    </span>
                  </div>
                  <p className="text-xs text-[#737069]">
                    Instant payment via Google Pay, PhonePe, Paytm, UPI, Credit/Debit Cards, or NetBanking. Fast dispatch & priority handling.
                  </p>
                  <div className="pt-1 flex items-center gap-2 text-[10px] font-semibold text-[#5c5658]">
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
                className={`flex cursor-pointer items-start gap-4 rounded-2xl border p-4 sm:p-5 transition ${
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
                  className="mt-1 accent-[#990024]"
                />
                <div className="flex-1 space-y-1">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-bold text-[#0a0a0a] flex items-center gap-2">
                      <Banknote className="size-4 text-emerald-600" />
                      Cash on Delivery (COD)
                    </p>
                    <span className="text-[10px] font-bold text-[#737069] bg-black/5 px-2 py-0.5 rounded-full">
                      Pay at Doorstep
                    </span>
                  </div>
                  <p className="text-xs text-[#737069]">
                    Pay cash or UPI scan when your order arrives at your doorstep.
                  </p>
                </div>
              </label>
            </div>
          </section>

          {/* Delivery Instructions */}
          <section className="rounded-3xl border border-[#e7e5df] bg-white p-6 sm:p-8 shadow-sm">
            <h2 className="text-lg font-bold text-[#0a0a0a] border-b border-[#e7e5df] pb-4">
              Delivery Notes (Optional)
            </h2>
            <div className="mt-4">
              <textarea
                value={deliveryInstructions}
                onChange={(e) => setDeliveryInstructions(e.target.value)}
                placeholder="e.g. Leave with security guard, gate code #1234, ring doorbell twice"
                rows={2}
                className="w-full rounded-xl border border-[#e7e5df] p-3 text-sm text-[#121212] outline-none transition focus:border-[#990024]"
              />
            </div>
          </section>
        </div>

        {/* Right Column: Order Summary & Coupon */}
        <aside className="space-y-6">
          {/* Coupon Code Section */}
          <div className="rounded-3xl border border-[#e7e5df] bg-white p-6 shadow-sm">
            <h3 className="text-base font-bold text-[#0a0a0a] flex items-center gap-2">
              <Tag className="size-4 text-[#990024]" /> Promotional Coupon
            </h3>

            <form onSubmit={handleApplyCoupon} className="mt-4 flex gap-2">
              <input
                type="text"
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                placeholder="Enter promo code (e.g. SAVE50)"
                className="h-11 flex-1 rounded-xl border border-[#e7e5df] bg-white px-3 text-xs uppercase font-semibold outline-none focus:border-[#990024]"
              />
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={couponLoading || !couponCode.trim()}
              >
                {couponLoading ? 'Checking…' : 'Apply'}
              </Button>
            </form>

            {appliedCoupon ? (
              <div className="mt-3 flex items-center justify-between rounded-xl bg-[#edf7ed] border border-[#c8e6c9] p-3 text-xs text-[#1e7041]">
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
          <div className="rounded-3xl border border-[#e7e5df] bg-white p-6 sm:p-8 shadow-sm">
            <h3 className="text-lg font-black text-[#0a0a0a]">Order Breakdown</h3>

            <div className="mt-5 space-y-3 border-b border-[#e7e5df] pb-5 text-sm">
              <div className="flex justify-between text-[#575550]">
                <span>Items Subtotal ({cart.items.length})</span>
                <span className="font-semibold text-[#0a0a0a]">
                  {formatINRFromPaise(cart.subtotal)}
                </span>
              </div>

              <div className="flex justify-between text-[#575550]">
                <span>Delivery & Logistics</span>
                <span className="font-semibold text-[#0a0a0a]">
                  {deliveryFeePaise > 0 ? formatINRFromPaise(deliveryFeePaise) : 'FREE'}
                </span>
              </div>

              {platformFeePaise > 0 && (
                <div className="flex justify-between text-[#575550]">
                  <span>Marketplace Handling Fee</span>
                  <span className="font-semibold text-[#0a0a0a]">
                    {formatINRFromPaise(platformFeePaise)}
                  </span>
                </div>
              )}

              {packagingFeePaise > 0 && (
                <div className="flex justify-between text-[#575550]">
                  <span>Packaging Charges</span>
                  <span className="font-semibold text-[#0a0a0a]">
                    {formatINRFromPaise(packagingFeePaise)}
                  </span>
                </div>
              )}

              {discountPaise > 0 && (
                <div className="flex justify-between text-[#1e7041] font-semibold">
                  <span>Promotional Discount</span>
                  <span>-{formatINRFromPaise(discountPaise)}</span>
                </div>
              )}
            </div>

            <div className="mt-5 flex justify-between text-xl font-black text-[#0a0a0a]">
              <span>Final Total</span>
              <span>{formatINRFromPaise(grandTotalPaise)}</span>
            </div>

            <Button
              variant="primary"
              size="lg"
              className="mt-6 w-full h-13 text-base font-bold shadow-md cursor-pointer"
              disabled={submitting || !selectedAddress}
              onClick={handlePlaceOrder}
            >
              {submitting
                ? 'Processing…'
                : paymentMethod === 'ONLINE'
                ? `Pay ${formatINRFromPaise(grandTotalPaise)} Online`
                : 'Confirm & Place COD Order'}
            </Button>

            <div className="mt-4 flex items-center justify-center gap-1.5 text-xs text-[#737069]">
              <Lock className="size-3.5 text-[#0a0a0a]" />
              <span>Certified 256-bit encrypted checkout</span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}
