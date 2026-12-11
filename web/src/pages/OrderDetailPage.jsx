import { useEffect, useState } from 'react'
import { Link, useParams, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  Download,
  ExternalLink,
  MapPin,
  RotateCcw,
  Star,
  Truck,
  XCircle,
} from 'lucide-react'
import { ordersApi, reviewsApi } from '@/api'
import { useRequireAuth } from '@/hooks/useRequireAuth'
import { useUiStore } from '@/stores/ui.store'
import { formatINRFromPaise } from '@/utils/money'
import { Spinner } from '@/components/ui/Spinner'
import { EmptyState } from '@/components/ui/EmptyState'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'

const STATUS_STEPS = [
  { key: 'PLACED', label: 'Order Placed' },
  { key: 'CONFIRMED', label: 'Confirmed' },
  { key: 'PACKED', label: 'Packed' },
  { key: 'SHIPPED', label: 'Shipped' },
  { key: 'DELIVERED', label: 'Delivered' },
]

function normalizeStepKey(status) {
  const s = String(status || 'PLACED').toUpperCase()
  if (s === 'ACCEPTED') return 'CONFIRMED'
  if (['PREPARING', 'READY', 'READY_FOR_PICKUP'].includes(s)) return 'PACKED'
  if (s === 'OUT_FOR_DELIVERY') return 'SHIPPED'
  return s
}

export function OrderDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { ready } = useRequireAuth()
  const toast = useUiStore((s) => s.toast)

  const [order, setOrder] = useState(null)
  const [loading, setLoading] = useState(true)
  const [cancelling, setCancelling] = useState(false)
  const [showCancelModal, setShowCancelModal] = useState(false)
  const [cancelReason, setCancelReason] = useState('')
  const [showReturnModal, setShowReturnModal] = useState(false)
  const [returnReason, setReturnReason] = useState('')
  const [requestingReturn, setRequestingReturn] = useState(false)
  const [downloadingInvoice, setDownloadingInvoice] = useState(false)
  const [showReviewModal, setShowReviewModal] = useState(false)
  const [reviewRating, setReviewRating] = useState(5)
  const [reviewText, setReviewText] = useState('')
  const [submittingReview, setSubmittingReview] = useState(false)
  const [reviewSubmitted, setReviewSubmitted] = useState(false)

  useEffect(() => {
    if (!ready) return
    let active = true

    ordersApi
      .get(id)
      .then((ord) => {
        if (active) setOrder(ord?.order || ord)
      })
      .catch((err) => {
        if (active) toast(err.message, 'error')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [id, ready, toast])

  if (!ready || loading) {
    return (
      <div className="container-app flex min-h-[50vh] items-center justify-center py-24">
        <Spinner className="size-8 text-[#0a0a0a]" />
      </div>
    )
  }

  if (!order) {
    return (
      <div className="container-app py-16">
        <EmptyState
          title="Order not found"
          description="Could not locate this order in your purchase records."
          actionLabel="View all orders"
          onAction={() => navigate('/orders')}
        />
      </div>
    )
  }

  const status = String(order.orderStatus || order.status || 'PLACED').toUpperCase()
  const isCancelled = status === 'CANCELLED' || status === 'REJECTED'
  const isDelivered = status === 'DELIVERED'
  const canCancel = ['PLACED', 'PAYMENT_PENDING', 'CONFIRMED'].includes(status)
  const canRequestReturn = isDelivered && (!order.returnRequest?.status || order.returnRequest.status === 'NONE')

  const totalPaise =
    order.pricing?.totalPaise ??
    order.totalAmount ??
    order.grandTotal ??
    0
  const taxPaise = order.pricing?.taxPaise ?? 0
  const subtotalPaise =
    order.subtotal ??
    order.pricing?.itemsPaise ??
    order.pricing?.subtotalPaise ??
    (order.items || []).reduce((s, i) => {
      const qty = i.quantity || 1
      const unitPaise =
        i.pricePaise != null
          ? Number(i.pricePaise)
          : i.totalPaise != null
          ? Math.round(Number(i.totalPaise) / qty)
          : Number(i.price || 0) * 100
      return s + unitPaise * qty
    }, 0)
  const deliveryPaise = order.deliveryFeePaise ?? order.deliveryFee ?? order.pricing?.deliveryPaise ?? order.fees?.deliveryFeePaise ?? 0
  const platformPaise = order.platformFeePaise ?? order.fees?.platformFeePaise ?? 0
  const discountPaise = order.discountAmount ?? order.pricing?.discountPaise ?? 0

  async function handleCancelOrder() {
    setCancelling(true)
    try {
      await ordersApi.cancel(id, {
        cancellationReason: cancelReason.trim() || 'Cancelled by customer',
      })
      toast('Order cancelled successfully', 'info')
      setShowCancelModal(false)
      // Refresh order details
      const updated = await ordersApi.get(id)
      setOrder(updated?.order || updated)
    } catch (err) {
      toast(err.message || 'Could not cancel order', 'error')
    } finally {
      setCancelling(false)
    }
  }

  async function handleRequestReturn() {
    if (returnReason.trim().length < 3) {
      toast('Please enter a reason for returning this order', 'error')
      return
    }
    setRequestingReturn(true)
    try {
      const updated = await ordersApi.requestReturn(id, { reason: returnReason.trim() })
      setOrder(updated?.order || updated)
      setShowReturnModal(false)
      setReturnReason('')
      toast('Return request submitted to seller', 'success')
    } catch (err) {
      toast(err.message || 'Could not submit return request', 'error')
    } finally {
      setRequestingReturn(false)
    }
  }

  async function handleDownloadInvoice() {
    setDownloadingInvoice(true)
    try {
      const blob = await ordersApi.downloadInvoice(id)
      const url = window.URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }))
      const a = document.createElement('a')
      a.href = url
      a.download = `invoice-${order.orderNumber || id}.pdf`
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.URL.revokeObjectURL(url)
    } catch (err) {
      toast(err.message || 'Could not download invoice', 'error')
    } finally {
      setDownloadingInvoice(false)
    }
  }

  async function handleSubmitReview() {
    setSubmittingReview(true)
    try {
      await reviewsApi.create({
        orderId: id,
        rating: reviewRating,
        text: reviewText.trim(),
      })
      toast('Thank you! Your review has been published.', 'success')
      setShowReviewModal(false)
      setReviewSubmitted(true)
    } catch (err) {
      toast(err.message || 'Could not submit review', 'error')
    } finally {
      setSubmittingReview(false)
    }
  }

  return (
    <div className="container-app max-w-4xl py-10 animate-rise">
      <Link
        to="/orders"
        className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-[#737069] hover:text-[#0a0a0a]"
      >
        <ArrowLeft className="size-4" /> Back to Orders
      </Link>

      <div className="bg-white py-2">
        {/* Header Summary */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#e7e5df] pb-6">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#737069]">
              Order #{String(id).slice(-8)}
            </span>
            <h1 className="mt-1 text-2xl font-black text-[#0a0a0a] sm:text-3xl">
              {order.restaurant?.name || order.vendor?.name || 'Vendra Storefront'}
            </h1>
            <p className="mt-1 text-xs text-[#737069]">
              Placed on {new Date(order.createdAt || Date.now()).toLocaleString('en-IN')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Badge tone={isCancelled ? 'nonveg' : isDelivered ? 'veg' : 'warn'}>
              {status.replace(/_/g, ' ')}
            </Badge>

            {!isCancelled ? (
              <Button
                variant="outline"
                size="sm"
                disabled={downloadingInvoice}
                onClick={handleDownloadInvoice}
                className="text-xs inline-flex items-center gap-1.5"
              >
                <Download className="size-3.5" />
                {downloadingInvoice ? 'Downloading…' : 'Invoice PDF'}
              </Button>
            ) : null}

            {isDelivered && !reviewSubmitted ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowReviewModal(true)}
                className="text-xs inline-flex items-center gap-1.5"
              >
                <Star className="size-3.5 text-amber-500" />
                Write Review
              </Button>
            ) : null}

            {canCancel ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowCancelModal(true)}
                className="text-xs border-[#b82828] text-[#b82828] hover:bg-[#b82828] hover:text-white"
              >
                Cancel Order
              </Button>
            ) : null}

            {canRequestReturn ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowReturnModal(true)}
                className="text-xs inline-flex items-center gap-1.5"
              >
                <RotateCcw className="size-3.5" />
                Request Return
              </Button>
            ) : null}
          </div>
        </div>

        {/* Live Status Tracker */}
        <div className="my-8 rounded-2xl bg-[#faf9f5] border border-[#e7e5df] p-6">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#737069] mb-4">
            Live Order Status
          </h2>

          {isCancelled ? (
            <div className="flex items-center gap-3 text-[#b82828]">
              <XCircle className="size-6 shrink-0" />
              <div>
                <p className="font-bold text-sm">Order Cancelled</p>
                <p className="text-xs text-[#737069]">
                  {order.cancellationReason || 'This order was cancelled.'}
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {STATUS_STEPS.map((step, idx) => {
                const activeStepKey = normalizeStepKey(status)
                const currentIdx = STATUS_STEPS.findIndex((s) => s.key === activeStepKey)
                const isPassed = currentIdx >= idx
                const isCurrent = step.key === activeStepKey

                return (
                  <div
                    key={step.key}
                    className={`rounded-xl border p-3 text-center transition ${
                      isCurrent
                        ? 'border-[#0a0a0a] bg-white font-bold text-[#0a0a0a] shadow-sm'
                        : isPassed
                        ? 'border-[#e7e5df] bg-white text-[#0a0a0a]'
                        : 'border-transparent text-[#99958d]'
                    }`}
                  >
                    <div className="mx-auto mb-2 grid size-7 place-items-center rounded-full bg-[#faf9f5] text-xs">
                      {isPassed ? '✓' : idx + 1}
                    </div>
                    <p className="text-xs leading-snug">{step.label}</p>
                  </div>
                )
              })}
            </div>
          )}

          {(order.shipping?.carrier || order.shipping?.trackingNumber) ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e7e5df] bg-white px-4 py-3 text-xs">
              <div className="flex items-center gap-2.5 text-[#0a0a0a]">
                <Truck className="size-4 text-[#0d9488] shrink-0" />
                <span>
                  Courier: <strong>{order.shipping.carrier || 'Standard'}</strong>
                  {order.shipping.trackingNumber ? (
                    <> • AWB: <span className="font-mono font-bold">{order.shipping.trackingNumber}</span></>
                  ) : null}
                </span>
              </div>
              {order.shipping.trackingUrl ? (
                <a
                  href={order.shipping.trackingUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-bold text-[#2874f0] hover:underline"
                >
                  Track Shipment <ExternalLink className="size-3" />
                </a>
              ) : null}
            </div>
          ) : null}

          {order.returnRequest?.status && order.returnRequest.status !== 'NONE' ? (
            <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
              <p className="font-bold">
                Return Status: {order.returnRequest.status}
              </p>
              {order.returnRequest.reason ? (
                <p className="mt-0.5 text-[11px]">Reason: {order.returnRequest.reason}</p>
              ) : null}
              {order.refund?.status && order.refund.status !== 'NONE' ? (
                <p className="mt-0.5 text-[11px] font-semibold">
                  Refund: {order.refund.status} ({formatINRFromPaise(order.refund.amountPaise || 0)})
                </p>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Order Items Table */}
        <div className="border-t border-[#e7e5df] pt-6">
          <h2 className="text-base font-bold text-[#0a0a0a] mb-4">
            Items in this Order ({order.items?.length || 0})
          </h2>

          <div className="divide-y divide-[#e7e5df]">
            {(order.items || []).map((item, idx) => {
              const name = item.name || item.itemId?.name || item.menuItem?.name || 'Item'
              const qty = item.quantity || 1
              const pricePaise =
                item.pricePaise != null
                  ? Number(item.pricePaise)
                  : item.totalPaise != null
                  ? Math.round(Number(item.totalPaise) / qty)
                  : Number(item.price || 0) * 100

              return (
                <div key={idx} className="flex items-center justify-between py-3.5">
                  <div>
                    <p className="font-bold text-sm text-[#0a0a0a]">{name}</p>
                    <p className="text-xs text-[#737069]">
                      Qty: {qty} × {formatINRFromPaise(pricePaise)}
                    </p>
                  </div>
                  <span className="font-bold text-sm text-[#0a0a0a]">
                    {formatINRFromPaise(pricePaise * qty)}
                  </span>
                </div>
              )
            })}
          </div>
        </div>

        {/* Delivery Address & Fee Breakdown */}
        <div className="mt-8 grid gap-6 border-t border-[#e7e5df] pt-6 sm:grid-cols-2">
          {/* Address */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#737069] mb-2 flex items-center gap-1.5">
              <MapPin className="size-3.5" /> Delivery Address
            </h3>
            <p className="text-sm text-[#575550]">
              {order.deliveryAddress?.line1 || order.deliveryAddress?.street || 'Customer Address'}
              {order.deliveryAddress?.line2 ? `, ${order.deliveryAddress?.line2}` : ''}
              <br />
              {order.deliveryAddress?.city}
              {order.deliveryAddress?.district ? `, ${order.deliveryAddress.district}` : ''},{' '}
              {order.deliveryAddress?.state} —{' '}
              {order.deliveryAddress?.pincode || order.deliveryAddress?.postalCode}
            </p>
          </div>

          {/* Pricing Breakdown */}
          <div className="rounded-2xl bg-[#faf9f5] border border-[#e7e5df] p-4 text-xs space-y-2">
            <div className="flex justify-between text-[#575550]">
              <span>Items Total</span>
              <span className="font-semibold">{formatINRFromPaise(subtotalPaise)}</span>
            </div>
            <div className="flex justify-between text-[#575550]">
              <span>Delivery Fee</span>
              <span className="font-semibold">{formatINRFromPaise(deliveryPaise)}</span>
            </div>
            <div className="flex justify-between text-[#575550]">
              <span>Platform Fee</span>
              <span className="font-semibold">{formatINRFromPaise(platformPaise)}</span>
            </div>
            {taxPaise > 0 ? (
              <div className="flex justify-between text-[#575550]">
                <span>GST / Tax</span>
                <span className="font-semibold">{formatINRFromPaise(taxPaise)}</span>
              </div>
            ) : null}
            {discountPaise > 0 ? (
              <div className="flex justify-between text-[#1e7041]">
                <span>Discount</span>
                <span className="font-semibold">-{formatINRFromPaise(discountPaise)}</span>
              </div>
            ) : null}
            <div className="flex justify-between border-t border-[#e7e5df] pt-2 text-sm font-black text-[#0a0a0a]">
              <span>Total Paid / Payable</span>
              <span>{formatINRFromPaise(totalPaise)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Cancel Order Modal */}
      {showCancelModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl animate-rise">
            <h3 className="text-lg font-bold text-[#0a0a0a]">Cancel Order</h3>
            <p className="mt-1 text-xs text-[#737069]">
              Are you sure you want to cancel this order? Please tell us why.
            </p>

            <textarea
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="e.g. Ordered by mistake, wrong address, changed mind"
              rows={3}
              className="mt-4 w-full rounded-xl border border-[#e7e5df] p-3 text-sm text-[#121212] outline-none focus:border-[#0a0a0a]"
            />

            <div className="mt-5 flex justify-end gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowCancelModal(false)}
              >
                Keep Order
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={cancelling}
                onClick={handleCancelOrder}
                className="bg-[#b82828] border-[#b82828] hover:bg-[#991b1b]"
              >
                {cancelling ? 'Cancelling…' : 'Confirm Cancel'}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Return Request Modal */}
      {showReturnModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl animate-rise">
            <h3 className="text-lg font-bold text-[#0a0a0a]">Request Return</h3>
            <p className="mt-1 text-xs text-[#737069]">
              Describe why you would like to return items from this order.
            </p>
            <textarea
              value={returnReason}
              onChange={(e) => setReturnReason(e.target.value)}
              placeholder="e.g. Wrong size, damaged item, quality issue"
              rows={3}
              className="mt-4 w-full rounded-xl border border-[#e7e5df] p-3 text-sm text-[#121212] outline-none focus:border-[#0a0a0a]"
            />
            <div className="mt-5 flex justify-end gap-3">
              <Button variant="outline" size="sm" onClick={() => setShowReturnModal(false)}>
                Close
              </Button>
              <Button variant="primary" size="sm" disabled={requestingReturn} onClick={handleRequestReturn}>
                {requestingReturn ? 'Submitting…' : 'Submit Return'}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Review Modal */}
      {showReviewModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl animate-rise">
            <h3 className="text-lg font-bold text-[#0a0a0a]">Rate &amp; Review Order</h3>
            <p className="mt-1 text-xs text-[#737069]">
              Share your experience with {order.vendorId?.name || order.restaurant?.name || 'this store'}.
            </p>
            <div className="mt-4 flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setReviewRating(star)}
                  className="p-1 cursor-pointer"
                >
                  <Star
                    className={`size-7 ${
                      star <= reviewRating ? 'fill-amber-400 text-amber-400' : 'text-slate-200'
                    }`}
                  />
                </button>
              ))}
            </div>
            <textarea
              value={reviewText}
              onChange={(e) => setReviewText(e.target.value)}
              placeholder="Write about product quality, packaging, or delivery..."
              rows={3}
              className="mt-4 w-full rounded-xl border border-[#e7e5df] p-3 text-sm text-[#121212] outline-none focus:border-[#0a0a0a]"
            />
            <div className="mt-5 flex justify-end gap-3">
              <Button variant="outline" size="sm" onClick={() => setShowReviewModal(false)}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" disabled={submittingReview} onClick={handleSubmitReview}>
                {submittingReview ? 'Submitting…' : 'Submit Review'}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
