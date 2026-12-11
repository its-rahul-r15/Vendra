import React, { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  TrendingUp,
  TrendingDown,
  ShieldAlert,
  CloudDrizzle,
  ChevronRight,
  ShoppingBag,
  Sliders,
} from 'lucide-react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip as RechartsTooltip,
} from 'recharts';
import { useApp } from '@/context/AppContext';
import { formatPaise } from '@/utils/formatters';
import { cn } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

const ORDER_STATUS_META = [
  { key: 'PENDING', label: 'Pending', color: '#f59e0b' },
  { key: 'CONFIRMED', label: 'Confirmed', color: '#8b5cf6' },
  { key: 'PREPARING', label: 'Preparing / Packing', color: '#2563eb' },
  { key: 'READY', label: 'Ready for Pickup', color: '#06b6d4' },
  { key: 'OUT_FOR_DELIVERY', label: 'Out for Delivery', color: '#14b8a6' },
  { key: 'DELIVERED', label: 'Delivered', color: '#10b981' },
  { key: 'CANCELLED', label: 'Cancelled', color: '#e11d48' },
];

function MiniSparkline({ positive = true }) {
  const path = positive
    ? 'M2 18 L12 15 L22 16 L32 10 L42 12 L54 4'
    : 'M2 6 L12 10 L22 8 L32 14 L42 13 L54 18';
  const stroke = positive ? '#10b981' : '#ef4444';
  return (
    <svg width="56" height="22" viewBox="0 0 56 22" fill="none" className="shrink-0">
      <path d={path} stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function getOrderStatusVariant(status) {
  switch (status) {
    case 'DELIVERED':
      return 'success';
    case 'CANCELLED':
      return 'destructive';
    case 'PENDING':
      return 'warning';
    case 'PREPARING':
    case 'OUT_FOR_DELIVERY':
    case 'READY':
      return 'info';
    case 'CONFIRMED':
      return 'purple';
    default:
      return 'secondary';
  }
}

export const Dashboard = () => {
  const navigate = useNavigate();
  const {
    stats,
    orders,
    sellers,
    users,
    categories,
    remoteConfig,
    toggleRainSurge,
    toggleMaintenanceMode,
  } = useApp();

  const metrics = useMemo(() => {
    const pendingCount = orders.filter((o) => ['PENDING', 'PLACED'].includes(o.status)).length;
    const activeCount = orders.filter(
      (o) => !['DELIVERED', 'CANCELLED', 'REJECTED', 'EXPIRED', 'REFUNDED'].includes(o.status)
    ).length;
    const deliveredCount = orders.filter((o) => o.status === 'DELIVERED').length;
    const refundCount = orders.filter(
      (o) => o.refund?.status && o.refund.status !== 'NONE'
    ).length;
    const codOrders = orders.filter(
      (o) => String(o.paymentMethod || '').toUpperCase() === 'COD'
    ).length;
    const onlineOrders = orders.length - codOrders;
    const customersCount = stats.totalCustomers || users.filter((u) => u.role === 'CUSTOMER').length || users.length;
    const openSellersCount = sellers.filter((s) => s.isOpen).length;

    return {
      pendingCount,
      activeCount,
      deliveredCount,
      refundCount,
      codOrders,
      onlineOrders,
      customersCount,
      openSellersCount,
    };
  }, [orders, users, sellers, stats.totalCustomers]);

  const kpiCards = [
    {
      title: 'Total Sales (GMV)',
      value: formatPaise(stats.todayGmv),
      pill: stats.gmvGrowth || '+0%',
      positive: !String(stats.gmvGrowth || '').startsWith('-'),
      bg: 'bg-[#c9f0e8]',
      to: '/orders',
    },
    {
      title: 'Total Orders',
      value: String(stats.totalOrdersToday || orders.length),
      pill: `${metrics.activeCount} active`,
      positive: true,
      bg: 'bg-[#fef1a2]',
      to: '/orders',
    },
    {
      title: 'Total Customers',
      value: String(metrics.customersCount),
      pill: `${users.length} total`,
      positive: true,
      bg: 'bg-[#fdd5b1]',
      to: '/users',
    },
    {
      title: 'Pending Orders',
      value: String(metrics.pendingCount),
      pill: metrics.pendingCount > 0 ? 'Action needed' : 'All clear',
      positive: metrics.pendingCount === 0,
      bg: 'bg-[#fddcf0]',
      to: '/orders',
    },
    {
      title: 'Refund Requests',
      value: String(metrics.refundCount),
      pill: metrics.refundCount > 0 ? 'Review' : '0 open',
      positive: metrics.refundCount === 0,
      bg: 'bg-[#cad8fd]',
      to: '/orders',
    },
    {
      title: 'Categories & Catalog',
      value: String(categories.length),
      pill: `${categories.filter((c) => c.active).length} active`,
      positive: true,
      bg: 'bg-[#fbd49c]',
      to: '/catalog',
    },
    {
      title: 'Active Sellers',
      value: String(stats.activeSellers || metrics.openSellersCount),
      pill: `${sellers.length} onboarded`,
      positive: true,
      bg: 'bg-[#d0f2a7]',
      to: '/sellers',
    },
    {
      title: 'Online vs COD Orders',
      value: `${metrics.onlineOrders} / ${metrics.codOrders}`,
      pill: orders.length ? `${Math.round((metrics.onlineOrders / orders.length) * 100)}% online` : '0% online',
      positive: true,
      bg: 'bg-[#b9e2fe]',
      to: '/orders',
    },
  ];

  const statusBreakdown = useMemo(() => {
    const statusMatchMap = {
      PENDING: ['PENDING', 'PLACED', 'PAYMENT_PENDING'],
      CONFIRMED: ['CONFIRMED', 'ACCEPTED'],
      PREPARING: ['PREPARING', 'PACKED'],
      READY: ['READY', 'READY_FOR_PICKUP'],
      OUT_FOR_DELIVERY: ['OUT_FOR_DELIVERY', 'SHIPPED', 'PICKED_UP'],
      DELIVERED: ['DELIVERED'],
      CANCELLED: ['CANCELLED', 'REJECTED', 'EXPIRED'],
    };
    const counts = ORDER_STATUS_META.map((meta) => ({
      ...meta,
      value: orders.filter((o) => (statusMatchMap[meta.key] || [meta.key]).includes(o.status)).length,
    }));

    const refunded = orders.filter((o) => o.refund?.status && o.refund.status !== 'NONE').length;
    counts.push({ key: 'REFUNDED', label: 'Refunded / Claim', color: '#0f766e', value: refunded });
    return counts;
  }, [orders]);

  const pieData = useMemo(
    () => statusBreakdown.filter((item) => item.value > 0),
    [statusBreakdown]
  );

  // Top sellers aggregated from live orders + sellers list
  const topSellers = useMemo(() => {
    const revenueMap = new Map();
    orders.forEach((ord) => {
      const name = ord.sellerName || 'Seller Partner';
      const entry = revenueMap.get(name) || { name, revenue: 0, orderCount: 0 };
      entry.revenue += Number(ord.totalAmount || 0);
      entry.orderCount += 1;
      revenueMap.set(name, entry);
    });

    sellers.forEach((s) => {
      if (!revenueMap.has(s.name)) {
        revenueMap.set(s.name, { name: s.name, revenue: 0, orderCount: 0, isOpen: s.isOpen });
      } else {
        revenueMap.get(s.name).isOpen = s.isOpen;
      }
    });

    return Array.from(revenueMap.values())
      .sort((a, b) => b.revenue - a.revenue || b.orderCount - a.orderCount)
      .slice(0, 5);
  }, [orders, sellers]);

  return (
    <div className="space-y-6">
      {/* Maintenance Alert Banner */}
      {remoteConfig.isMaintenanceMode && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4">
          <div className="flex items-start sm:items-center gap-3">
            <ShieldAlert className="size-5 text-rose-600 shrink-0 mt-0.5 sm:mt-0" />
            <div>
              <p className="text-sm font-bold text-rose-900">Consumer Storefront Under Maintenance</p>
              <p className="text-xs text-rose-700">
                Checkout is currently paused. Message: &ldquo;{remoteConfig.maintenanceMessage}&rdquo;
              </p>
            </div>
          </div>
          <Button variant="destructive" size="sm" onClick={toggleMaintenanceMode} className="shrink-0">
            Disable Maintenance
          </Button>
        </div>
      )}

      {/* Main White Dashboard Container matching inspiration */}
      <div className="rounded-3xl border border-[#e2ece8] bg-white p-4 sm:p-6 shadow-xs space-y-6">
        {/* Top Row: Title + Quick Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
              Dashboard Overview
            </h1>
            <p className="text-xs text-slate-500">
              Live ecommerce metrics, order status distribution, and seller activity.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={() => navigate('/orders')}>
              <ShoppingBag className="size-3.5" />
              <span>Active Orders ({metrics.activeCount})</span>
            </Button>
            <Button variant="outline" size="sm" onClick={() => navigate('/remote-config')}>
              <Sliders className="size-3.5" />
              <span>Config</span>
            </Button>
          </div>
        </div>

        {/* 8 Pastel KPI Cards (4x2 Desktop Grid) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {kpiCards.map((card) => (
            <button
              key={card.title}
              type="button"
              onClick={() => navigate(card.to)}
              className={cn(
                'rounded-2xl p-5 text-left transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md cursor-pointer',
                card.bg
              )}
            >
              <p className="text-xs font-semibold text-slate-700">{card.title}</p>
              <div className="mt-4 flex items-center justify-between gap-2">
                <span className="text-2xl sm:text-[26px] font-extrabold tracking-tight text-slate-900 tabular-nums">
                  {card.value}
                </span>
                <span
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-bold shadow-2xs shrink-0',
                    card.positive ? 'text-emerald-600' : 'text-rose-600'
                  )}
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

        {/* Middle 2-Column Analytics Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Order Status + Pie Chart */}
          <Card className="lg:col-span-7">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <CardTitle>Order Status</CardTitle>
                  <CardDescription>Live breakdown across recent marketplace orders</CardDescription>
                </div>
                <Link
                  to="/orders"
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#044e4a] hover:underline"
                >
                  <span>Manage</span>
                  <ChevronRight className="size-3.5" />
                </Link>
              </div>
            </CardHeader>
            <CardContent className="pt-2">
              <div className="grid grid-cols-1 md:grid-cols-2 items-center gap-6">
                {/* Status List */}
                <div className="space-y-2.5">
                  {statusBreakdown.map((item) => (
                    <div
                      key={item.key}
                      className="flex items-center justify-between text-xs sm:text-sm py-0.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="size-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="truncate font-medium text-slate-700">{item.label}</span>
                      </div>
                      <span className="font-bold text-slate-900 tabular-nums">{item.value}</span>
                    </div>
                  ))}
                </div>

                {/* Interactive Pie Chart */}
                <div className="h-60 w-full flex items-center justify-center">
                  {pieData.length === 0 ? (
                    <div className="flex size-44 items-center justify-center rounded-full border-8 border-dashed border-[#e2ece8] text-center p-4">
                      <span className="text-xs font-semibold text-slate-400">No orders yet</span>
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={pieData}
                          dataKey="value"
                          nameKey="label"
                          cx="50%"
                          cy="50%"
                          outerRadius={94}
                          strokeWidth={2}
                          stroke="#ffffff"
                        >
                          {pieData.map((entry) => (
                            <Cell key={entry.key} fill={entry.color} />
                          ))}
                        </Pie>
                        <RechartsTooltip
                          contentStyle={{
                            borderRadius: '12px',
                            border: '1px solid #e2ece8',
                            boxShadow: '0 8px 20px rgba(0,0,0,0.08)',
                            fontSize: '12px',
                            fontWeight: 600,
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Right: Top Sellers + Quick Ops Toggles */}
          <Card className="lg:col-span-5 flex flex-col justify-between">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <CardTitle>Top Sellers By Sales</CardTitle>
                  <CardDescription>Total GMV {formatPaise(stats.todayGmv)}</CardDescription>
                </div>
                <Link
                  to="/sellers"
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#044e4a] hover:underline"
                >
                  <span>All Sellers</span>
                  <ChevronRight className="size-3.5" />
                </Link>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {topSellers.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-400">
                  No seller data available yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {topSellers.map((seller, idx) => (
                    <div
                      key={seller.name + idx}
                      className="flex items-center justify-between gap-3 rounded-xl px-2 py-1.5 hover:bg-[#f6fbf9] transition"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#e7f6f1] text-xs font-extrabold text-[#044e4a]">
                          {seller.name?.[0]?.toUpperCase() || 'S'}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs sm:text-sm font-bold text-slate-800">
                            {seller.name}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {seller.orderCount} {seller.orderCount === 1 ? 'order' : 'orders'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <MiniSparkline positive={seller.revenue > 0 || seller.isOpen !== false} />
                        <span className="text-xs sm:text-sm font-extrabold text-slate-900 tabular-nums min-w-[64px] text-right">
                          {formatPaise(seller.revenue)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Quick Ops Strip */}
              <div className="rounded-2xl border border-[#e2ece8] bg-[#f7fbfa] p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                    <CloudDrizzle className="size-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-800 truncate">
                      Rain & Surge Pricing
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {remoteConfig.rainSurgeActive
                        ? `Active (+₹${remoteConfig.rainSurgeFee || 0})`
                        : 'Standard delivery slabs'}
                    </p>
                  </div>
                </div>
                <Switch
                  checked={Boolean(remoteConfig.rainSurgeActive)}
                  onCheckedChange={toggleRainSurge}
                  aria-label="Toggle rain surge pricing"
                />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Bottom Recent Orders Quick Table */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>Recent Orders Stream</CardTitle>
                <CardDescription>Live marketplace orders synced automatically</CardDescription>
              </div>
              <Button variant="secondary" size="sm" onClick={() => navigate('/orders')}>
                <span>Open Full Orders</span>
                <ChevronRight className="size-3.5" />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {orders.length === 0 ? (
              <p className="px-6 py-10 text-center text-xs text-slate-500">
                No orders in database yet. New orders will appear here in real time.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Order ID</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Seller</TableHead>
                    <TableHead>Payment</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {orders.slice(0, 6).map((order) => (
                    <TableRow
                      key={order.id}
                      onClick={() => navigate('/orders')}
                      className="cursor-pointer"
                    >
                      <TableCell className="font-mono font-bold text-[#044e4a]">
                        {order.id}
                      </TableCell>
                      <TableCell>
                        <div className="font-semibold text-slate-900">{order.customerName}</div>
                        <div className="text-[11px] text-slate-500">{order.placedAt}</div>
                      </TableCell>
                      <TableCell className="text-slate-600">{order.sellerName}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{order.paymentMethod}</Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={getOrderStatusVariant(order.status)}>{order.status}</Badge>
                      </TableCell>
                      <TableCell className="text-right font-extrabold text-slate-900 tabular-nums">
                        {formatPaise(order.totalAmount)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
