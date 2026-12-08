import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ChevronRight,
  ShoppingBag,
  Minus,
  Plus,
  Check,
  LayoutGrid,
  List,
  Package,
  SlidersHorizontal,
  Search,
  X,
} from 'lucide-react'
import { catalogApi } from '@/api'
import { useCartStore } from '@/stores/cart.store'
import { useUiStore } from '@/stores/ui.store'
import { formatINRFromPaise } from '@/utils/money'
import { resolveImage } from '@/utils/media'
import { Spinner } from '@/components/ui/Spinner'
import { ProductCard } from '@/components/commerce/ProductCard'

const PRICE_PRESETS = [
  { label: 'All Prices', min: '', max: '' },
  { label: 'Under ₹500', min: '', max: '500' },
  { label: '₹500 – ₹1,500', min: '500', max: '1500' },
  { label: '₹1,500 – ₹5,000', min: '1500', max: '5000' },
  { label: 'Above ₹5,000', min: '5000', max: '' },
]

const DISCOUNT_PRESETS = [
  { label: 'Any Discount', value: 0 },
  { label: '10% or more', value: 10 },
  { label: '25% or more', value: 25 },
  { label: '50% or more', value: 50 },
]

const COLOR_KEYWORDS = new Set([
  'black', 'midnight black', 'charcoal', 'white', 'ivory', 'cream',
  'silver', 'grey', 'gray', 'space gray', 'blue', 'royal blue', 'navy',
  'sky', 'teal', 'cyan', 'green', 'emerald', 'olive', 'red', 'crimson',
  'maroon', 'rose', 'pink', 'purple', 'violet', 'indigo', 'orange',
  'coral', 'yellow', 'gold', 'amber', 'brown', 'beige', 'tan',
])

function getProductColors(product) {
  const item = product.itemId || product.product || {}
  const explicit = Array.isArray(item.attributes?.colors)
    ? item.attributes.colors
    : item.attributes?.color
    ? [item.attributes.color]
    : []
  if (explicit.length > 0) {
    return explicit.map((c) => String(c).trim()).filter(Boolean)
  }
  return (item.tags || [])
    .map((t) => String(t).trim())
    .filter((t) => COLOR_KEYWORDS.has(t.toLowerCase()))
}

export function CategoriesPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const activeCategoryId = searchParams.get('categoryId') || ''
  const sort = searchParams.get('sort') || 'newest'

  const [categoriesTree, setCategoriesTree] = useState([])
  const [flatCategories, setFlatCategories] = useState([])
  const [products, setProducts] = useState([])
  const [loadingCats, setLoadingCats] = useState(true)
  const [loadingProducts, setLoadingProducts] = useState(false)
  const [viewMode, setViewMode] = useState('grid')

  // Filters State
  const [searchQuery, setSearchQuery] = useState('')
  const [minPrice, setMinPrice] = useState('')
  const [maxPrice, setMaxPrice] = useState('')
  const [minDiscount, setMinDiscount] = useState(0)
  const [inStockOnly, setInStockOnly] = useState(false)
  const [selectedColor, setSelectedColor] = useState('')
  const [selectedVendorId, setSelectedVendorId] = useState('')
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false)

  const addItem = useCartStore((s) => s.addItem)
  const setQuantity = useCartStore((s) => s.setQuantity)
  const cartItems = useCartStore((s) => s.cart.items)
  const toast = useUiStore((s) => s.toast)

  useEffect(() => {
    let active = true
    async function fetchCategories() {
      setLoadingCats(true)
      try {
        const [flat, tree] = await Promise.allSettled([
          catalogApi.categories(),
          catalogApi.categoriesTree(),
        ])
        if (!active) return

        const flats = (flat.status === 'fulfilled' ? flat.value || [] : [])
          .filter((c) => c.isActive !== false)
          .sort((a, b) => (a.sortOrder ?? a.order ?? 0) - (b.sortOrder ?? b.order ?? 0))
        const trees = (tree.status === 'fulfilled' ? tree.value || [] : [])
          .filter((c) => c.isActive !== false)
          .sort((a, b) => (a.sortOrder ?? a.order ?? 0) - (b.sortOrder ?? b.order ?? 0))

        setFlatCategories(flats)
        setCategoriesTree(trees.length ? trees : flats)
      } finally {
        if (active) setLoadingCats(false)
      }
    }
    fetchCategories()
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    let active = true
    async function fetchProducts() {
      setLoadingProducts(true)
      try {
        const params = {
          limit: 120,
          sort,
          ...(activeCategoryId ? { categoryId: activeCategoryId } : {}),
        }
        const res = await catalogApi.products(params)
        if (!active) return
        setProducts(res.products || [])
      } catch (err) {
        if (active) toast(err.message, 'error')
      } finally {
        if (active) setLoadingProducts(false)
      }
    }
    fetchProducts()
    return () => {
      active = false
    }
  }, [activeCategoryId, sort, toast])

  // Derive available colors & sellers from loaded category products
  const availableColors = useMemo(() => {
    const map = new Map()
    for (const p of products) {
      for (const c of getProductColors(p)) {
        const key = c.toLowerCase()
        if (!map.has(key)) map.set(key, c)
      }
    }
    return Array.from(map.values())
  }, [products])

  const availableVendors = useMemo(() => {
    const map = new Map()
    for (const p of products) {
      const v = p.vendorId
      const vId = v?._id || v?.id
      if (vId && v?.name && !map.has(String(vId))) {
        map.set(String(vId), { id: String(vId), name: v.name })
      }
    }
    return Array.from(map.values())
  }, [products])

  // Filtered Products
  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const minPaise = minPrice !== '' && !Number.isNaN(Number(minPrice)) ? Number(minPrice) * 100 : null
    const maxPaise = maxPrice !== '' && !Number.isNaN(Number(maxPrice)) ? Number(maxPrice) * 100 : null

    return products.filter((p) => {
      const item = p.itemId || p.product || {}
      const pricePaise = Number(p.pricePaise || 0)
      const mrpPaise = Number(p.mrpPaise || pricePaise)
      const discount = mrpPaise > pricePaise ? Math.round((1 - pricePaise / mrpPaise) * 100) : 0
      const isAvailable = p.isAvailable !== false && (!p.stock?.track || p.stock.available > 0)

      if (q) {
        const nameMatch = (item.name || '').toLowerCase().includes(q)
        const descMatch = (item.description || '').toLowerCase().includes(q)
        const tagMatch = (item.tags || []).some((t) => String(t).toLowerCase().includes(q))
        if (!nameMatch && !descMatch && !tagMatch) return false
      }
      if (minPaise !== null && pricePaise < minPaise) return false
      if (maxPaise !== null && pricePaise > maxPaise) return false
      if (minDiscount > 0 && discount < minDiscount) return false
      if (inStockOnly && !isAvailable) return false
      if (selectedColor) {
        const prodColors = getProductColors(p).map((c) => c.toLowerCase())
        if (!prodColors.includes(selectedColor.toLowerCase())) return false
      }
      if (selectedVendorId) {
        const vId = String(p.vendorId?._id || p.vendorId?.id || '')
        if (vId !== selectedVendorId) return false
      }
      return true
    })
  }, [products, searchQuery, minPrice, maxPrice, minDiscount, inStockOnly, selectedColor, selectedVendorId])

  const activeFilterCount =
    (minPrice !== '' || maxPrice !== '' ? 1 : 0) +
    (minDiscount > 0 ? 1 : 0) +
    (inStockOnly ? 1 : 0) +
    (selectedColor ? 1 : 0) +
    (selectedVendorId ? 1 : 0) +
    (searchQuery.trim() ? 1 : 0)

  function clearAllFilters() {
    setSearchQuery('')
    setMinPrice('')
    setMaxPrice('')
    setMinDiscount(0)
    setInStockOnly(false)
    setSelectedColor('')
    setSelectedVendorId('')
  }

  function selectCategory(catId) {
    const next = new URLSearchParams(searchParams)
    if (catId) {
      next.set('categoryId', catId)
    } else {
      next.delete('categoryId')
    }
    setSearchParams(next)
    setSelectedColor('')
    setSelectedVendorId('')
  }

  function handleSortChange(newSort) {
    const next = new URLSearchParams(searchParams)
    next.set('sort', newSort)
    setSearchParams(next)
  }

  const selectedCategory = flatCategories.find(
    (c) => String(c._id || c.id || c.slug) === String(activeCategoryId)
  )

  const filterSectionsJsx = (
    <div className="space-y-6">
      {/* Price Filter */}
      <div className="space-y-2.5">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
          Price
        </h3>
        <div className="flex flex-wrap gap-1.5">
          {PRICE_PRESETS.map((preset) => {
            const isSelected = minPrice === preset.min && maxPrice === preset.max
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setMinPrice(preset.min)
                  setMaxPrice(preset.max)
                }}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  isSelected
                    ? 'bg-blue-50 text-[#2874f0] font-bold'
                    : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {preset.label}
              </button>
            )
          })}
        </div>
        <div className="grid grid-cols-2 gap-2 pt-1">
          <input
            type="number"
            min="0"
            placeholder="Min ₹"
            value={minPrice}
            onChange={(e) => setMinPrice(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-[#2874f0]"
          />
          <input
            type="number"
            min="0"
            placeholder="Max ₹"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-[#2874f0]"
          />
        </div>
      </div>

      {/* Discount Filter */}
      <div className="space-y-2 pt-4 border-t border-slate-100">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
          Discount
        </h3>
        <div className="space-y-1">
          {DISCOUNT_PRESETS.map((d) => (
            <label
              key={d.value}
              className="flex items-center gap-2.5 py-1 text-xs font-medium text-slate-700 cursor-pointer hover:text-slate-900"
            >
              <input
                type="radio"
                name="discountFilter"
                checked={minDiscount === d.value}
                onChange={() => setMinDiscount(d.value)}
                className="accent-[#2874f0] cursor-pointer"
              />
              <span>{d.label}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Availability Filter */}
      <div className="space-y-2 pt-4 border-t border-slate-100">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
          Availability
        </h3>
        <label className="flex items-center gap-2.5 py-1 text-xs font-semibold text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={inStockOnly}
            onChange={(e) => setInStockOnly(e.target.checked)}
            className="size-3.5 rounded accent-[#2874f0] cursor-pointer"
          />
          <span>In Stock Only</span>
        </label>
      </div>

      {/* Color Filter (Shown if products have colors) */}
      {availableColors.length > 0 ? (
        <div className="space-y-2 pt-4 border-t border-slate-100">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
            Color
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {availableColors.map((color) => {
              const active = selectedColor.toLowerCase() === color.toLowerCase()
              return (
                <button
                  key={color}
                  type="button"
                  onClick={() => setSelectedColor(active ? '' : color)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold capitalize transition cursor-pointer ${
                    active
                      ? 'bg-[#2874f0] text-white'
                      : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {color}
                </button>
              )
            })}
          </div>
        </div>
      ) : null}

      {/* Seller / Brand Filter */}
      {availableVendors.length > 1 ? (
        <div className="space-y-2 pt-4 border-t border-slate-100">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
            Seller
          </h3>
          <div className="space-y-1">
            <label className="flex items-center gap-2.5 py-1 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="radio"
                name="vendorFilter"
                checked={!selectedVendorId}
                onChange={() => setSelectedVendorId('')}
                className="accent-[#2874f0] cursor-pointer"
              />
              <span>All Sellers</span>
            </label>
            {availableVendors.map((v) => (
              <label
                key={v.id}
                className="flex items-center gap-2.5 py-1 text-xs font-medium text-slate-700 cursor-pointer"
              >
                <input
                  type="radio"
                  name="vendorFilter"
                  checked={selectedVendorId === v.id}
                  onChange={() => setSelectedVendorId(v.id)}
                  className="accent-[#2874f0] cursor-pointer"
                />
                <span className="truncate">{v.name}</span>
              </label>
            ))}
          </div>
        </div>
      ) : null}

      {activeFilterCount > 0 ? (
        <button
          type="button"
          onClick={clearAllFilters}
          className="w-full rounded-lg bg-slate-100 hover:bg-slate-200 py-2 text-xs font-bold text-slate-700 transition cursor-pointer"
        >
          Clear All Filters ({activeFilterCount})
        </button>
      ) : null}
    </div>
  )

  return (
    <div className="bg-white min-h-screen">
      <div className="container-app py-4 sm:py-6 space-y-5">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-1.5 text-xs text-slate-500">
          <Link to="/" className="hover:text-[#2874f0] font-medium">
            Home
          </Link>
          <ChevronRight className="size-3.5 shrink-0" />
          <button
            type="button"
            onClick={() => selectCategory('')}
            className={`hover:text-[#2874f0] font-medium cursor-pointer ${
              !selectedCategory ? 'text-slate-900 font-semibold' : ''
            }`}
          >
            Categories
          </button>
          {selectedCategory ? (
            <>
              <ChevronRight className="size-3.5 shrink-0" />
              <span className="font-semibold text-slate-900 truncate">
                {selectedCategory.name}
              </span>
            </>
          ) : null}
        </nav>

        {/* Mobile & Tablet Horizontal Category Visual Strip */}
        <div className="lg:hidden border-b border-slate-100 pb-3">
          {loadingCats ? (
            <div className="flex gap-3 overflow-hidden">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="flex flex-col items-center gap-1.5 shrink-0">
                  <div className="size-12 rounded-xl bg-slate-100 animate-pulse" />
                  <div className="w-12 h-2.5 rounded bg-slate-100 animate-pulse" />
                </div>
              ))}
            </div>
          ) : (
            <div className="flex items-stretch gap-2.5 overflow-x-auto hide-scrollbar">
              <button
                type="button"
                onClick={() => selectCategory('')}
                className={`flex flex-col items-center gap-1.5 px-2.5 py-1.5 shrink-0 border-b-2 transition cursor-pointer ${
                  !activeCategoryId
                    ? 'border-[#2874f0] text-[#2874f0]'
                    : 'border-transparent text-slate-600'
                }`}
              >
                <div
                  className={`size-11 rounded-xl flex items-center justify-center transition ${
                    !activeCategoryId ? 'bg-blue-50 text-[#2874f0]' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  <ShoppingBag className="size-5" />
                </div>
                <span className="text-[11px] font-bold whitespace-nowrap">All</span>
              </button>

              {flatCategories.map((cat) => {
                const catId = cat._id || cat.id || cat.slug
                const isActive = String(catId) === String(activeCategoryId)
                return (
                  <button
                    key={catId}
                    type="button"
                    onClick={() => selectCategory(catId)}
                    className={`flex flex-col items-center gap-1.5 px-2 py-1.5 shrink-0 border-b-2 transition cursor-pointer ${
                      isActive
                        ? 'border-[#2874f0] text-[#2874f0]'
                        : 'border-transparent text-slate-700'
                    }`}
                  >
                    <div
                      className={`size-11 rounded-xl overflow-hidden bg-slate-50 transition ${
                        isActive ? 'ring-2 ring-[#2874f0]' : ''
                      }`}
                    >
                      <img
                        src={resolveImage(cat.image || cat.iconUrl, cat.slug || cat.name)}
                        alt={cat.name}
                        className="size-full object-cover"
                        loading="lazy"
                      />
                    </div>
                    <span className="text-[11px] font-semibold max-w-[70px] truncate text-center">
                      {cat.name}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* Main 2-Column Content */}
        <div className="grid gap-8 lg:grid-cols-[240px_1fr] items-start">
          {/* Desktop Sidebar: Categories + Filters */}
          <aside className="hidden lg:block sticky top-20 pr-5 border-r border-slate-100 space-y-6">
            <div className="space-y-3">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Categories
              </h2>

              {loadingCats ? (
                <div className="space-y-2">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} className="h-9 rounded-lg bg-slate-100 animate-pulse" />
                  ))}
                </div>
              ) : (
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => selectCategory('')}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition cursor-pointer ${
                      !activeCategoryId
                        ? 'bg-blue-50 font-bold text-[#2874f0]'
                        : 'font-medium text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span>All Products</span>
                    {!activeCategoryId ? <Check className="size-4" /> : null}
                  </button>

                  {categoriesTree.map((parent) => {
                    const parentId = parent._id || parent.id || parent.slug
                    const isParentActive = String(parentId) === String(activeCategoryId)
                    const hasSubs =
                      Array.isArray(parent.subcategories) && parent.subcategories.length > 0

                    return (
                      <div key={parentId} className="space-y-0.5">
                        <button
                          type="button"
                          onClick={() => selectCategory(parentId)}
                          className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition cursor-pointer ${
                            isParentActive
                              ? 'bg-blue-50 font-bold text-[#2874f0]'
                              : 'font-medium text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <img
                            src={resolveImage(parent.image || parent.iconUrl, parent.slug || parent.name)}
                            alt=""
                            className="size-6 rounded-md object-cover bg-slate-100 shrink-0"
                          />
                          <span className="truncate flex-1">{parent.name}</span>
                          {isParentActive ? <Check className="size-4 shrink-0" /> : null}
                        </button>

                        {hasSubs ? (
                          <div className="ml-6 space-y-0.5 border-l border-slate-200 pl-2.5">
                            {parent.subcategories.map((sub) => {
                              const subId = sub._id || sub.id || sub.slug
                              const isSubActive = String(subId) === String(activeCategoryId)
                              return (
                                <button
                                  key={subId}
                                  type="button"
                                  onClick={() => selectCategory(subId)}
                                  className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-xs transition cursor-pointer ${
                                    isSubActive
                                      ? 'font-bold text-[#2874f0]'
                                      : 'font-medium text-slate-500 hover:text-slate-900'
                                  }`}
                                >
                                  <span className="truncate">{sub.name}</span>
                                  {isSubActive ? <Check className="size-3 shrink-0" /> : null}
                                </button>
                              )
                            })}
                          </div>
                        ) : null}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            <div className="pt-5 border-t border-slate-100">
              {filterSectionsJsx}
            </div>
          </aside>

          {/* Products Section */}
          <section className="min-w-0">
            {/* Header & Controls */}
            <div className="flex flex-col gap-3 pb-4 border-b border-slate-100">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
                    {selectedCategory?.name || 'All Products'}
                  </h1>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {loadingProducts
                      ? 'Loading products...'
                      : `${filteredProducts.length} ${filteredProducts.length === 1 ? 'item' : 'items'}`}
                  </p>
                </div>

                {/* In-category search + Mobile filter trigger + Sort + View */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 sm:flex-none sm:w-48">
                    <Search className="size-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter by name..."
                      className="h-9 w-full rounded-lg bg-slate-100 pl-8 pr-7 text-xs font-semibold text-slate-800 placeholder:text-slate-500 outline-none focus:bg-white focus:ring-1 focus:ring-[#2874f0]"
                    />
                    {searchQuery ? (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      >
                        <X className="size-3.5" />
                      </button>
                    ) : null}
                  </div>

                  {/* Mobile Filters Button */}
                  <button
                    type="button"
                    onClick={() => setMobileFiltersOpen(true)}
                    className="lg:hidden h-9 rounded-lg bg-slate-100 px-3 text-xs font-bold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <SlidersHorizontal className="size-3.5" />
                    <span>Filters</span>
                    {activeFilterCount > 0 ? (
                      <span className="size-4 rounded-full bg-[#2874f0] text-white text-[10px] grid place-items-center font-black">
                        {activeFilterCount}
                      </span>
                    ) : null}
                  </button>

                  <select
                    aria-label="Sort products"
                    value={sort}
                    onChange={(e) => handleSortChange(e.target.value)}
                    className="h-9 rounded-lg bg-slate-100 px-3 text-xs font-bold text-slate-800 outline-none cursor-pointer"
                  >
                    <option value="newest">Newest First</option>
                    <option value="price_asc">Price: Low to High</option>
                    <option value="price_desc">Price: High to Low</option>
                  </select>

                  <div className="flex items-center rounded-lg bg-slate-100 p-0.5">
                    <button
                      type="button"
                      onClick={() => setViewMode('grid')}
                      aria-label="Grid view"
                      className={`grid size-8 place-items-center rounded-md transition cursor-pointer ${
                        viewMode === 'grid'
                          ? 'bg-white text-[#2874f0]'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      <LayoutGrid className="size-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('list')}
                      aria-label="List view"
                      className={`grid size-8 place-items-center rounded-md transition cursor-pointer ${
                        viewMode === 'list'
                          ? 'bg-white text-[#2874f0]'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      <List className="size-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Active Filter Chips Row */}
              {activeFilterCount > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {(minPrice !== '' || maxPrice !== '') ? (
                    <button
                      type="button"
                      onClick={() => {
                        setMinPrice('')
                        setMaxPrice('')
                      }}
                      className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-[#2874f0] cursor-pointer"
                    >
                      <span>
                        ₹{minPrice || '0'} – {maxPrice ? `₹${maxPrice}` : 'Any'}
                      </span>
                      <X className="size-3" />
                    </button>
                  ) : null}
                  {minDiscount > 0 ? (
                    <button
                      type="button"
                      onClick={() => setMinDiscount(0)}
                      className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-[#2874f0] cursor-pointer"
                    >
                      <span>{minDiscount}%+ off</span>
                      <X className="size-3" />
                    </button>
                  ) : null}
                  {inStockOnly ? (
                    <button
                      type="button"
                      onClick={() => setInStockOnly(false)}
                      className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-[#2874f0] cursor-pointer"
                    >
                      <span>In Stock</span>
                      <X className="size-3" />
                    </button>
                  ) : null}
                  {selectedColor ? (
                    <button
                      type="button"
                      onClick={() => setSelectedColor('')}
                      className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-[#2874f0] capitalize cursor-pointer"
                    >
                      <span>{selectedColor}</span>
                      <X className="size-3" />
                    </button>
                  ) : null}
                  {selectedVendorId ? (
                    <button
                      type="button"
                      onClick={() => setSelectedVendorId('')}
                      className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-[#2874f0] cursor-pointer"
                    >
                      <span>
                        {availableVendors.find((v) => v.id === selectedVendorId)?.name || 'Seller'}
                      </span>
                      <X className="size-3" />
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="text-[11px] font-bold text-slate-500 hover:text-slate-900 px-2 cursor-pointer"
                  >
                    Clear all
                  </button>
                </div>
              ) : null}
            </div>

            {/* Product Results */}
            {loadingProducts ? (
              <div className="flex min-h-[320px] items-center justify-center">
                <Spinner className="size-8 text-[#2874f0]" />
              </div>
            ) : !filteredProducts.length ? (
              <div className="py-16 text-center space-y-3">
                <div className="size-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
                  <Package className="size-6" />
                </div>
                <h3 className="text-base font-bold text-slate-900">
                  No matching products found
                </h3>
                <p className="text-xs text-slate-500">
                  {activeFilterCount > 0
                    ? 'Try adjusting or clearing your price and filter selections.'
                    : 'Try another category or view all available products.'}
                </p>
                <div className="flex items-center justify-center gap-2 pt-1">
                  {activeFilterCount > 0 ? (
                    <button
                      type="button"
                      onClick={clearAllFilters}
                      className="rounded-lg bg-[#2874f0] px-4 py-2 text-xs font-bold text-white hover:bg-blue-700 transition cursor-pointer"
                    >
                      Clear Filters
                    </button>
                  ) : null}
                  {activeCategoryId ? (
                    <button
                      type="button"
                      onClick={() => selectCategory('')}
                      className="rounded-lg bg-slate-100 px-4 py-2 text-xs font-bold text-slate-800 hover:bg-slate-200 transition cursor-pointer"
                    >
                      All Categories
                    </button>
                  ) : null}
                </div>
              </div>
            ) : viewMode === 'grid' ? (
              <div className="mt-5 grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 xl:grid-cols-4">
                {filteredProducts.map((prod) => (
                  <ProductCard key={prod._id || prod.id} product={prod} />
                ))}
              </div>
            ) : (
              <div className="mt-2 divide-y divide-slate-100">
                {filteredProducts.map((product) => {
                  const listingId = String(product._id || product.id)
                  const itemData = product.itemId || product.product || {}
                  const cat = itemData.categoryId || itemData.category || {}
                  const vendor = product.vendorId || {}
                  const image =
                    itemData.media?.find((m) => m.isPrimary)?.url ||
                    itemData.media?.[0]?.url ||
                    product.image
                  const cartEntry = cartItems.find(
                    (c) => c.id === listingId || c.listingId === listingId
                  )
                  const available =
                    product.isAvailable !== false &&
                    (!product.stock?.track || product.stock.available > 0)
                  const discount =
                    product.mrpPaise > product.pricePaise
                      ? Math.round((1 - product.pricePaise / product.mrpPaise) * 100)
                      : 0

                  return (
                    <div
                      key={listingId}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-4"
                    >
                      <div className="flex items-center gap-4 min-w-0">
                        <Link
                          to={`/products/${listingId}`}
                          className="size-20 shrink-0 overflow-hidden rounded-xl bg-slate-50"
                        >
                          <img
                            src={resolveImage(image, itemData.name)}
                            alt={itemData.name}
                            className="size-full object-cover"
                            loading="lazy"
                          />
                        </Link>

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-500">
                            {cat.name ? <span className="truncate">{cat.name}</span> : null}
                            {cat.name && vendor.name ? <span>·</span> : null}
                            {vendor.name ? (
                              <span className="truncate text-[#2874f0]">{vendor.name}</span>
                            ) : null}
                          </div>

                          <Link
                            to={`/products/${listingId}`}
                            className="block truncate text-sm sm:text-base font-bold text-slate-900 hover:text-[#2874f0] transition-colors"
                          >
                            {itemData.name || 'Product'}
                          </Link>

                          <div className="flex items-baseline gap-2">
                            <span className="text-base font-black text-slate-900">
                              {formatINRFromPaise(product.pricePaise || 0)}
                            </span>
                            {discount > 0 ? (
                              <>
                                <span className="text-xs text-slate-400 line-through">
                                  {formatINRFromPaise(product.mrpPaise)}
                                </span>
                                <span className="text-xs font-bold text-emerald-600">
                                  {discount}% off
                                </span>
                              </>
                            ) : null}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-end shrink-0">
                        {available ? (
                          cartEntry ? (
                            <div className="flex h-9 items-center gap-2 rounded-lg bg-blue-50 px-2.5 text-[#2874f0]">
                              <button
                                type="button"
                                aria-label="Decrease"
                                onClick={() => setQuantity(listingId, cartEntry.quantity - 1)}
                                className="grid size-6 place-items-center rounded hover:bg-blue-100 cursor-pointer"
                              >
                                <Minus className="size-3.5" />
                              </button>
                              <span className="min-w-5 text-center text-xs font-black text-slate-900">
                                {cartEntry.quantity}
                              </span>
                              <button
                                type="button"
                                aria-label="Increase"
                                onClick={() => setQuantity(listingId, cartEntry.quantity + 1)}
                                className="grid size-6 place-items-center rounded hover:bg-blue-100 cursor-pointer"
                              >
                                <Plus className="size-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await addItem(product)
                                  toast('Added to bag', 'success')
                                } catch (err) {
                                  toast(err.message || 'Could not add to cart', 'error')
                                }
                              }}
                              className="flex h-9 items-center gap-1.5 rounded-lg bg-[#2874f0] hover:bg-blue-700 px-4 text-xs font-bold text-white transition cursor-pointer"
                            >
                              <ShoppingBag className="size-3.5" />
                              <span>Add</span>
                            </button>
                          )
                        ) : (
                          <span className="text-xs font-semibold text-slate-400">Sold out</span>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Mobile Filters Slide-Up Sheet */}
      {mobileFiltersOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden bg-black/50 flex items-end">
          <div className="w-full max-h-[85vh] rounded-t-2xl bg-white p-5 overflow-y-auto space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h2 className="text-base font-extrabold text-slate-900">Filters</h2>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="grid size-8 place-items-center rounded-lg bg-slate-100 text-slate-700"
                aria-label="Close filters"
              >
                <X className="size-4" />
              </button>
            </div>

            {filterSectionsJsx}

            <div className="pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="w-full rounded-xl bg-[#2874f0] py-3 text-xs font-extrabold uppercase tracking-wider text-white"
              >
                Show {filteredProducts.length} Results
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
