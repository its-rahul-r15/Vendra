import React, { useState, useEffect } from 'react';
import {
  Plus,
  Trash2,
  Power,
  Link as LinkIcon,
  X,
  Edit2,
  RefreshCw,
  ArrowUp,
  ArrowDown,
  Palette,
} from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';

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

    const preset =
      COLOR_PRESETS.find((p) => p.name === formData.colorTheme) || COLOR_PRESETS[0];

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
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-white tracking-tight">
            Marketing Banners & Hero Carousels
          </h2>
          <p className="text-xs text-slate-400">
            Control the website Flipkart-style hero banner carousel, promo strips, and mobile app sliders
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            onClick={loadBanners}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition cursor-pointer"
            title="Refresh"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          </button>
          <button
            onClick={handleOpenAdd}
            className="px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold shadow-lg shadow-orange-500/20 flex items-center gap-1.5 transition cursor-pointer"
          >
            <Plus size={16} />
            <span>Create Banner</span>
          </button>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-slate-800/80">
        {[
          { key: 'WEB_HERO', label: 'Web Hero Carousel' },
          { key: 'WEB_PROMO', label: 'Web Promo Strip' },
          { key: 'ALL', label: 'All Banners' },
          { key: 'OFFERS_FOR_YOU', label: 'Offers For You' },
          { key: 'SPOTLIGHT', label: 'Spotlight Deals' },
          { key: 'FOOD_HERO', label: 'Food Hero Carousel' },
          { key: 'GROCERY_HERO', label: '10-Min Grocery Mart' },
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
              activeTab === tab.key
                ? 'bg-orange-500 text-white shadow-lg shadow-orange-500/20'
                : 'text-slate-400 hover:text-white bg-slate-900/60'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Banners Grid */}
      {loading ? (
        <div className="py-16 text-center text-slate-500">Loading promotional banners...</div>
      ) : banners.length === 0 ? (
        <div className="py-16 text-center text-slate-500 space-y-2 bg-slate-900/40 rounded-2xl border border-slate-800">
          <p className="text-sm">No banners published for this section.</p>
          <button
            onClick={handleOpenAdd}
            className="text-xs font-bold text-orange-400 hover:underline cursor-pointer"
          >
            + Create the first promotional banner
          </button>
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
                className={`rounded-2xl border bg-slate-900/80 overflow-hidden flex flex-col justify-between transition shadow-xl ${
                  banner.isActive !== false
                    ? 'border-slate-800 hover:border-slate-700'
                    : 'border-slate-800/50 opacity-60'
                }`}
              >
                <div>
                  {/* Banner Live Preview */}
                  {isFullPoster ? (
                    <div className="relative h-44 bg-slate-950 overflow-hidden">
                      <img
                        src={img}
                        alt={banner.title}
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          e.target.src = IMAGE_PRESETS[0].url;
                        }}
                      />
                      <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-black/70 text-white uppercase">
                          #{banner.sortOrder || idx + 1} · {banner.section}
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-indigo-500 text-white">
                          Full Poster
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div
                      style={{ background: `linear-gradient(120deg, ${c0}, ${c1})` }}
                      className="relative h-44 p-4 flex items-center justify-between gap-3 overflow-hidden"
                    >
                      <div className="relative z-10 flex-1 min-w-0 text-white space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-black/40 text-white uppercase">
                            #{banner.sortOrder || idx + 1}
                          </span>
                          {banner.tag && (
                            <span className="text-[9px] font-extrabold px-2 py-0.5 rounded bg-amber-400 text-slate-950 uppercase">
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

                      <div className="relative z-10 w-24 h-28 shrink-0 rounded-xl overflow-hidden bg-white/10 border border-white/15 shadow-lg">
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

                  <div className="p-3.5 space-y-1.5 text-xs text-slate-400">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="flex items-center gap-1 text-slate-300">
                        <LinkIcon size={12} className="text-orange-400" />
                        Target: <strong className="text-white">{banner.targetType || 'none'}</strong>
                      </span>
                      <span className="font-mono text-slate-400 truncate max-w-[140px]">
                        {banner.targetId || '-'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Bottom Actions */}
                <div className="p-3 border-t border-slate-800 flex items-center justify-between bg-slate-950/40">
                  <button
                    onClick={() => handleToggle(banner._id)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                      banner.isActive !== false
                        ? 'bg-emerald-500/10 text-emerald-400 hover:bg-rose-500/10 hover:text-rose-400'
                        : 'bg-rose-500/10 text-rose-400 hover:bg-emerald-500/10 hover:text-emerald-400'
                    }`}
                  >
                    <Power size={12} />
                    <span>{banner.isActive !== false ? 'Live' : 'Hidden'}</span>
                  </button>

                  <div className="flex items-center gap-1">
                    {activeTab !== 'ALL' && (
                      <>
                        <button
                          disabled={idx === 0}
                          onClick={() => handleMove(idx, -1)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-30 transition cursor-pointer"
                          title="Move Left / Up"
                        >
                          <ArrowUp size={13} />
                        </button>
                        <button
                          disabled={idx === banners.length - 1}
                          onClick={() => handleMove(idx, 1)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-30 transition cursor-pointer"
                          title="Move Right / Down"
                        >
                          <ArrowDown size={13} />
                        </button>
                      </>
                    )}
                    <button
                      onClick={() => handleOpenEdit(banner)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
                      title="Edit Banner"
                    >
                      <Edit2 size={14} />
                    </button>
                    <button
                      onClick={() => handleDelete(banner._id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800 transition cursor-pointer"
                      title="Delete Banner"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-xl p-6 space-y-4 shadow-2xl my-8">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="font-bold text-white text-base">
                {editingBanner ? 'Edit Banner' : 'Create Promotional Banner'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Target Section</label>
                  <select
                    value={formData.section}
                    onChange={(e) => setFormData({ ...formData, section: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-white focus:outline-none focus:border-orange-500 cursor-pointer"
                  >
                    <option value="WEB_HERO">Web Hero Carousel (Flipkart Slider)</option>
                    <option value="WEB_PROMO">Web Promo Strip</option>
                    <option value="OFFERS_FOR_YOU">Offers For You</option>
                    <option value="SPOTLIGHT">Spotlight Deals</option>
                    <option value="FOOD_HERO">Food Hero Carousel</option>
                    <option value="GROCERY_HERO">10-Min Grocery Mart</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Display Mode</label>
                  <select
                    value={formData.displayMode}
                    onChange={(e) => setFormData({ ...formData, displayMode: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-white focus:outline-none focus:border-orange-500 cursor-pointer"
                  >
                    <option value="CARD_TEMPLATE">Promo Card (Gradient + Text + Image)</option>
                    <option value="FULL_POSTER">Full Banner Image Poster</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Headline Title *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Galaxy S25 | Galaxy AI"
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-white focus:outline-none focus:border-orange-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Price / Offer Highlight</label>
                  <input
                    type="text"
                    placeholder="e.g. From ₹13,999* or Min. 40% OFF"
                    value={formData.subtitle}
                    onChange={(e) => setFormData({ ...formData, subtitle: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-white focus:outline-none focus:border-orange-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">Offer Subtext / Bank Discount</label>
                <input
                  type="text"
                  placeholder="e.g. 10% Instant Discount on HDFC Cards · No Cost EMI"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-white focus:outline-none focus:border-orange-500"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Tag / Badge</label>
                  <input
                    type="text"
                    placeholder="MEGA SALE"
                    value={formData.tag}
                    onChange={(e) => setFormData({ ...formData, tag: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-white focus:outline-none focus:border-orange-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Button Text</label>
                  <input
                    type="text"
                    placeholder="Shop Now"
                    value={formData.actionText}
                    onChange={(e) => setFormData({ ...formData, actionText: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-white focus:outline-none focus:border-orange-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Slide Order</label>
                  <input
                    type="number"
                    min="1"
                    value={formData.sortOrder}
                    onChange={(e) => setFormData({ ...formData, sortOrder: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-white focus:outline-none focus:border-orange-500"
                  />
                </div>
              </div>

              {/* Color Theme Presets */}
              {formData.displayMode === 'CARD_TEMPLATE' && (
                <div>
                  <label className="flex items-center gap-1.5 font-semibold text-slate-300 mb-1.5">
                    <Palette size={13} className="text-orange-400" />
                    <span>Card Background Gradient</span>
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {COLOR_PRESETS.map((preset) => (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() => setFormData({ ...formData, colorTheme: preset.name })}
                        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] transition cursor-pointer ${
                          formData.colorTheme === preset.name
                            ? 'border-orange-500 bg-slate-800 text-white font-bold'
                            : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-white'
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

              {/* Target Routing */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">On-Click Action</label>
                  <select
                    value={formData.targetType}
                    onChange={(e) => setFormData({ ...formData, targetType: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-white focus:outline-none focus:border-orange-500 cursor-pointer"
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

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Target ID / Query / URL</label>
                  <input
                    type="text"
                    placeholder="e.g. Headphones, categoryId, /categories"
                    value={formData.targetId}
                    onChange={(e) => setFormData({ ...formData, targetId: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-white focus:outline-none focus:border-orange-500"
                  />
                </div>
              </div>

              {/* Image URL & 1-Click Presets */}
              <div className="space-y-1.5">
                <label className="block font-semibold text-slate-300">Banner Image URL *</label>
                <input
                  type="text"
                  required
                  placeholder="https://images.unsplash.com/..."
                  value={formData.imageUrl}
                  onChange={(e) => setFormData({ ...formData, imageUrl: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-white focus:outline-none focus:border-orange-500"
                />

                <div className="pt-1">
                  <span className="text-[10px] text-slate-400 font-semibold">1-Click Presets:</span>
                  <div className="flex items-center gap-1.5 flex-wrap mt-1">
                    {IMAGE_PRESETS.map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => setFormData({ ...formData, imageUrl: p.url })}
                        className={`text-[10px] px-2 py-0.5 rounded-lg border transition cursor-pointer ${
                          formData.imageUrl === p.url
                            ? 'bg-orange-500 text-white border-orange-500'
                            : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-bold shadow-lg shadow-orange-500/20 cursor-pointer"
                >
                  {editingBanner ? 'Update Banner' : 'Publish Banner'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
