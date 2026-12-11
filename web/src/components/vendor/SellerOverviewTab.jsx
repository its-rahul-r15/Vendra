import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  PackageCheck,
  RefreshCw,
  TrendingDown,
  TrendingUp,
} from 'lucide-react'
import { vendorsApi } from '@/api'
import { formatINRFromPaise } from '@/utils/money'
import { Spinner } from '@/components/ui/Spinner'

function MiniSparkline({ positive = true }) {
  const path = positive
    ? 'M2 18 L12 15 L22 16 L32 10 L42 12 L54 4'
    : 'M2 6 L12 10 L22 8 L32 14 L42 13 L54 18'
  const stroke = positive ? '#10b981' : '#ef4444'
  return (
    <svg width="56" height="22" viewBox="0 0 56 22" fill="none" className="shrink-0">
      <path d={path} stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function SvgPieChart({ segments }) {
  const total = segments.reduce((sum, s) => sum + s.value, 0)
  if (total === 0) {
    return (
      <div className="flex size-44 items-center justify-center rounded-full border-8 border-dashed border-[#e2ece8] text-center p-4">
        <span className="text-xs font-semibold text-slate-400">No orders yet</span>
      </div>
    )
  }

  let currentAngle = -90
  const cx = 100
  const cy = 100
  const r = 84

  const paths = segments
    .filter((s) => s.value > 0)
    .map((seg) => {
      const sliceAngle = (seg.value / total) * 360
      if (sliceAngle >= 359.9) {
        return <circle key={seg.key} cx={cx} cy={cy} r={r} fill={seg.color} />
      }
      const startRad = (currentAngle * Math.PI) / 180
      const endRad = ((currentAngle + sliceAngle) * Math.PI) / 180
      const x1 = cx + r * Math.cos(startRad)
      const y1 = cy + r * Math.sin(startRad)
      const x2 = cx + r * Math.cos(endRad)
      const y2 = cy + r * Math.sin(endRad)
      const largeArc = sliceAngle > 180 ? 1 : 0
      currentAngle += sliceAngle
      return (
        <path
          key={seg.key}
          d={`M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`}
          fill={seg.color}
          stroke="#ffffff"
          strokeWidth="2"
        >
          <title>{`${seg.label}: ${seg.value}`}</title>
        </path>
      )
    })

  return (
    <svg viewBox="0 0 200 200" className="size-48 shrink-0">
      {paths}
    </svg>
  )
}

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

  const s = data?.summary || {}
  const trend = data?.salesTrend || []
  const topProducts = data?.topProducts || []
  const lowStock = data?.lowStockItems || []
  const recentOrders = data?.recentOrders || []
  const maxTrendRev = Math.max(1, ...trend.map((d) => d.revenuePaise || 0))

  const statusSegments = useMemo(() => {
    const delivered = s.deliveredOrders || 0
    const cancelled = s.cancelledOrders || 0
    const pending = s.pendingActionOrders || 0
    const processing = Math.max(0, (s.totalOrders || 0) - delivered - cancelled - pending)
    return [
      { key: 'delivered', label: 'Delivered', value: delivered, color: '#10b981' },
      { key: 'processing', label: 'In Progress', value: processing, color: '#2563eb' },
      { key: 'pending', label: 'Pending Action', value: pending, color: '#f59e0b' },
      { key: 'cancelled', label: 'Cancelled', value: cancelled, color: '#e11d48' },
    ]
  }, [s])

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Spinner className="size-7 text-[#044e4a]" />
      </div>
    )
  }

  const kpiCards = [
    {
      title: 'Delivered Revenue',
      value: formatINRFromPaise(s.grossRevenuePaise || 0),
      pill: `Avail: ${formatINRFromPaise(s.availableBalancePaise || 0)}`,
      positive: true,
      bg: 'bg-[#c9f0e8]',
      tab: 'earnings',
    },
    {
      title: 'Total Orders',
      value: String(s.totalOrders || 0),
      pill: `${s.deliveredOrders || 0} delivered`,
      positive: true,
      bg: 'bg-[#fef1a2]',
      tab: 'orders',
    },
    {
      title: 'Pending Actions',
      value: String((s.pendingActionOrders || 0) + (s.pendingReturnsCount || 0)),
      pill: `${s.pendingActionOrders || 0} orders`,
      positive: (s.pendingActionOrders || 0) === 0,
      bg: 'bg-[#fdd5b1]',
      tab: 'orders',
    },
    {
      title: 'Return Requests',
      value: String(s.pendingReturnsCount || 0),
      pill: (s.pendingReturnsCount || 0) > 0 ? 'Review' : '0 open',
      positive: (s.pendingReturnsCount || 0) === 0,
      bg: 'bg-[#fddcf0]',
      tab: 'returns',
    },
    {
      title: 'Active Products',
      value: String(s.activeProducts || 0),
      pill: `${s.totalProducts ?? s.activeProducts ?? 0} total`,
      positive: true,
      bg: 'bg-[#cad8fd]',
      tab: 'products',
    },
    {
      title: 'Low Stock Alerts',
      value: String(s.lowStockCount || 0),
      pill: (s.lowStockCount || 0) > 0 ? 'Restock soon' : 'Healthy',
      positive: (s.lowStockCount || 0) === 0,
      bg: 'bg-[#fbd49c]',
      tab: 'products',
    },
    {
      title: 'Delivered Orders',
      value: String(s.deliveredOrders || 0),
      pill: `${s.totalOrders ? Math.round(((s.deliveredOrders || 0) / s.totalOrders) * 100) : 0}% rate`,
      positive: true,
      bg: 'bg-[#d0f2a7]',
      tab: 'orders',
    },
    {
      title: 'Pending Payouts',
      value: formatINRFromPaise(s.pendingPayoutsPaise || 0),
      pill: `Avg ${formatINRFromPaise(s.avgOrderValuePaise || 0)}`,
      positive: true,
      bg: 'bg-[#b9e2fe]',
      tab: 'earnings',
    },
  ]

  return (
    <div className="space-y-5">
      <div className="rounded-3xl border border-[#e2ece8] bg-white p-5 sm:p-6 shadow-xs space-y-6">
        {/* Top Row: Title + Range Selector */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
              Dashboard Overview
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Sales, order fulfillment, and inventory alerts for {vendor?.name}
            </p>
          </div>

          <div className="inline-flex rounded-full border border-[#dcebe6] bg-[#eef7f4] p-1 self-start sm:self-auto">
            {[
              { id: '7d', label: '7 Days' },
              { id: '30d', label: '30 Days' },
              { id: '90d', label: '90 Days' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRange(opt.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                  range === opt.id
                    ? 'bg-[#044e4a] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* 8 Pastel KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {kpiCards.map((card) => (
            <button
              key={card.title}
              type="button"
              onClick={() => onNavigateTab?.(card.tab)}
              className={`rounded-2xl p-5 text-left transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md cursor-pointer ${card.bg}`}
            >
              <p className="text-xs font-semibold text-slate-700">{card.title}</p>
              <div className="mt-4 flex items-center justify-between gap-2">
                <span className="text-2xl sm:text-[26px] font-extrabold tracking-tight text-slate-900 tabular-nums">
                  {card.value}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-bold shadow-2xs shrink-0 ${
                    card.positive ? 'text-emerald-600' : 'text-rose-600'
                  }`}
                >
                  <span>{card.pill}</span>
                  {card.positive ? (
                    <TrendingUp className="size-3" />
                  ) : (
                    <TrendingDown className="size-3" />
                  )}
                </span>
              </div>
            </button>
          ))}
        </div>

        {/* Analytics Split: Order Status + Daily Sales + Top Products */}
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left: Order Status Pie Breakdown */}
          <div className="lg:col-span-6 rounded-2xl border border-[#e2ece8] bg-white p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">Order Status</h3>
                <p className="text-xs text-slate-500">Status distribution for selected window</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab?.('orders')}
                className="text-xs font-bold text-[#044e4a] hover:underline cursor-pointer"
              >
                Manage →
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-5">
              <div className="space-y-2.5">
                {statusSegments.map((seg) => (
                  <div key={seg.key} className="flex items-center justify-between text-xs sm:text-sm">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="size-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: seg.color }}
                      />
                      <span className="font-medium text-slate-700">{seg.label}</span>
                    </div>
                    <span className="font-bold text-slate-900 tabular-nums">{seg.value}</span>
                  </div>
                ))}
              </div>
              <div className="flex justify-center">
                <SvgPieChart segments={statusSegments} />
              </div>
            </div>
          </div>

          {/* Right: Top Products By Sales */}
          <div className="lg:col-span-6 rounded-2xl border border-[#e2ece8] bg-white p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">Top Products By Sales</h3>
                <p className="text-xs text-slate-500">
                  Total Revenue {formatINRFromPaise(s.grossRevenuePaise || 0)}
                </p>
              </div>
              <PackageCheck className="size-4 text-[#044e4a]" />
            </div>

            {topProducts.length ? (
              <div className="space-y-3">
                {topProducts.slice(0, 5).map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-3 rounded-xl px-2 py-1.5 hover:bg-[#f6fbf9] transition"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#e7f6f1] text-xs font-extrabold text-[#044e4a]">
                        {item.name?.[0]?.toUpperCase() || 'P'}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-xs sm:text-sm font-bold text-slate-800">
                          {item.name}
                        </p>
                        <p className="text-[11px] text-slate-500">{item.quantity} units sold</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <MiniSparkline positive={(item.revenuePaise || 0) > 0} />
                      <span className="text-xs sm:text-sm font-extrabold text-slate-900 tabular-nums">
                        {formatINRFromPaise(item.revenuePaise || 0)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="h-44 flex items-center justify-center text-xs text-slate-500 bg-[#f7fbfa] rounded-2xl border border-[#edf4f1]">
                Top products will appear once orders arrive.
              </div>
            )}
          </div>
        </div>

        {/* Daily Sales Trend Bar Strip */}
        <div className="rounded-2xl border border-[#e2ece8] bg-white p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">Daily Sales Trend</h3>
              <p className="text-xs text-slate-500">Revenue across the selected window</p>
            </div>
            <TrendingUp className="size-4 text-[#044e4a]" />
          </div>

          {trend.length ? (
            <div className="flex items-end gap-2 h-40 pt-3 overflow-x-auto pb-1">
              {trend.map((day) => {
                const heightPct = Math.max(
                  10,
                  Math.round(((day.revenuePaise || 0) / maxTrendRev) * 100),
                )
                return (
                  <div
                    key={day.date}
                    className="flex-1 min-w-[26px] flex flex-col items-center gap-1.5 group"
                  >
                    <div className="w-full flex items-end justify-center h-28">
                      <div
                        title={`${day.date}: ${formatINRFromPaise(day.revenuePaise)} (${day.orders} orders)`}
                        style={{ height: `${heightPct}%` }}
                        className="w-full max-w-[26px] rounded-t-lg bg-[#044e4a]/80 group-hover:bg-[#044e4a] transition-all"
                      />
                    </div>
                    <span className="text-[10px] font-semibold text-slate-500">
                      {day.date.slice(5)}
                    </span>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="h-36 flex items-center justify-center text-xs text-slate-500 bg-[#f7fbfa] rounded-2xl border border-[#edf4f1]">
              No completed sales recorded in this period yet.
            </div>
          )}
        </div>

        {/* Recent Orders */}
        <div className="rounded-2xl border border-[#e2ece8] bg-white p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">Recent Orders</h3>
              <p className="text-xs text-slate-500">Latest orders needing attention or tracking</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab?.('orders')}
              className="text-xs font-bold text-[#044e4a] hover:underline cursor-pointer"
            >
              View All Orders →
            </button>
          </div>
          {recentOrders.length ? (
            <div className="divide-y divide-[#edf4f1]">
              {recentOrders.slice(0, 5).map((ord) => {
                const st = String(ord.orderStatus || ord.status || 'PLACED').toUpperCase()
                const totalP = Number(ord.pricing?.totalPaise) || 0
                return (
                  <div
                    key={ord._id}
                    className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-mono font-bold text-[#044e4a]">
                        {ord.orderNumber || `#${String(ord._id).slice(-6)}`}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {ord.customerId?.name || 'Customer'} •{' '}
                        {new Date(ord.createdAt).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                        })}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="rounded-full bg-[#eefaf6] px-2.5 py-0.5 text-[10px] font-bold text-[#044e4a]">
                        {st.replace(/_/g, ' ')}
                      </span>
                      <span className="font-extrabold text-slate-900 tabular-nums">
                        {formatINRFromPaise(totalP)}
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="h-24 flex items-center justify-center text-xs text-slate-500 bg-[#f7fbfa] rounded-2xl border border-[#edf4f1]">
              No recent orders yet.
            </div>
          )}
        </div>

        {/* Low Stock Alert Strip */}
        {lowStock.length > 0 ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="size-4 text-rose-600" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Low Stock Attention Required</h3>
                  <p className="text-xs text-slate-500">Items at or below reorder threshold</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab?.('products')}
                className="text-xs font-bold text-[#044e4a] hover:underline cursor-pointer"
              >
                Update Stock →
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {lowStock.map((listing) => (
                <div
                  key={listing._id}
                  className="flex items-center justify-between rounded-xl border border-rose-200 bg-white px-4 py-3"
                >
                  <div className="min-w-0 pr-3">
                    <p className="text-xs font-bold text-slate-900 truncate">
                      {listing.itemId?.name || 'Product'}
                    </p>
                    <p className="text-[11px] text-rose-600 font-semibold">
                      {listing.stock?.available ?? 0} left (reorder ≤{' '}
                      {listing.stock?.reorderLevel ?? 5})
                    </p>
                  </div>
                  <RefreshCw className="size-3.5 text-rose-600 shrink-0" />
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
