import { useEffect, useState } from 'react'
import { Banknote, IndianRupee, Landmark } from 'lucide-react'
import { vendorsApi } from '@/api'
import { formatINRFromPaise } from '@/utils/money'
import { Spinner } from '@/components/ui/Spinner'

export function SellerEarningsTab({ vendor }) {
  const [earnings, setEarnings] = useState(null)
  const [payouts, setPayouts] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!vendor?._id) return
    let active = true
    setLoading(true)
    Promise.allSettled([
      vendorsApi.myEarnings({}, vendor._id),
      vendorsApi.myPayouts({}, vendor._id),
    ])
      .then(([earnRes, payRes]) => {
        if (!active) return
        if (earnRes.status === 'fulfilled') setEarnings(earnRes.value)
        if (payRes.status === 'fulfilled') setPayouts(payRes.value?.settlements || [])
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [vendor?._id])

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Spinner className="size-7 text-[#120b0d]" />
      </div>
    )
  }

  const s = earnings?.summary || {}
  const entries = earnings?.entries || []

  return (
    <div className="space-y-8 animate-rise">
      {/* Balance Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white p-5 shadow-[0_6px_24px_-12px_rgba(18,11,13,0.08)]">
          <span className="text-xs font-bold text-[#6e686a]">Available Payout</span>
          <p className="mt-2 text-2xl font-black text-emerald-700">
            {formatINRFromPaise(s.availableBalancePaise || 0)}
          </p>
          <p className="mt-1 text-[11px] text-[#6e686a]">Pending settlement</p>
        </div>

        <div className="rounded-2xl bg-white p-5 shadow-[0_6px_24px_-12px_rgba(18,11,13,0.08)]">
          <span className="text-xs font-bold text-[#6e686a]">Settled to Bank</span>
          <p className="mt-2 text-2xl font-black text-[#120b0d]">
            {formatINRFromPaise(s.settledPaise || 0)}
          </p>
          <p className="mt-1 text-[11px] text-[#6e686a]">Completed payouts</p>
        </div>

        <div className="rounded-2xl bg-white p-5 shadow-[0_6px_24px_-12px_rgba(18,11,13,0.08)]">
          <span className="text-xs font-bold text-[#6e686a]">Gross Sales</span>
          <p className="mt-2 text-2xl font-black text-[#120b0d]">
            {formatINRFromPaise(s.grossSalesPaise || 0)}
          </p>
          <p className="mt-1 text-[11px] text-[#6e686a]">Delivered items total</p>
        </div>

        <div className="rounded-2xl bg-white p-5 shadow-[0_6px_24px_-12px_rgba(18,11,13,0.08)]">
          <span className="text-xs font-bold text-[#6e686a]">Platform Commission ({s.commissionPercent ?? 15}%)</span>
          <p className="mt-2 text-2xl font-black text-[#990024]">
            {formatINRFromPaise(s.commissionPaise || 0)}
          </p>
          <p className="mt-1 text-[11px] text-[#6e686a]">
            Refunds deducted: {formatINRFromPaise(s.refundsPaise || 0)}
          </p>
        </div>
      </div>

      {/* Per-Order Ledger */}
      <div className="rounded-3xl bg-white p-6 shadow-[0_6px_24px_-12px_rgba(18,11,13,0.08)] space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-black text-[#120b0d]">Order Earnings Ledger</h3>
            <p className="text-xs text-[#6e686a]">Net credits and refund adjustments per order</p>
          </div>
          <IndianRupee className="size-4 text-[#990024]" />
        </div>

        {entries.length ? (
          <div className="divide-y divide-black/[0.05]">
            {entries.map((entry) => {
              const isDebit = (entry.debitPaise || 0) > 0
              return (
                <div key={entry._id} className="flex items-center justify-between py-3.5 text-xs">
                  <div>
                    <p className="font-bold text-[#120b0d]">
                      {entry.orderId?.orderNumber || entry.type}
                    </p>
                    <p className="text-[11px] text-[#6e686a]">
                      {entry.description || entry.type} · {new Date(entry.at).toLocaleDateString('en-IN')}
                    </p>
                  </div>
                  <span className={`font-black ${isDebit ? 'text-rose-600' : 'text-emerald-700'}`}>
                    {isDebit ? '-' : '+'}
                    {formatINRFromPaise(isDebit ? entry.debitPaise : entry.creditPaise)}
                  </span>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="py-10 text-center text-xs text-[#6e686a] bg-[#f7f6f3] rounded-2xl">
            Ledger entries are recorded automatically when orders are marked Delivered.
          </div>
        )}
      </div>

      {/* Settlement History */}
      <div className="rounded-3xl bg-white p-6 shadow-[0_6px_24px_-12px_rgba(18,11,13,0.08)] space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-black text-[#120b0d]">Settlement & Payout History</h3>
            <p className="text-xs text-[#6e686a]">Transfers released to your registered bank account</p>
          </div>
          <Landmark className="size-4 text-[#120b0d]" />
        </div>

        {payouts.length ? (
          <div className="divide-y divide-black/[0.05]">
            {payouts.map((p) => (
              <div key={p._id} className="flex items-center justify-between py-3.5 text-xs">
                <div>
                  <p className="font-bold text-[#120b0d]">
                    {new Date(p.windowStart).toLocaleDateString('en-IN')} –{' '}
                    {new Date(p.windowEnd).toLocaleDateString('en-IN')}
                  </p>
                  <p className="text-[11px] text-[#6e686a]">
                    Status: {p.status} {p.payoutTransactionId ? `· Ref: ${p.payoutTransactionId}` : ''}
                  </p>
                </div>
                <span className="font-black text-[#120b0d]">
                  {formatINRFromPaise(p.netPayablePaise || 0)}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="py-10 text-center text-xs text-[#6e686a] bg-[#f7f6f3] rounded-2xl">
            <Banknote className="mx-auto size-6 text-[#8c8587] mb-2" />
            No settlements have been issued yet.
          </div>
        )}
      </div>
    </div>
  )
}
