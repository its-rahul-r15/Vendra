import { useEffect, useState } from 'react'
import { Check, RotateCcw, X } from 'lucide-react'
import { vendorsApi } from '@/api'
import { useUiStore } from '@/stores/ui.store'
import { formatINRFromPaise } from '@/utils/money'
import { Spinner } from '@/components/ui/Spinner'

export function SellerReturnsTab({ vendor }) {
  const toast = useUiStore((s) => s.toast)

  const [returnsList, setReturnsList] = useState([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('all')
  const [rejectTarget, setRejectTarget] = useState(null)
  const [rejectReason, setRejectReason] = useState('')
  const [acting, setActing] = useState(false)

  useEffect(() => {
    if (!vendor?._id) return
    loadReturns()
  }, [vendor?._id, filter])

  async function loadReturns() {
    setLoading(true)
    try {
      const res = await vendorsApi.myReturns({ status: filter }, vendor._id)
      setReturnsList(res.returns || [])
    } catch (err) {
      toast(err.message || 'Could not load return requests', 'error')
    } finally {
      setLoading(false)
    }
  }

  async function handleApprove(orderId) {
    setActing(true)
    try {
      await vendorsApi.handleReturn(orderId, { action: 'APPROVE' }, vendor._id)
      toast('Return approved & refund queued', 'success')
      loadReturns()
    } catch (err) {
      toast(err.message || 'Could not approve return', 'error')
    } finally {
      setActing(false)
    }
  }

  async function handleRejectSubmit(e) {
    e.preventDefault()
    if (!rejectTarget) return
    setActing(true)
    try {
      await vendorsApi.handleReturn(
        rejectTarget._id,
        { action: 'REJECT', reason: rejectReason.trim() || 'Return criteria not met' },
        vendor._id,
      )
      toast('Return request declined', 'info')
      setRejectTarget(null)
      setRejectReason('')
      loadReturns()
    } catch (err) {
      toast(err.message || 'Failed to reject return', 'error')
    } finally {
      setActing(false)
    }
  }

  return (
    <div className="space-y-6 animate-rise">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-[#120b0d]">Returns & Refunds</h2>
          <p className="text-xs text-[#6e686a]">Review customer return requests and track refund progress</p>
        </div>

        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="h-10 rounded-xl bg-white px-3.5 text-xs font-bold text-[#120b0d] shadow-xs outline-none"
        >
          <option value="all">All Requests</option>
          <option value="REQUESTED">Pending Review</option>
          <option value="APPROVED">Approved</option>
          <option value="REJECTED">Rejected</option>
          <option value="COMPLETED">Completed</option>
        </select>
      </div>

      {loading ? (
        <div className="flex justify-center py-20">
          <Spinner className="size-7 text-[#120b0d]" />
        </div>
      ) : !returnsList.length ? (
        <div className="rounded-3xl bg-white p-12 text-center shadow-[0_6px_24px_-12px_rgba(18,11,13,0.08)]">
          <RotateCcw className="mx-auto size-7 text-[#8c8587]" />
          <p className="mt-3 text-base font-black text-[#120b0d]">No return requests</p>
          <p className="mt-1 text-xs text-[#6e686a]">Any buyer-initiated returns will appear here for review.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {returnsList.map((order) => {
            const ret = order.returnRequest || {}
            const refund = order.refund || {}
            const totalPaise = Number(order.pricing?.totalPaise) || 0
            const customer = order.customerId || order.user

            return (
              <div
                key={order._id}
                className="rounded-3xl bg-white p-5 sm:p-6 shadow-[0_6px_24px_-12px_rgba(18,11,13,0.08)] space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-black/[0.06]">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-black text-[#120b0d]">{order.orderNumber}</span>
                      <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700">
                        Return: {ret.status}
                      </span>
                      {refund.status && refund.status !== 'NONE' ? (
                        <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                          Refund: {refund.status}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-xs text-[#6e686a]">
                      {customer?.name || 'Customer'} · Requested {ret.requestedAt ? new Date(ret.requestedAt).toLocaleDateString('en-IN') : ''}
                    </p>
                  </div>
                  <span className="text-base font-black text-[#120b0d]">
                    {formatINRFromPaise(totalPaise)}
                  </span>
                </div>

                <div className="text-xs space-y-1">
                  <p className="font-bold text-[#120b0d]">Reason: {ret.reason}</p>
                  {ret.notes ? <p className="text-[#5c5658]">{ret.notes}</p> : null}
                  {ret.rejectionReason ? (
                    <p className="text-rose-700 font-semibold">Declined note: {ret.rejectionReason}</p>
                  ) : null}
                </div>

                {ret.status === 'REQUESTED' ? (
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      disabled={acting}
                      onClick={() => handleApprove(order._id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-xs font-bold cursor-pointer"
                    >
                      <Check className="size-3.5" />
                      <span>Accept Return</span>
                    </button>
                    <button
                      type="button"
                      disabled={acting}
                      onClick={() => setRejectTarget(order)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 px-4 py-2 text-xs font-bold cursor-pointer"
                    >
                      <X className="size-3.5" />
                      <span>Reject</span>
                    </button>
                  </div>
                ) : null}
              </div>
            )
          })}
        </div>
      )}

      {rejectTarget ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleRejectSubmit}
            className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-4"
          >
            <h3 className="text-base font-black text-[#120b0d]">Decline Return Request</h3>
            <p className="text-xs text-[#6e686a]">
              Provide a clear reason for order {rejectTarget.orderNumber}.
            </p>
            <textarea
              rows={3}
              required
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g. Item is past return window or seal broken"
              className="w-full rounded-xl bg-[#f7f6f3] px-3.5 py-2.5 text-xs font-medium outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="rounded-xl bg-[#f7f6f3] px-4 py-2 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={acting}
                className="rounded-xl bg-rose-600 hover:bg-rose-700 text-white px-5 py-2 text-xs font-bold cursor-pointer"
              >
                Decline Return
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  )
}
