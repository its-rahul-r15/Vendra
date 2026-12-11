import React, { useEffect, useMemo, useState } from 'react';
import { Layers, Plus, Search, Tag, Trash2, Pencil, Star, CheckCircle2, XCircle, Award } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { api } from '@/services/api';
import { formatRupees, paiseToRupees, rupeesToPaise } from '@/utils/formatters';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

const EMPTY_PRODUCT = {
  name: '',
  categoryId: '',
  description: '',
  image: '',
  price: '',
  mrp: '',
  stock: 10,
  sku: '',
  unit: 'piece',
  gstPercent: 18,
  tags: '',
  colors: '',
  isActive: true,
};

const EMPTY_CATEGORY = {
  name: '',
  parentId: '',
  image: '',
  description: '',
  sortOrder: 0,
  vertical: 'commerce',
  isActive: true,
};

export const Catalog = () => {
  const { showToast } = useApp();
  const [tab, setTab] = useState('products');
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [brands, setBrands] = useState([]);
  const [newBrandName, setNewBrandName] = useState('');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [busy, setBusy] = useState(true);
  const [productModal, setProductModal] = useState(false);
  const [categoryModal, setCategoryModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [editingCategory, setEditingCategory] = useState(null);
  const [productForm, setProductForm] = useState(EMPTY_PRODUCT);
  const [categoryForm, setCategoryForm] = useState(EMPTY_CATEGORY);
  const [saving, setSaving] = useState(false);

  async function loadCatalog() {
    setBusy(true);
    try {
      const [categoryList, productList, brandList] = await Promise.all([
        api.getCommerceCategories(true),
        api.getCommerceProducts(true),
        api.getBrands(true).catch(() => []),
      ]);
      setCategories(categoryList);
      setProducts(productList);
      setBrands(brandList);
    } catch (error) {
      showToast(`Could not load catalog: ${error.message}`, 'error');
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    loadCatalog();
  }, []);

  const filteredProducts = useMemo(
    () =>
      products.filter((listing) => {
        const item = listing.itemId || {};
        const query = search.trim().toLowerCase();
        const isLive = listing.isAvailable && item.status === 'active';
        const avail = Number(listing.stock?.available ?? 0);
        const reorderLvl = Number(listing.stock?.reorderLevel ?? 5);
        const isOut = listing.stock?.track && avail <= 0;
        const isLow = listing.stock?.track && avail > 0 && avail <= reorderLvl;
        const matchSearch =
          !query ||
          item.name?.toLowerCase().includes(query) ||
          item.categoryId?.name?.toLowerCase().includes(query) ||
          item.attributes?.barcode?.toLowerCase().includes(query);
        const matchCategory =
          categoryFilter === 'ALL' ||
          String(item.categoryId?._id || item.categoryId || '') === categoryFilter;
        const matchStatus =
          statusFilter === 'ALL' ||
          (statusFilter === 'LIVE' && isLive) ||
          (statusFilter === 'HIDDEN' && !isLive) ||
          (statusFilter === 'OUT_OF_STOCK' && isOut) ||
          (statusFilter === 'LOW_STOCK' && isLow) ||
          (statusFilter === 'FEATURED' && listing.isFeatured) ||
          (statusFilter === 'PENDING' && listing.approvalStatus === 'pending');
        return matchSearch && matchCategory && matchStatus;
      }),
    [products, search, categoryFilter, statusFilter]
  );

  function openProduct(listing = null) {
    setEditingProduct(listing);
    if (!listing) {
      setProductForm({
        ...EMPTY_PRODUCT,
        categoryId: categories.find((c) => c.isActive !== false)?._id || '',
      });
    } else {
      const item = listing.itemId || {};
      setProductForm({
        name: item.name || '',
        categoryId: item.categoryId?._id || item.categoryId || '',
        description: item.description || '',
        image: item.media?.find((m) => m.isPrimary)?.url || item.media?.[0]?.url || '',
        price: String(paiseToRupees(listing.pricePaise || 0)),
        mrp: String(paiseToRupees(listing.mrpPaise || 0)),
        stock: listing.stock?.available ?? 0,
        sku: item.attributes?.barcode || '',
        unit: item.attributes?.unit || 'piece',
        gstPercent: item.tax?.gstPercent ?? item.gstPercent ?? 18,
        tags: (item.tags || []).join(', '),
        colors: (item.attributes?.colors || []).join(', '),
        isActive: listing.isAvailable !== false && item.status === 'active',
      });
    }
    setProductModal(true);
  }

  async function saveProduct(event) {
    event.preventDefault();
    setSaving(true);
    const payload = {
      name: productForm.name.trim(),
      categoryId: productForm.categoryId,
      description: productForm.description.trim(),
      image: productForm.image.trim(),
      pricePaise: rupeesToPaise(productForm.price),
      mrpPaise: rupeesToPaise(productForm.mrp || productForm.price),
      stock: Number(productForm.stock) || 0,
      sku: productForm.sku.trim(),
      unit: productForm.unit.trim() || 'piece',
      gstPercent: Number(productForm.gstPercent ?? 18),
      tags: productForm.tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      colors: (productForm.colors || '')
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean),
      isActive: productForm.isActive,
    };
    try {
      if (editingProduct) await api.updateCommerceProduct(editingProduct._id, payload);
      else await api.createCommerceProduct(payload);
      showToast(editingProduct ? 'Product updated' : 'Product added');
      setProductModal(false);
      await loadCatalog();
    } catch (error) {
      showToast(`Could not save product: ${error.response?.data?.message || error.message}`, 'error');
    } finally {
      setSaving(false);
    }
  }

  function openCategory(category = null) {
    setEditingCategory(category);
    setCategoryForm(
      category
        ? {
          name: category.name || '',
          parentId: category.parentId?._id || category.parentId || '',
          image: category.image || category.iconUrl || '',
          description: category.description || '',
          sortOrder: category.sortOrder ?? category.order ?? 0,
          vertical: category.vertical || 'commerce',
          isActive: category.isActive !== false,
        }
        : { ...EMPTY_CATEGORY, sortOrder: categories.length + 1 }
    );
    setCategoryModal(true);
  }

  async function saveCategory(event) {
    event.preventDefault();
    setSaving(true);
    const payload = {
      name: categoryForm.name.trim(),
      parentId: categoryForm.parentId || null,
      image: categoryForm.image.trim(),
      iconUrl: categoryForm.image.trim(),
      description: categoryForm.description.trim(),
      sortOrder: Number(categoryForm.sortOrder) || 0,
      order: Number(categoryForm.sortOrder) || 0,
      isActive: categoryForm.isActive,
      vertical: categoryForm.vertical || 'commerce',
    };
    try {
      if (editingCategory) await api.updateCommerceCategory(editingCategory._id, payload);
      else await api.createCommerceCategory(payload);
      showToast(editingCategory ? 'Category updated' : 'Category created');
      setCategoryModal(false);
      await loadCatalog();
    } catch (error) {
      showToast(`Could not save category: ${error.response?.data?.message || error.message}`, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function toggleCategoryVisibility(category) {
    try {
      const nextActive = category.isActive === false;
      await api.updateCommerceCategory(category._id, { isActive: nextActive });
      showToast(`${category.name} is now ${nextActive ? 'visible' : 'hidden'} on the storefront`);
      setCategories((prev) =>
        prev.map((c) => (c._id === category._id ? { ...c, isActive: nextActive } : c))
      );
    } catch (error) {
      showToast(`Could not update category: ${error.message}`, 'error');
    }
  }

  async function deleteProduct(listing) {
    const name = listing.itemId?.name || 'this product';
    if (!window.confirm(`Archive ${name} from the storefront?`)) return;
    try {
      await api.deleteCommerceProduct(listing._id);
      showToast('Product archived');
      await loadCatalog();
    } catch (error) {
      showToast(`Could not archive product: ${error.message}`, 'error');
    }
  }

  async function deleteCategory(category) {
    if (!window.confirm(`Delete the ${category.name} category?`)) return;
    try {
      await api.deleteCommerceCategory(category._id);
      showToast('Category deleted');
      await loadCatalog();
    } catch (error) {
      showToast(`Could not delete category: ${error.message}`, 'error');
    }
  }

  async function handleToggleFeatured(listing) {
    try {
      const next = !listing.isFeatured;
      await api.setProductGovernance(listing._id, { isFeatured: next });
      showToast(next ? 'Marked as featured' : 'Removed from featured');
      setProducts((prev) => prev.map((p) => (p._id === listing._id ? { ...p, isFeatured: next } : p)));
    } catch (error) {
      showToast(`Could not update featured status: ${error.message}`, 'error');
    }
  }

  async function handleApproval(listing, approvalStatus) {
    try {
      await api.setProductGovernance(listing._id, { approvalStatus });
      showToast(`Product ${approvalStatus}`);
      await loadCatalog();
    } catch (error) {
      showToast(`Could not update approval: ${error.message}`, 'error');
    }
  }

  async function handleCreateBrand(e) {
    e.preventDefault();
    if (!newBrandName.trim()) return;
    try {
      await api.createBrand({ name: newBrandName.trim() });
      setNewBrandName('');
      showToast('Brand created');
      await loadCatalog();
    } catch (error) {
      showToast(`Could not create brand: ${error.message}`, 'error');
    }
  }

  async function handleDeleteBrand(brand) {
    if (!window.confirm(`Delete brand ${brand.name}?`)) return;
    try {
      await api.deleteBrand(brand._id);
      showToast('Brand deleted');
      await loadCatalog();
    } catch (error) {
      showToast(`Could not delete brand: ${error.message}`, 'error');
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-3xl border border-[#e2ece8] bg-white p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
              {tab === 'products' ? 'All Products' : tab === 'categories' ? 'Categories & Subcategories' : 'Brands'}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Manage commerce listings, pricing, stock, and storefront category visibility
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              onClick={() => openCategory()}
              className="rounded-xl h-10 text-xs font-bold"
            >
              <Tag className="size-3.5" />
              <span>Add Category</span>
            </Button>
            <Button
              onClick={() => openProduct()}
              disabled={!categories.some((c) => c.isActive !== false)}
              className="rounded-xl h-10 text-xs font-bold"
            >
              <Plus className="size-4" />
              <span>Add Product</span>
            </Button>
          </div>
        </div>

        {/* Search Left + Pill Filter Dropdowns Right */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative w-full lg:max-w-sm">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search..."
              className="h-10 rounded-full bg-[#f7fbfa] border-[#e2ece8] pl-10 text-xs sm:text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Select value={tab} onValueChange={setTab}>
              <SelectTrigger className="h-9 w-auto min-w-[140px] rounded-full border-[#e2ece8] bg-[#f7fbfa] px-3.5 text-xs font-semibold text-slate-700">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="products">Products ({products.length})</SelectItem>
                <SelectItem value="categories">Categories ({categories.length})</SelectItem>
                <SelectItem value="brands">Brands ({brands.length})</SelectItem>
              </SelectContent>
            </Select>

            {tab === 'products' && (
              <>
                <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                  <SelectTrigger className="h-9 w-auto min-w-[145px] rounded-full border-[#e2ece8] bg-[#f7fbfa] px-3.5 text-xs font-semibold text-slate-700">
                    <SelectValue placeholder="Category" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Categories</SelectItem>
                    {categories.map((c) => (
                      <SelectItem key={c._id} value={c._id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="h-9 w-auto min-w-[140px] rounded-full border-[#e2ece8] bg-[#f7fbfa] px-3.5 text-xs font-semibold text-slate-700">
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Status</SelectItem>
                    <SelectItem value="LIVE">Live</SelectItem>
                    <SelectItem value="HIDDEN">Hidden / Archived</SelectItem>
                    <SelectItem value="OUT_OF_STOCK">Out of Stock</SelectItem>
                    <SelectItem value="LOW_STOCK">Low Stock</SelectItem>
                    <SelectItem value="FEATURED">Featured</SelectItem>
                    <SelectItem value="PENDING">Pending Approval</SelectItem>
                  </SelectContent>
                </Select>
              </>
            )}
          </div>
        </div>

        {/* Table / Grid */}
        {tab === 'products' ? (
          <div className="rounded-2xl border border-[#edf4f1] overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="bg-[#f8fcfb] hover:bg-[#f8fcfb]">
                  <TableHead>ID</TableHead>
                  <TableHead>Product</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Price</TableHead>
                  <TableHead>Stock</TableHead>
                  <TableHead>Active status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {busy ? (
                  <TableRow>
                    <TableCell colSpan={7} className="py-12 text-center text-slate-400">
                      Loading catalog…
                    </TableCell>
                  </TableRow>
                ) : filteredProducts.length ? (
                  filteredProducts.map((listing) => {
                    const item = listing.itemId || {};
                    const isLive = listing.isAvailable && item.status === 'active';
                    const shortId = `#${String(listing._id || '').slice(-5)}`;
                    return (
                      <TableRow key={listing._id}>
                        <TableCell className="font-mono text-xs font-semibold text-slate-600">
                          {shortId}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-3">
                            {item.media?.[0]?.url ? (
                              <img
                                src={item.media[0].url}
                                alt=""
                                className="size-10 rounded-xl border border-[#e2ece8] object-cover shrink-0 bg-slate-50"
                              />
                            ) : (
                              <div className="grid size-10 place-items-center rounded-xl bg-[#eefaf6] text-[#044e4a] shrink-0">
                                <Layers className="size-4" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 truncate max-w-[220px]">
                                {item.name}
                              </p>
                              <p className="text-[11px] font-mono text-slate-400 truncate max-w-[180px]">
                                {item.attributes?.barcode || item.slug}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <span className="inline-flex items-center rounded-full bg-[#fef3c7] px-2.5 py-0.5 text-[11px] font-bold text-[#b45309]">
                            {item.categoryId?.name || 'Uncategorized'}
                          </span>
                        </TableCell>
                        <TableCell className="font-extrabold text-[#044e4a] tabular-nums">
                          {formatRupees(paiseToRupees(listing.pricePaise))}
                        </TableCell>
                        <TableCell className="font-semibold text-slate-700 tabular-nums">
                          {listing.stock?.available ?? '—'}
                        </TableCell>
                        <TableCell>
                          <span
                            className={cn(
                              'inline-flex items-center rounded-full px-3 py-0.5 text-[11px] font-bold',
                              isLive
                                ? 'bg-[#d1fae5] text-[#047857]'
                                : item.status === 'archived'
                                  ? 'bg-[#ffe4e8] text-[#be123c]'
                                  : 'bg-[#e0f2fe] text-[#0369a1]'
                            )}
                          >
                            {isLive ? 'Active' : item.status === 'archived' ? 'Archived' : 'Hidden'}
                          </span>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => handleToggleFeatured(listing)}
                              className={cn(
                                'rounded-lg p-1.5 transition cursor-pointer',
                                listing.isFeatured ? 'text-amber-500 bg-amber-50' : 'text-slate-400 hover:bg-amber-50 hover:text-amber-500'
                              )}
                              title={listing.isFeatured ? 'Unfeature' : 'Mark Featured'}
                            >
                              <Star className="size-4" />
                            </button>
                            {listing.approvalStatus === 'pending' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleApproval(listing, 'approved')}
                                  className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50 transition cursor-pointer"
                                  title="Approve product"
                                >
                                  <CheckCircle2 className="size-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleApproval(listing, 'rejected')}
                                  className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                                  title="Reject product"
                                >
                                  <XCircle className="size-4" />
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => openProduct(listing)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-[#eefaf6] hover:text-[#044e4a] transition cursor-pointer"
                              title="Edit product"
                            >
                              <Pencil className="size-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteProduct(listing)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 transition cursor-pointer"
                              title="Archive product"
                            >
                              <Trash2 className="size-4" />
                            </button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                ) : (
                  <TableRow>
                    <TableCell colSpan={7} className="py-12 text-center text-slate-500">
                      No products found. Add your first marketplace product.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        ) : tab === 'brands' ? (
          <div className="space-y-4">
            <form onSubmit={handleCreateBrand} className="flex max-w-md gap-2">
              <Input
                value={newBrandName}
                onChange={(e) => setNewBrandName(e.target.value)}
                placeholder="New brand name (e.g. Nike, Apple, Sony)..."
                className="h-9 text-xs"
                required
              />
              <Button type="submit" size="sm">
                <Plus className="size-3.5" /> Add Brand
              </Button>
            </form>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {brands.map((brand) => (
                <div
                  key={brand._id}
                  className="flex items-center justify-between rounded-2xl border border-[#e2ece8] bg-white p-4"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="grid size-9 place-items-center rounded-xl bg-[#e7f6f1] text-[#044e4a]">
                      <Award className="size-4" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-900">{brand.name}</p>
                      <p className="text-[11px] font-mono text-slate-400">{brand.slug}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteBrand(brand)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              ))}
              {brands.length === 0 && (
                <p className="col-span-full py-10 text-center text-xs text-slate-400">
                  No brands created yet.
                </p>
              )}
            </div>
          </div>
        ) : busy ? (
          <p className="py-10 text-center text-xs text-slate-400">Loading categories…</p>
        ) : categories.length ? (
          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((category) => (
              <div
                key={category._id}
                className={`flex items-center gap-3 rounded-2xl border p-4 transition ${category.isActive === false
                  ? 'border-[#e2ece8] bg-slate-50/70 opacity-70'
                  : 'border-[#e2ece8] bg-white hover:border-[#bfd8d0]'
                  }`}
              >
                {category.image || category.iconUrl ? (
                  <img
                    src={category.image || category.iconUrl}
                    alt=""
                    className="size-12 rounded-xl border border-[#e2ece8] object-cover shrink-0 bg-slate-50"
                  />
                ) : (
                  <div className="grid size-12 place-items-center rounded-xl bg-[#e7f6f1] text-[#044e4a] shrink-0">
                    <Tag className="size-5" />
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <Badge variant="outline" className="px-1.5 py-0 text-[10px] font-mono">
                      #{category.sortOrder ?? 0}
                    </Badge>
                    <p className="truncate text-sm font-bold text-slate-900">{category.name}</p>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500 truncate">
                    {category.parentId
                      ? `Subcategory of ${categories.find((p) => p._id === (category.parentId?._id || category.parentId))?.name || 'Parent'} · `
                      : ''}
                    {category.slug} · {category.vertical || 'commerce'}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <Switch
                    checked={category.isActive !== false}
                    onCheckedChange={() => toggleCategoryVisibility(category)}
                    aria-label={`Toggle ${category.name} visibility`}
                  />
                  <button
                    type="button"
                    onClick={() => openCategory(category)}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-[#eefaf6] hover:text-[#044e4a] transition cursor-pointer"
                    title="Edit category"
                  >
                    <Pencil className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteCategory(category)}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 transition cursor-pointer"
                    title="Delete category"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="py-10 text-center text-sm text-slate-500">
            Create categories such as Electronics, Accessories, and Watches.
          </p>
        )}
      </div>

      {/* Product Dialog */}
      <Dialog open={productModal} onOpenChange={setProductModal}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editingProduct ? 'Edit Product' : 'Add Marketplace Product'}</DialogTitle>
            <DialogDescription>
              Prices are entered in rupees; storefront amounts convert to paise automatically.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={saveProduct} className="space-y-4">
            <div className="grid gap-3.5 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Product Name *</Label>
                <Input
                  required
                  value={productForm.name}
                  onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Category *</Label>
                <select
                  required
                  value={productForm.categoryId}
                  onChange={(e) => setProductForm({ ...productForm, categoryId: e.target.value })}
                  className="flex h-10 w-full rounded-xl border border-[#d5e3de] bg-white px-3 text-sm text-slate-900 outline-none focus:border-[#0d9488]"
                >
                  <option value="">Choose category</option>
                  {categories
                    .filter((c) => c.isActive !== false)
                    .map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Price (₹) *</Label>
                <Input
                  required
                  min="0"
                  step="0.01"
                  type="number"
                  value={productForm.price}
                  onChange={(e) => setProductForm({ ...productForm, price: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>MRP (₹)</Label>
                <Input
                  min="0"
                  step="0.01"
                  type="number"
                  value={productForm.mrp}
                  onChange={(e) => setProductForm({ ...productForm, mrp: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Stock Quantity</Label>
                <Input
                  min="0"
                  type="number"
                  value={productForm.stock}
                  onChange={(e) => setProductForm({ ...productForm, stock: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>SKU / Model Number</Label>
                <Input
                  value={productForm.sku}
                  onChange={(e) => setProductForm({ ...productForm, sku: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Unit</Label>
                <Input
                  value={productForm.unit}
                  onChange={(e) => setProductForm({ ...productForm, unit: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>GST (%)</Label>
                <Input
                  min="0"
                  max="100"
                  type="number"
                  value={productForm.gstPercent}
                  onChange={(e) => setProductForm({ ...productForm, gstPercent: e.target.value })}
                />
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <Label>Image URL</Label>
                <Input
                  value={productForm.image}
                  onChange={(e) => setProductForm({ ...productForm, image: e.target.value })}
                  placeholder="https://…"
                />
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <Label>Description</Label>
                <Textarea
                  rows={3}
                  value={productForm.description}
                  onChange={(e) => setProductForm({ ...productForm, description: e.target.value })}
                />
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <Label>Colors (comma separated)</Label>
                <Input
                  value={productForm.colors}
                  onChange={(e) => setProductForm({ ...productForm, colors: e.target.value })}
                  placeholder="Midnight Black, Royal Blue, Silver"
                />
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <Label>Search Tags (comma separated)</Label>
                <Input
                  value={productForm.tags}
                  onChange={(e) => setProductForm({ ...productForm, tags: e.target.value })}
                  placeholder="wireless, bluetooth, black"
                />
              </div>
              <div className="sm:col-span-2 flex items-center justify-between rounded-xl border border-[#e2ece8] bg-[#f7fbfa] px-3.5 py-2.5">
                <span className="text-xs font-semibold text-slate-800">Visible in storefront</span>
                <Switch
                  checked={productForm.isActive}
                  onCheckedChange={(checked) => setProductForm({ ...productForm, isActive: checked })}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setProductModal(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Save Product'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Category Dialog */}
      <Dialog open={categoryModal} onOpenChange={setCategoryModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingCategory ? 'Edit Category' : 'Add Category'}</DialogTitle>
            <DialogDescription>Configure storefront category details and order.</DialogDescription>
          </DialogHeader>
          <form onSubmit={saveCategory} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Name *</Label>
              <Input
                required
                value={categoryForm.name}
                onChange={(e) => setCategoryForm({ ...categoryForm, name: e.target.value })}
                placeholder="Electronics, Accessories, Watches"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Parent Category (optional, for Subcategories)</Label>
              <select
                value={categoryForm.parentId || ''}
                onChange={(e) => setCategoryForm({ ...categoryForm, parentId: e.target.value })}
                className="flex h-10 w-full rounded-xl border border-[#d5e3de] bg-white px-3 text-sm text-slate-900 outline-none focus:border-[#0d9488]"
              >
                <option value="">None (Top-level category)</option>
                {categories
                  .filter((c) => c._id !== editingCategory?._id && !c.parentId)
                  .map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Image URL</Label>
              <Input
                value={categoryForm.image}
                onChange={(e) => setCategoryForm({ ...categoryForm, image: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Textarea
                rows={2}
                value={categoryForm.description}
                onChange={(e) => setCategoryForm({ ...categoryForm, description: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Display Order</Label>
                <Input
                  type="number"
                  value={categoryForm.sortOrder}
                  onChange={(e) => setCategoryForm({ ...categoryForm, sortOrder: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Vertical</Label>
                <select
                  value={categoryForm.vertical || 'commerce'}
                  onChange={(e) => setCategoryForm({ ...categoryForm, vertical: e.target.value })}
                  className="flex h-10 w-full rounded-xl border border-[#d5e3de] bg-white px-3 text-sm text-slate-900 outline-none focus:border-[#0d9488]"
                >
                  <option value="commerce">Commerce</option>
                  <option value="both">Both (All)</option>
                  <option value="grocery">Grocery</option>
                  <option value="food">Food</option>
                </select>
              </div>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-[#e2ece8] bg-[#f7fbfa] px-3.5 py-2.5">
              <span className="text-xs font-semibold text-slate-800">Visible in storefront</span>
              <Switch
                checked={categoryForm.isActive}
                onCheckedChange={(checked) => setCategoryForm({ ...categoryForm, isActive: checked })}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCategoryModal(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Save Category'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};
