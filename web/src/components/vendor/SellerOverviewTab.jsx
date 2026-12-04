import { useEffect, useState } from 'react'
import { AlertTriangle, ArrowUpRight, IndianRupee, PackageCheck, RefreshCw, ShoppingBag, TrendingUp } from 'lucide-react'
import { vendorsApi } from '@/api'
import { formatINRFromPaise } from '@/utils/money'
import { Spinner } from '@/components/ui/Spinner'

export function SellerOverviewTab({ vendor, onNavigateTab }) {
  const [range, setRange] = useState('30d')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!vendor?._id) return
    let active = true
    setLoading(true)
    vendorsApi
      .myAnalytics({ range }, vendor._id)
      .then((res) => {
        if (active) setData(res)
      })
      .catch(() => {
        if (active) setData(null)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [vendor?._id, range])

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Spinner className="size-7 text-[#120b0d]" />
      </div>
    )
  }

  const s = data?.summary || {}
  const trend = data?.salesTrend || []
  const topProducts = data?.topProducts || []
  const lowStock = data?.lowStockItems || []
  const maxTrendRev = Math.max(1, ...trend.map((d) => d.revenuePaise || 0))

  return (
    <div className="space-y-8 animate-rise">
      {/* Range Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-[#120b0d]">Store Performance</h2>
          <p className="text-xs text-[#6e686a]">Sales, orders, and inventory alerts for {vendor?.name}</p>
        </div>

        <div className="inline-flex rounded-xl bg-[#f1efeb] p-1">
          {[
            { id: '7d', label: '7 Days' },
            { id: '30d', label: '30 Days' },
            { id: '90d', label: '90 Days' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setRange(opt.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                range === opt.id ? 'bg-white text-[#120b0d] shadow-xs' : 'text-[#6e686a] hover:text-[#120b0d]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white p-5 shadow-[0_6px_24px_-12px_rgba(18,11,13,0.08)]">
          <div className="flex items-center justify-between text-xs font-bold text-[#6e686a]">
            <span>Delivered Revenue</span>
            <IndianRupee className="size-4 text-[#990024]" />
          </div>
          <p className="mt-2 text-2xl sm:text-3xl font-black text-[#120b0d]">
            {formatINRFromPaise(s.grossRevenuePaise || 0)}
          </p>
          <p className="mt-1 text-[11px] text-[#6e686a]">
            Avg order: {formatINRFromPaise(s.avgOrderValuePaise || 0)}
          </p>
        </div>

        <div className="rounded-2xl bg-white p-5 shadow-[0_6px_24px_-12px_rgba(18,11,13,0.08)]">
          <div className="flex items-center justify-between text-xs font-bold text-[#6e686a]">
            <span>Total Orders</span>
            <ShoppingBag className="size-4 text-[#120b0d]" />
          </div>
          <p className="mt-2 text-2xl sm:text-3xl font-black text-[#120b0d]">{s.totalOrders || 0}</p>
          <p className="mt-1 text-[11px] text-emerald-700 font-semibold">
            {s.deliveredOrders || 0} delivered · {s.cancelledOrders || 0} cancelled
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigateTab?.('orders')}
          className="text-left rounded-2xl bg-white p-5 shadow-[0_6px_24px_-12px_rgba(18,11,13,0.08)] hover:shadow-md transition cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs font-bold text-[#6e686a]">
            <span>Pending Actions</span>
            <ArrowUpRight className="size-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl sm:text-3xl font-black text-amber-600">
            {(s.pendingActionOrders || 0) + (s.pendingReturnsCount || 0)}
          </p>
          <p className="mt-1 text-[11px] text-[#6e686a]">
            {s.pendingActionOrders || 0} orders · {s.pendingReturnsCount || 0} returns
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab?.('products')}
          className="text-left rounded-2xl bg-white p-5 shadow-[0_6px_24px_-12px_rgba(18,11,13,0.08)] hover:shadow-md transition cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs font-bold text-[#6e686a]">
            <span>Low Stock Alerts</span>
            <AlertTriangle className={`size-4 ${s.lowStockCount ? 'text-rose-600' : 'text-emerald-600'}`} />
          </div>
          <p className={`mt-2 text-2xl sm:text-3xl font-black ${s.lowStockCount ? 'text-rose-600' : 'text-[#120b0d]'}`}>
            {s.lowStockCount || 0}
          </p>
          <p className="mt-1 text-[11px] text-[#6e686a]">
            {s.activeProducts || 0} active listings
          </p>
        </button>
      </div>

      {/* Revenue Trend + Top Products */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 rounded-3xl bg-white p-6 shadow-[0_6px_24px_-12px_rgba(18,11,13,0.08)]">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="text-sm font-black text-[#120b0d]">Daily Sales Trend</h3>
              <p className="text-xs text-[#6e686a]">Revenue across the selected window</p>
            </div>
            <TrendingUp className="size-4 text-[#990024]" />
          </div>

          {trend.length ? (
            <div className="flex items-end gap-2 h-44 pt-4 overflow-x-auto pb-1">
              {trend.map((day) => {
                const heightPct = Math.max(8, Math.round(((day.revenuePaise || 0) / maxTrendRev) * 100))
                return (
                  <div key={day.date} className="flex-1 min-w-[26px] flex flex-col items-center gap-1.5 group">
                    <div className="w-full flex items-end justify-center h-32">
                      <div
                        title={`${day.date}: ${formatINRFromPaise(day.revenuePaise)} (${day.orders} orders)`}
                        style={{ height: `${heightPct}%` }}
                        className="w-full max-w-[26px] rounded-t-lg bg-[#990024]/80 group-hover:bg-[#990024] transition-all"
                      />
                    </div>
                    <span className="text-[10px] font-semibold text-[#6e686a]">
                      {day.date.slice(5)}
                    </span>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="h-44 flex items-center justify-center text-xs text-[#6e686a] bg-[#f7f6f3] rounded-2xl">
              No completed sales recorded in this period yet.
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-3xl bg-white p-6 shadow-[0_6px_24px_-12px_rgba(18,11,13,0.08)]">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-black text-[#120b0d]">Top Products</h3>
            <PackageCheck className="size-4 text-[#120b0d]" />
          </div>
          {topProducts.length ? (
            <div className="space-y-3">
              {topProducts.map((item, idx) => (
                <div key={idx} className="flex items-center justify-between rounded-2xl bg-[#f7f6f3] px-4 py-3">
                  <div className="min-w-0 pr-3">
                    <p className="text-xs font-bold text-[#120b0d] truncate">{item.name}</p>
                    <p className="text-[11px] text-[#6e686a]">{item.quantity} units sold</p>
                  </div>
                  <span className="text-xs font-black text-[#120b0d] shrink-0">
                    {formatINRFromPaise(item.revenuePaise || 0)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="h-44 flex items-center justify-center text-xs text-[#6e686a] bg-[#f7f6f3] rounded-2xl">
              Top products will appear once orders arrive.
            </div>
          )}
        </div>
      </div>

      {/* Low Stock List */}
      {lowStock.length > 0 ? (
        <div className="rounded-3xl bg-white p-6 shadow-[0_6px_24px_-12px_rgba(18,11,13,0.08)]">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-black text-[#120b0d]">Low Stock Attention Required</h3>
              <p className="text-xs text-[#6e686a]">Items at or below their reorder threshold</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab?.('products')}
              className="text-xs font-bold text-[#990024] hover:underline cursor-pointer"
            >
              Update Stock →
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {lowStock.map((listing) => (
              <div key={listing._id} className="flex items-center justify-between rounded-2xl bg-rose-50/60 px-4 py-3">
                <div className="min-w-0 pr-3">
                  <p className="text-xs font-bold text-[#120b0d] truncate">{listing.itemId?.name || 'Product'}</p>
                  <p className="text-[11px] text-rose-700 font-semibold">
                    {listing.stock?.available ?? 0} left (reorder ≤ {listing.stock?.reorderLevel ?? 5})
                  </p>
                </div>
                <RefreshCw className="size-3.5 text-rose-600 shrink-0" />
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  )
}
