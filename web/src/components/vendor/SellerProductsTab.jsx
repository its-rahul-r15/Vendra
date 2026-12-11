import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { History, ImagePlus, Pencil, Plus, Search, Trash2, X } from 'lucide-react'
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
  sku: '',
  weightGrams: '',
  colorsText: '',
  specsText: '',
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
  const [selectedIds, setSelectedIds] = useState([])

  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [uploadingImage, setUploadingImage] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [historyTitle, setHistoryTitle] = useState('Inventory Movements')
  const [historyLoading, setHistoryLoading] = useState(false)
  const [movements, setMovements] = useState([])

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
    setForm({ ...EMPTY_FORM, categoryId: categories[0]?._id || '' })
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
      sku: item.sku || '',
      weightGrams: item.weightGrams ? String(item.weightGrams) : '',
      colorsText: Array.isArray(listing.colors) ? listing.colors.join(', ') : '',
      specsText: Array.isArray(item.specifications)
        ? item.specifications.map((s) => `${s.key}: ${s.value}`).join('\n')
        : '',
      variants: (listing.variants || []).map((v) => ({
        name: v.name || '',
        priceRupees: String((v.pricePaise || 0) / 100),
        stock: String(v.stock ?? 0),
      })),
    })
    setModalOpen(true)
  }

  async function openHistoryModal(listing = null) {
    setHistoryTitle(listing?.itemId?.name ? `Stock Log: ${listing.itemId.name}` : 'All Inventory Movements')
    setHistoryOpen(true)
    setHistoryLoading(true)
    try {
      const res = await vendorsApi.myInventoryMovements(
        { listingId: listing?._id || undefined, limit: 30 },
        vendor._id,
      )
      setMovements(res?.movements || [])
    } catch (err) {
      toast(err.message || 'Could not load inventory logs', 'error')
      setMovements([])
    } finally {
      setHistoryLoading(false)
    }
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

    const specifications = String(form.specsText || '')
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const idx = line.indexOf(':')
        if (idx === -1) return null
        const key = line.slice(0, idx).trim()
        const value = line.slice(idx + 1).trim()
        return key && value ? { key, value } : null
      })
      .filter(Boolean)

    const colors = String(form.colorsText || '')
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean)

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
      sku: form.sku.trim(),
      ...(form.weightGrams !== '' && Number(form.weightGrams) >= 0
        ? { weightGrams: Number(form.weightGrams) }
        : {}),
      colors,
      specifications,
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

  const allSelected = products.length > 0 && products.every((p) => selectedIds.includes(p._id))

  return (
    <div className="space-y-4">
      <div className="rounded-3xl border border-[#e2ece8] bg-white p-5 sm:p-6 shadow-xs space-y-5">
        {/* Header Row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
              All Products
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {products.length} {products.length === 1 ? 'listing' : 'listings'} shown
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openHistoryModal(null)}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#d5e3de] bg-[#fafdfc] hover:bg-[#eefaf6] px-4 text-xs font-bold text-[#044e4a] transition cursor-pointer"
            >
              <History className="size-4" />
              <span>Stock Logs</span>
            </button>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#044e4a] hover:bg-[#06635e] px-4 text-xs font-bold text-white shadow-xs transition cursor-pointer"
            >
              <Plus className="size-4" />
              <span>Add Product</span>
            </button>
          </div>
        </div>

        {/* Search Left + Pill Dropdowns Right */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              setPage(1)
              loadProducts(q)
            }}
            className="relative w-full lg:max-w-sm"
          >
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search..."
              className="h-10 w-full rounded-full border border-[#e2ece8] bg-[#f7fbfa] pl-10 pr-4 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 outline-none focus:border-[#0d9488] focus:bg-white"
            />
          </form>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={statusFilter}
              onChange={(e) => {
                setPage(1)
                setStatusFilter(e.target.value)
              }}
              className="h-9 rounded-full border border-[#e2ece8] bg-[#f7fbfa] px-4 text-xs font-semibold text-slate-700 outline-none cursor-pointer"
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
              className="h-9 rounded-full border border-[#e2ece8] bg-[#f7fbfa] px-4 text-xs font-semibold text-slate-700 outline-none cursor-pointer"
            >
              <option value="all">All Stock</option>
              <option value="low">Low Stock</option>
              <option value="out">Out of Stock</option>
            </select>
          </div>
        </div>

        {/* Clean Table */}
        <div className="rounded-2xl border border-[#edf4f1] overflow-hidden">
          {loading ? (
            <div className="flex justify-center py-16">
              <Spinner className="size-7 text-[#044e4a]" />
            </div>
          ) : !products.length ? (
            <div className="py-14 text-center space-y-2">
              <p className="text-sm font-bold text-slate-800">No products found</p>
              <p className="text-xs text-slate-500">
                Add your first product with pricing, variants, and stock tracking.
              </p>
              <button
                type="button"
                onClick={openCreateModal}
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#044e4a] hover:bg-[#06635e] text-white px-5 py-2.5 text-xs font-bold cursor-pointer"
              >
                <Plus className="size-4" />
                <span>Create Product</span>
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-[#f8fcfb] border-b border-[#e2ece8] text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="h-11 px-4 w-10">
                      <input
                        type="checkbox"
                        checked={allSelected}
                        onChange={() =>
                          setSelectedIds(allSelected ? [] : products.map((p) => p._id))
                        }
                        className="size-4 rounded accent-[#044e4a] cursor-pointer"
                        aria-label="Select all products"
                      />
                    </th>
                    <th className="h-11 px-4">ID</th>
                    <th className="h-11 px-4">Product</th>
                    <th className="h-11 px-4">Category</th>
                    <th className="h-11 px-4">Price</th>
                    <th className="h-11 px-4">Stock</th>
                    <th className="h-11 px-4">Status</th>
                    <th className="h-11 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#edf4f1]">
                  {products.map((listing) => {
                    const item = listing.itemId || {}
                    const imgUrl = item.media?.find((m) => m.isPrimary)?.url || item.media?.[0]?.url
                    const status = listing.status || (listing.isAvailable ? 'active' : 'draft')
                    const available = listing.stock?.available ?? 0

                    return (
                      <tr key={listing._id} className="hover:bg-[#f6fbf9]/80 transition">
                        <td className="px-4 py-3.5">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(listing._id)}
                            onChange={() =>
                              setSelectedIds((prev) =>
                                prev.includes(listing._id)
                                  ? prev.filter((id) => id !== listing._id)
                                  : [...prev, listing._id],
                              )
                            }
                            className="size-4 rounded accent-[#044e4a] cursor-pointer"
                          />
                        </td>
                        <td className="px-4 py-3.5 font-mono text-xs font-semibold text-slate-600">
                          #{String(listing._id || '').slice(-5)}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-3 min-w-[180px]">
                            <img
                              src={resolveImage(imgUrl)}
                              alt={item.name}
                              className="size-10 rounded-xl border border-[#e2ece8] object-cover shrink-0 bg-slate-50"
                            />
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 truncate max-w-[200px]">
                                {item.name}
                              </p>
                              {listing.variants?.length ? (
                                <p className="text-[11px] text-slate-400">
                                  {listing.variants.length} variants
                                </p>
                              ) : null}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="inline-flex items-center rounded-full bg-[#fef3c7] px-2.5 py-0.5 text-[11px] font-bold text-[#b45309]">
                            {item.categoryId?.name || 'General'}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span className="font-extrabold text-[#044e4a]">
                            {formatINRFromPaise(listing.pricePaise || 0)}
                          </span>
                          {listing.mrpPaise > listing.pricePaise ? (
                            <span className="ml-1.5 text-[11px] text-slate-400 line-through">
                              {formatINRFromPaise(listing.mrpPaise)}
                            </span>
                          ) : null}
                        </td>
                        <td className="px-4 py-3.5 text-xs font-semibold text-slate-700 whitespace-nowrap">
                          {listing.isMadeToOrder
                            ? `Made to order (${listing.leadTimeDays || 1}d)`
                            : listing.stock?.track === false
                            ? 'Unlimited'
                            : `${available} pcs`}
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex items-center rounded-full px-3 py-0.5 text-[11px] font-bold capitalize ${
                              status === 'active'
                                ? 'bg-[#d1fae5] text-[#047857]'
                                : 'bg-[#e0f2fe] text-[#0369a1]'
                            }`}
                          >
                            {status}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => openHistoryModal(listing)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-[#eefaf6] hover:text-[#044e4a] transition cursor-pointer"
                              title="Inventory history"
                            >
                              <History className="size-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(listing)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-[#eefaf6] hover:text-[#044e4a] transition cursor-pointer"
                              title="Edit product"
                            >
                              <Pencil className="size-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteProduct(listing._id)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition cursor-pointer"
                              title="Archive product"
                            >
                              <Trash2 className="size-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {totalPages > 1 ? (
        <div className="flex items-center justify-between rounded-2xl border border-[#e2ece8] bg-white px-4 py-3 text-xs">
          <span className="font-semibold text-slate-600">
            Page {page} of {totalPages}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="rounded-xl border border-[#d5e3de] bg-white px-3.5 py-1.5 font-bold text-slate-700 hover:bg-[#eefaf6] disabled:opacity-40 cursor-pointer"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-xl border border-[#d5e3de] bg-white px-3.5 py-1.5 font-bold text-slate-700 hover:bg-[#eefaf6] disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      ) : null}

      {/* Create / Edit Product Modal */}
      {modalOpen
        ? createPortal(
            <div
              className="fixed inset-0 z-[100] overflow-y-auto bg-slate-950/45 p-3 backdrop-blur-[2px] sm:p-6"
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
                  className="flex max-h-[calc(100dvh-1.5rem)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#e2ece8] bg-white shadow-2xl"
                >
                  <div className="flex shrink-0 items-center justify-between border-b border-[#e2ece8] px-6 py-4">
                    <h3 id="seller-product-modal-title" className="text-lg font-bold text-slate-900">
                      {editingId ? 'Edit Product' : 'Add New Product'}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setModalOpen(false)}
                      disabled={saving}
                      aria-label="Close product form"
                      className="size-8 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 flex items-center justify-center cursor-pointer disabled:opacity-50"
                    >
                      <X className="size-4" />
                    </button>
                  </div>

                  <form onSubmit={handleSaveProduct} className="flex min-h-0 flex-1 flex-col">
                    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                          <label className="text-xs font-bold text-slate-700">Product Name *</label>
                          <input
                            type="text"
                            required
                            value={form.name}
                            onChange={(e) => setForm({ ...form, name: e.target.value })}
                            className="mt-1 h-10 w-full rounded-xl border border-[#d5e3de] bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-[#0d9488]"
                          />
                        </div>
                        <div>
                          <label className="text-xs font-bold text-slate-700">Category *</label>
                          <select
                            required
                            value={form.categoryId}
                            onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                            className="mt-1 h-10 w-full rounded-xl border border-[#d5e3de] bg-white px-3 text-sm text-slate-900 outline-none focus:border-[#0d9488]"
                          >
                            <option value="">Select Category</option>
                            {categories.map((c) => {
                              const parentName = c.parentId
                                ? categories.find((p) => String(p._id) === String(c.parentId))?.name
                                : ''
                              return (
                                <option key={c._id} value={c._id}>
                                  {parentName ? `${parentName} → ${c.name}` : c.name}
                                </option>
                              )
                            })}
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="text-xs font-bold text-slate-700">Description</label>
                        <textarea
                          rows={2}
                          value={form.description}
                          onChange={(e) => setForm({ ...form, description: e.target.value })}
                          className="mt-1 w-full rounded-xl border border-[#d5e3de] bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-[#0d9488]"
                        />
                      </div>

                      <div className="grid gap-4 sm:grid-cols-4">
                        <div>
                          <label className="text-xs font-bold text-slate-700">Selling Price (₹) *</label>
                          <input
                            type="number"
                            step="0.01"
                            min="1"
                            required
                            value={form.priceRupees}
                            onChange={(e) => setForm({ ...form, priceRupees: e.target.value })}
                            className="mt-1 h-10 w-full rounded-xl border border-[#d5e3de] bg-white px-3 text-sm text-slate-900 outline-none focus:border-[#0d9488]"
                          />
                        </div>
                        <div>
                          <label className="text-xs font-bold text-slate-700">MRP (₹)</label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={form.mrpRupees}
                            onChange={(e) => setForm({ ...form, mrpRupees: e.target.value })}
                            className="mt-1 h-10 w-full rounded-xl border border-[#d5e3de] bg-white px-3 text-sm text-slate-900 outline-none focus:border-[#0d9488]"
                          />
                        </div>
                        <div>
                          <label className="text-xs font-bold text-slate-700">Stock Qty</label>
                          <input
                            type="number"
                            min="0"
                            disabled={!form.stockTrack}
                            value={form.stockAvailable}
                            onChange={(e) => setForm({ ...form, stockAvailable: e.target.value })}
                            className="mt-1 h-10 w-full rounded-xl border border-[#d5e3de] bg-white px-3 text-sm text-slate-900 outline-none focus:border-[#0d9488] disabled:bg-slate-50 disabled:opacity-50"
                          />
                        </div>
                        <div>
                          <label className="text-xs font-bold text-slate-700">Status</label>
                          <select
                            value={form.status}
                            onChange={(e) => setForm({ ...form, status: e.target.value })}
                            className="mt-1 h-10 w-full rounded-xl border border-[#d5e3de] bg-white px-3 text-sm text-slate-900 outline-none focus:border-[#0d9488]"
                          >
                            <option value="active">Active</option>
                            <option value="draft">Draft</option>
                          </select>
                        </div>
                      </div>

                      <div className="grid gap-4 sm:grid-cols-4">
                        <div>
                          <label className="text-xs font-bold text-slate-700">SKU</label>
                          <input
                            type="text"
                            placeholder="Optional SKU"
                            value={form.sku}
                            onChange={(e) => setForm({ ...form, sku: e.target.value })}
                            className="mt-1 h-10 w-full rounded-xl border border-[#d5e3de] bg-white px-3 text-sm text-slate-900 outline-none focus:border-[#0d9488]"
                          />
                        </div>
                        <div>
                          <label className="text-xs font-bold text-slate-700">Unit</label>
                          <input
                            type="text"
                            placeholder="piece / kg / pack"
                            value={form.unit}
                            onChange={(e) => setForm({ ...form, unit: e.target.value })}
                            className="mt-1 h-10 w-full rounded-xl border border-[#d5e3de] bg-white px-3 text-sm text-slate-900 outline-none focus:border-[#0d9488]"
                          />
                        </div>
                        <div>
                          <label className="text-xs font-bold text-slate-700">GST %</label>
                          <input
                            type="number"
                            min="0"
                            max="28"
                            step="0.5"
                            value={form.gstPercent}
                            onChange={(e) => setForm({ ...form, gstPercent: e.target.value })}
                            className="mt-1 h-10 w-full rounded-xl border border-[#d5e3de] bg-white px-3 text-sm text-slate-900 outline-none focus:border-[#0d9488]"
                          />
                        </div>
                        <div>
                          <label className="text-xs font-bold text-slate-700">Reorder Alert</label>
                          <input
                            type="number"
                            min="0"
                            value={form.reorderLevel}
                            onChange={(e) => setForm({ ...form, reorderLevel: e.target.value })}
                            className="mt-1 h-10 w-full rounded-xl border border-[#d5e3de] bg-white px-3 text-sm text-slate-900 outline-none focus:border-[#0d9488]"
                          />
                        </div>
                      </div>

                      <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                          <label className="text-xs font-bold text-slate-700">
                            Weight (grams)
                          </label>
                          <input
                            type="number"
                            min="0"
                            placeholder="Optional weight in g"
                            value={form.weightGrams}
                            onChange={(e) => setForm({ ...form, weightGrams: e.target.value })}
                            className="mt-1 h-10 w-full rounded-xl border border-[#d5e3de] bg-white px-3 text-sm text-slate-900 outline-none focus:border-[#0d9488]"
                          />
                        </div>
                        <div>
                          <label className="text-xs font-bold text-slate-700">
                            Colors (comma separated)
                          </label>
                          <input
                            type="text"
                            placeholder="Black, Navy, Ivory"
                            value={form.colorsText}
                            onChange={(e) => setForm({ ...form, colorsText: e.target.value })}
                            className="mt-1 h-10 w-full rounded-xl border border-[#d5e3de] bg-white px-3 text-sm text-slate-900 outline-none focus:border-[#0d9488]"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="text-xs font-bold text-slate-700">
                          Specifications (one per line: Key: Value)
                        </label>
                        <textarea
                          rows={2}
                          placeholder={'Material: Cotton\nOrigin: Jaipur'}
                          value={form.specsText}
                          onChange={(e) => setForm({ ...form, specsText: e.target.value })}
                          className="mt-1 w-full rounded-xl border border-[#d5e3de] bg-white px-3.5 py-2 text-xs text-slate-900 outline-none focus:border-[#0d9488]"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-5 text-xs font-semibold text-slate-800">
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={form.stockTrack}
                            onChange={(e) => setForm({ ...form, stockTrack: e.target.checked })}
                            className="accent-[#044e4a]"
                          />
                          <span>Track Inventory</span>
                        </label>
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={form.isMadeToOrder}
                            onChange={(e) => setForm({ ...form, isMadeToOrder: e.target.checked })}
                            className="accent-[#044e4a]"
                          />
                          <span>Made to Order</span>
                        </label>
                        {form.isMadeToOrder ? (
                          <div className="flex items-center gap-2">
                            <span className="text-slate-500">Lead Days:</span>
                            <input
                              type="number"
                              min="0"
                              max="60"
                              value={form.leadTimeDays}
                              onChange={(e) => setForm({ ...form, leadTimeDays: e.target.value })}
                              className="w-16 rounded-lg border border-[#d5e3de] bg-white px-2 py-1 text-xs font-bold outline-none"
                            />
                          </div>
                        ) : null}
                      </div>

                      {/* Images */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-bold text-slate-700">Product Images</label>
                          <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[#044e4a] cursor-pointer hover:underline">
                            <ImagePlus className="size-3.5" />
                            <span>{uploadingImage ? 'Uploading…' : 'Upload to R2'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={handleImageUpload}
                              className="hidden"
                            />
                          </label>
                        </div>
                        <div className="flex gap-2">
                          <input
                            type="url"
                            value={form.image}
                            onChange={(e) => setForm({ ...form, image: e.target.value })}
                            placeholder="Or paste image URL (https://...)"
                            className="flex-1 h-10 rounded-xl border border-[#d5e3de] bg-white px-3.5 text-xs text-slate-900 outline-none focus:border-[#0d9488]"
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
                            className="rounded-xl bg-[#e7f6f1] px-3.5 text-xs font-bold text-[#044e4a] hover:bg-[#d5efe7] cursor-pointer"
                          >
                            Add URL
                          </button>
                        </div>
                        {form.images.length > 0 ? (
                          <div className="flex flex-wrap gap-2 pt-1">
                            {form.images.map((url, idx) => (
                              <div
                                key={idx}
                                className="relative size-14 rounded-xl overflow-hidden border border-[#e2ece8] bg-slate-50"
                              >
                                <img
                                  src={resolveImage(url)}
                                  alt=""
                                  className="size-full object-cover"
                                />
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
                      <div className="space-y-2 pt-2 border-t border-[#e2ece8]">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-bold text-slate-700">Variants (Optional)</label>
                          <button
                            type="button"
                            onClick={() =>
                              setForm((prev) => ({
                                ...prev,
                                variants: [
                                  ...prev.variants,
                                  { name: '', priceRupees: prev.priceRupees || '0', stock: '5' },
                                ],
                              }))
                            }
                            className="text-xs font-bold text-[#044e4a] hover:underline cursor-pointer"
                          >
                            + Add Variant
                          </button>
                        </div>
                        {form.variants.map((v, idx) => (
                          <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                            <input
                              type="text"
                              placeholder="Size / Color"
                              value={v.name}
                              onChange={(e) => {
                                const next = [...form.variants]
                                next[idx] = { ...next[idx], name: e.target.value }
                                setForm({ ...form, variants: next })
                              }}
                              className="col-span-5 h-9 rounded-xl border border-[#d5e3de] bg-white px-3 text-xs font-semibold outline-none"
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
                              className="col-span-3 h-9 rounded-xl border border-[#d5e3de] bg-white px-3 text-xs font-semibold outline-none"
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
                              className="col-span-3 h-9 rounded-xl border border-[#d5e3de] bg-white px-3 text-xs font-semibold outline-none"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setForm({
                                  ...form,
                                  variants: form.variants.filter((_, i) => i !== idx),
                                })
                              }
                              className="col-span-1 text-rose-600 text-xs font-bold cursor-pointer"
                            >
                              ×
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="flex shrink-0 justify-end gap-2.5 border-t border-[#e2ece8] bg-white px-6 py-4">
                      <button
                        type="button"
                        onClick={() => setModalOpen(false)}
                        disabled={saving}
                        className="rounded-xl border border-[#d5e3de] bg-white px-5 py-2 text-xs font-bold text-slate-700 hover:bg-[#f4fbf8] cursor-pointer disabled:opacity-50"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={saving}
                        className="rounded-xl bg-[#044e4a] hover:bg-[#06635e] text-white px-6 py-2 text-xs font-bold transition cursor-pointer disabled:opacity-50"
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
        : null}

      {/* Inventory History Modal */}
      {historyOpen
        ? createPortal(
            <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]">
              <div className="w-full max-w-2xl rounded-2xl border border-[#e2ece8] bg-white p-6 shadow-2xl max-h-[85vh] flex flex-col">
                <div className="flex items-center justify-between pb-3 border-b border-[#e2ece8]">
                  <h3 className="text-base font-bold text-slate-900">{historyTitle}</h3>
                  <button
                    type="button"
                    onClick={() => setHistoryOpen(false)}
                    className="size-8 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 flex items-center justify-center cursor-pointer"
                  >
                    <X className="size-4" />
                  </button>
                </div>
                <div className="mt-4 overflow-y-auto flex-1">
                  {historyLoading ? (
                    <div className="flex justify-center py-12">
                      <Spinner className="size-6 text-[#044e4a]" />
                    </div>
                  ) : !movements.length ? (
                    <p className="py-10 text-center text-xs text-slate-500">
                      No stock movement logs recorded yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#edf4f1] text-xs">
                      {movements.map((m) => (
                        <div key={m._id} className="flex items-center justify-between gap-3 py-2.5">
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 truncate">
                              {m.listingId?.itemId?.name || 'Product'}{' '}
                              <span className="ml-1 rounded-full bg-[#eefaf6] px-2 py-0.5 text-[10px] font-bold text-[#044e4a]">
                                {m.type}
                              </span>
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {m.reason || 'Stock adjustment'}{' '}
                              {m.orderId?.orderNumber ? `• #${m.orderId.orderNumber}` : ''}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p
                              className={`font-extrabold tabular-nums ${
                                m.delta >= 0 ? 'text-emerald-600' : 'text-rose-600'
                              }`}
                            >
                              {m.delta >= 0 ? `+${m.delta}` : m.delta} (Avail: {m.afterAvailable})
                            </p>
                            <p className="text-[10px] text-slate-400">
                              {m.createdAt
                                ? new Date(m.createdAt).toLocaleString('en-IN')
                                : '—'}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  )
}
