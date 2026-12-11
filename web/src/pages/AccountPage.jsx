import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  User,
  MapPin,
  Package,
  Store,
  LogOut,
  Plus,
  Trash2,
  Check,
  ArrowRight,
  ShieldCheck,
  Phone,
  Mail,
  X,
  CreditCard,
  Heart,
  Settings,
  ShoppingBag,
  ExternalLink,
} from 'lucide-react'
import { usersApi, ordersApi } from '@/api'
import { useAuthStore } from '@/stores/auth.store'
import { useCartStore } from '@/stores/cart.store'
import { useRequireAuth } from '@/hooks/useRequireAuth'
import { useUiStore } from '@/stores/ui.store'
import { Spinner } from '@/components/ui/Spinner'
import { formatINRFromPaise } from '@/utils/money'
import { resolveImage } from '@/utils/media'
import { AddressForm } from '@/components/address/AddressForm'

export function AccountPage() {
  const { ready, user } = useRequireAuth()
  const logout = useAuthStore((s) => s.logout)
  const setUser = useAuthStore((s) => s.setUser)
  const vendorStatus = useAuthStore((s) => s.vendorStatus)
  const checkVendorStatus = useAuthStore((s) => s.checkVendorStatus)
  const toast = useUiStore((s) => s.toast)
  const navigate = useNavigate()

  const [activeTab, setActiveTab] = useState('profile') // 'profile' | 'addresses' | 'orders'
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [savingProfile, setSavingProfile] = useState(false)

  const [addresses, setAddresses] = useState([])
  const [loadingAddresses, setLoadingAddresses] = useState(true)
  const [showAddressModal, setShowAddressModal] = useState(false)
  const [savingAddress, setSavingAddress] = useState(false)

  const [orders, setOrders] = useState([])
  const [loadingOrders, setLoadingOrders] = useState(false)
  const [wishlist, setWishlist] = useState([])
  const [loadingWishlist, setLoadingWishlist] = useState(false)
  const addItemToCart = useCartStore((s) => s.addItem)

  useEffect(() => {
    if (user) checkVendorStatus().catch(() => {})
  }, [user, checkVendorStatus])

  useEffect(() => {
    if (!user) return
    setName(user.name || '')
    setEmail(user.email || '')
    usersApi
      .addresses()
      .then(setAddresses)
      .catch(() => setAddresses([]))
      .finally(() => setLoadingAddresses(false))
    usersApi
      .wishlist()
      .then(setWishlist)
      .catch(() => setWishlist([]))
  }, [user])

  useEffect(() => {
    if (activeTab === 'orders') {
      setLoadingOrders(true)
      ordersApi
        .mine({ limit: 20 })
        .then((res) => setOrders(res.orders || []))
        .catch(() => setOrders([]))
        .finally(() => setLoadingOrders(false))
    } else if (activeTab === 'wishlist') {
      setLoadingWishlist(true)
      usersApi
        .wishlist()
        .then(setWishlist)
        .catch(() => setWishlist([]))
        .finally(() => setLoadingWishlist(false))
    }
  }, [activeTab])

  if (!ready) {
    return (
      <div className="container-app flex min-h-[50vh] items-center justify-center py-24">
        <Spinner className="size-8 text-[#120b0d]" />
      </div>
    )
  }

  async function handleSaveProfile(e) {
    e.preventDefault()
    if (!name.trim()) {
      toast('Name cannot be empty', 'error')
      return
    }

    setSavingProfile(true)
    try {
      const updated = await usersApi.updateMe({
        name: name.trim(),
        email: email.trim() || undefined,
      })
      setUser(updated)
      toast('Profile updated successfully', 'success')
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setSavingProfile(false)
    }
  }

  async function handleAddAddress(addressPayload) {
    setSavingAddress(true)
    try {
      const created = await usersApi.addAddress(addressPayload)
      setAddresses((prev) => [...prev, created])
      setShowAddressModal(false)
      toast('Delivery address added', 'success')
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setSavingAddress(false)
    }
  }

  async function handleDeleteAddress(addressId) {
    try {
      await usersApi.deleteAddress(addressId)
      setAddresses((prev) => prev.filter((a) => (a._id || a.id) !== addressId))
      toast('Address removed', 'info')
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  const isSellerRole =
    ['restaurant_owner', 'merchant_owner'].includes(user?.role) ||
    vendorStatus === 'active_seller'

  const userInitial = (user?.name || 'Vendra Member').charAt(0).toUpperCase()

  return (
    <div className="min-h-screen bg-white text-[#120b0d] py-10 sm:py-14">
      <div className="container-app max-w-5xl">

        {/* ── 1. ACCOUNT HEADER ── */}
        <header className="pb-8 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            <div className="size-16 sm:size-18 rounded-2xl bg-slate-100 flex items-center justify-center text-2xl font-black text-[#120b0d]">
              {userInitial}
            </div>

            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-[#990024]">
                  Member Account
                </span>
                <span className="text-[10px] font-bold text-[#8c8587]">·</span>
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200/60">
                  Active
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-black text-[#120b0d] tracking-tight">
                {user?.name || 'Vendra Member'}
              </h1>

              <p className="text-xs text-[#736c6e] font-medium flex items-center gap-2">
                <span>{user?.phone || 'Mobile Active'}</span>
                {user?.email && (
                  <>
                    <span>·</span>
                    <span>{user.email}</span>
                  </>
                )}
              </p>
            </div>
          </div>

          {/* Action Row */}
          <div className="flex items-center gap-3">
            {isSellerRole ? (
              <Link
                to="/vendor/dashboard"
                className="rounded-xl bg-[#120b0d] hover:bg-[#990024] text-white px-5 py-2.5 text-xs font-black uppercase tracking-wider transition-all shadow-xs active:scale-95"
              >
                Merchant Portal →
              </Link>
            ) : (
              <Link
                to="/vendor/register"
                className="rounded-xl bg-white text-[#120b0d] hover:border-[#120b0d] border border-black/15 px-5 py-2.5 text-xs font-bold transition-all shadow-xs"
              >
                Sell on Vendra
              </Link>
            )}

            <button
              onClick={async () => {
                await logout()
                toast('Signed out', 'info')
                navigate('/')
              }}
              className="size-10 rounded-xl bg-white border border-black/15 flex items-center justify-center text-[#736c6e] hover:text-rose-600 hover:border-rose-300 transition cursor-pointer"
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut className="size-4" />
            </button>
          </div>
        </header>

        {/* ── 2. CLEAN TWO-COLUMN PROPORTIONAL WORKSPACE ── */}
        <div className="mt-8 grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
          
          {/* Left Navigation Column (3 of 12 cols) */}
          <nav className="md:col-span-4 space-y-1">
            <button
              onClick={() => setActiveTab('profile')}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-bold transition cursor-pointer text-left ${
                activeTab === 'profile'
                  ? 'bg-[#120b0d] text-white'
                  : 'text-[#6e686a] hover:bg-[#f7f6f3] hover:text-[#120b0d]'
              }`}
            >
              <User className="size-4 shrink-0" />
              <span>Personal Details</span>
            </button>

            <button
              onClick={() => setActiveTab('addresses')}
              className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-xs font-bold transition cursor-pointer text-left ${
                activeTab === 'addresses'
                  ? 'bg-[#120b0d] text-white'
                  : 'text-[#6e686a] hover:bg-[#f7f6f3] hover:text-[#120b0d]'
              }`}
            >
              <div className="flex items-center gap-3">
                <MapPin className="size-4 shrink-0" />
                <span>Saved Addresses</span>
              </div>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                activeTab === 'addresses' ? 'bg-white/20 text-white' : 'bg-black/5 text-[#736c6e]'
              }`}>
                {addresses.length}
              </span>
            </button>

            <button
              onClick={() => setActiveTab('orders')}
              className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-xs font-bold transition cursor-pointer text-left ${
                activeTab === 'orders'
                  ? 'bg-[#120b0d] text-white'
                  : 'text-[#6e686a] hover:bg-[#f7f6f3] hover:text-[#120b0d]'
              }`}
            >
              <div className="flex items-center gap-3">
                <Package className="size-4 shrink-0" />
                <span>Order History</span>
              </div>
              <ArrowRight className="size-3.5 opacity-50" />
            </button>

            <button
              onClick={() => setActiveTab('wishlist')}
              className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-xs font-bold transition cursor-pointer text-left ${
                activeTab === 'wishlist'
                  ? 'bg-[#120b0d] text-white'
                  : 'text-[#6e686a] hover:bg-[#f7f6f3] hover:text-[#120b0d]'
              }`}
            >
              <div className="flex items-center gap-3">
                <Heart className="size-4 shrink-0" />
                <span>Saved Wishlist</span>
              </div>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                  activeTab === 'wishlist' ? 'bg-white/20 text-white' : 'bg-black/5 text-[#736c6e]'
                }`}
              >
                {wishlist.length}
              </span>
            </button>
          </nav>

          {/* Right Main Content Area */}
          <main className="md:col-span-8 md:border-l md:border-slate-100 md:pl-8">
            
            {/* TAB: Personal Details */}
            {activeTab === 'profile' && (
              <div className="space-y-6">
                <div className="border-b border-black/[0.06] pb-4">
                  <h2 className="text-lg font-black text-[#120b0d] tracking-tight">
                    Personal Information
                  </h2>
                  <p className="text-xs text-[#736c6e] mt-0.5">
                    Update your account details and contact information.
                  </p>
                </div>

                <form onSubmit={handleSaveProfile} className="space-y-5">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-[#120b0d]">
                      Full Name
                    </label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Your full name"
                      required
                      className="w-full rounded-xl bg-white border border-black/15 px-4 py-2.5 text-sm font-semibold text-[#120b0d] focus:outline-none focus:border-[#120b0d] focus:ring-1 focus:ring-[#120b0d]"
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-[#120b0d]">
                        Mobile Number
                      </label>
                      <div className="flex items-center justify-between rounded-xl bg-[#f7f6f3] border border-black/10 px-4 py-2.5 text-sm font-semibold text-[#6e686a]">
                        <span>{user?.phone || 'Not linked'}</span>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-100/60 px-2 py-0.5 rounded">
                          Verified
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-[#120b0d]">
                        Email Address
                      </label>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="yourname@domain.com"
                        className="w-full rounded-xl bg-white border border-black/15 px-4 py-2.5 text-sm font-semibold text-[#120b0d] focus:outline-none focus:border-[#120b0d] focus:ring-1 focus:ring-[#120b0d]"
                      />
                    </div>
                  </div>

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="rounded-xl bg-[#120b0d] hover:bg-black text-white px-6 py-2.5 text-xs font-bold uppercase tracking-wider transition cursor-pointer disabled:opacity-50"
                    >
                      {savingProfile ? 'Saving...' : 'Update Details'}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* TAB: Saved Addresses */}
            {activeTab === 'addresses' && (
              <div className="space-y-6">
                <div className="flex items-center justify-between border-b border-black/[0.06] pb-4">
                  <div>
                    <h2 className="text-lg font-black text-[#120b0d] tracking-tight">
                      Saved Addresses
                    </h2>
                    <p className="text-xs text-[#736c6e] mt-0.5">
                      Your saved addresses for fast checkout.
                    </p>
                  </div>

                  <button
                    onClick={() => setShowAddressModal(true)}
                    className="flex items-center gap-1.5 rounded-xl bg-[#120b0d] hover:bg-black text-white px-4 py-2 text-xs font-bold transition cursor-pointer"
                  >
                    <Plus className="size-3.5" />
                    <span>Add Address</span>
                  </button>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  {addresses.map((addr) => {
                    const addrId = addr._id || addr.id
                    return (
                      <div
                        key={addrId}
                        className="rounded-xl border border-black/10 p-4 flex flex-col justify-between hover:border-black/30 transition bg-[#faf9f7]"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#120b0d] bg-white px-2 py-0.5 rounded border border-black/10">
                              {addr.label || 'Home'}
                            </span>

                            <button
                              onClick={() => handleDeleteAddress(addrId)}
                              className="size-6 rounded text-[#8c8587] hover:text-rose-600 grid place-items-center transition cursor-pointer"
                              title="Delete"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </div>

                          <p className="text-xs font-bold text-[#120b0d] leading-snug pt-1">
                            {addr.line1}
                          </p>
                          {addr.line2 && (
                            <p className="text-[11px] text-[#736c6e]">
                              {addr.line2}
                            </p>
                          )}
                          <p className="text-[11px] text-[#736c6e] font-medium">
                            {addr.city}
                            {addr.district ? `, ${addr.district}` : ''}, {addr.state} — {addr.pincode}
                          </p>
                        </div>
                      </div>
                    )
                  })}

                  {!addresses.length && (
                    <div className="col-span-full rounded-xl border border-dashed border-black/15 p-8 text-center space-y-2">
                      <MapPin className="size-8 mx-auto text-[#8c8587]" />
                      <p className="text-xs font-bold text-[#120b0d]">No addresses saved</p>
                      <button
                        onClick={() => setShowAddressModal(true)}
                        className="mt-1 inline-flex items-center gap-1 rounded-lg bg-[#120b0d] text-white px-3.5 py-1.5 text-xs font-bold"
                      >
                        <Plus className="size-3" /> Add Now
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB: Order History */}
            {activeTab === 'orders' && (
              <div className="space-y-6">
                <div className="border-b border-black/[0.06] pb-4">
                  <h2 className="text-lg font-black text-[#120b0d] tracking-tight">
                    Order History
                  </h2>
                  <p className="text-xs text-[#736c6e] mt-0.5">
                    Track and review past orders.
                  </p>
                </div>

                {loadingOrders ? (
                  <div className="py-10 flex justify-center">
                    <Spinner className="size-6 text-[#120b0d]" />
                  </div>
                ) : orders.length > 0 ? (
                  <div className="space-y-3">
                    {orders.map((ord) => {
                      const items = Array.isArray(ord.items) ? ord.items : []
                      const computedItemsTotalPaise = items.reduce((sum, item) => {
                        const qty = Number(item.quantity || 1)
                        const unitPaise =
                          item.pricePaise != null
                            ? Number(item.pricePaise)
                            : item.totalPaise != null
                            ? Math.round(Number(item.totalPaise) / qty)
                            : Number(item.price || 0) * 100
                        return sum + unitPaise * qty
                      }, 0)
                      const orderTotalPaise =
                        ord.pricing?.totalPaise ??
                        ord.pricing?.finalTotalPaise ??
                        ord.totalAmount ??
                        ord.grandTotal ??
                        computedItemsTotalPaise
                      const statusLabel = String(ord.orderStatus || ord.status || 'PLACED').replace(/_/g, ' ')
                      const storeName = ord.vendorId?.name || ord.restaurant?.name || 'Vendra Store'

                      return (
                        <Link
                          key={ord._id}
                          to={`/orders/${ord._id}`}
                          className="block rounded-xl p-4 hover:bg-slate-50 transition border-b border-slate-100 last:border-b-0"
                        >
                          <div className="flex items-start justify-between gap-4 pb-3 border-b border-black/[0.06]">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-[11px] font-mono font-bold text-[#736c6e]">
                                  #{ord.orderNumber || String(ord._id).slice(-6).toUpperCase()}
                                </span>
                                <span className="text-[11px] text-[#8c8587]">·</span>
                                <span className="text-xs font-bold text-[#120b0d] truncate">
                                  {storeName}
                                </span>
                              </div>
                              <p className="text-[11px] text-[#736c6e] mt-0.5">
                                {ord.createdAt
                                  ? new Date(ord.createdAt).toLocaleDateString('en-IN', {
                                      day: 'numeric',
                                      month: 'short',
                                      year: 'numeric',
                                    })
                                  : ''}
                              </p>
                            </div>

                            <div className="text-right shrink-0">
                              <span className="text-sm font-black text-[#120b0d] block">
                                {formatINRFromPaise(orderTotalPaise)}
                              </span>
                              <span className="inline-block mt-0.5 text-[10px] uppercase font-bold tracking-wider text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200/60">
                                {statusLabel}
                              </span>
                            </div>
                          </div>

                          {/* Order Items Name & Price List */}
                          {items.length > 0 ? (
                            <div className="mt-2.5 space-y-1.5">
                              {items.map((item, idx) => {
                                const itemName =
                                  item.name ||
                                  item.itemId?.name ||
                                  item.menuItem?.name ||
                                  'Product'
                                const qty = Number(item.quantity || 1)
                                const lineTotalPaise =
                                  item.totalPaise != null
                                    ? Number(item.totalPaise)
                                    : item.pricePaise != null
                                    ? Number(item.pricePaise) * qty
                                    : Number(item.totalPrice ?? (item.price || 0) * qty) * 100

                                return (
                                  <div
                                    key={item.listingId || item.itemId?._id || idx}
                                    className="flex items-center justify-between gap-3 text-xs"
                                  >
                                    <span className="font-semibold text-[#120b0d] truncate">
                                      {itemName}{' '}
                                      <span className="text-[#736c6e] font-medium">× {qty}</span>
                                    </span>
                                    <span className="font-bold text-[#120b0d] shrink-0">
                                      {formatINRFromPaise(lineTotalPaise)}
                                    </span>
                                  </div>
                                )
                              })}
                            </div>
                          ) : (
                            <p className="mt-2 text-xs text-[#736c6e]">View order details →</p>
                          )}
                        </Link>
                      )
                    })}
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-black/15 p-8 text-center space-y-2">
                    <Package className="size-8 mx-auto text-[#8c8587]" />
                    <p className="text-xs font-bold text-[#120b0d]">No orders placed yet</p>
                    <Link
                      to="/categories"
                      className="mt-1 inline-flex items-center gap-1 rounded-lg bg-[#120b0d] text-white px-4 py-1.5 text-xs font-bold"
                    >
                      Explore Catalog
                    </Link>
                  </div>
                )}
              </div>
            )}

            {/* TAB: Wishlist */}
            {activeTab === 'wishlist' && (
              <div className="space-y-6">
                <div className="border-b border-black/[0.06] pb-4">
                  <h2 className="text-lg font-black text-[#120b0d] tracking-tight">
                    Saved Wishlist
                  </h2>
                  <p className="text-xs text-[#736c6e] mt-0.5">
                    Products you saved to buy later.
                  </p>
                </div>

                {loadingWishlist ? (
                  <div className="flex justify-center py-12">
                    <Spinner />
                  </div>
                ) : wishlist.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-black/15 p-8 text-center space-y-2">
                    <Heart className="size-8 mx-auto text-[#8c8587]" />
                    <p className="text-xs font-bold text-[#120b0d]">Your wishlist is empty</p>
                    <Link
                      to="/categories"
                      className="mt-1 inline-flex items-center gap-1 rounded-lg bg-[#120b0d] text-white px-4 py-1.5 text-xs font-bold"
                    >
                      Explore Products
                    </Link>
                  </div>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2">
                    {wishlist.map((listing) => {
                      const item = listing.itemId || {}
                      const vendor = listing.vendorId || {}
                      const img = item.media?.find((m) => m.isPrimary)?.url || item.media?.[0]?.url
                      return (
                        <div
                          key={listing._id}
                          className="rounded-xl border border-slate-200 p-3.5 flex gap-3 items-start bg-white"
                        >
                          <Link to={`/products/${listing._id}`} className="size-16 shrink-0 rounded-lg bg-slate-50 overflow-hidden">
                            <img
                              src={resolveImage(img, item.name)}
                              alt={item.name}
                              className="size-full object-contain"
                            />
                          </Link>
                          <div className="min-w-0 flex-1 space-y-1">
                            <Link
                              to={`/products/${listing._id}`}
                              className="text-xs font-bold text-[#120b0d] hover:underline line-clamp-2"
                            >
                              {item.name || 'Product'}
                            </Link>
                            {vendor.name ? (
                              <p className="text-[11px] text-[#736c6e] truncate">{vendor.name}</p>
                            ) : null}
                            <p className="text-xs font-black text-[#120b0d]">
                              {formatINRFromPaise(listing.pricePaise || 0)}
                            </p>
                            <div className="flex items-center gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => {
                                  addItemToCart({
                                    listingId: listing._id,
                                    id: listing._id,
                                    name: item.name,
                                    pricePaise: listing.pricePaise,
                                    mrpPaise: listing.mrpPaise,
                                    image: img,
                                    vendorId: vendor._id || listing.vendorId,
                                    vendorName: vendor.name || 'Seller Store',
                                  })
                                  toast('Added to bag', 'success')
                                }}
                                className="rounded-lg bg-[#120b0d] text-white px-3 py-1 text-[11px] font-bold cursor-pointer"
                              >
                                Add to Bag
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    const updated = await usersApi.removeFromWishlist(listing._id)
                                    setWishlist(updated)
                                    toast('Removed from wishlist', 'info')
                                  } catch (err) {
                                    toast(err.message || 'Could not remove', 'error')
                                  }
                                }}
                                className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )}

          </main>
        </div>

      </div>

      {/* ── ADDRESS MODAL ── */}
      {showAddressModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <div className="relative w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl my-8">
            <button
              onClick={() => setShowAddressModal(false)}
              className="absolute right-4 top-4 size-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 grid place-items-center transition cursor-pointer"
            >
              <X className="size-4" />
            </button>

            <h3 className="text-base font-extrabold text-slate-900 mb-4">Add New Address</h3>

            <AddressForm
              onSubmit={handleAddAddress}
              onCancel={() => setShowAddressModal(false)}
              submitting={savingAddress}
              submitLabel="Save Address"
            />
          </div>
        </div>
      )}
    </div>
  )
}
