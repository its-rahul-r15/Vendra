import { Link } from 'react-router-dom'
import { Minus, Plus, ShoppingBag, Star } from 'lucide-react'
import { useCartStore } from '@/stores/cart.store'
import { useUiStore } from '@/stores/ui.store'
import { formatINRFromPaise } from '@/utils/money'
import { resolveImage } from '@/utils/media'

export function ProductCard({ product }) {
  const listingId = String(product._id || product.id)
  const itemData = product.itemId || product.product || {}
  const category = itemData.categoryId || itemData.category || {}
  const vendor = product.vendorId || {}
  const image = itemData.media?.find((media) => media.isPrimary)?.url || itemData.media?.[0]?.url || product.image

  const cartItem = useCartStore((state) =>
    state.cart.items.find((entry) => entry.id === listingId || entry.listingId === listingId)
  )
  const addItem = useCartStore((state) => state.addItem)
  const setQuantity = useCartStore((state) => state.setQuantity)
  const toast = useUiStore((state) => state.toast)

  const available = product.isAvailable !== false && (!product.stock?.track || product.stock.available > 0)
  const discount = product.mrpPaise > product.pricePaise
    ? Math.round((1 - product.pricePaise / product.mrpPaise) * 100)
    : 0
  const ratingAvg = Number(itemData.rating?.average || product.rating?.average || 0)

  return (
    <article className="group relative flex flex-col bg-white transition-all">
      {/* Product Image Frame */}
      <Link
        to={`/products/${listingId}`}
        className="relative block aspect-square w-full overflow-hidden rounded-xl bg-slate-50"
      >
        <img
          src={resolveImage(image, itemData.name || category.name || category.slug)}
          alt={itemData.name || 'Product'}
          className="size-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
          loading="lazy"
        />

        {discount > 0 ? (
          <span className="absolute left-2.5 top-2.5 rounded-md bg-emerald-600 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
            {discount}% OFF
          </span>
        ) : null}

        {!available ? (
          <span className="absolute inset-0 grid place-items-center bg-slate-900/65 text-xs font-bold tracking-wider uppercase text-white">
            Sold Out
          </span>
        ) : null}
      </Link>

      {/* Info Section */}
      <div className="flex flex-1 flex-col pt-3 px-0.5 pb-1">
        {(category.name || vendor.name) ? (
          <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-500">
            <span className="truncate">{category.name || ''}</span>
            {vendor.name ? (
              <span className="truncate text-[#2874f0]">{vendor.name}</span>
            ) : null}
          </div>
        ) : null}

        <Link
          to={`/products/${listingId}`}
          className="mt-1 line-clamp-2 min-h-10 text-sm font-bold text-slate-900 group-hover:text-[#2874f0] transition-colors leading-snug"
        >
          {itemData.name || 'Product'}
        </Link>

        {ratingAvg > 0 ? (
          <div className="mt-1.5 flex items-center gap-1 text-[11px] font-bold text-slate-800">
            <Star className="size-3 fill-amber-400 text-amber-400" />
            <span>{ratingAvg.toFixed(1)}</span>
          </div>
        ) : null}

        {/* Price & Action Row */}
        <div className="mt-auto pt-3 flex items-center justify-between gap-2">
          <div className="flex flex-col min-w-0">
            <span className="text-base sm:text-lg font-black text-slate-900 tracking-tight truncate">
              {formatINRFromPaise(product.pricePaise)}
            </span>
            {discount > 0 ? (
              <span className="text-[11px] text-slate-400 line-through font-medium truncate">
                {formatINRFromPaise(product.mrpPaise)}
              </span>
            ) : null}
          </div>

          {available ? (
            cartItem ? (
              <div className="flex h-9 items-center gap-2 rounded-lg bg-blue-50 px-2 text-[#2874f0] font-bold flex-shrink-0">
                <button
                  type="button"
                  onClick={() => setQuantity(listingId, cartItem.quantity - 1)}
                  className="grid size-6 place-items-center rounded hover:bg-blue-100 transition cursor-pointer"
                  aria-label="Decrease"
                >
                  <Minus className="size-3 stroke-[2.5]" />
                </button>
                <span className="min-w-3 text-center text-xs font-black text-slate-900">
                  {cartItem.quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity(listingId, cartItem.quantity + 1)}
                  className="grid size-6 place-items-center rounded hover:bg-blue-100 transition cursor-pointer"
                  aria-label="Increase"
                >
                  <Plus className="size-3 stroke-[2.5]" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={async () => {
                  try {
                    await addItem(listingId, 1)
                    toast('Added to bag', 'success')
                  } catch (err) {
                    toast(err.message || 'Could not add to cart', 'error')
                  }
                }}
                className="flex h-8 sm:h-9 items-center gap-1 rounded-lg bg-[#2874f0] hover:bg-blue-700 px-2.5 sm:px-3 text-[11px] sm:text-xs font-bold text-white active:scale-95 transition cursor-pointer flex-shrink-0"
              >
                <ShoppingBag className="size-3.5" />
                <span>Add</span>
              </button>
            )
          ) : (
            <span className="text-xs font-medium text-slate-400 flex-shrink-0">Sold out</span>
          )}
        </div>
      </div>
    </article>
  )
}
