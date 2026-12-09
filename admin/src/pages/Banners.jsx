import React, { useState, useEffect } from 'react';
import {
  Plus,
  Trash2,
  Link as LinkIcon,
  Edit2,
  RefreshCw,
  ArrowUp,
  ArrowDown,
  Palette,
} from 'lucide-react';
import { api } from '@/services/api';
import { useApp } from '@/context/AppContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

const COLOR_PRESETS = [
  { name: 'Forest Emerald', colors: ['#1b4938', '#0a2118'] },
  { name: 'Midnight Navy', colors: ['#0f172a', '#1e3a8a'] },
  { name: 'Royal Blue', colors: ['#1d4ed8', '#1e3a8a'] },
  { name: 'Velvet Crimson', colors: ['#990024', '#4c0519'] },
  { name: 'Deep Indigo', colors: ['#312e81', '#1e1b4b'] },
  { name: 'Sunset Orange', colors: ['#ea580c', '#9a3412'] },
  { name: 'Amber Gold', colors: ['#d97706', '#92400e'] },
  { name: 'Teal', colors: ['#0d9488', '#115e59'] },
];

const IMAGE_PRESETS = [
  { label: 'Headphones', url: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=800&q=80' },
  { label: 'Smartphones', url: 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=800&q=80' },
  { label: 'Sneakers', url: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=800&q=80' },
  { label: 'Watches', url: 'https://images.unsplash.com/photo-1524805444758-089113d48a6d?w=800&q=80' },
  { label: 'Fashion', url: 'https://images.unsplash.com/photo-1490481651871-ab68de25d43d?w=800&q=80' },
  { label: 'Grocery Mart', url: 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=800&q=80' },
];

function matchColorPresetName(colors) {
  if (!Array.isArray(colors) || colors.length === 0) return COLOR_PRESETS[0].name;
  const found = COLOR_PRESETS.find(
    (p) => p.colors[0].toLowerCase() === String(colors[0]).toLowerCase()
  );
  return found ? found.name : COLOR_PRESETS[0].name;
}

const SECTION_TABS = [
  { key: 'WEB_HERO', label: 'Web Hero Carousel' },
  { key: 'WEB_PROMO', label: 'Web Promo Strip' },
  { key: 'ALL', label: 'All Banners' },
  { key: 'OFFERS_FOR_YOU', label: 'Offers For You' },
  { key: 'SPOTLIGHT', label: 'Spotlight Deals' },
  { key: 'FOOD_HERO', label: 'Food Hero Carousel' },
  { key: 'GROCERY_HERO', label: '10-Min Grocery Mart' },
];

export const Banners = () => {
  const { showToast } = useApp();
  const [banners, setBanners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('WEB_HERO');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBanner, setEditingBanner] = useState(null);
  const [formData, setFormData] = useState({
    displayMode: 'CARD_TEMPLATE',
    title: '',
    subtitle: '',
    description: '',
    tag: 'MEGA SALE',
    actionText: 'Shop Now',
    imageUrl: IMAGE_PRESETS[0].url,
    section: 'WEB_HERO',
    targetType: 'search',
    targetId: 'Headphones',
    colorTheme: COLOR_PRESETS[0].name,
    sortOrder: 1,
  });

  const loadBanners = async () => {
    setLoading(true);
    try {
      const items = await api.getBanners(activeTab === 'ALL' ? {} : { section: activeTab });
      setBanners(Array.isArray(items) ? items : []);
    } catch (err) {
      showToast(`Failed to load banners: ${err.message}`, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBanners();
  }, [activeTab]);

  const handleOpenAdd = () => {
    setEditingBanner(null);
    setFormData({
      displayMode: 'CARD_TEMPLATE',
      title: '',
      subtitle: 'From ₹1,999*',
      description: 'Instant 10% Bank Discount · Verified Sellers',
      tag: 'MEGA SALE',
      actionText: 'Shop Now',
      imageUrl: IMAGE_PRESETS[0].url,
      section: activeTab === 'ALL' ? 'WEB_HERO' : activeTab,
      targetType: 'search',
      targetId: '',
      colorTheme: COLOR_PRESETS[0].name,
      sortOrder: banners.length + 1,
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (b) => {
    setEditingBanner(b);
    setFormData({
      displayMode: b.displayMode || 'CARD_TEMPLATE',
      title: b.title || '',
      subtitle: b.subtitle || '',
      description: b.description || '',
      tag: b.tag || 'PROMO',
      actionText: b.actionText || 'Shop Now',
      imageUrl: b.image || b.imageUrl || '',
      section: b.section || b.position || 'WEB_HERO',
      targetType: b.targetType || 'none',
      targetId: b.targetId || b.targetValue || '',
      colorTheme: b.colorTheme || matchColorPresetName(b.colors),
      sortOrder: b.sortOrder ?? b.order ?? 1,
    });
    setIsModalOpen(true);
  };

  const handleToggle = async (id) => {
    try {
      const updated = await api.toggleBanner(id);
      showToast('Banner visibility updated!');
      setBanners((prev) =>
        prev.map((b) =>
          b._id === id ? { ...b, isActive: updated?.isActive ?? !b.isActive } : b
        )
      );
    } catch (err) {
      showToast(`Failed to toggle banner: ${err.message}`, 'error');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to delete this banner?')) return;
    try {
      await api.deleteBanner(id);
      showToast('Banner deleted!');
      setBanners((prev) => prev.filter((b) => b._id !== id));
    } catch (err) {
      showToast(`Failed to delete banner: ${err.message}`, 'error');
    }
  };

  const handleMove = async (index, direction) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= banners.length) return;
    const next = [...banners];
    const [moved] = next.splice(index, 1);
    next.splice(targetIdx, 0, moved);
    const reordered = next.map((b, i) => ({ ...b, sortOrder: i + 1 }));
    setBanners(reordered);
    try {
      await api.reorderBanners(reordered.map((b) => ({ id: b._id })));
      showToast('Banner order updated!');
    } catch (err) {
      showToast(`Failed to reorder: ${err.message}`, 'error');
      loadBanners();
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.imageUrl.trim()) return;
    const preset = COLOR_PRESETS.find((p) => p.name === formData.colorTheme) || COLOR_PRESETS[0];

    try {
      const payload = {
        displayMode: formData.displayMode,
        title: formData.title.trim() || 'Promotional Offer',
        subtitle: formData.subtitle.trim(),
        description: formData.description.trim(),
        tag: formData.tag.trim() || 'PROMO',
        actionText: formData.actionText.trim() || 'Shop Now',
        image: formData.imageUrl.trim(),
        section: formData.section,
        targetType: formData.targetType,
        targetId: formData.targetId.trim(),
        sortOrder: Number(formData.sortOrder) || 1,
        colors: preset.colors,
        isActive: editingBanner ? editingBanner.isActive !== false : true,
      };

      if (editingBanner) {
        await api.updateBanner(editingBanner._id, payload);
        showToast('Banner updated successfully!');
      } else {
        await api.createBanner(payload);
        showToast('Banner published!');
      }

      setIsModalOpen(false);
      loadBanners();
    } catch (err) {
      showToast(`Failed to save banner: ${err.message}`, 'error');
    }
  };

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader className="pb-4 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <CardTitle className="text-xl sm:text-2xl font-extrabold">
                Marketing Banners &amp; Carousels
              </CardTitle>
              <CardDescription>
                Manage website hero slides, promotional strips, and mobile app banners
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="iconSm" onClick={loadBanners} title="Refresh">
                <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} />
              </Button>
              <Button size="sm" onClick={handleOpenAdd}>
                <Plus className="size-4" />
                <span>Create Banner</span>
              </Button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <Tabs value={activeTab} onValueChange={setActiveTab}>
              <TabsList>
                {SECTION_TABS.map((t) => (
                  <TabsTrigger key={t.key} value={t.key}>
                    {t.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </div>
        </CardHeader>

        <CardContent>
          {loading ? (
            <p className="py-16 text-center text-xs text-slate-400">Loading promotional banners…</p>
          ) : banners.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#d5e3de] py-16 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-600">
                No banners published for this section.
              </p>
              <Button size="sm" variant="secondary" onClick={handleOpenAdd}>
                <Plus className="size-3.5" />
                Create First Promotional Banner
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {banners.map((banner, idx) => {
                const img = banner.image || banner.imageUrl || IMAGE_PRESETS[0].url;
                const c0 = banner.colors?.[0] || '#1b4938';
                const c1 = banner.colors?.[1] || '#0a2118';
                const isFullPoster = banner.displayMode === 'FULL_POSTER';

                return (
                  <div
                    key={banner._id}
                    className={`rounded-2xl border border-[#e2ece8] bg-white overflow-hidden flex flex-col justify-between shadow-2xs transition ${
                      banner.isActive === false ? 'opacity-65' : 'hover:border-[#bfd8d0]'
                    }`}
                  >
                    <div>
                      {isFullPoster ? (
                        <div className="relative h-44 bg-slate-100 overflow-hidden">
                          <img
                            src={img}
                            alt={banner.title}
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              e.target.src = IMAGE_PRESETS[0].url;
                            }}
                          />
                          <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                            <span className="rounded-md bg-black/70 px-2 py-0.5 text-[10px] font-bold text-white uppercase">
                              #{banner.sortOrder || idx + 1} · {banner.section}
                            </span>
                            <Badge variant="default">Full Poster</Badge>
                          </div>
                        </div>
                      ) : (
                        <div
                          style={{ background: `linear-gradient(120deg, ${c0}, ${c1})` }}
                          className="relative h-44 p-4 flex items-center justify-between gap-3 overflow-hidden"
                        >
                          <div className="relative z-10 flex-1 min-w-0 text-white space-y-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="rounded bg-black/40 px-1.5 py-0.5 text-[9px] font-bold uppercase">
                                #{banner.sortOrder || idx + 1}
                              </span>
                              {banner.tag && (
                                <span className="rounded bg-amber-400 px-2 py-0.5 text-[9px] font-extrabold text-slate-950 uppercase">
                                  {banner.tag}
                                </span>
                              )}
                            </div>
                            <h4 className="font-extrabold text-sm leading-tight line-clamp-2 pt-1">
                              {banner.title || 'Untitled Banner'}
                            </h4>
                            {banner.subtitle && (
                              <p className="text-xs font-black text-amber-300 line-clamp-1">
                                {banner.subtitle}
                              </p>
                            )}
                            {banner.description && (
                              <p className="text-[10px] text-white/80 line-clamp-2">
                                {banner.description}
                              </p>
                            )}
                          </div>
                          <div className="relative z-10 w-24 h-28 shrink-0 rounded-xl overflow-hidden bg-white/10 border border-white/15 shadow-md">
                            <img
                              src={img}
                              alt={banner.title}
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                e.target.src = IMAGE_PRESETS[0].url;
                              }}
                            />
                          </div>
                        </div>
                      )}

                      <div className="px-4 py-2.5 flex items-center justify-between text-[11px] text-slate-500 border-t border-[#edf4f1]">
                        <span className="flex items-center gap-1">
                          <LinkIcon className="size-3 text-[#044e4a]" />
                          Target: <strong className="text-slate-800">{banner.targetType || 'none'}</strong>
                        </span>
                        <span className="font-mono truncate max-w-[130px] text-slate-500">
                          {banner.targetId || '-'}
                        </span>
                      </div>
                    </div>

                    <div className="px-3.5 py-2.5 border-t border-[#e2ece8] bg-[#fafdfc] flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Switch
                          checked={banner.isActive !== false}
                          onCheckedChange={() => handleToggle(banner._id)}
                          aria-label={`Toggle ${banner.title}`}
                        />
                        <span className="text-xs font-semibold text-slate-700">
                          {banner.isActive !== false ? 'Live' : 'Hidden'}
                        </span>
                      </div>

                      <div className="flex items-center gap-1">
                        {activeTab !== 'ALL' && (
                          <>
                            <Button
                              size="iconSm"
                              variant="ghost"
                              disabled={idx === 0}
                              onClick={() => handleMove(idx, -1)}
                              title="Move Up"
                            >
                              <ArrowUp className="size-3.5" />
                            </Button>
                            <Button
                              size="iconSm"
                              variant="ghost"
                              disabled={idx === banners.length - 1}
                              onClick={() => handleMove(idx, 1)}
                              title="Move Down"
                            >
                              <ArrowDown className="size-3.5" />
                            </Button>
                          </>
                        )}
                        <Button
                          size="iconSm"
                          variant="ghost"
                          onClick={() => handleOpenEdit(banner)}
                          title="Edit Banner"
                        >
                          <Edit2 className="size-3.5" />
                        </Button>
                        <Button
                          size="iconSm"
                          variant="ghost"
                          onClick={() => handleDelete(banner._id)}
                          className="text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                          title="Delete Banner"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Create / Edit Banner Dialog */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{editingBanner ? 'Edit Banner' : 'Create Promotional Banner'}</DialogTitle>
            <DialogDescription>
              Configure section placement, gradient template, image, and click destination.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Target Section</Label>
                <select
                  value={formData.section}
                  onChange={(e) => setFormData({ ...formData, section: e.target.value })}
                  className="flex h-10 w-full rounded-xl border border-[#d5e3de] bg-white px-3 text-sm text-slate-900 outline-none focus:border-[#0d9488]"
                >
                  <option value="WEB_HERO">Web Hero Carousel</option>
                  <option value="WEB_PROMO">Web Promo Strip</option>
                  <option value="OFFERS_FOR_YOU">Offers For You</option>
                  <option value="SPOTLIGHT">Spotlight Deals</option>
                  <option value="FOOD_HERO">Food Hero Carousel</option>
                  <option value="GROCERY_HERO">10-Min Grocery Mart</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Display Mode</Label>
                <select
                  value={formData.displayMode}
                  onChange={(e) => setFormData({ ...formData, displayMode: e.target.value })}
                  className="flex h-10 w-full rounded-xl border border-[#d5e3de] bg-white px-3 text-sm text-slate-900 outline-none focus:border-[#0d9488]"
                >
                  <option value="CARD_TEMPLATE">Promo Card (Gradient + Text + Image)</option>
                  <option value="FULL_POSTER">Full Banner Image Poster</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Headline Title *</Label>
                <Input
                  required
                  placeholder="e.g. Galaxy S25 | Galaxy AI"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Price / Offer Highlight</Label>
                <Input
                  placeholder="e.g. From ₹13,999*"
                  value={formData.subtitle}
                  onChange={(e) => setFormData({ ...formData, subtitle: e.target.value })}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Offer Subtext / Bank Discount</Label>
              <Input
                placeholder="e.g. 10% Instant Discount on HDFC Cards"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>Tag / Badge</Label>
                <Input
                  placeholder="MEGA SALE"
                  value={formData.tag}
                  onChange={(e) => setFormData({ ...formData, tag: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Button Text</Label>
                <Input
                  placeholder="Shop Now"
                  value={formData.actionText}
                  onChange={(e) => setFormData({ ...formData, actionText: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Slide Order</Label>
                <Input
                  type="number"
                  min="1"
                  value={formData.sortOrder}
                  onChange={(e) => setFormData({ ...formData, sortOrder: e.target.value })}
                />
              </div>
            </div>

            {formData.displayMode === 'CARD_TEMPLATE' && (
              <div className="space-y-1.5">
                <Label className="flex items-center gap-1.5">
                  <Palette className="size-3.5 text-[#044e4a]" />
                  <span>Card Background Gradient</span>
                </Label>
                <div className="flex flex-wrap gap-1.5">
                  {COLOR_PRESETS.map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() => setFormData({ ...formData, colorTheme: preset.name })}
                      className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] transition cursor-pointer ${
                        formData.colorTheme === preset.name
                          ? 'border-[#044e4a] bg-[#e7f6f1] text-[#044e4a] font-bold'
                          : 'border-[#e2ece8] bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className="size-3 rounded-full"
                        style={{
                          background: `linear-gradient(135deg, ${preset.colors[0]}, ${preset.colors[1]})`,
                        }}
                      />
                      <span>{preset.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>On-Click Action</Label>
                <select
                  value={formData.targetType}
                  onChange={(e) => setFormData({ ...formData, targetType: e.target.value })}
                  className="flex h-10 w-full rounded-xl border border-[#d5e3de] bg-white px-3 text-sm text-slate-900 outline-none focus:border-[#0d9488]"
                >
                  <option value="search">Search Query</option>
                  <option value="category">Category ID / Slug</option>
                  <option value="product">Product Listing ID</option>
                  <option value="restaurant">Store / Vendor ID</option>
                  <option value="coupon">Coupon / Deals</option>
                  <option value="url">Custom Path / URL</option>
                  <option value="none">None (Static Banner)</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Target ID / Query / URL</Label>
                <Input
                  placeholder="e.g. Headphones, /categories"
                  value={formData.targetId}
                  onChange={(e) => setFormData({ ...formData, targetId: e.target.value })}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Banner Image URL *</Label>
              <Input
                required
                placeholder="https://images.unsplash.com/..."
                value={formData.imageUrl}
                onChange={(e) => setFormData({ ...formData, imageUrl: e.target.value })}
              />
              <div className="flex items-center gap-1.5 flex-wrap pt-1">
                <span className="text-[10px] font-semibold text-slate-500">Presets:</span>
                {IMAGE_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => setFormData({ ...formData, imageUrl: p.url })}
                    className={`rounded-lg border px-2 py-0.5 text-[10px] font-semibold transition cursor-pointer ${
                      formData.imageUrl === p.url
                        ? 'border-[#044e4a] bg-[#044e4a] text-white'
                        : 'border-[#e2ece8] bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">{editingBanner ? 'Update Banner' : 'Publish Banner'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};
