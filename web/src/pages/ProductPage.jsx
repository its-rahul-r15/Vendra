import { useEffect, useState, useMemo } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ChevronRight,
  Heart,
  HelpCircle,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Star,
  Truck,
  Store,
  RotateCcw,
  Zap,
  Share2,
  Check,
  PackageCheck,
} from 'lucide-react'
import { catalogApi, feedApi, reviewsApi, usersApi } from '@/api'
import { ProductCard } from '@/components/commerce/ProductCard'
import { useAuthStore } from '@/stores/auth.store'
import { useCartStore } from '@/stores/cart.store'
import { useUiStore } from '@/stores/ui.store'
import { formatINRFromPaise } from '@/utils/money'
import { resolveImage } from '@/utils/media'
import { Spinner } from '@/components/ui/Spinner'
import { EmptyState } from '@/components/ui/EmptyState'

const COLOR_HEX_MAP = {
  black: '#111827',
  'midnight black': '#0f172a',
  charcoal: '#374151',
  white: '#ffffff',
  ivory: '#faf8f5',
  cream: '#fef3c7',
  silver: '#cbd5e1',
  grey: '#6b7280',
  gray: '#6b7280',
  'space gray': '#4b5563',
  blue: '#2563eb',
  'royal blue': '#1d4ed8',
  navy: '#1e3a8a',
  sky: '#38bdf8',
  teal: '#0d9488',
  cyan: '#06b6d4',
  green: '#16a34a',
  emerald: '#059669',
  olive: '#65a30d',
  red: '#dc2626',
  crimson: '#990024',
  maroon: '#7f1d1d',
  rose: '#e11d48',
  pink: '#ec4899',
  purple: '#9333ea',
  violet: '#7c3aed',
  indigo: '#4f46e5',
  orange: '#ea580c',
  coral: '#f97316',
  yellow: '#eab308',
  gold: '#d97706',
  amber: '#f59e0b',
  brown: '#78350f',
  beige: '#e7e5e4',
  tan: '#d6b48a',
}

function getColorHex(colorName) {
  const key = String(colorName || '').trim().toLowerCase()
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(key)) return key
  if (COLOR_HEX_MAP[key]) return COLOR_HEX_MAP[key]
  const partial = Object.keys(COLOR_HEX_MAP).find((k) => key.includes(k))
  return partial ? COLOR_HEX_MAP[partial] : '#64748b'
}

export function ProductPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [listing, setListing] = useState(null)
  const [similarProducts, setSimilarProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [activeMediaIdx, setActiveMediaIdx] = useState(0)
  const [selectedColor, setSelectedColor] = useState('')
  const [selectedVariantIdx, setSelectedVariantIdx] = useState(0)
  const [buyingNow, setBuyingNow] = useState(false)
  const [trustBadges, setTrustBadges] = useState({
    deliveryText: '',
    warrantyText: '',
  })
  const [reviews, setReviews] = useState([])
  const [reviewStats, setReviewStats] = useState({ average: 0, count: 0 })
  const [questions, setQuestions] = useState([])
  const [questionDraft, setQuestionDraft] = useState('')
  const [askingQuestion, setAskingQuestion] = useState(false)
  const [wishlisted, setWishlisted] = useState(false)
  const [togglingWishlist, setTogglingWishlist] = useState(false)
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)

  const addItem = useCartStore((state) => state.addItem)
  const setQuantity = useCartStore((state) => state.setQuantity)
  const cartItems = useCartStore((state) => state.cart.items)
  const activeVariantObj = Array.isArray(listing?.variants) ? listing.variants[selectedVariantIdx] : null
  const activeCartKey = `${id}::${activeVariantObj?.name || ''}::${selectedColor || ''}`
  const quantity =
    cartItems.find(
      (item) =>
        item.cartKey === activeCartKey ||
        (!item.variantName && !item.color && (item.id === id || item.listingId === id))
    )?.quantity || 0
  const toast = useUiStore((state) => state.toast)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    setActiveMediaIdx(0)
    setSelectedColor('')
    setSelectedVariantIdx(0)

    Promise.allSettled([
      catalogApi.product(id),
      feedApi.config(),
      reviewsApi.byProduct(id),
      catalogApi.productQuestions(id),
      isAuthenticated ? usersApi.wishlist() : Promise.resolve([]),
    ])
      .then(async ([productRes, configRes, revRes, qRes, wishRes]) => {
        if (!active) return

        if (configRes.status === 'fulfilled' && configRes.value?.companyInfo?.trustBadges) {
          setTrustBadges({
            deliveryText: configRes.value.companyInfo.trustBadges.deliveryText || '',
            warrantyText: configRes.value.companyInfo.trustBadges.warrantyText || '',
          })
        }

        if (revRes.status === 'fulfilled') {
          setReviews(revRes.value?.reviews || [])
          setReviewStats(revRes.value?.stats || { average: 0, count: 0 })
        }

        if (qRes.status === 'fulfilled') {
          setQuestions(qRes.value || [])
        }

        if (wishRes.status === 'fulfilled' && Array.isArray(wishRes.value)) {
          setWishlisted(wishRes.value.some((w) => String(w._id) === String(id)))
        }

        if (productRes.status !== 'fulfilled' || !productRes.value) {
          setError(productRes.reason?.message || 'Product not found')
          return
        }

        const fetchedListing = productRes.value
        setListing(fetchedListing)

        const catId =
          fetchedListing.itemId?.categoryId?._id || fetchedListing.itemId?.categoryId
        try {
          const [catRes, allRes] = await Promise.allSettled([
            catId ? catalogApi.products({ categoryId: catId, limit: 10 }) : Promise.resolve({ products: [] }),
            catalogApi.products({ limit: 12, sort: 'newest' }),
          ])
          if (!active) return

          const catItems = catRes.status === 'fulfilled' ? catRes.value?.products || [] : []
          const allItems = allRes.status === 'fulfilled' ? allRes.value?.products || [] : []

          const seen = new Set([String(fetchedListing._id || id)])
          const merged = []
          for (const p of [...catItems, ...allItems]) {
            const pid = String(p._id || p.id)
            if (!seen.has(pid)) {
              seen.add(pid)
              merged.push(p)
            }
            if (merged.length >= 8) break
          }
          setSimilarProducts(merged)
        } catch {
          if (active) setSimilarProducts([])
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [id])

  const item = listing?.itemId || {}
  const vendor = listing?.vendorId || {}
  const category = item.categoryId || {}

  const galleryImages = useMemo(() => {
    const list = []
    if (Array.isArray(item.media)) {
      const sorted = [...item.media].sort((a, b) => (b.isPrimary ? 1 : 0) - (a.isPrimary ? 1 : 0))
      for (const m of sorted) {
        if (m?.url && !list.includes(m.url)) list.push(m.url)
      }
    }
    if (listing?.image && !list.includes(listing.image)) {
      list.push(listing.image)
    }
    if (list.length === 0) {
      list.push(resolveImage(null, item.name || category.name))
    }
    return list
  }, [item.media, item.name, category.name, listing?.image])

  const availableColors = useMemo(() => {
    const explicit = Array.isArray(item.attributes?.colors)
      ? item.attributes.colors
      : item.attributes?.color
      ? [item.attributes.color]
      : []

    if (explicit.length > 0) {
      return [...new Set(explicit.map((c) => String(c).trim()).filter(Boolean))]
    }

    const tagColors = (item.tags || []).filter((t) => {
      const lower = String(t).trim().toLowerCase()
      return Boolean(COLOR_HEX_MAP[lower])
    })
    return [...new Set(tagColors.map((c) => String(c).trim()))]
  }, [item.attributes, item.tags])

  useEffect(() => {
    if (availableColors.length > 0 && !selectedColor) {
      setSelectedColor(availableColors[0])
    }
  }, [availableColors, selectedColor])

  const variants = Array.isArray(listing?.variants) ? listing.variants : []
  const activeVariant = variants[selectedVariantIdx] || null

  const activePricePaise = activeVariant?.pricePaise ?? listing?.pricePaise ?? 0
  const activeMrpPaise = activeVariant?.mrpPaise ?? listing?.mrpPaise ?? activePricePaise
  const savingsPaise = Math.max(0, activeMrpPaise - activePricePaise)
  const discount =
    activeMrpPaise > activePricePaise
      ? Math.round((1 - activePricePaise / activeMrpPaise) * 100)
      : 0

  const stockCount = activeVariant?.stock ?? listing?.stock?.available ?? 0
  const trackStock = Boolean(listing?.stock?.track)
  const available = listing?.isAvailable !== false && (!trackStock || stockCount > 0)

  async function handleAddToBag() {
    if (!available) return
    try {
      await addItem(listing || id, 1, {
        color: selectedColor || undefined,
        variant: activeVariant?.name || undefined,
      })
      toast('Added to bag', 'success')
    } catch (err) {
      toast(err.message || 'Could not add to bag', 'error')
    }
  }

  async function handleBuyNow() {
    if (!available || buyingNow) return
    setBuyingNow(true)
    try {
      if (quantity === 0) {
        await addItem(listing || id, 1, {
          color: selectedColor || undefined,
          variant: activeVariant?.name || undefined,
        })
      }
      navigate('/checkout')
    } catch (err) {
      toast(err.message || 'Could not proceed to checkout', 'error')
    } finally {
      setBuyingNow(false)
    }
  }

  function handleShare() {
    if (navigator.share) {
      navigator.share({ title: item.name, url: window.location.href }).catch(() => {})
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href)
      toast('Link copied', 'success')
    }
  }

  async function handleToggleWishlist() {
    if (!isAuthenticated) {
      toast('Please sign in to save items to your wishlist', 'info')
      navigate('/login')
      return
    }
    setTogglingWishlist(true)
    try {
      if (wishlisted) {
        await usersApi.removeFromWishlist(id)
        setWishlisted(false)
        toast('Removed from wishlist', 'info')
      } else {
        await usersApi.addToWishlist(id)
        setWishlisted(true)
        toast('Saved to wishlist', 'success')
      }
    } catch (err) {
      toast(err.message || 'Could not update wishlist', 'error')
    } finally {
      setTogglingWishlist(false)
    }
  }

  async function handleAskQuestion(e) {
    e.preventDefault()
    if (!isAuthenticated) {
      toast('Please sign in to ask a question', 'info')
      navigate('/login')
      return
    }
    const text = questionDraft.trim()
    if (text.length < 5) {
      toast('Please write at least 5 characters', 'error')
      return
    }
    setAskingQuestion(true)
    try {
      const created = await catalogApi.askQuestion(id, text)
      setQuestions((prev) => [created, ...prev])
      setQuestionDraft('')
      toast('Question posted to seller', 'success')
    } catch (err) {
      toast(err.message || 'Could not post question', 'error')
    } finally {
      setAskingQuestion(false)
    }
  }

  if (loading) {
    return (
      <div className="container-app flex min-h-[60vh] items-center justify-center py-24">
        <Spinner className="size-8 text-[#2874f0]" />
      </div>
    )
  }

  if (error || !listing) {
    return (
      <div className="container-app py-16">
        <EmptyState
          title="Product unavailable"
          description={error || 'This product could not be found.'}
          actionLabel="Back to catalog"
          onAction={() => navigate('/search')}
        />
      </div>
    )
  }

  const ratingAvg = Number(item.rating?.average || listing.rating?.average || 0)
  const ratingCount = Number(item.rating?.count || listing.rating?.count || 0)

  return (
    <div className="bg-white min-h-screen pb-24">
      <div className="container-app py-4 sm:py-6 space-y-8">
        {/* ── 1. BREADCRUMB BAR ── */}
        <nav className="flex items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar whitespace-nowrap">
            <Link to="/" className="hover:text-[#2874f0] font-medium">
              Home
            </Link>
            <ChevronRight className="size-3.5 shrink-0" />
            {category?.name ? (
              <>
                <Link
                  to={`/categories?categoryId=${category._id || category.slug}`}
                  className="hover:text-[#2874f0] font-medium"
                >
                  {category.name}
                </Link>
                <ChevronRight className="size-3.5 shrink-0" />
              </>
            ) : (
              <>
                <Link to="/categories" className="hover:text-[#2874f0] font-medium">
                  Products
                </Link>
                <ChevronRight className="size-3.5 shrink-0" />
              </>
            )}
            <span className="font-semibold text-slate-800 truncate max-w-[200px] sm:max-w-xs">
              {item.name}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={togglingWishlist}
              onClick={handleToggleWishlist}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                wishlisted
                  ? 'bg-rose-50 text-rose-600 ring-1 ring-rose-200'
                  : 'bg-slate-50 text-slate-700 hover:bg-slate-100 hover:text-rose-600'
              }`}
            >
              <Heart className={`size-3.5 ${wishlisted ? 'fill-rose-500 text-rose-500' : ''}`} />
              <span className="hidden sm:inline">{wishlisted ? 'Saved' : 'Save'}</span>
            </button>
            <button
              type="button"
              onClick={handleShare}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-[#2874f0] transition shrink-0 cursor-pointer"
            >
              <Share2 className="size-3.5" />
              <span className="hidden sm:inline">Share</span>
            </button>
          </div>
        </nav>

        {/* ── 2. SEAMLESS 2-COLUMN PRODUCT STAGE (NO WHITE BOX BORDERS) ── */}
        <div className="grid gap-8 lg:gap-12 lg:grid-cols-12 items-start">
          {/* LEFT COLUMN: STICKY GALLERY + ADD TO BAG / BUY NOW */}
          <div className="lg:col-span-5 lg:sticky lg:top-20 space-y-4">
            <div className="flex flex-col-reverse sm:flex-row gap-3">
              {galleryImages.length > 1 ? (
                <div className="flex sm:flex-col gap-2 overflow-x-auto sm:overflow-y-auto sm:max-h-[420px] hide-scrollbar">
                  {galleryImages.map((imgUrl, idx) => (
                    <button
                      key={imgUrl + idx}
                      type="button"
                      onClick={() => setActiveMediaIdx(idx)}
                      className={`size-16 shrink-0 rounded-xl overflow-hidden bg-slate-50 p-1 transition cursor-pointer ${
                        activeMediaIdx === idx
                          ? 'ring-2 ring-[#2874f0]'
                          : 'opacity-70 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={resolveImage(imgUrl, item.name)}
                        alt={`${item.name} ${idx + 1}`}
                        className="size-full object-contain"
                      />
                    </button>
                  ))}
                </div>
              ) : null}

              <div className="relative flex-1 aspect-square rounded-2xl bg-slate-50/70 p-6 flex items-center justify-center overflow-hidden group">
                <img
                  src={resolveImage(galleryImages[activeMediaIdx], item.name)}
                  alt={item.name}
                  className="max-h-full max-w-full object-contain transition-transform duration-500 group-hover:scale-105"
                />

                {discount > 0 ? (
                  <span className="absolute left-3.5 top-3.5 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold uppercase text-white">
                    {discount}% OFF
                  </span>
                ) : null}

                {!available ? (
                  <div className="absolute inset-0 bg-slate-900/60 flex items-center justify-center">
                    <span className="rounded-lg bg-white px-5 py-2 text-xs font-bold uppercase tracking-wider text-slate-900">
                      Out of Stock
                    </span>
                  </div>
                ) : null}
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: DETAILS, PRICE, COLORS, DESCRIPTION, SPECS */}
          <div className="lg:col-span-7 space-y-6">
            <div className="space-y-2">
              {category?.name ? (
                <Link
                  to={`/categories?categoryId=${category._id || category.slug}`}
                  className="inline-flex items-center text-xs font-bold uppercase tracking-wider text-[#2874f0] hover:underline"
                >
                  {category.name}
                </Link>
              ) : null}

              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight leading-snug">
                {item.name}
              </h1>

              {(ratingAvg > 0 || vendor?.name) ? (
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {ratingAvg > 0 ? (
                    <>
                      <span className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-0.5 text-xs font-extrabold text-white">
                        <span>{ratingAvg.toFixed(1)}</span>
                        <Star className="size-3 fill-current" />
                      </span>
                      {ratingCount > 0 ? (
                        <span className="text-xs font-semibold text-slate-500">
                          {ratingCount} Ratings
                        </span>
                      ) : null}
                    </>
                  ) : null}
                  {vendor?.name ? (
                    <Link
                      to={`/shops/${vendor._id || vendor.id}`}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#2874f0] hover:underline"
                    >
                      <Store className="size-3.5" />
                      <span>{vendor.name}</span>
                    </Link>
                  ) : null}
                </div>
              ) : null}
            </div>

            {/* Price & Discount Block */}
            <div className="py-4 border-y border-slate-100 space-y-1.5">
              <div className="flex flex-wrap items-baseline gap-3">
                <span className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">
                  {formatINRFromPaise(activePricePaise)}
                </span>
                {activeMrpPaise > activePricePaise ? (
                  <span className="text-base sm:text-lg text-slate-400 line-through font-semibold">
                    {formatINRFromPaise(activeMrpPaise)}
                  </span>
                ) : null}
                {discount > 0 ? (
                  <span className="text-sm font-extrabold text-emerald-600">
                    {discount}% off
                  </span>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
                {savingsPaise > 0 ? (
                  <span className="font-semibold text-emerald-700">
                    You save {formatINRFromPaise(savingsPaise)}
                  </span>
                ) : null}
                <span className="text-slate-500">Inclusive of all taxes</span>
                {available ? (
                  <span className="ml-auto font-bold text-emerald-700 flex items-center gap-1">
                    <PackageCheck className="size-3.5" />
                    {trackStock && stockCount <= 5
                      ? `Only ${stockCount} left in stock`
                      : 'In Stock'}
                  </span>
                ) : (
                  <span className="ml-auto font-bold text-rose-600">Out of Stock</span>
                )}
              </div>
            </div>

            {/* Color Swatches (Shown when product has colors) */}
            {availableColors.length > 0 ? (
              <div className="space-y-2.5">
                <div className="flex items-center gap-2 text-sm">
                  <span className="font-bold text-slate-500 w-20 shrink-0">Color</span>
                  <span className="font-bold text-slate-900 capitalize">{selectedColor}</span>
                </div>
                <div className="flex flex-wrap gap-2.5 sm:pl-22">
                  {availableColors.map((color) => {
                    const hex = getColorHex(color)
                    const isSelected = selectedColor === color
                    return (
                      <button
                        key={color}
                        type="button"
                        onClick={() => setSelectedColor(color)}
                        className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-bold transition cursor-pointer ${
                          isSelected
                            ? 'bg-blue-50 text-[#2874f0] ring-2 ring-[#2874f0]'
                            : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <span
                          className="size-4 rounded-full border border-black/15 shrink-0 flex items-center justify-center"
                          style={{ backgroundColor: hex }}
                        >
                          {isSelected ? (
                            <Check
                              className={`size-2.5 ${
                                hex.toLowerCase() === '#ffffff' || hex.toLowerCase() === '#faf8f5'
                                  ? 'text-slate-900'
                                  : 'text-white'
                              }`}
                            />
                          ) : null}
                        </span>
                        <span className="capitalize">{color}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            ) : null}

            {/* Variants / Sizes (Shown when listing has variants) */}
            {variants.length > 0 ? (
              <div className="space-y-2.5">
                <div className="flex items-center gap-2 text-sm">
                  <span className="font-bold text-slate-500 w-20 shrink-0">Variant</span>
                  <span className="font-bold text-slate-900">{activeVariant?.name}</span>
                </div>
                <div className="flex flex-wrap gap-2.5 sm:pl-22">
                  {variants.map((v, idx) => (
                    <button
                      key={v._id || v.name || idx}
                      type="button"
                      onClick={() => setSelectedVariantIdx(idx)}
                      className={`rounded-lg px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                        selectedVariantIdx === idx
                          ? 'bg-blue-50 text-[#2874f0] ring-2 ring-[#2874f0]'
                          : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {v.name} · {formatINRFromPaise(v.pricePaise)}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Delivery & Service Highlights */}
            {(trustBadges.deliveryText || trustBadges.warrantyText) ? (
              <div className="flex flex-wrap gap-5 pt-1 text-xs font-semibold text-slate-600">
                {trustBadges.deliveryText ? (
                  <div className="flex items-center gap-2">
                    <Truck className="size-4 text-[#2874f0] shrink-0" />
                    <span>{trustBadges.deliveryText}</span>
                  </div>
                ) : null}
                {trustBadges.warrantyText ? (
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="size-4 text-emerald-600 shrink-0" />
                    <span>{trustBadges.warrantyText}</span>
                  </div>
                ) : null}
                <div className="flex items-center gap-2">
                  <RotateCcw className="size-4 text-slate-500 shrink-0" />
                  <span>7-Day Easy Return</span>
                </div>
              </div>
            ) : null}

            {/* Product Description */}
            <div className="border-t border-slate-100 pt-5 space-y-2">
              <h2 className="text-base font-extrabold text-slate-900">
                Description
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                {item.description || 'No description provided.'}
              </p>

              {Array.isArray(item.tags) && item.tags.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 pt-2">
                  {item.tags.map((tag) => (
                    <Link
                      key={tag}
                      to={`/search?q=${encodeURIComponent(tag)}`}
                      className="rounded-md bg-slate-100 hover:bg-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-600 transition"
                    >
                      #{tag}
                    </Link>
                  ))}
                </div>
              ) : null}
            </div>

            {/* Specifications */}
            <div className="border-t border-slate-100 pt-5 space-y-3">
              <h2 className="text-base font-extrabold text-slate-900">
                Specifications
              </h2>
              <div className="divide-y divide-slate-100 text-xs sm:text-sm">
                <div className="grid grid-cols-3 py-2.5">
                  <span className="font-semibold text-slate-500">Category</span>
                  <span className="col-span-2 font-semibold text-slate-900">
                    {category.name || '-'}
                  </span>
                </div>
                {vendor.name ? (
                  <div className="grid grid-cols-3 py-2.5">
                    <span className="font-semibold text-slate-500">Seller</span>
                    <span className="col-span-2 font-semibold text-slate-900">
                      {vendor.name}
                    </span>
                  </div>
                ) : null}
                <div className="grid grid-cols-3 py-2.5">
                  <span className="font-semibold text-slate-500">Unit</span>
                  <span className="col-span-2 font-semibold text-slate-900 capitalize">
                    {item.attributes?.unitSize && item.attributes.unitSize !== 1
                      ? `${item.attributes.unitSize} ${item.attributes?.unit || 'piece'}`
                      : item.attributes?.unit || 'Piece'}
                  </span>
                </div>
                {item.attributes?.barcode ? (
                  <div className="grid grid-cols-3 py-2.5">
                    <span className="font-semibold text-slate-500">Model / SKU</span>
                    <span className="col-span-2 font-mono font-semibold text-slate-900">
                      {item.attributes.barcode}
                    </span>
                  </div>
                ) : null}
                {availableColors.length > 0 ? (
                  <div className="grid grid-cols-3 py-2.5">
                    <span className="font-semibold text-slate-500">Colors</span>
                    <span className="col-span-2 font-semibold text-slate-900 capitalize">
                      {availableColors.join(', ')}
                    </span>
                  </div>
                ) : null}
                {Array.isArray(item.specifications) && item.specifications.length > 0
                  ? item.specifications.map((spec, idx) => (
                      <div key={idx} className="grid grid-cols-3 py-2.5">
                        <span className="font-semibold text-slate-500">{spec.key}</span>
                        <span className="col-span-2 font-semibold text-slate-900">
                          {spec.value}
                        </span>
                      </div>
                    ))
                  : null}
              </div>
            </div>
          </div>
        </div>

        {/* ── 3. CUSTOMER REVIEWS & RATINGS ── */}
        <section className="pt-8 border-t border-slate-100 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
                Ratings &amp; Reviews
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {reviewStats.count || ratingCount || reviews.length} verified buyer{' '}
                {(reviewStats.count || reviews.length) === 1 ? 'review' : 'reviews'}
              </p>
            </div>
            {(reviewStats.average || ratingAvg) > 0 ? (
              <div className="inline-flex items-center gap-2 rounded-xl bg-emerald-50 px-3.5 py-2 text-sm font-extrabold text-emerald-700">
                <span>{Number(reviewStats.average || ratingAvg).toFixed(1)}</span>
                <Star className="size-4 fill-emerald-600 text-emerald-600" />
              </div>
            ) : null}
          </div>

          {reviews.length === 0 ? (
            <p className="text-xs text-slate-500 bg-slate-50 rounded-2xl p-5">
              No reviews yet for this product. Purchase and deliver an order to be the first to review!
            </p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {reviews.map((rev) => (
                <div key={rev._id} className="rounded-2xl border border-slate-100 bg-slate-50/50 p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900">
                      {rev.user?.name || 'Verified Buyer'}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-1.5 py-0.5 text-[11px] font-bold text-white">
                      {rev.rating} <Star className="size-2.5 fill-current" />
                    </span>
                  </div>
                  {rev.text ? (
                    <p className="text-xs text-slate-700 leading-relaxed">{rev.text}</p>
                  ) : null}
                  {rev.sellerReply?.text ? (
                    <div className="rounded-xl bg-white border border-slate-200 px-3 py-2 text-[11px] text-slate-600">
                      <span className="font-bold text-slate-900">Seller Reply: </span>
                      {rev.sellerReply.text}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* ── 4. PRODUCT QUESTIONS & ANSWERS ── */}
        <section className="pt-8 border-t border-slate-100 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
              <HelpCircle className="size-5 text-[#2874f0]" />
              <span>Questions &amp; Answers</span>
            </h2>
          </div>

          <form onSubmit={handleAskQuestion} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={questionDraft}
              onChange={(e) => setQuestionDraft(e.target.value)}
              placeholder="Ask the seller about size, material, warranty, or delivery..."
              className="flex-1 h-10 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs sm:text-sm outline-none focus:border-[#2874f0] focus:bg-white"
            />
            <button
              type="submit"
              disabled={askingQuestion}
              className="h-10 rounded-xl bg-slate-900 hover:bg-slate-800 px-5 text-xs font-bold text-white transition cursor-pointer disabled:opacity-50"
            >
              {askingQuestion ? 'Posting…' : 'Ask Question'}
            </button>
          </form>

          {questions.length === 0 ? (
            <p className="text-xs text-slate-500">No questions asked yet.</p>
          ) : (
            <div className="space-y-3">
              {questions.map((q) => (
                <div key={q._id} className="rounded-2xl border border-slate-100 bg-white p-4 space-y-1.5 text-xs">
                  <p className="font-bold text-slate-900">Q: {q.question}</p>
                  {q.answer?.text ? (
                    <p className="text-slate-700">
                      <span className="font-bold text-emerald-700">A: </span>
                      {q.answer.text}
                    </p>
                  ) : (
                    <p className="text-slate-400 italic">Waiting for seller response</p>
                  )}
                  <p className="text-[11px] text-slate-400">
                    Asked by {q.userId?.name || 'Shopper'}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* ── 5. SIMILAR PRODUCTS SECTION ── */}
        {similarProducts.length > 0 ? (
          <section className="pt-8 border-t border-slate-100">
            <div className="flex items-center justify-between pb-4">
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
                Similar Products
              </h2>
              <Link
                to={
                  category?._id
                    ? `/categories?categoryId=${category._id}`
                    : '/categories'
                }
                className="text-xs font-bold text-[#2874f0] hover:underline"
              >
                View All →
              </Link>
            </div>

            <div className="mt-2 grid grid-cols-2 gap-4 sm:gap-6 sm:grid-cols-3 lg:grid-cols-4">
              {similarProducts.map((prod) => (
                <ProductCard key={prod._id || prod.id} product={prod} />
              ))}
            </div>
          </section>
        ) : null}
      </div>

      {/* ── STICKY BOTTOM BAR (ADD TO BAG & BUY NOW) ── */}
      <div className="fixed bottom-0 inset-x-0 z-50 bg-white/95 backdrop-blur-md border-t border-slate-200 px-3 sm:px-6 py-2.5 sm:py-3 safe-area-bottom shadow-[0_-4px_16px_rgba(0,0,0,0.08)]">
        <div className="container-app px-0 flex items-center justify-between gap-4">
          <div className="hidden sm:flex items-center gap-3 min-w-0">
            <img
              src={resolveImage(galleryImages[0], item.name)}
              alt={item.name}
              className="size-11 rounded-lg object-contain bg-slate-50 p-1 shrink-0"
            />
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 truncate max-w-xs lg:max-w-md">
                {item.name}
              </p>
              <div className="flex items-baseline gap-2">
                <span className="text-base font-black text-slate-900">
                  {formatINRFromPaise(activePricePaise)}
                </span>
                {activeMrpPaise > activePricePaise ? (
                  <span className="text-xs text-slate-400 line-through font-semibold">
                    {formatINRFromPaise(activeMrpPaise)}
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:gap-3 w-full sm:w-auto sm:min-w-[340px] lg:min-w-[380px]">
            {available ? (
              quantity > 0 ? (
                <div className="flex h-11 sm:h-12 items-center justify-between rounded-xl bg-amber-50 px-2 sm:px-3">
                  <button
                    type="button"
                    onClick={() => setQuantity(activeCartKey, quantity - 1)}
                    className="grid size-7 sm:size-8 place-items-center rounded-lg bg-white text-slate-900 hover:bg-amber-100 transition cursor-pointer"
                    aria-label="Decrease"
                  >
                    <Minus className="size-3.5 sm:size-4" />
                  </button>
                  <Link
                    to="/cart"
                    className="text-xs font-extrabold text-slate-900 hover:text-[#2874f0] truncate px-1"
                  >
                    {quantity} in Bag
                  </Link>
                  <button
                    type="button"
                    onClick={() => setQuantity(activeCartKey, quantity + 1)}
                    className="grid size-7 sm:size-8 place-items-center rounded-lg bg-white text-slate-900 hover:bg-amber-100 transition cursor-pointer"
                    aria-label="Increase"
                  >
                    <Plus className="size-3.5 sm:size-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleAddToBag}
                  className="h-11 sm:h-12 rounded-xl bg-[#ff9f00] hover:bg-[#f39600] text-white font-extrabold text-xs sm:text-sm uppercase tracking-wide flex items-center justify-center gap-1.5 sm:gap-2 transition active:scale-[0.99] cursor-pointer"
                >
                  <ShoppingBag className="size-4" />
                  <span>Add to Bag</span>
                </button>
              )
            ) : (
              <button
                type="button"
                disabled
                className="h-11 sm:h-12 rounded-xl bg-slate-100 text-slate-400 font-bold text-xs sm:text-sm uppercase cursor-not-allowed"
              >
                Out of Stock
              </button>
            )}

            <button
              type="button"
              disabled={!available || buyingNow}
              onClick={handleBuyNow}
              className="h-11 sm:h-12 rounded-xl bg-[#fb641b] hover:bg-[#e55612] disabled:bg-slate-200 text-white font-extrabold text-xs sm:text-sm uppercase tracking-wide flex items-center justify-center gap-1.5 sm:gap-2 transition active:scale-[0.99] cursor-pointer disabled:cursor-not-allowed"
            >
              <Zap className="size-4 fill-current" />
              <span>{buyingNow ? 'Going...' : 'Buy Now'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
