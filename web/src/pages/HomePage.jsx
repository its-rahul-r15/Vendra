import { useEffect, useState, useRef, useCallback, useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  Truck,
  Store,
  Search,
  Star,
  ShieldCheck,
  RotateCcw,
  ShoppingBag,
  ChevronLeft,
  ChevronRight,
  Info,
} from 'lucide-react'
import { catalogApi, restaurantsApi, feedApi } from '@/api'
import { ProductCard } from '@/components/commerce/ProductCard'
import { resolveImage } from '@/utils/media'

const ICON_MAP = {
  Truck,
  ShieldCheck,
  RotateCcw,
  Store,
}

export function HomePage() {
  const navigate = useNavigate()
  const [categories, setCategories] = useState([])
  const [banners, setBanners] = useState([])
  const [promoBanners, setPromoBanners] = useState([])
  const [products, setProducts] = useState([])
  const [shops, setShops] = useState([])
  const [valueProps, setValueProps] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  // Hero Carousel State
  const carouselRef = useRef(null)
  const [activeSlide, setActiveSlide] = useState(0)
  const [isHovered, setIsHovered] = useState(false)

  useEffect(() => {
    let active = true

    async function loadData() {
      setLoading(true)
      setError(null)
      try {
        const [categoryList, webHeroBanners, webPromoBanners, productRes, nearbyRes, siteConfigRes] =
          await Promise.allSettled([
            catalogApi.categories(),
            feedApi.banners('WEB_HERO'),
            feedApi.banners('WEB_PROMO'),
            catalogApi.products({ limit: 32, sort: 'newest' }),
            restaurantsApi.nearby({ lat: 28.6139, lng: 77.209, radius: 25, limit: 6 }),
            feedApi.config(),
          ])

        if (!active) return

        if (categoryList.status === 'fulfilled') {
          const cats = Array.isArray(categoryList.value) ? categoryList.value : []
          setCategories(
            [...cats]
              .filter((c) => c.isActive !== false)
              .sort((a, b) => (a.sortOrder ?? a.order ?? 0) - (b.sortOrder ?? b.order ?? 0))
          )
        }

        const fetchedBanners =
          webHeroBanners.status === 'fulfilled' && Array.isArray(webHeroBanners.value)
            ? webHeroBanners.value
            : []
        setBanners(fetchedBanners)

        const fetchedPromos =
          webPromoBanners.status === 'fulfilled' && Array.isArray(webPromoBanners.value)
            ? webPromoBanners.value
            : []
        setPromoBanners(fetchedPromos)

        if (productRes.status === 'fulfilled') {
          setProducts(productRes.value?.products || [])
        }
        if (nearbyRes.status === 'fulfilled') {
          setShops(nearbyRes.value?.restaurants || [])
        }
        if (siteConfigRes.status === 'fulfilled' && siteConfigRes.value?.valueProps?.length) {
          setValueProps(
            siteConfigRes.value.valueProps.filter(
              (p) => p.enabled !== false && !/artisan|curated|bespoke/i.test(`${p.title} ${p.desc}`)
            )
          )
        }

        if (typeof navigator !== 'undefined' && navigator.geolocation) {
          navigator.geolocation.getCurrentPosition(
            async (pos) => {
              if (!active) return
              try {
                const liveNearby = await restaurantsApi.nearby({
                  lat: pos.coords.latitude,
                  lng: pos.coords.longitude,
                  radius: 25,
                  limit: 6,
                })
                if (liveNearby?.restaurants?.length) {
                  setShops(liveNearby.restaurants)
                }
              } catch {
                // Keep default nearby fallback
              }
            },
            () => { },
            { timeout: 5000 }
          )
        }
      } catch (err) {
        if (active) setError(err.message || 'Failed to load catalog')
      } finally {
        if (active) setLoading(false)
      }
    }

    loadData()
    return () => {
      active = false
    }
  }, [])

  const scrollToBanner = useCallback(
    (index) => {
      const container = carouselRef.current
      if (!container || !banners.length) return
      const clamped = ((index % banners.length) + banners.length) % banners.length
      const child = container.children[clamped]
      if (child) {
        container.scrollTo({
          left: child.offsetLeft - container.offsetLeft,
          behavior: 'smooth',
        })
      }
      setActiveSlide(clamped)
    },
    [banners.length]
  )

  useEffect(() => {
    if (banners.length <= 1 || isHovered) return
    const timer = setInterval(() => {
      scrollToBanner(activeSlide + 1)
    }, 5000)
    return () => clearInterval(timer)
  }, [activeSlide, banners.length, isHovered, scrollToBanner])

  function handleCarouselScroll() {
    const container = carouselRef.current
    if (!container || !banners.length) return
    const scrollLeft = container.scrollLeft
    let closestIdx = 0
    let minDiff = Infinity
    Array.from(container.children).forEach((child, idx) => {
      const diff = Math.abs(child.offsetLeft - container.offsetLeft - scrollLeft)
      if (diff < minDiff) {
        minDiff = diff
        closestIdx = idx
      }
    })
    if (closestIdx !== activeSlide) {
      setActiveSlide(closestIdx)
    }
  }

  function handleBannerClick(banner) {
    const type = banner.targetType
    const id = banner.targetId
    if (!type || type === 'none') return
    if (type === 'category' && id) {
      navigate(`/categories?categoryId=${encodeURIComponent(id)}`)
    } else if (type === 'product' && id) {
      navigate(`/products/${encodeURIComponent(id)}`)
    } else if (type === 'restaurant' && id) {
      navigate(`/shops/${encodeURIComponent(id)}`)
    } else if (type === 'search' || type === 'cuisine' || type === 'coupon') {
      navigate(id ? `/search?q=${encodeURIComponent(id)}` : '/search?filter=deals')
    } else if (type === 'url' && id) {
      if (id.startsWith('http')) {
        window.open(id, '_blank', 'noopener,noreferrer')
      } else {
        navigate(id.startsWith('/') ? id : `/${id}`)
      }
    }
  }

  const featuredProducts = useMemo(() => products.slice(0, 8), [products])

  const bestSellerProducts = useMemo(() => {
    if (!products.length) return []
    const featuredIds = new Set(featuredProducts.map((p) => String(p._id || p.id)))
    const remaining = products.filter((p) => !featuredIds.has(String(p._id || p.id)))
    const pool = remaining.length >= 4 ? remaining : products
    return [...pool]
      .sort((a, b) => {
        const ratingDiff =
          Number(b.itemId?.rating?.average || b.rating?.average || 0) -
          Number(a.itemId?.rating?.average || a.rating?.average || 0)
        if (ratingDiff !== 0) return ratingDiff
        const discA = a.mrpPaise > a.pricePaise ? (a.mrpPaise - a.pricePaise) / a.mrpPaise : 0
        const discB = b.mrpPaise > b.pricePaise ? (b.mrpPaise - b.pricePaise) / b.mrpPaise : 0
        return discB - discA
      })
      .slice(0, 8)
  }, [products, featuredProducts])

  const dealProducts = useMemo(() => {
    return [...products]
      .filter((p) => Number(p.mrpPaise) > Number(p.pricePaise))
      .sort((a, b) => {
        const discA = (a.mrpPaise - a.pricePaise) / a.mrpPaise
        const discB = (b.mrpPaise - b.pricePaise) / b.mrpPaise
        return discB - discA
      })
      .slice(0, 8)
  }, [products])

  if (loading) {
    return (
      <div className="bg-white min-h-[70vh] py-4 space-y-6">
        <div className="border-b border-slate-100 py-3">
          <div className="container-app flex gap-6 overflow-hidden">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="flex flex-col items-center gap-2 shrink-0">
                <div className="size-12 rounded-xl bg-slate-100 animate-pulse" />
                <div className="w-14 h-3 rounded bg-slate-100 animate-pulse" />
              </div>
            ))}
          </div>
        </div>
        <div className="container-app grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-48 rounded-2xl bg-slate-100 animate-pulse" />
          ))}
        </div>
      </div>
    )
  }

  if (error && !products.length) {
    return (
      <div className="min-h-[70vh] w-full bg-white flex flex-col items-center justify-center p-8 text-center">
        <div className="size-14 rounded-2xl bg-blue-50 text-[#2874f0] flex items-center justify-center mb-4">
          <Info className="size-7" />
        </div>
        <h2 className="text-xl font-bold text-slate-900">Unable to load products</h2>
        <p className="mt-2 text-sm text-slate-600 max-w-md">{error}</p>
        <button
          onClick={() => window.location.reload()}
          className="mt-6 px-6 py-2.5 rounded-lg bg-[#2874f0] text-white text-xs font-bold uppercase tracking-wider hover:bg-blue-700 transition cursor-pointer"
        >
          Retry
        </button>
      </div>
    )
  }

  return (
    <div className="bg-white space-y-4 sm:space-y-6">
      {/* ── 1. TOP CATEGORY RAIL (ADMIN CONTROLLED) ── */}
      <section className="bg-white border-b border-slate-100">
        <div className="container-app">
          <div className="flex items-stretch gap-1.5 sm:gap-4 lg:gap-6 overflow-x-auto hide-scrollbar py-1">
            <Link
              to="/"
              className="group flex flex-col items-center justify-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 sm:py-2 shrink-0 border-b-[3px] border-[#2874f0] text-[#2874f0]"
            >
              <div className="size-10 sm:size-12 rounded-xl bg-[#e7f1ff] flex items-center justify-center group-hover:scale-105 transition-transform">
                <ShoppingBag className="size-5 sm:size-6 text-[#2874f0]" />
              </div>
              <span className="text-[11px] sm:text-xs font-bold whitespace-nowrap">
                For You
              </span>
            </Link>

            {categories.map((cat) => (
              <Link
                key={cat._id || cat.slug || cat.name}
                to={`/categories?categoryId=${cat._id || cat.slug}`}
                className="group flex flex-col items-center justify-center gap-1 sm:gap-1.5 px-1.5 sm:px-2.5 py-1.5 sm:py-2 shrink-0 border-b-[3px] border-transparent hover:border-[#2874f0]/40 transition-colors"
              >
                <div className="size-10 sm:size-12 rounded-xl overflow-hidden bg-slate-50 group-hover:scale-105 transition-transform">
                  <img
                    src={resolveImage(cat.image || cat.iconUrl, cat.slug || cat.name)}
                    alt={cat.name}
                    className="size-full object-cover"
                    loading="lazy"
                  />
                </div>
                <span className="text-[11px] sm:text-xs font-semibold text-slate-700 group-hover:text-[#2874f0] max-w-[68px] sm:max-w-[78px] truncate text-center">
                  {cat.name}
                </span>
              </Link>
            ))}

            <Link
              to="/categories"
              className="group flex flex-col items-center justify-center gap-1 sm:gap-1.5 px-2 py-1.5 sm:py-2 shrink-0 border-b-[3px] border-transparent hover:border-slate-300 transition-colors"
            >
              <div className="size-10 sm:size-12 rounded-xl bg-slate-100 flex items-center justify-center text-slate-600 group-hover:bg-slate-200 transition-colors">
                <ArrowRight className="size-4 sm:size-5" />
              </div>
              <span className="text-[11px] sm:text-xs font-semibold text-slate-600 whitespace-nowrap">
                All
              </span>
            </Link>
          </div>
        </div>
      </section>

      {/* ── 2. HERO BANNER CAROUSEL (ADMIN CONTROLLED) ── */}
      {banners.length > 0 ? (
        <section
          className="bg-white"
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
        >
          <div className="container-app relative">
            <div
              ref={carouselRef}
              onScroll={handleCarouselScroll}
              className="flex gap-3 sm:gap-4 overflow-x-auto snap-x snap-mandatory hide-scrollbar scroll-smooth"
            >
              {banners.map((banner, idx) => {
                const c0 = banner.colors?.[0] || '#1b4938'
                const c1 = banner.colors?.[1] || '#0a2118'
                const isFullPoster = banner.displayMode === 'FULL_POSTER'
                const hasLink = banner.targetType && banner.targetType !== 'none'

                return (
                  <div
                    key={banner._id || idx}
                    onClick={() => handleBannerClick(banner)}
                    role={hasLink ? 'button' : undefined}
                    tabIndex={hasLink ? 0 : undefined}
                    onKeyDown={(e) => {
                      if (hasLink && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault()
                        handleBannerClick(banner)
                      }
                    }}
                    className={`snap-start shrink-0 w-[86%] sm:w-[66%] lg:w-[41.5%] h-[168px] sm:h-[210px] lg:h-[228px] rounded-2xl overflow-hidden relative group transition-all select-none ${hasLink ? 'cursor-pointer' : ''
                      }`}
                  >
                    {isFullPoster ? (
                      <img
                        src={resolveImage(banner.image || banner.imageUrl)}
                        alt={banner.title || 'Banner'}
                        className="size-full object-cover group-hover:scale-[1.02] transition-transform duration-500"
                      />
                    ) : (
                      <div
                        style={{
                          background: `linear-gradient(115deg, ${c0} 0%, ${c1} 100%)`,
                          color: banner.textColor || '#FFFFFF',
                        }}
                        className="size-full p-3.5 sm:p-6 flex items-center justify-between gap-2.5 sm:gap-3 relative overflow-hidden"
                      >
                        <div className="relative z-10 flex-1 min-w-0 flex flex-col justify-between h-full py-0.5">
                          <div className="space-y-0.5 sm:space-y-1">
                            {banner.tag ? (
                              <span className="inline-block rounded-md bg-amber-400 px-2 py-0.5 text-[9px] sm:text-[10px] font-black uppercase tracking-wider text-slate-950">
                                {banner.tag}
                              </span>
                            ) : null}

                            <h2 className="text-sm sm:text-xl lg:text-[22px] font-black leading-tight tracking-tight line-clamp-2 pt-0.5">
                              {banner.title}
                            </h2>

                            {banner.subtitle ? (
                              <p className="text-xs sm:text-lg font-extrabold text-amber-300 leading-tight line-clamp-1">
                                {banner.subtitle}
                              </p>
                            ) : null}

                            {banner.description ? (
                              <p className="text-[10px] sm:text-xs text-white/85 font-medium line-clamp-1 sm:line-clamp-2 pt-0.5">
                                {banner.description}
                              </p>
                            ) : null}
                          </div>

                          <div className="pt-1.5 sm:pt-2">
                            <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 sm:px-3 sm:py-1.5 text-[10px] sm:text-[11px] font-extrabold text-slate-900">
                              <span>{banner.actionText || 'Shop Now'}</span>
                              <ArrowRight className="size-3 group-hover:translate-x-0.5 transition-transform" />
                            </span>
                          </div>
                        </div>

                        <div className="relative z-10 w-[38%] sm:w-[40%] h-full flex items-center justify-center">
                          <div className="size-full max-h-[168px] rounded-xl overflow-hidden bg-white/10">
                            <img
                              src={resolveImage(banner.image || banner.imageUrl, banner.title)}
                              alt={banner.title}
                              className="size-full object-cover group-hover:scale-105 transition-transform duration-500"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>

            {banners.length > 1 ? (
              <>
                <button
                  type="button"
                  onClick={() => scrollToBanner(activeSlide - 1)}
                  aria-label="Previous banner"
                  className="hidden md:flex absolute left-2 top-[44%] -translate-y-1/2 z-20 size-9 rounded-full bg-white/95 hover:bg-white text-slate-800 shadow-md items-center justify-center transition cursor-pointer"
                >
                  <ChevronLeft className="size-5" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollToBanner(activeSlide + 1)}
                  aria-label="Next banner"
                  className="hidden md:flex absolute right-2 top-[44%] -translate-y-1/2 z-20 size-9 rounded-full bg-white/95 hover:bg-white text-slate-800 shadow-md items-center justify-center transition cursor-pointer"
                >
                  <ChevronRight className="size-5" />
                </button>
              </>
            ) : null}

            {banners.length > 1 ? (
              <div className="mt-3 flex items-center justify-center gap-1.5">
                {banners.map((b, idx) => (
                  <button
                    key={b._id || idx}
                    type="button"
                    onClick={() => scrollToBanner(idx)}
                    aria-label={`Go to banner ${idx + 1}`}
                    className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${activeSlide === idx
                        ? 'w-6 bg-slate-800'
                        : 'w-1.5 bg-slate-300 hover:bg-slate-400'
                      }`}
                  />
                ))}
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      {/* ── 3. SEAMLESS MARKETPLACE SECTIONS ── */}
      <div className="container-app space-y-8 sm:space-y-10 pb-8 sm:pb-10">
        {/* Featured Products (8 items) */}
        <section>
          <div className="flex items-center justify-between pb-3 sm:pb-4 border-b border-slate-100">
            <h2 className="text-base sm:text-xl font-extrabold text-slate-900 tracking-tight">
              Featured Products
            </h2>
            <Link
              to="/categories"
              className="inline-flex items-center gap-1 text-xs font-bold text-[#2874f0] hover:underline"
            >
              <span>View All ({products.length})</span>
              <ArrowRight className="size-3.5" />
            </Link>
          </div>

          {featuredProducts.length > 0 ? (
            <div className="mt-4 sm:mt-5 grid grid-cols-2 gap-3 sm:gap-6 sm:grid-cols-3 lg:grid-cols-4">
              {featuredProducts.map((product) => (
                <ProductCard key={product._id || product.id} product={product} />
              ))}
            </div>
          ) : (
            <div className="mt-4 py-12 text-center">
              <Search className="mx-auto size-8 text-slate-400" />
              <p className="mt-3 text-xs font-bold text-slate-500">No products available</p>
            </div>
          )}
        </section>

        {/* Horizontal 4-Item Highlights Row (Below Featured Products, horizontal on mobile too) */}
        {valueProps.length > 0 ? (
          <section className="py-4 border-y border-slate-100">
            <div className="flex lg:grid lg:grid-cols-4 gap-5 sm:gap-6 overflow-x-auto lg:overflow-visible hide-scrollbar snap-x snap-mandatory">
              {valueProps.map((prop) => {
                const Icon =
                  typeof prop.icon === 'string'
                    ? ICON_MAP[prop.icon] || Truck
                    : prop.icon || Truck
                return (
                  <div
                    key={prop.title || prop._id}
                    className="flex items-start gap-3 shrink-0 w-[230px] sm:w-[250px] lg:w-auto snap-start"
                  >
                    <div className="size-10 rounded-xl bg-slate-50 text-[#2874f0] flex items-center justify-center shrink-0">
                      <Icon className="size-5 stroke-[2]" />
                    </div>
                    <div className="space-y-0.5 min-w-0">
                      <h4 className="text-xs sm:text-sm font-bold text-slate-900">{prop.title}</h4>
                      <p className="text-[11px] sm:text-xs text-slate-500 leading-snug">{prop.desc}</p>
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        ) : null}

        {/* Best Seller Products */}
        {bestSellerProducts.length > 0 ? (
          <section>
            <div className="flex items-center justify-between pb-3 sm:pb-4 border-b border-slate-100">
              <h2 className="text-base sm:text-xl font-extrabold text-slate-900 tracking-tight">
                Best Seller Products
              </h2>
              <Link
                to="/search"
                className="inline-flex items-center gap-1 text-xs font-bold text-[#2874f0] hover:underline"
              >
                <span>Explore More</span>
                <ArrowRight className="size-3.5" />
              </Link>
            </div>

            <div className="mt-4 sm:mt-5 flex lg:grid lg:grid-cols-4 gap-3 sm:gap-6 overflow-x-auto lg:overflow-visible hide-scrollbar snap-x snap-mandatory">
              {bestSellerProducts.map((product) => (
                <div
                  key={product._id || product.id}
                  className="shrink-0 w-[47%] sm:w-[31%] lg:w-auto snap-start"
                >
                  <ProductCard product={product} />
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {/* Admin Promo Strip Banners (WEB_PROMO) */}
        {promoBanners.length > 0 ? (
          <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {promoBanners.slice(0, 2).map((promo, idx) => {
              const c0 = promo.colors?.[0] || '#1e3a8a'
              const c1 = promo.colors?.[1] || '#0f172a'
              const isFullPoster = promo.displayMode === 'FULL_POSTER'
              const hasLink = promo.targetType && promo.targetType !== 'none'

              return (
                <div
                  key={promo._id || idx}
                  onClick={() => handleBannerClick(promo)}
                  className={`h-[145px] sm:h-[170px] rounded-2xl overflow-hidden relative group ${
                    hasLink ? 'cursor-pointer' : ''
                  }`}
                >
                  {isFullPoster ? (
                    <img
                      src={resolveImage(promo.image || promo.imageUrl)}
                      alt={promo.title || 'Promo'}
                      className="size-full object-cover group-hover:scale-[1.02] transition-transform duration-500"
                    />
                  ) : (
                    <div
                      style={{
                        background: `linear-gradient(115deg, ${c0} 0%, ${c1} 100%)`,
                        color: promo.textColor || '#FFFFFF',
                      }}
                      className="size-full p-4 sm:p-5 flex items-center justify-between gap-3"
                    >
                      <div className="flex-1 min-w-0 space-y-1">
                        {promo.tag ? (
                          <span className="inline-block rounded bg-amber-400 px-2 py-0.5 text-[9px] font-black uppercase text-slate-950">
                            {promo.tag}
                          </span>
                        ) : null}
                        <h3 className="text-base sm:text-lg font-black leading-tight line-clamp-1">
                          {promo.title}
                        </h3>
                        {promo.subtitle ? (
                          <p className="text-xs sm:text-sm font-bold text-amber-300 line-clamp-1">
                            {promo.subtitle}
                          </p>
                        ) : null}
                        <span className="inline-flex items-center gap-1 pt-1 text-[11px] font-bold text-white/90 group-hover:underline">
                          <span>{promo.actionText || 'Shop Now'}</span>
                          <ArrowRight className="size-3" />
                        </span>
                      </div>
                      <img
                        src={resolveImage(promo.image || promo.imageUrl, promo.title)}
                        alt={promo.title}
                        className="w-28 sm:w-36 h-full rounded-xl object-cover shrink-0"
                      />
                    </div>
                  )}
                </div>
              )
            })}
          </section>
        ) : null}

        {/* Top Deals (Discounted Products) */}
        {dealProducts.length > 0 ? (
          <section className="pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between pb-3 sm:pb-4">
              <h2 className="text-base sm:text-xl font-extrabold text-slate-900 tracking-tight">
                Top Deals &amp; Discounts
              </h2>
              <Link
                to="/categories?sort=price_asc"
                className="inline-flex items-center gap-1 text-xs font-bold text-[#2874f0] hover:underline"
              >
                <span>See All</span>
                <ArrowRight className="size-3.5" />
              </Link>
            </div>

            <div className="mt-2 flex lg:grid lg:grid-cols-4 gap-3 sm:gap-6 overflow-x-auto lg:overflow-visible hide-scrollbar snap-x snap-mandatory">
              {dealProducts.map((product) => (
                <div
                  key={product._id || product.id}
                  className="shrink-0 w-[47%] sm:w-[31%] lg:w-auto snap-start"
                >
                  <ProductCard product={product} />
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {/* Stores */}
        {shops.length > 0 ? (
          <section className="pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between pb-4">
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
                Stores
              </h2>
              <Link
                to="/shops"
                className="text-xs font-bold text-[#2874f0] hover:underline flex items-center gap-1"
              >
                <span>All Stores</span>
                <ArrowRight className="size-3.5" />
              </Link>
            </div>

            <div className="mt-2 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {shops.slice(0, 6).map((shop) => (
                <Link
                  key={shop._id || shop.id}
                  to={`/shops/${shop._id || shop.id}`}
                  className="group flex flex-col overflow-hidden text-left"
                >
                  <div className="relative aspect-[16/9] overflow-hidden rounded-xl bg-slate-100">
                    <img
                      src={resolveImage(shop.coverImage || shop.image, shop.name)}
                      alt={shop.name}
                      className="size-full object-cover group-hover:scale-105 transition duration-500"
                      loading="lazy"
                    />
                    {Number(shop.rating?.average || 0) > 0 ? (
                      <div className="absolute left-3 top-3 flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-xs font-bold text-slate-900">
                        <Star className="size-3 fill-amber-400 text-amber-400" />
                        <span>{Number(shop.rating.average).toFixed(1)}</span>
                      </div>
                    ) : null}
                  </div>

                  <div className="pt-3 flex flex-1 flex-col">
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 group-hover:text-[#2874f0] transition-colors line-clamp-1">
                      {shop.name}
                    </h3>
                    <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">
                      {Array.isArray(shop.cuisines)
                        ? shop.cuisines.join(' • ')
                        : shop.vertical || ''}
                    </p>
                    <div className="mt-2 flex items-center justify-between text-xs font-semibold text-slate-500">
                      <span>{shop.address?.city || ''}</span>
                      <span className="text-[#2874f0] font-bold">Visit Store →</span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  )
}
