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
    <div className="space-y-4">
      <div className="rounded-3xl border border-[#e2ece8] bg-white p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
              Returns &amp; Refunds
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Review customer return requests and track refund progress
            </p>
          </div>

          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="h-9 rounded-full border border-[#e2ece8] bg-[#f7fbfa] px-4 text-xs font-semibold text-slate-700 outline-none cursor-pointer"
          >
            <option value="all">All Requests</option>
            <option value="REQUESTED">Pending Review</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
            <option value="COMPLETED">Completed</option>
          </select>
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <Spinner className="size-7 text-[#044e4a]" />
          </div>
        ) : !returnsList.length ? (
          <div className="rounded-2xl border border-dashed border-[#d5e3de] py-14 text-center space-y-2">
            <RotateCcw className="mx-auto size-8 text-slate-300" />
            <p className="text-sm font-bold text-slate-700">No return requests</p>
            <p className="text-xs text-slate-500">
              Any buyer-initiated returns will appear here for review.
            </p>
          </div>
        ) : (
          <div className="space-y-3.5">
            {returnsList.map((order) => {
              const ret = order.returnRequest || {}
              const refund = order.refund || {}
              const totalPaise = Number(order.pricing?.totalPaise) || 0
              const customer = order.customerId || order.user

              return (
                <div
                  key={order._id}
                  className="rounded-2xl border border-[#e2ece8] bg-[#fafdfc] p-5 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#e2ece8]">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-[#044e4a]">
                          {order.orderNumber}
                        </span>
                        <span className="rounded-full bg-[#fef3c7] px-2.5 py-0.5 text-[11px] font-bold text-[#b45309]">
                          Return: {ret.status}
                        </span>
                        {refund.status && refund.status !== 'NONE' ? (
                          <span className="rounded-full bg-[#d1fae5] px-2.5 py-0.5 text-[11px] font-bold text-[#047857]">
                            Refund: {refund.status}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {customer?.name || 'Customer'} · Requested{' '}
                        {ret.requestedAt ? new Date(ret.requestedAt).toLocaleDateString('en-IN') : ''}
                      </p>
                    </div>
                    <span className="text-base font-extrabold text-slate-900">
                      {formatINRFromPaise(totalPaise)}
                    </span>
                  </div>

                  <div className="text-xs space-y-1">
                    <p className="font-bold text-slate-800">Reason: {ret.reason}</p>
                    {ret.notes ? <p className="text-slate-600">{ret.notes}</p> : null}
                    {ret.rejectionReason ? (
                      <p className="text-rose-600 font-semibold">
                        Declined note: {ret.rejectionReason}
                      </p>
                    ) : null}
                  </div>

                  {ret.status === 'REQUESTED' ? (
                    <div className="flex justify-end gap-2 pt-1">
                      <button
                        type="button"
                        disabled={acting}
                        onClick={() => handleApprove(order._id)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#044e4a] hover:bg-[#06635e] text-white px-4 py-2 text-xs font-bold cursor-pointer"
                      >
                        <Check className="size-3.5" />
                        <span>Accept Return</span>
                      </button>
                      <button
                        type="button"
                        disabled={acting}
                        onClick={() => setRejectTarget(order)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 px-4 py-2 text-xs font-bold cursor-pointer"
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
      </div>

      {rejectTarget ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]">
          <form
            onSubmit={handleRejectSubmit}
            className="w-full max-w-md rounded-2xl border border-[#e2ece8] bg-white p-6 shadow-2xl space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900">Decline Return Request</h3>
            <p className="text-xs text-slate-500">
              Provide a clear reason for order {rejectTarget.orderNumber}.
            </p>
            <textarea
              rows={3}
              required
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g. Item is past return window or seal broken"
              className="w-full rounded-xl border border-[#d5e3de] bg-white px-3.5 py-2.5 text-xs font-medium outline-none focus:border-[#0d9488]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="rounded-xl border border-[#d5e3de] bg-white px-4 py-2 text-xs font-bold text-slate-700 cursor-pointer"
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
