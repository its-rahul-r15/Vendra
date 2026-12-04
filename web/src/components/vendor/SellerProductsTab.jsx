import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Edit2, ImagePlus, Plus, Search, Trash2, X } from 'lucide-react'
import { catalogApi, vendorsApi } from '@/api'
import { useUiStore } from '@/stores/ui.store'
import { formatINRFromPaise } from '@/utils/money'
import { resolveImage } from '@/utils/media'
import { Spinner } from '@/components/ui/Spinner'

const EMPTY_FORM = {
  name: '',
  categoryId: '',
  description: '',
  priceRupees: '',
  mrpRupees: '',
  image: '',
  images: [],
  stockTrack: true,
  stockAvailable: '10',
  reorderLevel: '5',
  status: 'active',
  isMadeToOrder: false,
  leadTimeDays: '0',
  unit: 'piece',
  gstPercent: '5',
  variants: [],
}

export function SellerProductsTab({ vendor }) {
  const toast = useUiStore((s) => s.toast)

  const [products, setProducts] = useState([])
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)
  const [q, setQ] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [stockFilter, setStockFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)

  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [uploadingImage, setUploadingImage] = useState(false)

  useEffect(() => {
    catalogApi
      .categories()
      .then((cats) => setCategories(Array.isArray(cats) ? cats : []))
      .catch(() => setCategories([]))
  }, [])

  useEffect(() => {
    if (!vendor?._id) return
    loadProducts()
  }, [vendor?._id, statusFilter, stockFilter, page])

  useEffect(() => {
    if (!modalOpen) return undefined

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    function handleKeyDown(event) {
      if (event.key === 'Escape' && !saving) setModalOpen(false)
    }
    window.addEventListener('keydown', handleKeyDown)

    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [modalOpen, saving])

  async function loadProducts(searchQuery = q) {
    setLoading(true)
    try {
      const res = await vendorsApi.myProducts(
        { q: searchQuery, status: statusFilter, stockState: stockFilter, page, limit: 12 },
        vendor._id,
      )
      setProducts(res.products || [])
      setTotalPages(res.totalPages || 1)
    } catch (err) {
      toast(err.message || 'Could not load products', 'error')
    } finally {
      setLoading(false)
    }
  }

  function openCreateModal() {
    setEditingId(null)
    setForm({
      ...EMPTY_FORM,
      categoryId: categories[0]?._id || '',
    })
    setModalOpen(true)
  }

  function openEditModal(listing) {
    const item = listing.itemId || {}
    const imgs = (item.media || []).map((m) => m.url).filter(Boolean)
    setEditingId(listing._id)
    setForm({
      name: item.name || '',
      categoryId: item.categoryId?._id || item.categoryId || categories[0]?._id || '',
      description: item.description || '',
      priceRupees: String((listing.pricePaise || 0) / 100),
      mrpRupees: listing.mrpPaise ? String(listing.mrpPaise / 100) : '',
      image: imgs[0] || '',
      images: imgs,
      stockTrack: listing.stock?.track !== false,
      stockAvailable: String(listing.stock?.available ?? 0),
      reorderLevel: String(listing.stock?.reorderLevel ?? 5),
      status: listing.status || (listing.isAvailable ? 'active' : 'draft'),
      isMadeToOrder: Boolean(listing.isMadeToOrder),
      leadTimeDays: String(listing.leadTimeDays || 0),
      unit: item.attributes?.unit || 'piece',
      gstPercent: String(item.tax?.gstPercent ?? 5),
      variants: (listing.variants || []).map((v) => ({
        name: v.name || '',
        priceRupees: String((v.pricePaise || 0) / 100),
        stock: String(v.stock ?? 0),
      })),
    })
    setModalOpen(true)
  }

  async function handleImageUpload(e) {
    const file = e.target.files?.[0]
    if (!file || !vendor?._id) return
    setUploadingImage(true)
    try {
      const res = await vendorsApi.uploadMedia(file, vendor._id)
      if (res?.url) {
        setForm((prev) => ({
          ...prev,
          image: prev.image || res.url,
          images: [...(prev.images || []), res.url],
        }))
        toast('Image uploaded', 'success')
      }
    } catch (err) {
      toast(err.message || 'Image upload failed', 'error')
    } finally {
      setUploadingImage(false)
      e.target.value = ''
    }
  }

  async function handleSaveProduct(e) {
    e.preventDefault()
    if (!form.name.trim() || !form.categoryId) {
      toast('Product name and category are required', 'error')
      return
    }
    const pricePaise = Math.round(Number(form.priceRupees) * 100)
    if (!Number.isFinite(pricePaise) || pricePaise <= 0) {
      toast('Enter a valid price greater than 0', 'error')
      return
    }
    const mrpPaise = form.mrpRupees ? Math.round(Number(form.mrpRupees) * 100) : pricePaise
    const finalImages = form.images.length
      ? form.images
      : form.image.trim()
      ? [form.image.trim()]
      : []

    const payload = {
      name: form.name.trim(),
      categoryId: form.categoryId,
      description: form.description.trim(),
      pricePaise,
      mrpPaise: Math.max(mrpPaise, pricePaise),
      images: finalImages,
      variants: (form.variants || [])
        .filter((v) => v.name.trim() && Number(v.priceRupees) > 0)
        .map((v) => ({
          name: v.name.trim(),
          pricePaise: Math.round(Number(v.priceRupees) * 100),
          stock: Math.max(0, Number(v.stock) || 0),
        })),
      stock: {
        track: Boolean(form.stockTrack),
        available: Math.max(0, Number(form.stockAvailable) || 0),
        reorderLevel: Math.max(0, Number(form.reorderLevel) || 5),
      },
      status: form.status,
      isMadeToOrder: Boolean(form.isMadeToOrder),
      leadTimeDays: Math.max(0, Number(form.leadTimeDays) || 0),
      unit: form.unit.trim() || 'piece',
      gstPercent: Number(form.gstPercent) || 0,
    }

    setSaving(true)
    try {
      if (editingId) {
        await vendorsApi.updateProduct(editingId, payload, vendor._id)
        toast('Product updated', 'success')
      } else {
        await vendorsApi.createProduct(payload, vendor._id)
        toast('Product published', 'success')
      }
      setModalOpen(false)
      await loadProducts()
    } catch (err) {
      toast(err.message || 'Could not save product', 'error')
    } finally {
      setSaving(false)
    }
  }

  async function handleDeleteProduct(listingId) {
    if (!window.confirm('Archive this product from your storefront?')) return
    try {
      await vendorsApi.deleteProduct(listingId, vendor._id)
      toast('Product archived', 'info')
      loadProducts()
    } catch (err) {
      toast(err.message || 'Could not archive product', 'error')
    }
  }

  return (
    <div className="space-y-6 animate-rise">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            setPage(1)
            loadProducts(q)
          }}
          className="flex flex-1 max-w-md items-center gap-2 rounded-2xl bg-white px-4 h-11 shadow-[0_4px_16px_-8px_rgba(18,11,13,0.08)]"
        >
          <Search className="size-4 text-[#8c8587]" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search your products..."
            className="w-full bg-transparent text-xs font-semibold text-[#120b0d] outline-none"
          />
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => {
              setPage(1)
              setStatusFilter(e.target.value)
            }}
            className="h-10 rounded-xl bg-white px-3 text-xs font-bold text-[#120b0d] shadow-xs outline-none"
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="draft">Draft</option>
          </select>

          <select
            value={stockFilter}
            onChange={(e) => {
              setPage(1)
              setStockFilter(e.target.value)
            }}
            className="h-10 rounded-xl bg-white px-3 text-xs font-bold text-[#120b0d] shadow-xs outline-none"
          >
            <option value="all">All Stock</option>
            <option value="low">Low Stock</option>
            <option value="out">Out of Stock</option>
          </select>

          <button
            type="button"
            onClick={openCreateModal}
            className="h-10 inline-flex items-center gap-1.5 rounded-xl bg-[#120b0d] hover:bg-[#990024] text-white px-4 text-xs font-bold transition cursor-pointer"
          >
            <Plus className="size-4" />
            <span>Add Product</span>
          </button>
        </div>
      </div>

      {/* Product Grid */}
      {loading ? (
        <div className="flex justify-center py-20">
          <Spinner className="size-7 text-[#120b0d]" />
        </div>
      ) : !products.length ? (
        <div className="rounded-3xl bg-white p-12 text-center shadow-[0_6px_24px_-12px_rgba(18,11,13,0.08)]">
          <p className="text-base font-black text-[#120b0d]">No products found</p>
          <p className="mt-1 text-xs text-[#6e686a]">
            Add your first product with pricing, variants, and stock tracking.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-[#120b0d] hover:bg-[#990024] text-white px-5 py-2.5 text-xs font-bold cursor-pointer"
          >
            <Plus className="size-4" />
            <span>Create Product</span>
          </button>
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((listing) => {
              const item = listing.itemId || {}
              const imgUrl = item.media?.find((m) => m.isPrimary)?.url || item.media?.[0]?.url
              const status = listing.status || (listing.isAvailable ? 'active' : 'draft')
              const available = listing.stock?.available ?? 0

              return (
                <div
                  key={listing._id}
                  className="rounded-3xl bg-white p-4 shadow-[0_6px_24px_-12px_rgba(18,11,13,0.08)] flex flex-col justify-between gap-4"
                >
                  <div className="flex gap-3.5">
                    <div className="size-20 rounded-2xl bg-[#f7f6f3] shrink-0 overflow-hidden flex items-center justify-center">
                      <img
                        src={resolveImage(imgUrl)}
                        alt={item.name}
                        className="size-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md ${
                            status === 'active'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {status}
                        </span>
                        <span className="text-[11px] font-semibold text-[#6e686a] truncate">
                          {item.categoryId?.name || 'General'}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-[#120b0d] line-clamp-1">{item.name}</h3>
                      <div className="flex items-baseline gap-2">
                        <span className="text-sm font-black text-[#120b0d]">
                          {formatINRFromPaise(listing.pricePaise || 0)}
                        </span>
                        {listing.mrpPaise > listing.pricePaise ? (
                          <span className="text-[11px] text-[#8c8587] line-through">
                            {formatINRFromPaise(listing.mrpPaise)}
                          </span>
                        ) : null}
                      </div>
                      <p className="text-[11px] text-[#6e686a]">
                        {listing.isMadeToOrder
                          ? `Made to order (${listing.leadTimeDays || 1}d)`
                          : listing.stock?.track === false
                          ? 'Unlimited stock'
                          : `${available} in stock`}
                        {listing.variants?.length ? ` · ${listing.variants.length} variants` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-black/[0.05]">
                    <button
                      type="button"
                      onClick={() => openEditModal(listing)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#f7f6f3] hover:bg-black/10 px-3 py-1.5 text-xs font-bold text-[#120b0d] cursor-pointer"
                    >
                      <Edit2 className="size-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteProduct(listing._id)}
                      className="inline-flex items-center gap-1 rounded-xl bg-rose-50 hover:bg-rose-100 px-3 py-1.5 text-xs font-bold text-rose-700 cursor-pointer"
                    >
                      <Trash2 className="size-3.5" />
                      <span>Archive</span>
                    </button>
                  </div>
                </div>
              )
            })}
          </div>

          {totalPages > 1 ? (
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="rounded-xl bg-white px-4 py-2 text-xs font-bold shadow-xs disabled:opacity-40 cursor-pointer"
              >
                Previous
              </button>
              <span className="text-xs font-bold text-[#6e686a]">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-xl bg-white px-4 py-2 text-xs font-bold shadow-xs disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          ) : null}
        </>
      )}

      {/* Create / Edit Product Modal */}
      {modalOpen ? (
        createPortal(
          <div
            className="fixed inset-0 z-[100] overflow-y-auto bg-black/50 p-3 backdrop-blur-xs sm:p-6"
            role="presentation"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget && !saving) setModalOpen(false)
            }}
          >
            <div className="flex min-h-full items-center justify-center">
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="seller-product-modal-title"
                className="flex max-h-[calc(100dvh-1.5rem)] w-full max-w-3xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl"
              >
                <div className="flex shrink-0 items-center justify-between border-b border-black/[0.06] px-6 pb-4 pt-6 sm:px-8 sm:pt-8">
                  <h3 id="seller-product-modal-title" className="text-lg font-black text-[#120b0d]">
                    {editingId ? 'Edit Product' : 'Add New Product'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    disabled={saving}
                    aria-label="Close product form"
                    className="size-8 rounded-full bg-[#f7f6f3] flex items-center justify-center text-[#120b0d] cursor-pointer disabled:opacity-50"
                  >
                    <X className="size-4" />
                  </button>
                </div>

                <form onSubmit={handleSaveProduct} className="flex min-h-0 flex-1 flex-col">
                  <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5 sm:px-8">
                    <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-bold text-[#120b0d]">Product Name *</label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="mt-1 w-full rounded-xl bg-[#f7f6f3] px-3.5 py-2.5 text-xs font-semibold outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-[#120b0d]">Category *</label>
                  <select
                    required
                    value={form.categoryId}
                    onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                    className="mt-1 w-full rounded-xl bg-[#f7f6f3] px-3.5 py-2.5 text-xs font-semibold outline-none"
                  >
                    <option value="">Select Category</option>
                    {categories.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-[#120b0d]">Description</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="mt-1 w-full rounded-xl bg-[#f7f6f3] px-3.5 py-2.5 text-xs font-medium outline-none"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-4">
                <div>
                  <label className="text-xs font-bold text-[#120b0d]">Selling Price (₹) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    value={form.priceRupees}
                    onChange={(e) => setForm({ ...form, priceRupees: e.target.value })}
                    className="mt-1 w-full rounded-xl bg-[#f7f6f3] px-3.5 py-2.5 text-xs font-semibold outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-[#120b0d]">MRP (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.mrpRupees}
                    onChange={(e) => setForm({ ...form, mrpRupees: e.target.value })}
                    className="mt-1 w-full rounded-xl bg-[#f7f6f3] px-3.5 py-2.5 text-xs font-semibold outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-[#120b0d]">Stock Qty</label>
                  <input
                    type="number"
                    min="0"
                    disabled={!form.stockTrack}
                    value={form.stockAvailable}
                    onChange={(e) => setForm({ ...form, stockAvailable: e.target.value })}
                    className="mt-1 w-full rounded-xl bg-[#f7f6f3] px-3.5 py-2.5 text-xs font-semibold outline-none disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-[#120b0d]">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="mt-1 w-full rounded-xl bg-[#f7f6f3] px-3.5 py-2.5 text-xs font-semibold outline-none"
                  >
                    <option value="active">Active</option>
                    <option value="draft">Draft</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-5 text-xs font-semibold text-[#120b0d]">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.stockTrack}
                    onChange={(e) => setForm({ ...form, stockTrack: e.target.checked })}
                  />
                  <span>Track Inventory</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isMadeToOrder}
                    onChange={(e) => setForm({ ...form, isMadeToOrder: e.target.checked })}
                  />
                  <span>Made to Order</span>
                </label>
                {form.isMadeToOrder ? (
                  <div className="flex items-center gap-2">
                    <span className="text-[#6e686a]">Lead Days:</span>
                    <input
                      type="number"
                      min="0"
                      max="60"
                      value={form.leadTimeDays}
                      onChange={(e) => setForm({ ...form, leadTimeDays: e.target.value })}
                      className="w-16 rounded-lg bg-[#f7f6f3] px-2 py-1 text-xs font-bold outline-none"
                    />
                  </div>
                ) : null}
              </div>

              {/* Images */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-[#120b0d]">Product Images</label>
                  <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[#990024] cursor-pointer hover:underline">
                    <ImagePlus className="size-3.5" />
                    <span>{uploadingImage ? 'Uploading…' : 'Upload to R2'}</span>
                    <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                  </label>
                </div>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={form.image}
                    onChange={(e) => setForm({ ...form, image: e.target.value })}
                    placeholder="Or paste image URL (https://...)"
                    className="flex-1 rounded-xl bg-[#f7f6f3] px-3.5 py-2 text-xs font-medium outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!form.image.trim()) return
                      setForm((prev) => ({
                        ...prev,
                        images: [...new Set([...prev.images, prev.image.trim()])],
                      }))
                    }}
                    className="rounded-xl bg-[#f1efeb] px-3 text-xs font-bold text-[#120b0d] cursor-pointer"
                  >
                    Add URL
                  </button>
                </div>
                {form.images.length > 0 ? (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {form.images.map((url, idx) => (
                      <div key={idx} className="relative size-14 rounded-xl overflow-hidden bg-[#f7f6f3]">
                        <img src={resolveImage(url)} alt="" className="size-full object-cover" />
                        <button
                          type="button"
                          onClick={() =>
                            setForm((prev) => ({
                              ...prev,
                              images: prev.images.filter((_, i) => i !== idx),
                            }))
                          }
                          className="absolute top-0.5 right-0.5 size-4 rounded-full bg-black/70 text-white flex items-center justify-center text-[10px] cursor-pointer"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>

              {/* Variants */}
              <div className="space-y-2 pt-2 border-t border-black/[0.06]">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-[#120b0d]">Variants (Optional)</label>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        variants: [...prev.variants, { name: '', priceRupees: prev.priceRupees || '0', stock: '5' }],
                      }))
                    }
                    className="text-xs font-bold text-[#990024] hover:underline cursor-pointer"
                  >
                    + Add Variant
                  </button>
                </div>
                {form.variants.map((v, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      placeholder="Size / Color (e.g. 500g, Large)"
                      value={v.name}
                      onChange={(e) => {
                        const next = [...form.variants]
                        next[idx] = { ...next[idx], name: e.target.value }
                        setForm({ ...form, variants: next })
                      }}
                      className="col-span-5 rounded-xl bg-[#f7f6f3] px-3 py-2 text-xs font-semibold outline-none"
                    />
                    <input
                      type="number"
                      placeholder="Price ₹"
                      value={v.priceRupees}
                      onChange={(e) => {
                        const next = [...form.variants]
                        next[idx] = { ...next[idx], priceRupees: e.target.value }
                        setForm({ ...form, variants: next })
                      }}
                      className="col-span-3 rounded-xl bg-[#f7f6f3] px-3 py-2 text-xs font-semibold outline-none"
                    />
                    <input
                      type="number"
                      placeholder="Stock"
                      value={v.stock}
                      onChange={(e) => {
                        const next = [...form.variants]
                        next[idx] = { ...next[idx], stock: e.target.value }
                        setForm({ ...form, variants: next })
                      }}
                      className="col-span-3 rounded-xl bg-[#f7f6f3] px-3 py-2 text-xs font-semibold outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setForm({ ...form, variants: form.variants.filter((_, i) => i !== idx) })
                      }
                      className="col-span-1 text-rose-600 text-xs font-bold cursor-pointer"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>

                  </div>
                  <div className="flex shrink-0 justify-end gap-3 border-t border-black/[0.06] bg-white px-6 py-4 sm:px-8">
                    <button
                      type="button"
                      onClick={() => setModalOpen(false)}
                      disabled={saving}
                      className="rounded-xl bg-[#f7f6f3] px-5 py-2.5 text-xs font-bold text-[#120b0d] cursor-pointer disabled:opacity-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      className="rounded-xl bg-[#120b0d] hover:bg-[#990024] text-white px-6 py-2.5 text-xs font-bold transition cursor-pointer disabled:opacity-50"
                    >
                      {saving ? 'Saving…' : editingId ? 'Save Changes' : 'Publish Product'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>,
          document.body,
        )
      ) : null}
    </div>
  )
}
