import { useEffect, useState } from 'react'
import {
  CheckCircle,
  Download,
  Eye,
  PackageCheck,
  RefreshCw,
  Search,
  Truck,
  X,
  XCircle,
} from 'lucide-react'
import { vendorsApi } from '@/api'
import { useUiStore } from '@/stores/ui.store'
import { formatINRFromPaise } from '@/utils/money'
import { Spinner } from '@/components/ui/Spinner'

const STATUS_BADGE = {
  PLACED: 'bg-[#fef3c7] text-[#b45309]',
  PENDING: 'bg-[#fef3c7] text-[#b45309]',
  CONFIRMED: 'bg-[#ede9fe] text-[#6d28d9]',
  ACCEPTED: 'bg-[#ede9fe] text-[#6d28d9]',
  PREPARING: 'bg-[#dbeafe] text-[#1d4ed8]',
  PACKED: 'bg-[#dbeafe] text-[#1d4ed8]',
  SHIPPED: 'bg-[#e0f2fe] text-[#0369a1]',
  OUT_FOR_DELIVERY: 'bg-[#e0f2fe] text-[#0369a1]',
  DELIVERED: 'bg-[#d1fae5] text-[#047857]',
  CANCELLED: 'bg-[#ffe4e8] text-[#be123c]',
  REJECTED: 'bg-[#ffe4e8] text-[#be123c]',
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
  const [shippingForm, setShippingForm] = useState({
    carrier: '',
    trackingNumber: '',
    trackingUrl: '',
  })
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

  async function handleTransition(orderId, targetStatus, includeShipping = false, reasonText = '') {
    setUpdatingId(orderId)
    try {
      const payload = { status: targetStatus }
      if (includeShipping) payload.shipping = shippingForm
      if (reasonText) payload.reason = reasonText
      const updated = await vendorsApi.updateOrderStatus(orderId, payload, vendor._id)
      toast(`Order updated to ${targetStatus.replace(/_/g, ' ')}`, 'success')
      if (selectedOrder?._id === orderId) setSelectedOrder(updated)
      await loadOrders()
    } catch (err) {
      toast(err.message || 'Could not update order', 'error')
    } finally {
      setUpdatingId('')
    }
  }

  async function handleDownloadInvoice(order) {
    if (!order?._id) return
    try {
      const blob = await vendorsApi.downloadOrderInvoice(order._id, vendor._id)
      const url = window.URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }))
      const a = document.createElement('a')
      a.href = url
      a.download = `invoice-${order.orderNumber || order._id}.pdf`
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.URL.revokeObjectURL(url)
    } catch (err) {
      toast(err.message || 'Could not download invoice', 'error')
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
    <div className="space-y-4">
      <div className="rounded-3xl border border-[#e2ece8] bg-white p-5 sm:p-6 shadow-xs space-y-5">
        {/* Header Row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
              All Orders
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Track customer orders, pack items, and update shipping details
            </p>
          </div>
          <button
            type="button"
            onClick={() => loadOrders()}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#044e4a] hover:bg-[#06635e] px-4 text-xs font-bold text-white shadow-xs transition cursor-pointer"
          >
            <RefreshCw className="size-3.5" />
            <span>Refresh</span>
          </button>
        </div>

        {/* Search Left + Pill Dropdowns Right */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              setPage(1)
              loadOrders(q)
            }}
            className="relative w-full lg:max-w-sm"
          >
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search order #, city, or item..."
              className="h-10 w-full rounded-full border border-[#e2ece8] bg-[#f7fbfa] pl-10 pr-4 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 outline-none focus:border-[#0d9488] focus:bg-white"
            />
          </form>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={statusFilter}
              onChange={(e) => {
                setPage(1)
                setStatusFilter(e.target.value)
              }}
              className="h-9 rounded-full border border-[#e2ece8] bg-[#f7fbfa] px-4 text-xs font-semibold text-slate-700 outline-none cursor-pointer"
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
              className="h-9 rounded-full border border-[#e2ece8] bg-[#f7fbfa] px-4 text-xs font-semibold text-slate-700 outline-none cursor-pointer"
            >
              <option value="all">All Payments</option>
              <option value="ONLINE">Online</option>
              <option value="COD">COD</option>
            </select>
          </div>
        </div>

        {/* Clean Orders Table */}
        <div className="rounded-2xl border border-[#edf4f1] overflow-hidden">
          {loading ? (
            <div className="flex justify-center py-16">
              <Spinner className="size-7 text-[#044e4a]" />
            </div>
          ) : !orders.length ? (
            <div className="py-14 text-center space-y-1">
              <p className="text-sm font-bold text-slate-800">No matching orders</p>
              <p className="text-xs text-slate-500">
                Orders placed for your store will show up here.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-[#f8fcfb] border-b border-[#e2ece8] text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="h-11 px-4">Order ID</th>
                    <th className="h-11 px-4">Customer</th>
                    <th className="h-11 px-4">Items</th>
                    <th className="h-11 px-4">Status</th>
                    <th className="h-11 px-4">Payment</th>
                    <th className="h-11 px-4">Date</th>
                    <th className="h-11 px-4">Total</th>
                    <th className="h-11 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#edf4f1]">
                  {orders.map((order) => {
                    const st = String(order.orderStatus || order.status || 'PLACED').toUpperCase()
                    const totalPaise =
                      Number(order.pricing?.totalPaise) ||
                      (Number(order.totalAmount) ? Math.round(Number(order.totalAmount) * 100) : 0)
                    const pm = order.payment?.method || order.paymentMethod || 'COD'
                    const customer = order.customerId || order.user

                    return (
                      <tr key={order._id} className="hover:bg-[#f6fbf9]/80 transition">
                        <td className="px-4 py-3.5 font-mono text-xs font-bold text-[#044e4a] whitespace-nowrap">
                          {order.orderNumber || `#${String(order._id).slice(-6)}`}
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="font-semibold text-slate-900 truncate max-w-[160px]">
                            {customer?.name || 'Customer'}
                          </p>
                          <p className="text-[11px] text-slate-400 truncate max-w-[180px]">
                            {order.deliveryAddress?.city || ''} {order.deliveryAddress?.pincode || ''}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-700 max-w-[200px]">
                          {(order.items || []).slice(0, 2).map((item, idx) => (
                            <p key={idx} className="truncate">
                              <strong>{item.quantity}x</strong> {item.name}
                            </p>
                          ))}
                          {(order.items || []).length > 2 ? (
                            <p className="text-[10px] text-slate-400">
                              +{(order.items || []).length - 2} more
                            </p>
                          ) : null}
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap ${
                              STATUS_BADGE[st] || 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {st.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="inline-flex items-center rounded-full bg-[#f1f5f4] px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                            {pm}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-600 whitespace-nowrap">
                          {new Date(order.createdAt).toLocaleDateString('en-GB', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </td>
                        <td className="px-4 py-3.5 font-extrabold text-slate-900 tabular-nums whitespace-nowrap">
                          {formatINRFromPaise(totalPaise)}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => openDetail(order)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-[#eefaf6] hover:text-[#044e4a] transition cursor-pointer"
                              title="Order details & shipping"
                            >
                              <Eye className="size-4" />
                            </button>

                            {['PLACED', 'PENDING'].includes(st) ? (
                              <>
                                <button
                                  type="button"
                                  disabled={updatingId === order._id}
                                  onClick={() => handleTransition(order._id, 'CONFIRMED')}
                                  className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50 transition cursor-pointer"
                                  title="Confirm Order"
                                >
                                  <CheckCircle className="size-4" />
                                </button>
                                <button
                                  type="button"
                                  disabled={updatingId === order._id}
                                  onClick={() => {
                                    const reason = window.prompt(
                                      'Optional reason for cancelling this order:',
                                      '',
                                    )
                                    if (reason === null) return
                                    handleTransition(order._id, 'CANCELLED', false, reason.trim())
                                  }}
                                  className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 transition cursor-pointer"
                                  title="Cancel Order"
                                >
                                  <XCircle className="size-4" />
                                </button>
                              </>
                            ) : null}

                            {['CONFIRMED', 'ACCEPTED', 'PREPARING'].includes(st) ? (
                              <button
                                type="button"
                                disabled={updatingId === order._id}
                                onClick={() => handleTransition(order._id, 'PACKED')}
                                className="rounded-lg p-1.5 text-indigo-600 hover:bg-indigo-50 transition cursor-pointer"
                                title="Mark Packed"
                              >
                                <PackageCheck className="size-4" />
                              </button>
                            ) : null}

                            {['PACKED', 'READY', 'READY_FOR_PICKUP'].includes(st) ? (
                              <button
                                type="button"
                                disabled={updatingId === order._id}
                                onClick={() => openDetail(order)}
                                className="rounded-lg p-1.5 text-sky-600 hover:bg-sky-50 transition cursor-pointer"
                                title="Ship & Add Tracking"
                              >
                                <Truck className="size-4" />
                              </button>
                            ) : null}

                            {['SHIPPED', 'OUT_FOR_DELIVERY'].includes(st) ? (
                              <button
                                type="button"
                                disabled={updatingId === order._id}
                                onClick={() => handleTransition(order._id, 'DELIVERED')}
                                className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50 transition cursor-pointer"
                                title="Mark Delivered"
                              >
                                <CheckCircle className="size-4" />
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {totalPages > 1 ? (
        <div className="flex items-center justify-between rounded-2xl border border-[#e2ece8] bg-white px-4 py-3 text-xs">
          <span className="font-semibold text-slate-600">
            Page {page} of {totalPages}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="rounded-xl border border-[#d5e3de] bg-white px-3.5 py-1.5 font-bold text-slate-700 hover:bg-[#eefaf6] disabled:opacity-40 cursor-pointer"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-xl border border-[#d5e3de] bg-white px-3.5 py-1.5 font-bold text-slate-700 hover:bg-[#eefaf6] disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      ) : null}

      {/* Order Detail & Shipping Modal */}
      {selectedOrder ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-xl rounded-2xl border border-[#e2ece8] bg-white p-6 shadow-2xl max-h-[90vh] overflow-y-auto space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-[#e2ece8]">
              <div>
                <p className="font-mono text-sm font-bold text-[#044e4a]">
                  {selectedOrder.orderNumber || selectedOrder._id}
                </p>
                <p className="text-xs text-slate-500">
                  Status: {String(selectedOrder.orderStatus || selectedOrder.status).replace(/_/g, ' ')}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDownloadInvoice(selectedOrder)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#d5e3de] bg-[#fafdfc] px-3 py-1.5 text-xs font-bold text-[#044e4a] hover:bg-[#eefaf6] cursor-pointer"
                >
                  <Download className="size-3.5" />
                  <span>Invoice PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedOrder(null)}
                  className="size-8 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 flex items-center justify-center cursor-pointer"
                >
                  <X className="size-4" />
                </button>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-[#e2ece8] bg-[#fafdfc] p-3.5 text-xs space-y-1">
                <p className="font-bold text-slate-800">Customer Details</p>
                <p className="font-semibold text-slate-900">
                  {selectedOrder.customerId?.name || selectedOrder.user?.name || 'Customer'}
                </p>
                {selectedOrder.customerId?.phone || selectedOrder.user?.phone ? (
                  <p className="text-slate-600">
                    {selectedOrder.customerId?.phone || selectedOrder.user?.phone}
                  </p>
                ) : null}
                {selectedOrder.customerId?.email || selectedOrder.user?.email ? (
                  <p className="text-slate-500 truncate">
                    {selectedOrder.customerId?.email || selectedOrder.user?.email}
                  </p>
                ) : null}
              </div>

              <div className="rounded-xl border border-[#e2ece8] bg-[#fafdfc] p-3.5 text-xs space-y-1">
                <p className="font-bold text-slate-800">Shipping Address</p>
                <p className="text-slate-600">
                  {selectedOrder.deliveryAddress?.line1}, {selectedOrder.deliveryAddress?.city},{' '}
                  {selectedOrder.deliveryAddress?.state} — {selectedOrder.deliveryAddress?.pincode}
                </p>
                {selectedOrder.deliveryInstructions ? (
                  <p className="text-[11px] text-amber-700 font-medium">
                    Note: {selectedOrder.deliveryInstructions}
                  </p>
                ) : null}
              </div>
            </div>

            {/* Line Items & Pricing */}
            <div className="rounded-xl border border-[#e2ece8] bg-white p-3.5 text-xs space-y-2">
              <p className="font-bold text-slate-800">Order Items</p>
              <div className="divide-y divide-[#edf4f1]">
                {(selectedOrder.items || []).map((item, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-2 py-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">
                        {item.quantity}x {item.name}
                      </p>
                      {(item.variantName || item.color) ? (
                        <p className="text-[11px] text-slate-500">
                          {[item.variantName, item.color].filter(Boolean).join(' • ')}
                        </p>
                      ) : null}
                    </div>
                    <span className="font-bold text-slate-900 tabular-nums">
                      {formatINRFromPaise(
                        Number(item.totalPaise) ||
                          (Number(item.unitPricePaise) || 0) * (item.quantity || 1) ||
                          Math.round((Number(item.price) || 0) * 100 * (item.quantity || 1)),
                      )}
                    </span>
                  </div>
                ))}
              </div>
              <div className="border-t border-[#e2ece8] pt-2 space-y-1 text-[11px] text-slate-600">
                <div className="flex justify-between">
                  <span>Payment ({selectedOrder.payment?.method || 'COD'})</span>
                  <span className="font-semibold uppercase text-slate-800">
                    {selectedOrder.payment?.status || 'PENDING'}
                  </span>
                </div>
                <div className="flex justify-between text-xs font-extrabold text-slate-900 pt-1">
                  <span>Order Total</span>
                  <span>
                    {formatINRFromPaise(
                      Number(selectedOrder.pricing?.totalPaise) ||
                        Math.round((Number(selectedOrder.totalAmount) || 0) * 100),
                    )}
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-3 rounded-2xl border border-[#e2ece8] bg-[#f7fbfa] p-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                Shipping &amp; Tracking
              </h4>
              <div className="grid gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  placeholder="Courier (e.g. Delhivery, BlueDart)"
                  value={shippingForm.carrier}
                  onChange={(e) => setShippingForm({ ...shippingForm, carrier: e.target.value })}
                  className="h-9 rounded-xl border border-[#d5e3de] bg-white px-3 text-xs font-semibold outline-none focus:border-[#0d9488]"
                />
                <input
                  type="text"
                  placeholder="Tracking / AWB Number"
                  value={shippingForm.trackingNumber}
                  onChange={(e) =>
                    setShippingForm({ ...shippingForm, trackingNumber: e.target.value })
                  }
                  className="h-9 rounded-xl border border-[#d5e3de] bg-white px-3 text-xs font-semibold outline-none focus:border-[#0d9488]"
                />
              </div>
              <input
                type="url"
                placeholder="Tracking Link (https://...)"
                value={shippingForm.trackingUrl}
                onChange={(e) => setShippingForm({ ...shippingForm, trackingUrl: e.target.value })}
                className="h-9 w-full rounded-xl border border-[#d5e3de] bg-white px-3 text-xs font-semibold outline-none focus:border-[#0d9488]"
              />
              {['CONFIRMED', 'ACCEPTED', 'PREPARING', 'PACKED', 'READY', 'READY_FOR_PICKUP'].includes(
                String(selectedOrder.orderStatus || selectedOrder.status).toUpperCase(),
              ) ? (
                <button
                  type="button"
                  disabled={updatingId === selectedOrder._id}
                  onClick={() => handleTransition(selectedOrder._id, 'SHIPPED', true)}
                  className="rounded-xl bg-[#044e4a] hover:bg-[#06635e] text-white px-4 py-2 text-xs font-bold cursor-pointer"
                >
                  Save Tracking &amp; Mark Shipped
                </button>
              ) : null}
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-900">
                Internal Order Notes
              </label>
              <textarea
                rows={2}
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                placeholder="Packaging notes, customer call log..."
                className="w-full rounded-xl border border-[#d5e3de] bg-white px-3.5 py-2.5 text-xs font-medium outline-none focus:border-[#0d9488]"
              />
              <button
                type="button"
                onClick={handleSaveNotes}
                className="rounded-xl bg-[#e7f6f1] hover:bg-[#d5efe7] px-4 py-1.5 text-xs font-bold text-[#044e4a] cursor-pointer"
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
