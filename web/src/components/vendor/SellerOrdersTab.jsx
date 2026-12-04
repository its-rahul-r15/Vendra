import { useEffect, useState } from 'react'
import { Eye, RefreshCw, Search, Truck, X } from 'lucide-react'
import { vendorsApi } from '@/api'
import { useUiStore } from '@/stores/ui.store'
import { formatINRFromPaise } from '@/utils/money'
import { Spinner } from '@/components/ui/Spinner'

const STATUS_BADGE = {
  PLACED: 'bg-amber-50 text-amber-700',
  PENDING: 'bg-amber-50 text-amber-700',
  CONFIRMED: 'bg-sky-50 text-sky-700',
  ACCEPTED: 'bg-sky-50 text-sky-700',
  PREPARING: 'bg-indigo-50 text-indigo-700',
  PACKED: 'bg-indigo-50 text-indigo-700',
  SHIPPED: 'bg-violet-50 text-violet-700',
  OUT_FOR_DELIVERY: 'bg-violet-50 text-violet-700',
  DELIVERED: 'bg-emerald-50 text-emerald-700',
  CANCELLED: 'bg-rose-50 text-rose-700',
  REJECTED: 'bg-rose-50 text-rose-700',
}

export function SellerOrdersTab({ vendor }) {
  const toast = useUiStore((s) => s.toast)

  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState('all')
  const [paymentFilter, setPaymentFilter] = useState('all')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [updatingId, setUpdatingId] = useState('')

  const [selectedOrder, setSelectedOrder] = useState(null)
  const [shippingForm, setShippingForm] = useState({ carrier: '', trackingNumber: '', trackingUrl: '' })
  const [notesDraft, setNotesDraft] = useState('')

  useEffect(() => {
    if (!vendor?._id) return
    loadOrders()
  }, [vendor?._id, statusFilter, paymentFilter, page])

  async function loadOrders(searchQuery = q) {
    setLoading(true)
    try {
      const res = await vendorsApi.myOrders(
        { status: statusFilter, paymentMethod: paymentFilter, q: searchQuery, page, limit: 15 },
        vendor._id,
      )
      setOrders(res.orders || [])
      setTotalPages(res.totalPages || 1)
    } catch (err) {
      toast(err.message || 'Failed to load orders', 'error')
    } finally {
      setLoading(false)
    }
  }

  function openDetail(order) {
    setSelectedOrder(order)
    setShippingForm({
      carrier: order.shipping?.carrier || '',
      trackingNumber: order.shipping?.trackingNumber || '',
      trackingUrl: order.shipping?.trackingUrl || '',
    })
    setNotesDraft(order.sellerNotes || '')
  }

  async function handleTransition(orderId, targetStatus, includeShipping = false) {
    setUpdatingId(orderId)
    try {
      const payload = { status: targetStatus }
      if (includeShipping) {
        payload.shipping = shippingForm
      }
      const updated = await vendorsApi.updateOrderStatus(orderId, payload, vendor._id)
      toast(`Order updated to ${targetStatus.replace(/_/g, ' ')}`, 'success')
      if (selectedOrder?._id === orderId) {
        setSelectedOrder(updated)
      }
      await loadOrders()
    } catch (err) {
      toast(err.message || 'Could not update order', 'error')
    } finally {
      setUpdatingId('')
    }
  }

  async function handleSaveNotes() {
    if (!selectedOrder) return
    try {
      const updated = await vendorsApi.updateOrderNotes(selectedOrder._id, notesDraft, vendor._id)
      setSelectedOrder(updated)
      toast('Order note saved', 'success')
      loadOrders()
    } catch (err) {
      toast(err.message || 'Failed to save note', 'error')
    }
  }

  return (
    <div className="space-y-6 animate-rise">
      {/* Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            setPage(1)
            loadOrders(q)
          }}
          className="flex flex-1 max-w-md items-center gap-2 rounded-2xl bg-white px-4 h-11 shadow-[0_4px_16px_-8px_rgba(18,11,13,0.08)]"
        >
          <Search className="size-4 text-[#8c8587]" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search order #, city, or item..."
            className="w-full bg-transparent text-xs font-semibold text-[#120b0d] outline-none"
          />
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => {
              setPage(1)
              setStatusFilter(e.target.value)
            }}
            className="h-10 rounded-xl bg-white px-3 text-xs font-bold text-[#120b0d] shadow-xs outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="PLACED">New (Placed)</option>
            <option value="CONFIRMED">Confirmed</option>
            <option value="PACKED">Packed</option>
            <option value="SHIPPED">Shipped</option>
            <option value="DELIVERED">Delivered</option>
            <option value="CANCELLED">Cancelled</option>
          </select>

          <select
            value={paymentFilter}
            onChange={(e) => {
              setPage(1)
              setPaymentFilter(e.target.value)
            }}
            className="h-10 rounded-xl bg-white px-3 text-xs font-bold text-[#120b0d] shadow-xs outline-none"
          >
            <option value="all">All Payments</option>
            <option value="ONLINE">Online</option>
            <option value="COD">COD</option>
          </select>

          <button
            type="button"
            onClick={() => loadOrders()}
            className="h-10 inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 text-xs font-bold text-[#120b0d] shadow-xs cursor-pointer"
          >
            <RefreshCw className="size-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Orders List */}
      {loading ? (
        <div className="flex justify-center py-20">
          <Spinner className="size-7 text-[#120b0d]" />
        </div>
      ) : !orders.length ? (
        <div className="rounded-3xl bg-white p-12 text-center shadow-[0_6px_24px_-12px_rgba(18,11,13,0.08)]">
          <p className="text-base font-black text-[#120b0d]">No matching orders</p>
          <p className="mt-1 text-xs text-[#6e686a]">Orders placed for your store will show up here.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const st = String(order.orderStatus || order.status || 'PLACED').toUpperCase()
            const totalPaise =
              Number(order.pricing?.totalPaise) ||
              (Number(order.totalAmount) ? Math.round(Number(order.totalAmount) * 100) : 0)
            const pm = order.payment?.method || order.paymentMethod || 'COD'
            const customer = order.customerId || order.user

            return (
              <div
                key={order._id}
                className="rounded-3xl bg-white p-5 sm:p-6 shadow-[0_6px_24px_-12px_rgba(18,11,13,0.08)] space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-black/[0.06]">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-black text-[#120b0d]">
                        {order.orderNumber || `#${String(order._id).slice(-8)}`}
                      </span>
                      <span
                        className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                          STATUS_BADGE[st] || 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {st.replace(/_/g, ' ')}
                      </span>
                      <span className="text-[10px] font-bold uppercase tracking-wider bg-[#f7f6f3] text-[#120b0d] px-2.5 py-0.5 rounded-full">
                        {pm}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#6e686a]">
                      {customer?.name || 'Customer'} · {new Date(order.createdAt).toLocaleString('en-IN')}
                    </p>
                  </div>

                  <div className="flex items-center gap-4">
                    <span className="text-lg font-black text-[#120b0d]">
                      {formatINRFromPaise(totalPaise)}
                    </span>
                    <button
                      type="button"
                      onClick={() => openDetail(order)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#f7f6f3] hover:bg-black/10 px-3.5 py-2 text-xs font-bold text-[#120b0d] cursor-pointer"
                    >
                      <Eye className="size-3.5" />
                      <span>Details</span>
                    </button>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2 text-xs">
                  <div>
                    <p className="font-bold uppercase tracking-wider text-[10px] text-[#8c8587]">Items</p>
                    <div className="mt-1 space-y-0.5 text-[#120b0d]">
                      {(order.items || []).map((item, idx) => (
                        <p key={idx}>
                          <strong>{item.quantity}x</strong> {item.name}
                        </p>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="font-bold uppercase tracking-wider text-[10px] text-[#8c8587]">Ship To</p>
                    <p className="mt-1 text-[#5c5658]">
                      {order.deliveryAddress?.line1}, {order.deliveryAddress?.city}, {order.deliveryAddress?.state} —{' '}
                      {order.deliveryAddress?.pincode}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                  {['PLACED', 'PENDING'].includes(st) ? (
                    <>
                      <button
                        type="button"
                        disabled={updatingId === order._id}
                        onClick={() => handleTransition(order._id, 'CONFIRMED')}
                        className="rounded-xl bg-[#120b0d] hover:bg-[#990024] text-white px-4 py-2 text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        Confirm Order
                      </button>
                      <button
                        type="button"
                        disabled={updatingId === order._id}
                        onClick={() => handleTransition(order._id, 'CANCELLED')}
                        className="rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 px-4 py-2 text-xs font-bold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </>
                  ) : null}

                  {['CONFIRMED', 'ACCEPTED', 'PREPARING'].includes(st) ? (
                    <button
                      type="button"
                      disabled={updatingId === order._id}
                      onClick={() => handleTransition(order._id, 'PACKED')}
                      className="rounded-xl bg-[#120b0d] hover:bg-[#990024] text-white px-4 py-2 text-xs font-bold cursor-pointer"
                    >
                      Mark Packed
                    </button>
                  ) : null}

                  {['PACKED', 'READY', 'READY_FOR_PICKUP'].includes(st) ? (
                    <button
                      type="button"
                      disabled={updatingId === order._id}
                      onClick={() => openDetail(order)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#120b0d] hover:bg-[#990024] text-white px-4 py-2 text-xs font-bold cursor-pointer"
                    >
                      <Truck className="size-3.5" />
                      <span>Ship & Add Tracking</span>
                    </button>
                  ) : null}

                  {['SHIPPED', 'OUT_FOR_DELIVERY'].includes(st) ? (
                    <button
                      type="button"
                      disabled={updatingId === order._id}
                      onClick={() => handleTransition(order._id, 'DELIVERED')}
                      className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-xs font-bold cursor-pointer"
                    >
                      Mark Delivered
                    </button>
                  ) : null}
                </div>
              </div>
            )
          })}

          {totalPages > 1 ? (
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="rounded-xl bg-white px-4 py-2 text-xs font-bold shadow-xs disabled:opacity-40 cursor-pointer"
              >
                Previous
              </button>
              <span className="text-xs font-bold text-[#6e686a]">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-xl bg-white px-4 py-2 text-xs font-bold shadow-xs disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          ) : null}
        </div>
      )}

      {/* Order Detail & Shipping Drawer */}
      {selectedOrder ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs">
          <div className="w-full max-w-xl rounded-3xl bg-white p-6 sm:p-8 shadow-2xl max-h-[90vh] overflow-y-auto space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-black/[0.06]">
              <div>
                <p className="font-mono text-sm font-black text-[#120b0d]">
                  {selectedOrder.orderNumber || selectedOrder._id}
                </p>
                <p className="text-xs text-[#6e686a]">
                  Status: {String(selectedOrder.orderStatus || selectedOrder.status).replace(/_/g, ' ')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="size-8 rounded-full bg-[#f7f6f3] flex items-center justify-center cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* Shipping Details */}
            <div className="space-y-3 rounded-2xl bg-[#f7f6f3] p-4">
              <h4 className="text-xs font-black uppercase tracking-wider text-[#120b0d]">
                Shipping & Tracking
              </h4>
              <div className="grid gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  placeholder="Courier (e.g. Delhivery, BlueDart)"
                  value={shippingForm.carrier}
                  onChange={(e) => setShippingForm({ ...shippingForm, carrier: e.target.value })}
                  className="rounded-xl bg-white px-3 py-2 text-xs font-semibold outline-none"
                />
                <input
                  type="text"
                  placeholder="Tracking / AWB Number"
                  value={shippingForm.trackingNumber}
                  onChange={(e) => setShippingForm({ ...shippingForm, trackingNumber: e.target.value })}
                  className="rounded-xl bg-white px-3 py-2 text-xs font-semibold outline-none"
                />
              </div>
              <input
                type="url"
                placeholder="Tracking Link (https://...)"
                value={shippingForm.trackingUrl}
                onChange={(e) => setShippingForm({ ...shippingForm, trackingUrl: e.target.value })}
                className="w-full rounded-xl bg-white px-3 py-2 text-xs font-semibold outline-none"
              />
              {['CONFIRMED', 'ACCEPTED', 'PREPARING', 'PACKED', 'READY', 'READY_FOR_PICKUP'].includes(
                String(selectedOrder.orderStatus || selectedOrder.status).toUpperCase(),
              ) ? (
                <button
                  type="button"
                  disabled={updatingId === selectedOrder._id}
                  onClick={() => handleTransition(selectedOrder._id, 'SHIPPED', true)}
                  className="rounded-xl bg-[#120b0d] hover:bg-[#990024] text-white px-4 py-2 text-xs font-bold cursor-pointer"
                >
                  Save Tracking & Mark Shipped
                </button>
              ) : null}
            </div>

            {/* Seller Notes */}
            <div className="space-y-2">
              <label className="text-xs font-black uppercase tracking-wider text-[#120b0d]">
                Internal Order Notes
              </label>
              <textarea
                rows={2}
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                placeholder="Packaging notes, customer call log..."
                className="w-full rounded-xl bg-[#f7f6f3] px-3.5 py-2.5 text-xs font-medium outline-none"
              />
              <button
                type="button"
                onClick={handleSaveNotes}
                className="rounded-xl bg-[#f1efeb] hover:bg-black/10 px-4 py-1.5 text-xs font-bold text-[#120b0d] cursor-pointer"
              >
                Save Note
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
