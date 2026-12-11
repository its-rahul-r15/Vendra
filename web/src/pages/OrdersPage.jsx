import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Package, Clock, ArrowRight, Store } from 'lucide-react'
import { ordersApi } from '@/api'
import { useRequireAuth } from '@/hooks/useRequireAuth'
import { formatINRFromPaise } from '@/utils/money'
import { Spinner } from '@/components/ui/Spinner'
import { EmptyState } from '@/components/ui/EmptyState'
import { Badge } from '@/components/ui/Badge'

const STATUS_TONE = {
  PLACED: 'warn',
  ACCEPTED: 'dark',
  CONFIRMED: 'dark',
  PREPARING: 'dark',
  READY_FOR_PICKUP: 'warn',
  READY: 'warn',
  OUT_FOR_DELIVERY: 'warn',
  DELIVERED: 'veg',
  CANCELLED: 'nonveg',
  REJECTED: 'nonveg',
}

export function OrdersPage() {
  const { ready } = useRequireAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const checkoutFilter = searchParams.get('checkout')
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!ready) return
    ordersApi
      .mine({ limit: 40 })
      .then(({ orders: list }) => setOrders(list || []))
      .catch(() => setOrders([]))
      .finally(() => setLoading(false))
  }, [ready])

  const displayedOrders = checkoutFilter
    ? orders.filter((o) => String(o.checkoutId || '') === checkoutFilter)
    : orders

  if (!ready || loading) {
    return (
      <div className="container-app flex min-h-[50vh] items-center justify-center py-24">
        <Spinner className="size-8 text-[#0a0a0a]" />
      </div>
    )
  }

  if (!orders.length) {
    return (
      <div className="container-app py-16 animate-rise">
        <EmptyState
          title="No orders found"
          description="You haven't placed any orders yet."
          actionLabel="Browse products"
          onAction={() => (window.location.href = '/categories')}
        />
      </div>
    )
  }

  return (
    <div className="container-app py-10 animate-rise">
      <div className="mb-8 border-b border-[#e7e5df] pb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-[#737069]">
            {checkoutFilter ? 'Multi-Seller Checkout Split' : 'Purchase History'}
          </span>
          <h1 className="mt-1 text-3xl font-black text-[#0a0a0a]">
            {checkoutFilter
              ? `Checkout Sub-Orders (${displayedOrders.length})`
              : `Your Orders (${displayedOrders.length})`}
          </h1>
        </div>
        {checkoutFilter && (
          <button
            type="button"
            onClick={() => setSearchParams({})}
            className="rounded-lg border border-[#e7e5df] px-3 py-1.5 text-xs font-bold text-[#0a0a0a] hover:bg-slate-50 cursor-pointer"
          >
            View All Orders
          </button>
        )}
      </div>

      <div className="space-y-4">
        {displayedOrders.map((order) => {
          const id = order._id || order.id
          const status = String(order.orderStatus || order.status || 'PLACED').toUpperCase()
          const items = Array.isArray(order.items) ? order.items : []
          const totalPaise =
            order.pricing?.totalPaise ??
            order.totalAmount ??
            order.grandTotal ??
            0
          const itemsCount = items.length
          const itemNamesSummary = items
            .map((item) => {
              const name = item.name || item.itemId?.name || item.menuItem?.name || 'Item'
              const qty = item.quantity || 1
              return `${name} × ${qty}`
            })
            .join(', ')

          return (
            <Link
              key={id}
              to={`/orders/${id}`}
              className="group block rounded-2xl border border-[#e7e5df] bg-white p-5 transition hover:border-[#0a0a0a] hover:shadow-sm sm:p-6"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-3">
                    <p className="font-bold text-base text-[#0a0a0a]">
                      {order.vendorId?.name ||
                        order.restaurant?.name ||
                        order.vendor?.name ||
                        order.restaurantName ||
                        'Vendra Order'}
                    </p>
                    <Badge tone={STATUS_TONE[status] || 'neutral'}>
                      {status.replace(/_/g, ' ')}
                    </Badge>
                  </div>

                  {itemNamesSummary ? (
                    <p className="mt-1.5 text-sm font-semibold text-[#120b0d] line-clamp-1">
                      {itemNamesSummary}
                    </p>
                  ) : null}

                  <p className="mt-1 text-xs text-[#737069]">
                    Placed on {new Date(order.createdAt || Date.now()).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })} · ID: <span className="font-mono">{order.orderNumber || String(id).slice(-8)}</span>
                  </p>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-6">
                  <div className="text-left sm:text-right">
                    <p className="text-base font-black text-[#0a0a0a]">
                      {formatINRFromPaise(totalPaise)}
                    </p>
                    <p className="text-xs text-[#737069]">
                      {itemsCount} {itemsCount === 1 ? 'item' : 'items'}
                    </p>
                  </div>
                  <div className="grid size-9 place-items-center rounded-xl bg-[#faf9f5] border border-[#e7e5df] group-hover:bg-[#0a0a0a] group-hover:text-white transition">
                    <ArrowRight className="size-4" />
                  </div>
                </div>
              </div>
            </Link>
          )
        })}
      </div>
    </div>
  )
}
