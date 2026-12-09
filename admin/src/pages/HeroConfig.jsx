import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  Plus,
  Trash2,
  Edit2,
  ArrowUp,
  ArrowDown,
  RefreshCw,
  Star,
  Layers,
  Image as ImageIcon,
} from 'lucide-react';
import { api } from '@/services/api';
import { useApp } from '@/context/AppContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

const RADIAL_PRESETS = [
  {
    name: 'Velvet Carmine',
    value: 'radial-gradient(ellipse at center, #ba2249 0%, #990f30 50%, #6e0820 100%)',
    badge: 'bg-[#ba2249]',
  },
  {
    name: 'Imperial Emerald',
    value: 'radial-gradient(ellipse at center, #1b4938 0%, #113627 50%, #0a2118 100%)',
    badge: 'bg-[#1b4938]',
  },
  {
    name: 'Velvet Amber',
    value: 'radial-gradient(ellipse at center, #6b213b 0%, #441124 50%, #200510 100%)',
    badge: 'bg-[#6b213b]',
  },
  {
    name: 'Midnight Sapphire',
    value: 'radial-gradient(ellipse at center, #1e3a8a 0%, #172554 50%, #0b132b 100%)',
    badge: 'bg-[#1e3a8a]',
  },
  {
    name: 'Obsidian Amethyst',
    value: 'radial-gradient(ellipse at center, #581c87 0%, #3b0764 50%, #1e0533 100%)',
    badge: 'bg-[#581c87]',
  },
  {
    name: 'Golden Topaz',
    value: 'radial-gradient(ellipse at center, #b45309 0%, #78350f 50%, #451a03 100%)',
    badge: 'bg-[#b45309]',
  },
];

const IMAGE_PRESETS = [
  { label: 'Wireless Headphones', path: '/hero/headphones-wireless.png' },
  { label: 'Luxe Sneakers', path: '/hero/luxe-sneaker.png' },
  { label: 'Luxe Fragrance', path: '/hero/luxe-perfume.png' },
];

export const HeroConfig = () => {
  const { showToast } = useApp();
  const [configs, setConfigs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);

  const initialForm = {
    key: '',
    name: '',
    description: '',
    themeName: 'Velvet Carmine',
    radialGlow: RADIAL_PRESETS[0].value,
    heroPng: IMAGE_PRESETS[0].path,
    optionsStr: '30mm, 40mm, 50mm',
    nameKeywordsStr: 'headphone, audio, earbud',
    tagsStr: 'headphones, electronics',
    categorySlug: 'electronics',
    sortOrder: 1,
    isActive: true,
    isDefault: false,
  };

  const [formData, setFormData] = useState(initialForm);

  const fetchConfigs = async () => {
    setLoading(true);
    try {
      const items = await api.getHeroConfigs();
      setConfigs(Array.isArray(items) ? items : []);
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to load hero configurations', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchConfigs();
  }, []);

  const handleOpenCreate = () => {
    setEditingId(null);
    setFormData({ ...initialForm, sortOrder: configs.length + 1 });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (item) => {
    setEditingId(item._id);
    setFormData({
      key: item.key || '',
      name: item.name || '',
      description: item.description || '',
      themeName: item.themeName || '',
      radialGlow: item.radialGlow || RADIAL_PRESETS[0].value,
      heroPng: item.heroPng || '',
      optionsStr: (item.options || []).join(', '),
      nameKeywordsStr: (item.matchRules?.nameKeywords || []).join(', '),
      tagsStr: (item.matchRules?.tags || []).join(', '),
      categorySlug: item.matchRules?.categorySlug || '',
      sortOrder: item.sortOrder ?? 1,
      isActive: item.isActive ?? true,
      isDefault: item.isDefault ?? false,
    });
    setIsModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);

    const payload = {
      key: formData.key.trim().toLowerCase(),
      name: formData.name.trim(),
      description: formData.description.trim(),
      themeName: formData.themeName.trim(),
      radialGlow: formData.radialGlow.trim(),
      heroPng: formData.heroPng.trim(),
      options: formData.optionsStr
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      matchRules: {
        nameKeywords: formData.nameKeywordsStr
          .split(',')
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean),
        tags: formData.tagsStr
          .split(',')
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean),
        categorySlug: formData.categorySlug.trim().toLowerCase(),
      },
      sortOrder: Number(formData.sortOrder) || 1,
      isActive: formData.isActive,
      isDefault: formData.isDefault,
    };

    try {
      if (editingId) {
        await api.updateHeroConfig(editingId, payload);
        showToast('Hero theme updated successfully', 'success');
      } else {
        await api.createHeroConfig(payload);
        showToast('Hero theme created successfully', 'success');
      }
      setIsModalOpen(false);
      fetchConfigs();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to save hero configuration', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (item) => {
    try {
      await api.updateHeroConfig(item._id, { isActive: !item.isActive });
      setConfigs((prev) =>
        prev.map((c) => (c._id === item._id ? { ...c, isActive: !c.isActive } : c))
      );
      showToast(`Theme ${!item.isActive ? 'activated' : 'deactivated'}`, 'success');
    } catch {
      showToast('Could not update status', 'error');
    }
  };

  const handleDelete = async (id, name) => {
    if (!window.confirm(`Delete hero theme "${name}"?`)) return;
    try {
      await api.deleteHeroConfig(id);
      showToast('Hero theme deleted', 'success');
      setConfigs((prev) => prev.filter((c) => c._id !== id));
    } catch {
      showToast('Failed to delete hero theme', 'error');
    }
  };

  const handleMove = async (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= configs.length) return;
    const newConfigs = [...configs];
    const [moved] = newConfigs.splice(index, 1);
    newConfigs.splice(targetIndex, 0, moved);
    const reordered = newConfigs.map((item, idx) => ({ id: item._id, sortOrder: idx + 1 }));
    setConfigs(newConfigs);
    try {
      await api.reorderHeroConfigs(reordered);
      showToast('Theme order updated', 'success');
    } catch {
      fetchConfigs();
    }
  };

  const handleSeedDefaults = async () => {
    if (!window.confirm('Seed initial default themes (Headphones, Footwear, Fragrance)?')) return;
    setLoading(true);
    try {
      const res = await api.seedDefaultHeroConfigs();
      showToast(`Default themes seeded (${res?.seededCount || 0} added)`, 'success');
      fetchConfigs();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to seed default themes', 'error');
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <CardTitle className="text-xl sm:text-2xl font-extrabold">
                  Website Hero Showcase
                </CardTitle>
                <Badge variant="secondary">Web Storefront</Badge>
              </div>
              <CardDescription className="mt-1">
                Configure dynamic radial glow themes, transparent PNGs, and product matching rules
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" onClick={handleSeedDefaults}>
                <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Seed Defaults</span>
              </Button>
              <Button size="sm" onClick={handleOpenCreate}>
                <Plus className="size-4" />
                <span>Add Hero Theme</span>
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {loading ? (
            <div className="py-16 text-center text-xs text-slate-400">
              Loading hero showcase themes…
            </div>
          ) : configs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#d5e3de] p-12 text-center space-y-3">
              <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-[#e7f6f1] text-[#044e4a]">
                <Sparkles className="size-6" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  No Hero Showcase Themes Configured
                </h3>
                <p className="mt-1 mx-auto max-w-md text-xs text-slate-500">
                  Click &ldquo;Seed Defaults&rdquo; to populate starter themes or create a custom theme.
                </p>
              </div>
              <Button size="sm" onClick={handleSeedDefaults}>
                <Sparkles className="size-3.5" />
                Seed Default Showcase Themes
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {configs.map((item, idx) => (
                <div
                  key={item._id}
                  className={`rounded-2xl border border-[#e2ece8] bg-white overflow-hidden flex flex-col justify-between shadow-2xs transition ${
                    !item.isActive ? 'opacity-65' : 'hover:border-[#bfd8d0]'
                  }`}
                >
                  <div
                    style={{ background: item.radialGlow }}
                    className="relative h-44 w-full flex items-center justify-center p-4 overflow-hidden"
                  >
                    {item.heroPng ? (
                      <img
                        src={item.heroPng}
                        alt={item.name}
                        className="max-h-32 max-w-full object-contain drop-shadow-[0_12px_20px_rgba(0,0,0,0.65)] transition hover:scale-105"
                        onError={(e) => {
                          e.target.style.display = 'none';
                        }}
                      />
                    ) : (
                      <ImageIcon className="text-white/40 size-12" />
                    )}

                    <div className="absolute top-3 left-3 flex items-center gap-1.5">
                      <span className="rounded-full bg-black/50 backdrop-blur-md px-2 py-0.5 text-[10px] font-bold text-white">
                        #{idx + 1}
                      </span>
                      {item.isDefault && (
                        <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-extrabold text-slate-950 flex items-center gap-1">
                          <Star className="size-2.5 fill-current" />
                          Default
                        </span>
                      )}
                    </div>

                    <div className="absolute top-3 right-3 flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMove(idx, -1)}
                        className="rounded-lg bg-black/40 p-1 text-white/85 hover:bg-black/60 disabled:opacity-30 cursor-pointer"
                        title="Move up"
                      >
                        <ArrowUp className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === configs.length - 1}
                        onClick={() => handleMove(idx, 1)}
                        className="rounded-lg bg-black/40 p-1 text-white/85 hover:bg-black/60 disabled:opacity-30 cursor-pointer"
                        title="Move down"
                      >
                        <ArrowDown className="size-3.5" />
                      </button>
                    </div>

                    <div className="absolute bottom-2.5 left-3 rounded-md bg-black/45 px-2.5 py-0.5 text-[11px] font-bold text-white backdrop-blur-sm">
                      {item.themeName || 'Showcase Theme'}
                    </div>
                  </div>

                  <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-bold text-slate-900 text-sm">{item.name}</h3>
                          <p className="text-[11px] font-mono text-[#044e4a]">key: {item.key}</p>
                        </div>
                        <Badge variant={item.isActive ? 'success' : 'destructive'}>
                          {item.isActive ? 'Active' : 'Disabled'}
                        </Badge>
                      </div>

                      {item.description && (
                        <p className="text-xs text-slate-500 line-clamp-2">{item.description}</p>
                      )}

                      {item.options?.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-1">
                          {item.options.map((opt) => (
                            <Badge key={opt} variant="outline" className="text-[10px]">
                              {opt}
                            </Badge>
                          ))}
                        </div>
                      )}

                      <div className="pt-2 border-t border-[#edf4f1] space-y-1 text-[11px] text-slate-500">
                        <p className="truncate">
                          <span className="font-semibold text-slate-700">Keywords:</span>{' '}
                          {(item.matchRules?.nameKeywords || []).join(', ') || 'Any'}
                        </p>
                        <p>
                          <span className="font-semibold text-slate-700">Category:</span>{' '}
                          <span className="font-mono text-[#044e4a]">
                            {item.matchRules?.categorySlug || 'All'}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-[#edf4f1] pt-3">
                      <div className="flex items-center gap-2">
                        <Switch
                          checked={Boolean(item.isActive)}
                          onCheckedChange={() => handleToggle(item)}
                          aria-label={`Toggle ${item.name}`}
                        />
                        <span className="text-xs font-semibold text-slate-700">
                          {item.isActive ? 'Active' : 'Disabled'}
                        </span>
                      </div>

                      <div className="flex items-center gap-1">
                        <Button
                          size="iconSm"
                          variant="ghost"
                          onClick={() => handleOpenEdit(item)}
                          title="Edit theme"
                        >
                          <Edit2 className="size-3.5" />
                        </Button>
                        <Button
                          size="iconSm"
                          variant="ghost"
                          onClick={() => handleDelete(item._id, item.name)}
                          className="text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                          title="Delete theme"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="size-5 text-[#044e4a]" />
              <span>{editingId ? 'Edit Hero Theme' : 'Create Hero Theme'}</span>
            </DialogTitle>
            <DialogDescription>
              Configure visual radial background, image asset, and catalog matching rules.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <Label>Theme Key *</Label>
                <Input
                  required
                  value={formData.key}
                  onChange={(e) => setFormData({ ...formData, key: e.target.value })}
                  placeholder="e.g. electronics, footwear"
                  className="font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Display Name *</Label>
                <Input
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g. Luxury Headphones"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Description</Label>
              <Input
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Wireless noise-cancelling luxury audio"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <Label>Theme Label / Shade Name *</Label>
                <Input
                  required
                  value={formData.themeName}
                  onChange={(e) => setFormData({ ...formData, themeName: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Option Pills (comma separated)</Label>
                <Input
                  value={formData.optionsStr}
                  onChange={(e) => setFormData({ ...formData, optionsStr: e.target.value })}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Radial Gradient Glow (CSS) *</Label>
              <Input
                required
                value={formData.radialGlow}
                onChange={(e) => setFormData({ ...formData, radialGlow: e.target.value })}
                className="font-mono text-xs"
              />
              <div className="flex flex-wrap gap-1.5">
                {RADIAL_PRESETS.map((p) => (
                  <button
                    key={p.name}
                    type="button"
                    onClick={() =>
                      setFormData({ ...formData, radialGlow: p.value, themeName: p.name })
                    }
                    className="flex items-center gap-1.5 rounded-lg border border-[#e2ece8] bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-[#eefaf6] cursor-pointer"
                  >
                    <span className={`size-2.5 rounded-full ${p.badge}`} />
                    <span>{p.name}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label>Hero Transparent PNG Path / URL *</Label>
              <Input
                required
                value={formData.heroPng}
                onChange={(e) => setFormData({ ...formData, heroPng: e.target.value })}
              />
              <div className="flex flex-wrap gap-1.5">
                {IMAGE_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => setFormData({ ...formData, heroPng: p.path })}
                    className="rounded-lg border border-[#e2ece8] bg-[#fafdfc] px-2.5 py-1 text-[10px] font-semibold text-slate-700 hover:bg-[#e7f6f1] cursor-pointer"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-[#e2ece8] bg-[#fafdfc] p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-[#044e4a] uppercase tracking-wider">
                <Layers className="size-3.5" />
                <span>Product Matching Rules</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label>Name Keywords</Label>
                  <Input
                    value={formData.nameKeywordsStr}
                    onChange={(e) => setFormData({ ...formData, nameKeywordsStr: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Tags</Label>
                  <Input
                    value={formData.tagsStr}
                    onChange={(e) => setFormData({ ...formData, tagsStr: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Category Slug</Label>
                  <Input
                    value={formData.categorySlug}
                    onChange={(e) => setFormData({ ...formData, categorySlug: e.target.value })}
                    className="font-mono"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
              <div className="space-y-1.5">
                <Label>Display Sort Order</Label>
                <Input
                  type="number"
                  value={formData.sortOrder}
                  onChange={(e) => setFormData({ ...formData, sortOrder: e.target.value })}
                />
              </div>
              <div className="flex items-center justify-between rounded-xl border border-[#e2ece8] px-3 py-2.5 sm:mt-4">
                <span className="text-xs font-semibold text-slate-700">Active</span>
                <Switch
                  checked={formData.isActive}
                  onCheckedChange={(checked) => setFormData({ ...formData, isActive: checked })}
                />
              </div>
              <div className="flex items-center justify-between rounded-xl border border-[#e2ece8] px-3 py-2.5 sm:mt-4">
                <span className="text-xs font-semibold text-slate-700">Default Fallback</span>
                <Switch
                  checked={formData.isDefault}
                  onCheckedChange={(checked) => setFormData({ ...formData, isDefault: checked })}
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving…' : editingId ? 'Update Theme' : 'Create Theme'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default HeroConfig;
