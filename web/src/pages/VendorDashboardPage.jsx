import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Bell,
  ExternalLink,
  IndianRupee,
  Package,
  Power,
  RotateCcw,
  Settings,
  ShoppingBag,
  Star,
  Store,
  TrendingUp,
} from 'lucide-react'
import { notificationsApi, vendorsApi } from '@/api'
import { useRequireAuth } from '@/hooks/useRequireAuth'
import { useUiStore } from '@/stores/ui.store'
import { Spinner } from '@/components/ui/Spinner'
import { SellerOverviewTab } from '@/components/vendor/SellerOverviewTab'
import { SellerProductsTab } from '@/components/vendor/SellerProductsTab'
import { SellerOrdersTab } from '@/components/vendor/SellerOrdersTab'
import { SellerReturnsTab } from '@/components/vendor/SellerReturnsTab'
import { SellerEarningsTab } from '@/components/vendor/SellerEarningsTab'
import { SellerReviewsTab } from '@/components/vendor/SellerReviewsTab'
import { SellerSettingsTab } from '@/components/vendor/SellerSettingsTab'
import { SellerNotificationsTab } from '@/components/vendor/SellerNotificationsTab'

export function VendorDashboardPage() {
  const { ready, user } = useRequireAuth()
  const toast = useUiStore((s) => s.toast)

  const [loading, setLoading] = useState(true)
  const [stores, setStores] = useState([])
  const [selectedStore, setSelectedStore] = useState(null)
  const [application, setApplication] = useState(null)
  const [activeTab, setActiveTab] = useState('overview')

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

  if (!ready || loading) {
    return (
      <div className="container-app flex min-h-[60vh] items-center justify-center py-24">
        <Spinner className="size-8 text-[#120b0d]" />
      </div>
    )
  }

  if (!stores.length) {
    const appStatus = application?.approval?.status
    return (
      <div className="container-app max-w-xl py-16 animate-rise">
        <div className="rounded-3xl bg-white p-8 sm:p-10 text-center shadow-[0_12px_40px_-15px_rgba(18,11,13,0.08)] space-y-4">
          <div className="size-14 mx-auto rounded-2xl bg-[#fdf2f4] text-[#990024] flex items-center justify-center">
            <Store className="size-7" />
          </div>
          <h1 className="text-2xl font-black text-[#120b0d]">
            {appStatus === 'pending'
              ? 'Seller Application Under Review'
              : appStatus === 'suspended'
              ? 'Store Currently Suspended'
              : appStatus === 'rejected'
              ? 'Application Needs Updates'
              : 'No Active Seller Store'}
          </h1>
          <p className="text-xs text-[#6e686a] leading-relaxed">
            {appStatus === 'pending'
              ? `Your store "${application?.name}" is being verified by operations.`
              : appStatus === 'suspended'
              ? application?.approval?.adminNote || 'Please contact Vendra support.'
              : 'Submit your seller onboarding application to activate your Vendra storefront.'}
          </p>
          <div className="pt-2 flex justify-center gap-3">
            <Link
              to="/vendor/register"
              className="rounded-2xl bg-[#120b0d] hover:bg-[#990024] text-white px-6 py-3 text-xs font-bold uppercase tracking-wider transition"
            >
              {appStatus ? 'View Onboarding Status' : 'Become a Seller'}
            </Link>
          </div>
        </div>
      </div>
    )
  }

  const tabs = [
    { id: 'overview', label: 'Overview', icon: TrendingUp },
    { id: 'products', label: 'Products', icon: Package },
    { id: 'orders', label: 'Orders', icon: ShoppingBag },
    { id: 'returns', label: 'Returns', icon: RotateCcw },
    { id: 'earnings', label: 'Earnings', icon: IndianRupee },
    { id: 'reviews', label: 'Reviews', icon: Star },
    { id: 'settings', label: 'Settings', icon: Settings },
    { id: 'notifications', label: unreadCount > 0 ? `Alerts (${unreadCount})` : 'Alerts', icon: Bell },
  ]

  return (
    <div className="min-h-screen bg-[#fcfbfa] py-8 sm:py-10 animate-rise">
      <div className="container-app space-y-6">
        {/* Top Store Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-black/[0.06]">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[#6e686a]">
              <Store className="size-3.5 text-[#990024]" />
              <span>Seller Workspace</span>
              <span>·</span>
              <span className="text-[#120b0d]">{user?.name || user?.email}</span>
            </div>
            <h1 className="mt-1 text-2xl sm:text-3xl font-black tracking-tight text-[#120b0d]">
              {selectedStore?.name}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {stores.length > 1 ? (
              <select
                value={selectedStore?._id || ''}
                onChange={(e) => {
                  const found = stores.find((s) => s._id === e.target.value)
                  if (found) setSelectedStore(found)
                }}
                className="h-10 rounded-xl bg-white px-3 text-xs font-bold text-[#120b0d] shadow-xs outline-none"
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
              className={`inline-flex h-10 items-center gap-2 rounded-xl px-4 text-xs font-bold transition cursor-pointer ${
                selectedStore?.isOpen !== false
                  ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                  : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
              }`}
            >
              <Power className="size-3.5" />
              <span>{selectedStore?.isOpen !== false ? 'Store Open' : 'Store Closed'}</span>
            </button>

            <Link
              to={`/shops/${selectedStore?._id}`}
              target="_blank"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-white px-4 text-xs font-bold text-[#120b0d] shadow-xs hover:text-[#990024]"
            >
              <span>Live Store</span>
              <ExternalLink className="size-3.5" />
            </Link>
          </div>
        </header>

        {/* Responsive Navigation Pills */}
        <nav className="flex items-center gap-2 overflow-x-auto pb-2 no-scrollbar">
          {tabs.map((tab) => {
            const Icon = tab.icon
            const isActive = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                  isActive
                    ? 'bg-[#120b0d] text-white shadow-sm'
                    : 'bg-white text-[#5c5658] hover:text-[#120b0d] shadow-xs'
                }`}
              >
                <Icon className="size-3.5" />
                <span>{tab.label}</span>
              </button>
            )
          })}
        </nav>

        {/* Active Tab Workspace */}
        <div>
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
            <SellerNotificationsTab notifications={notifications} onRefresh={loadNotifications} />
          )}
        </div>
      </div>
    </div>
  )
}
