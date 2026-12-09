import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeft,
  Bell,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  IndianRupee,
  LayoutDashboard,
  Menu,
  Package,
  Power,
  RotateCcw,
  Search,
  Settings,
  ShoppingBag,
  Star,
  Store,
  X,
} from 'lucide-react'
import { notificationsApi, vendorsApi } from '@/api'
import { useRequireAuth } from '@/hooks/useRequireAuth'
import { useUiStore } from '@/stores/ui.store'
import { Spinner } from '@/components/ui/Spinner'
import { Toaster } from '@/components/ui/Toaster'
import { SellerOverviewTab } from '@/components/vendor/SellerOverviewTab'
import { SellerProductsTab } from '@/components/vendor/SellerProductsTab'
import { SellerOrdersTab } from '@/components/vendor/SellerOrdersTab'
import { SellerReturnsTab } from '@/components/vendor/SellerReturnsTab'
import { SellerEarningsTab } from '@/components/vendor/SellerEarningsTab'
import { SellerReviewsTab } from '@/components/vendor/SellerReviewsTab'
import { SellerSettingsTab } from '@/components/vendor/SellerSettingsTab'
import { SellerNotificationsTab } from '@/components/vendor/SellerNotificationsTab'

const NAV_GROUPS = [
  {
    label: null,
    items: [{ id: 'overview', label: 'Dashboard', icon: LayoutDashboard }],
  },
  {
    label: 'Product Management',
    items: [{ id: 'products', label: 'All Products', icon: Package }],
  },
  {
    label: 'Order Management',
    items: [
      { id: 'orders', label: 'Orders', icon: ShoppingBag },
      { id: 'returns', label: 'Returns & Refunds', icon: RotateCcw },
    ],
  },
  {
    label: 'Finance Management',
    items: [{ id: 'earnings', label: 'Earnings & Payouts', icon: IndianRupee }],
  },
  {
    label: 'Store & Engagement',
    items: [
      { id: 'reviews', label: 'Customer Reviews', icon: Star },
      { id: 'notifications', label: 'Alerts', icon: Bell, showUnread: true },
      { id: 'settings', label: 'Store Settings', icon: Settings },
    ],
  },
]

function SellerSidebarContent({
  collapsed,
  activeTab,
  onSelectTab,
  unreadCount,
  selectedStore,
  onToggleOpen,
}) {
  const isOpen = selectedStore?.isOpen !== false

  return (
    <div className="flex h-full flex-col bg-[#044e4a] text-white select-none">
      {/* Brand Header */}
      <div
        className={`flex h-16 items-center border-b border-white/10 px-4 shrink-0 ${
          collapsed ? 'justify-center px-2' : 'gap-3'
        }`}
      >
        <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/20 shadow-sm">
          <span className="text-lg font-extrabold tracking-tight text-white">V</span>
        </div>
        {!collapsed ? (
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-base font-extrabold tracking-tight text-white truncate">
                Vendra
              </span>
              <span className="rounded-md bg-[#0e6f69] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-teal-100">
                Seller
              </span>
            </div>
          </div>
        ) : null}
      </div>

      {/* Grouped Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {NAV_GROUPS.map((group, idx) => (
          <div key={group.label || `core-${idx}`} className="space-y-1">
            {group.label && !collapsed ? (
              <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-widest text-amber-200/80">
                {group.label}
              </p>
            ) : null}
            {group.label && collapsed ? <div className="mx-2 my-2 h-px bg-white/10" /> : null}

            {group.items.map((item) => {
              const Icon = item.icon
              const isActive = activeTab === item.id
              const badge = item.showUnread && unreadCount > 0 ? unreadCount : null

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  title={collapsed ? item.label : undefined}
                  className={`w-full group flex items-center rounded-xl text-[13px] font-medium transition-all duration-150 cursor-pointer ${
                    collapsed ? 'justify-center p-2.5' : 'gap-3 px-3.5 py-2.5'
                  } ${
                    isActive
                      ? 'bg-[#dcf2ea] text-[#044e4a] font-bold shadow-xs'
                      : 'text-teal-100/80 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="size-[18px] shrink-0" />
                  {!collapsed ? (
                    <span className="flex flex-1 items-center justify-between min-w-0 gap-2">
                      <span className="truncate">{item.label}</span>
                      {badge ? (
                        <span className="rounded-full bg-amber-300 px-2 py-0.5 text-[10px] font-extrabold text-[#044e4a]">
                          {badge}
                        </span>
                      ) : null}
                    </span>
                  ) : null}
                </button>
              )
            })}
          </div>
        ))}
      </nav>

      {/* Bottom Store Status & Marketplace Link */}
      <div className="border-t border-white/10 p-3 space-y-2 shrink-0">
        {!collapsed ? (
          <>
            <button
              type="button"
              onClick={onToggleOpen}
              className="flex w-full items-center justify-between rounded-xl bg-[#033d3a] px-3 py-2 text-xs hover:bg-[#055752] transition cursor-pointer"
            >
              <span className="flex items-center gap-2 font-medium text-teal-100/90">
                <span
                  className={`size-2 rounded-full ${
                    isOpen ? 'bg-emerald-400 animate-pulse' : 'bg-rose-400'
                  }`}
                />
                <span>Store Status</span>
              </span>
              <span
                className={`text-[11px] font-bold ${
                  isOpen ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {isOpen ? 'Open' : 'Closed'}
              </span>
            </button>

            <Link
              to="/"
              className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-teal-100/80 hover:bg-white/10 hover:text-white transition"
            >
              <ArrowLeft className="size-3.5" />
              <span>Back to Marketplace</span>
            </Link>
          </>
        ) : (
          <Link
            to="/"
            title="Back to Marketplace"
            className="flex justify-center rounded-xl p-2 text-teal-100/80 hover:bg-white/10 hover:text-white transition"
          >
            <ArrowLeft className="size-4" />
          </Link>
        )}
      </div>
    </div>
  )
}

export function VendorDashboardPage() {
  const { ready, user } = useRequireAuth()
  const toast = useUiStore((s) => s.toast)

  const [loading, setLoading] = useState(true)
  const [stores, setStores] = useState([])
  const [selectedStore, setSelectedStore] = useState(null)
  const [application, setApplication] = useState(null)
  const [activeTab, setActiveTab] = useState('overview')
  const [collapsed, setCollapsed] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [quickSearch, setQuickSearch] = useState('')

  const [notifications, setNotifications] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)

  useEffect(() => {
    if (!ready) return
    loadStoresAndApplication()
    loadNotifications()
  }, [ready])

  async function loadStoresAndApplication() {
    setLoading(true)
    try {
      const [storesRes, appRes] = await Promise.allSettled([
        vendorsApi.myStores(),
        vendorsApi.myApplication(),
      ])

      const ownedStores = storesRes.status === 'fulfilled' ? storesRes.value || [] : []
      setStores(ownedStores)
      if (ownedStores.length > 0) {
        setSelectedStore((prev) =>
          prev ? ownedStores.find((s) => s._id === prev._id) || ownedStores[0] : ownedStores[0],
        )
      }

      if (appRes.status === 'fulfilled') {
        setApplication(appRes.value || null)
      }
    } catch (err) {
      toast(err.message || 'Could not load seller stores', 'error')
    } finally {
      setLoading(false)
    }
  }

  async function loadNotifications() {
    try {
      const res = await notificationsApi.list({ limit: 30 })
      setNotifications(res?.notifications || [])
      setUnreadCount(res?.pagination?.unreadCount || 0)
    } catch {
      /* non-blocking */
    }
  }

  async function handleToggleOpen() {
    if (!selectedStore?._id) return
    const nextOpen = selectedStore.isOpen === false
    try {
      const updated = await vendorsApi.updateSettings({ isOpen: nextOpen }, selectedStore._id)
      setSelectedStore(updated)
      setStores((prev) => prev.map((s) => (s._id === updated._id ? updated : s)))
      toast(nextOpen ? 'Store is now Open' : 'Store is now Closed', 'info')
    } catch (err) {
      toast(err.message || 'Could not toggle store status', 'error')
    }
  }

  const quickNavMatches = useMemo(() => {
    const q = quickSearch.trim().toLowerCase()
    if (!q) return []
    return NAV_GROUPS.flatMap((g) => g.items).filter((item) =>
      item.label.toLowerCase().includes(q),
    )
  }, [quickSearch])

  if (!ready || loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#eefaf6]">
        <Spinner className="size-8 text-[#044e4a]" />
      </div>
    )
  }

  if (!stores.length) {
    const appStatus = application?.approval?.status
    return (
      <div className="min-h-dvh bg-[#eefaf6] flex items-center justify-center p-4">
        <Toaster />
        <div className="w-full max-w-md rounded-3xl border border-[#e2ece8] bg-white p-8 sm:p-10 text-center shadow-lg space-y-4">
          <div className="size-14 mx-auto rounded-2xl bg-[#e7f6f1] text-[#044e4a] flex items-center justify-center">
            <Store className="size-7" />
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            {appStatus === 'pending'
              ? 'Seller Application Under Review'
              : appStatus === 'suspended'
              ? 'Store Currently Suspended'
              : appStatus === 'rejected'
              ? 'Application Needs Updates'
              : 'No Active Seller Store'}
          </h1>
          <p className="text-xs text-slate-500 leading-relaxed">
            {appStatus === 'pending'
              ? `Your store "${application?.name}" is being verified by operations.`
              : appStatus === 'suspended'
              ? application?.approval?.adminNote || 'Please contact Vendra support.'
              : 'Submit your seller onboarding application to activate your Vendra storefront.'}
          </p>
          <div className="pt-2 flex flex-wrap justify-center gap-3">
            <Link
              to="/"
              className="rounded-xl border border-[#d5e3de] bg-white px-5 py-2.5 text-xs font-bold text-slate-700 hover:bg-[#f4fbf8] transition"
            >
              Marketplace
            </Link>
            <Link
              to="/vendor/register"
              className="rounded-xl bg-[#044e4a] hover:bg-[#06635e] text-white px-5 py-2.5 text-xs font-bold transition"
            >
              {appStatus ? 'View Onboarding Status' : 'Become a Seller'}
            </Link>
          </div>
        </div>
      </div>
    )
  }

  const isStoreOpen = selectedStore?.isOpen !== false
  const initials = (user?.name || selectedStore?.name || 'S')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-[#eefaf6] text-slate-900 font-sans">
      <Toaster />

      {/* Desktop Collapsible Pine-Teal Sidebar */}
      <aside
        className={`relative hidden lg:flex shrink-0 flex-col transition-all duration-200 z-30 shadow-sm ${
          collapsed ? 'w-[76px]' : 'w-64'
        }`}
      >
        <SellerSidebarContent
          collapsed={collapsed}
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          unreadCount={unreadCount}
          selectedStore={selectedStore}
          onToggleOpen={handleToggleOpen}
        />
        <button
          type="button"
          onClick={() => setCollapsed((prev) => !prev)}
          className="absolute -right-3.5 top-5 z-40 flex size-7 items-center justify-center rounded-full border border-[#d5e3de] bg-white text-slate-700 shadow-md hover:bg-[#eefaf6] hover:text-[#044e4a] transition cursor-pointer"
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronRight className="size-4" /> : <ChevronLeft className="size-4" />}
        </button>
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/45 backdrop-blur-[2px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 w-72 h-full shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute right-3 top-4 z-20 rounded-lg p-1.5 text-teal-100 hover:bg-white/10 hover:text-white cursor-pointer"
              aria-label="Close navigation menu"
            >
              <X className="size-4" />
            </button>
            <SellerSidebarContent
              collapsed={false}
              activeTab={activeTab}
              onSelectTab={(tabId) => {
                setActiveTab(tabId)
                setMobileMenuOpen(false)
              }}
              unreadCount={unreadCount}
              selectedStore={selectedStore}
              onToggleOpen={handleToggleOpen}
            />
          </div>
        </div>
      ) : null}

      {/* Main Workspace */}
      <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
        {/* Crisp White Top Header */}
        <header className="h-16 shrink-0 border-b border-[#e2ece8] bg-white px-4 sm:px-6 flex items-center justify-between gap-3 z-20">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden flex size-9 items-center justify-center rounded-xl border border-[#d5e3de] bg-white text-slate-700 hover:bg-[#eefaf6] cursor-pointer shrink-0"
              aria-label="Open seller menu"
            >
              <Menu className="size-4" />
            </button>

            <div className="relative w-full max-w-md">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
              <input
                type="text"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="Jump to Products, Orders, Earnings, Settings..."
                className="h-10 w-full rounded-full border border-[#e2ece8] bg-[#f7fbfa] pl-10 pr-4 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 outline-none transition focus:border-[#0d9488] focus:bg-white"
              />
              {quickNavMatches.length > 0 ? (
                <div className="absolute left-0 right-0 top-12 z-40 rounded-2xl border border-[#e2ece8] bg-white p-1.5 shadow-xl">
                  {quickNavMatches.map((item) => {
                    const Icon = item.icon
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setActiveTab(item.id)
                          setQuickSearch('')
                        }}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-[#eefaf6] hover:text-[#044e4a] cursor-pointer"
                      >
                        <Icon className="size-4" />
                        <span>{item.label}</span>
                      </button>
                    )
                  })}
                </div>
              ) : null}
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {stores.length > 1 ? (
              <select
                value={selectedStore?._id || ''}
                onChange={(e) => {
                  const found = stores.find((s) => s._id === e.target.value)
                  if (found) setSelectedStore(found)
                }}
                className="h-9 rounded-full border border-[#d5e3de] bg-[#f7fbfa] px-3 text-xs font-bold text-slate-800 outline-none cursor-pointer max-w-[150px]"
              >
                {stores.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name}
                  </option>
                ))}
              </select>
            ) : null}

            <button
              type="button"
              onClick={handleToggleOpen}
              className={`hidden sm:inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-xs font-bold transition cursor-pointer ${
                isStoreOpen
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                  : 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
              }`}
            >
              <Power className="size-3.5" />
              <span>{isStoreOpen ? 'Store Open' : 'Store Closed'}</span>
            </button>

            <Link
              to={`/shops/${selectedStore?._id}`}
              target="_blank"
              className="hidden md:inline-flex h-9 items-center gap-1.5 rounded-full border border-[#d5e3de] bg-[#f4fbf8] px-3.5 text-xs font-semibold text-[#044e4a] hover:bg-[#e7f6f1] transition"
            >
              <span>Live Store</span>
              <ExternalLink className="size-3.5" />
            </Link>

            <button
              type="button"
              onClick={() => setActiveTab('notifications')}
              className="relative flex size-9 items-center justify-center rounded-full border border-[#e2ece8] bg-white text-slate-600 hover:bg-[#eefaf6] hover:text-[#044e4a] transition cursor-pointer"
              aria-label="Seller notifications"
            >
              <Bell className="size-4" />
              {unreadCount > 0 ? (
                <span className="absolute -right-1 -top-1 flex size-4 items-center justify-center rounded-full bg-rose-600 text-[10px] font-bold text-white">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              ) : null}
            </button>

            <div className="flex items-center gap-2.5 pl-1">
              <div className="flex size-8 items-center justify-center rounded-full border border-[#d5e3de] bg-[#e0f2ed] text-xs font-bold text-[#044e4a]">
                {initials}
              </div>
              <div className="hidden sm:block leading-tight">
                <p className="text-xs font-bold text-slate-900 max-w-[120px] truncate">
                  {selectedStore?.name || user?.name}
                </p>
                <p className="text-[10px] font-medium text-slate-500 uppercase">Seller</p>
              </div>
            </div>
          </div>
        </header>

        {/* Mint Canvas Workspace */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="mx-auto max-w-[1440px]">
            {activeTab === 'overview' && (
              <SellerOverviewTab vendor={selectedStore} onNavigateTab={setActiveTab} />
            )}
            {activeTab === 'products' && <SellerProductsTab vendor={selectedStore} />}
            {activeTab === 'orders' && <SellerOrdersTab vendor={selectedStore} />}
            {activeTab === 'returns' && <SellerReturnsTab vendor={selectedStore} />}
            {activeTab === 'earnings' && <SellerEarningsTab vendor={selectedStore} />}
            {activeTab === 'reviews' && <SellerReviewsTab vendor={selectedStore} />}
            {activeTab === 'settings' && (
              <SellerSettingsTab
                vendor={selectedStore}
                onUpdated={(updated) => {
                  setSelectedStore(updated)
                  setStores((prev) => prev.map((s) => (s._id === updated._id ? updated : s)))
                }}
              />
            )}
            {activeTab === 'notifications' && (
              <SellerNotificationsTab
                notifications={notifications}
                onRefresh={loadNotifications}
              />
            )}
          </div>
        </main>
      </div>
    </div>
  )
}
