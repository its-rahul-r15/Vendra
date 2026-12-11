import React, { useState, useEffect } from 'react';
import {
  Sliders,
  ShieldAlert,
  Smartphone,
  Save,
  RotateCcw,
  DollarSign,
  Receipt,
  Plus,
  Trash2,
  RefreshCw,
  ShoppingBag,
  Store,
  Layers,
  CheckCircle2,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { api } from '@/services/api';
import { paiseToRupees, rupeesToPaise } from '@/utils/formatters';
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

const HOME_SECTION_DEFS = [
  { key: 'heroBanners', label: 'Top Hero Banners Carousel', defaultLimit: 10, maxLimit: 20, desc: 'Auto-scrolling promo banners at top' },
  { key: 'categories', label: "What's on your mind? (Categories)", defaultLimit: 12, maxLimit: 24, desc: 'Circular category icons' },
  { key: 'recommended', label: 'Recommended for You', defaultLimit: 15, maxLimit: 30, desc: 'Personalized items based on popularity' },
  { key: 'stealDeals', label: 'Steal Deals for You', defaultLimit: 10, maxLimit: 20, desc: 'Discount offer banners & promo cards' },
  { key: 'under99', label: '99 Store', defaultLimit: 18, maxLimit: 30, desc: 'Pocket-friendly picks under ₹99' },
  { key: 'restaurants', label: 'Stores & Restaurants Near You', defaultLimit: 10, maxLimit: 25, desc: 'Geolocated storefronts' },
  { key: 'trending', label: 'Trending Products', defaultLimit: 15, maxLimit: 30, desc: 'Top ordered items' },
  { key: 'frequentlyBought', label: 'Frequently Bought', defaultLimit: 10, maxLimit: 25, desc: 'Quick repeat essentials' },
  { key: 'spotlight', label: 'Spotlight Deals', defaultLimit: 10, maxLimit: 20, desc: 'Curated deals' },
  { key: 'mustTry', label: 'Must-Try Products', defaultLimit: 15, maxLimit: 30, desc: 'Signature catalog picks' },
];

export const RemoteConfig = () => {
  const { remoteConfig, updateConfig, showToast } = useApp();
  const [formData, setFormData] = useState({ ...remoteConfig });
  const [activeTab, setActiveTab] = useState('ALL');

  const [homeSections, setHomeSections] = useState({
    heroBanners: { enabled: true, title: 'Hero Banners', subtitle: '', limit: 10, sortOrder: 1 },
    categories: { enabled: true, title: "What's on your mind?", subtitle: '', limit: 12, sortOrder: 2 },
    recommended: { enabled: true, title: 'Recommended for You', subtitle: 'Handpicked popular picks', limit: 15, sortOrder: 3 },
    stealDeals: { enabled: true, title: 'Steal Deals for You', subtitle: 'Unbeatable discounts', limit: 10, sortOrder: 4 },
    under99: { enabled: true, title: '99 Store', subtitle: 'Deals at ₹99 + Free Delivery', limit: 18, sortOrder: 5 },
    restaurants: { enabled: true, title: 'Stores Near You', subtitle: 'Top rated around your location', limit: 10, sortOrder: 6 },
    trending: { enabled: true, title: 'Trending Products', subtitle: 'Local favourites', limit: 15, sortOrder: 7 },
    frequentlyBought: { enabled: true, title: 'Frequently bought', subtitle: 'Top picks for your bag', limit: 10, sortOrder: 8 },
    spotlight: { enabled: true, title: 'Spotlight Deals', subtitle: 'Curated specials', limit: 10, sortOrder: 9 },
    mustTry: { enabled: true, title: 'Must-Try Products', subtitle: 'Handpicked top items', limit: 15, sortOrder: 10 },
  });
  const [loadingHomeConfig, setLoadingHomeConfig] = useState(false);
  const [isSavingHomeConfig, setIsSavingHomeConfig] = useState(false);

  const [foodMode, setFoodMode] = useState('ON');
  const [groceryMode, setGroceryMode] = useState('ON');
  const [loadingVerticals, setLoadingVerticals] = useState(false);

  const [fees, setFees] = useState({
    platformFee: 5,
    platformFeeEnabled: true,
    taxPercent: 5,
    taxEnabled: true,
    baseDeliveryFee: 25,
    deliveryFeeEnabled: true,
    packagingFee: 10,
    packagingFeeEnabled: false,
    surgeFee: 20,
    surgeFeeEnabled: false,
    defaultCommissionPercent: 15,
    defaultCommissionFlat: 0,
    minPayoutAmount: 100,
    customFees: [],
  });
  const [isSavingFees, setIsSavingFees] = useState(false);
  const [isCustomFeeModalOpen, setIsCustomFeeModalOpen] = useState(false);
  const [newFee, setNewFee] = useState({ name: '', amount: 10, description: '' });

  const loadAllConfigs = async () => {
    setLoadingVerticals(true);
    setLoadingHomeConfig(true);
    try {
      const [vertRes, feeRes, homeRes] = await Promise.allSettled([
        api.getVerticals(),
        api.getFees(),
        api.getHomeConfig(),
      ]);

      if (vertRes.status === 'fulfilled' && Array.isArray(vertRes.value)) {
        const fFlag = vertRes.value.find((f) => f.vertical === 'food' || f.key === 'food');
        const gFlag = vertRes.value.find((f) => f.vertical === 'grocery' || f.key === 'grocery');
        if (fFlag) setFoodMode(fFlag.mode || 'ON');
        if (gFlag) setGroceryMode(gFlag.mode || 'ON');
      }

      if (feeRes.status === 'fulfilled' && feeRes.value) {
        const c = feeRes.value;
        setFees({
          platformFee: paiseToRupees(c.platformFee ?? 500),
          platformFeeEnabled: c.platformFeeEnabled !== false,
          taxPercent: c.taxPercent ?? 5,
          taxEnabled: c.taxEnabled !== false,
          baseDeliveryFee: paiseToRupees(c.baseDeliveryFee ?? 2500),
          deliveryFeeEnabled: c.deliveryFeeEnabled !== false,
          packagingFee: paiseToRupees(c.packagingFee ?? 1000),
          packagingFeeEnabled: Boolean(c.packagingFeeEnabled),
          surgeFee: paiseToRupees(c.surgeFee ?? 2000),
          surgeFeeEnabled: Boolean(c.surgeFeeEnabled),
          defaultCommissionPercent: c.defaultCommissionPercent ?? 15,
          defaultCommissionFlat: paiseToRupees(c.defaultCommissionFlatPaise ?? 0),
          minPayoutAmount: paiseToRupees(c.minPayoutPaise ?? 10000),
          customFees: (c.customFees || []).map((cf) => ({
            ...cf,
            amount: paiseToRupees(cf.amount || 0),
          })),
        });
      }

      if (homeRes.status === 'fulfilled' && homeRes.value?.sections) {
        setHomeSections(homeRes.value.sections);
      }
    } catch {
      // ignore
    } finally {
      setLoadingVerticals(false);
      setLoadingHomeConfig(false);
    }
  };

  useEffect(() => {
    loadAllConfigs();
  }, []);

  const handleSectionChange = (sectionKey, field, value) => {
    setHomeSections((prev) => ({
      ...prev,
      [sectionKey]: { ...prev[sectionKey], [field]: value },
    }));
  };

  const handleSaveHomeConfig = async () => {
    setIsSavingHomeConfig(true);
    try {
      await api.updateHomeConfig(homeSections);
      showToast('Home Screen configuration updated & cache purged!');
    } catch (err) {
      showToast(`Failed to update home config: ${err.message}`, 'error');
    } finally {
      setIsSavingHomeConfig(false);
    }
  };

  const handleVerticalModeChange = async (vertical, nextMode) => {
    if (!window.confirm(`Set ${vertical.toUpperCase()} vertical mode to ${nextMode}?`)) return;
    try {
      if (vertical === 'food') setFoodMode(nextMode);
      if (vertical === 'grocery') setGroceryMode(nextMode);
      await api.setVerticalMode(vertical, {
        mode: nextMode,
        reason: `Admin changed ${vertical} mode to ${nextMode}`,
      });
      showToast(`${vertical.toUpperCase()} vertical mode set to ${nextMode}!`);
    } catch (err) {
      showToast(`Failed to update vertical: ${err.message}`, 'error');
      loadAllConfigs();
    }
  };

  const handleSaveFees = async () => {
    setIsSavingFees(true);
    try {
      const payload = {
        platformFee: rupeesToPaise(fees.platformFee),
        platformFeeEnabled: fees.platformFeeEnabled,
        taxPercent: Number(fees.taxPercent) || 0,
        taxEnabled: fees.taxEnabled,
        baseDeliveryFee: rupeesToPaise(fees.baseDeliveryFee),
        deliveryFeeEnabled: fees.deliveryFeeEnabled,
        packagingFee: rupeesToPaise(fees.packagingFee),
        packagingFeeEnabled: fees.packagingFeeEnabled,
        surgeFee: rupeesToPaise(fees.surgeFee),
        surgeFeeEnabled: fees.surgeFeeEnabled,
        defaultCommissionPercent: Number(fees.defaultCommissionPercent) || 0,
        defaultCommissionFlatPaise: rupeesToPaise(fees.defaultCommissionFlat || 0),
        minPayoutPaise: rupeesToPaise(fees.minPayoutAmount || 0),
        customFees: (fees.customFees || []).map((cf) => ({
          name: cf.name,
          amount: rupeesToPaise(cf.amount),
          isEnabled: Boolean(cf.isEnabled),
          description: cf.description || '',
        })),
      };
      await api.updateFees(payload);
      showToast('Fee structure & tax configuration published!');
      updateConfig({
        ...formData,
        rainSurgeActive: fees.surgeFeeEnabled,
        rainSurgeFee: fees.surgeFee,
        baseDeliveryFee: fees.baseDeliveryFee,
      });
    } catch (err) {
      showToast(`Failed to save fees: ${err.message}`, 'error');
    } finally {
      setIsSavingFees(false);
    }
  };

  const handleAddCustomFee = (e) => {
    e.preventDefault();
    if (!newFee.name.trim()) return;
    setFees((prev) => ({
      ...prev,
      customFees: [
        ...(prev.customFees || []),
        {
          _id: `CF-${Date.now()}`,
          name: newFee.name.trim(),
          amount: Number(newFee.amount) || 10,
          isEnabled: true,
          description: newFee.description.trim(),
        },
      ],
    }));
    setIsCustomFeeModalOpen(false);
    setNewFee({ name: '', amount: 10, description: '' });
    showToast('Custom fee added! Click "Save Fees & Taxes" to publish.');
  };

  const handleToggleCustomFee = (idx) => {
    setFees((prev) => {
      const list = [...(prev.customFees || [])];
      list[idx] = { ...list[idx], isEnabled: !list[idx].isEnabled };
      return { ...prev, customFees: list };
    });
  };

  const handleDeleteCustomFee = (idx) => {
    setFees((prev) => {
      const list = [...(prev.customFees || [])];
      list.splice(idx, 1);
      return { ...prev, customFees: list };
    });
  };

  const handleChange = (key, value) => setFormData((prev) => ({ ...prev, [key]: value }));

  const handleReset = () => {
    setFormData({ ...remoteConfig });
    loadAllConfigs();
    showToast('Reset to server configurations', 'info');
  };

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader className="pb-4 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <CardTitle className="text-xl sm:text-2xl font-extrabold">
                  System Controls &amp; Remote Config
                </CardTitle>
                <Badge variant="success">Live Sync</Badge>
              </div>
              <CardDescription className="mt-1">
                Manage vertical switches, GST &amp; delivery fees, home sections, and app policies
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" onClick={handleReset}>
                <RotateCcw className="size-3.5" />
                <span>Reset</span>
              </Button>
              <Button size="sm" onClick={() => updateConfig(formData)}>
                <Save className="size-3.5" />
                <span>Publish Remote Config</span>
              </Button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <Tabs value={activeTab} onValueChange={setActiveTab}>
              <TabsList>
                <TabsTrigger value="ALL">
                  <Sliders className="size-3.5" /> All Controls
                </TabsTrigger>
                <TabsTrigger value="HOME_SCREEN">
                  <Smartphone className="size-3.5" /> Home Screen Manager
                </TabsTrigger>
                <TabsTrigger value="VERTICALS">
                  <Layers className="size-3.5" /> Vertical Switches
                </TabsTrigger>
                <TabsTrigger value="FEES">
                  <DollarSign className="size-3.5" /> Fees &amp; Surge
                </TabsTrigger>
                <TabsTrigger value="EMERGENCY">
                  <ShieldAlert className="size-3.5" /> Policies &amp; Emergency
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        </CardHeader>
      </Card>

      {/* Mobile Home Screen Manager */}
      {(activeTab === 'ALL' || activeTab === 'HOME_SCREEN') && (
        <Card>
          <CardHeader className="border-b border-[#e2ece8] pb-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-xl bg-[#e7f6f1] text-[#044e4a]">
                  <Smartphone className="size-5" />
                </div>
                <div>
                  <CardTitle>Mobile Home Screen Manager</CardTitle>
                  <CardDescription>
                    Control section visibility, item limits, and titles in real-time
                  </CardDescription>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="iconSm" onClick={loadAllConfigs}>
                  <RefreshCw className={`size-4 ${loadingHomeConfig ? 'animate-spin' : ''}`} />
                </Button>
                <Button size="sm" onClick={handleSaveHomeConfig} disabled={isSavingHomeConfig}>
                  <CheckCircle2 className="size-3.5" />
                  <span>{isSavingHomeConfig ? 'Publishing…' : 'Save & Sync Feed'}</span>
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-5 space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border border-[#e2ece8] bg-[#c9f0e8]/55 p-3">
                <p className="text-[10px] font-bold uppercase text-slate-600">Active Sections</p>
                <p className="mt-1 text-base font-extrabold text-slate-900">
                  {Object.values(homeSections).filter((s) => s?.enabled !== false).length} / 10
                </p>
              </div>
              <div className="rounded-xl border border-[#e2ece8] bg-[#fef1a2]/55 p-3">
                <p className="text-[10px] font-bold uppercase text-slate-600">Cache Layer</p>
                <p className="mt-1 text-base font-extrabold text-slate-900">Redis &lt;20ms</p>
              </div>
              <div className="rounded-xl border border-[#e2ece8] bg-[#cad8fd]/55 p-3">
                <p className="text-[10px] font-bold uppercase text-slate-600">Feed Endpoint</p>
                <p className="mt-1 text-base font-extrabold text-slate-900">Unified API</p>
              </div>
              <div className="rounded-xl border border-[#e2ece8] bg-[#d0f2a7]/55 p-3">
                <p className="text-[10px] font-bold uppercase text-slate-600">Sync Status</p>
                <p className="mt-1 text-base font-extrabold text-emerald-800">Live Sync</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {HOME_SECTION_DEFS.map((def) => {
                const sec = homeSections[def.key] || {
                  enabled: true,
                  title: '',
                  subtitle: '',
                  limit: def.defaultLimit,
                };
                const isEnabled = sec.enabled !== false;

                return (
                  <div
                    key={def.key}
                    className={`rounded-2xl border p-4 space-y-3 transition ${
                      isEnabled
                        ? 'border-[#e2ece8] bg-[#fafdfc]'
                        : 'border-[#e2ece8] bg-slate-50 opacity-65'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h4 className="text-xs font-bold text-slate-900 truncate">{def.label}</h4>
                          <Badge variant={isEnabled ? 'success' : 'outline'}>
                            {isEnabled ? 'ACTIVE' : 'OFF'}
                          </Badge>
                        </div>
                        <p className="text-[11px] text-slate-500">{def.desc}</p>
                      </div>
                      <Switch
                        checked={isEnabled}
                        onCheckedChange={(checked) =>
                          handleSectionChange(def.key, 'enabled', checked)
                        }
                      />
                    </div>

                    <div className="space-y-2.5">
                      <div className="space-y-1">
                        <Label>Section Title</Label>
                        <Input
                          value={sec.title || ''}
                          placeholder={def.label}
                          onChange={(e) => handleSectionChange(def.key, 'title', e.target.value)}
                          className="h-9 text-xs"
                        />
                      </div>

                      {def.key !== 'heroBanners' && def.key !== 'categories' && (
                        <div className="space-y-1">
                          <Label>Subtitle</Label>
                          <Input
                            value={sec.subtitle || ''}
                            placeholder="Optional subtitle"
                            onChange={(e) =>
                              handleSectionChange(def.key, 'subtitle', e.target.value)
                            }
                            className="h-9 text-xs"
                          />
                        </div>
                      )}

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-slate-600">Max Items</span>
                          <Badge variant="secondary">{sec.limit || def.defaultLimit} items</Badge>
                        </div>
                        <input
                          type="range"
                          min="3"
                          max={def.maxLimit}
                          value={sec.limit || def.defaultLimit}
                          onChange={(e) =>
                            handleSectionChange(def.key, 'limit', Number(e.target.value))
                          }
                          className="w-full accent-[#044e4a] cursor-pointer"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Vertical Kill Switches */}
      {(activeTab === 'ALL' || activeTab === 'VERTICALS') && (
        <Card>
          <CardHeader className="pb-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-xl bg-violet-50 text-violet-700">
                  <Layers className="size-5" />
                </div>
                <div>
                  <CardTitle>Vertical Kill Switches</CardTitle>
                  <CardDescription>
                    Control or drain Food &amp; Grocery verticals across the platform
                  </CardDescription>
                </div>
              </div>
              <Button variant="outline" size="iconSm" onClick={loadAllConfigs}>
                <RefreshCw className={`size-4 ${loadingVerticals ? 'animate-spin' : ''}`} />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              {
                key: 'food',
                title: 'Food Delivery',
                icon: Store,
                mode: foodMode,
                onDesc: 'All restaurants accepting orders.',
                drainDesc: 'Existing orders finish, new checkouts paused.',
                offDesc: 'Food vertical locked with maintenance notice.',
              },
              {
                key: 'grocery',
                title: '10-Min Quick Grocery',
                icon: ShoppingBag,
                mode: groceryMode,
                onDesc: 'Dark stores accepting quick orders.',
                drainDesc: 'Riders clearing dispatches, new carts paused.',
                offDesc: 'Quick commerce closed platform-wide.',
              },
            ].map((v) => {
              const Icon = v.icon;
              return (
                <div
                  key={v.key}
                  className="rounded-2xl border border-[#e2ece8] bg-[#fafdfc] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
                      <Icon className="size-4 text-[#044e4a]" />
                      <span>{v.title}</span>
                    </div>
                    <Badge
                      variant={
                        v.mode === 'ON' ? 'success' : v.mode === 'DRAIN' ? 'warning' : 'destructive'
                      }
                    >
                      MODE: {v.mode}
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-500">
                    {v.mode === 'ON' ? v.onDesc : v.mode === 'DRAIN' ? v.drainDesc : v.offDesc}
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {['ON', 'DRAIN', 'OFF'].map((m) => (
                      <Button
                        key={m}
                        size="sm"
                        variant={
                          v.mode === m
                            ? m === 'OFF'
                              ? 'destructive'
                              : 'default'
                            : 'outline'
                        }
                        onClick={() => handleVerticalModeChange(v.key, m)}
                      >
                        {m}
                      </Button>
                    ))}
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* Platform Fees & Taxes */}
      {(activeTab === 'ALL' || activeTab === 'FEES') && (
        <Card>
          <CardHeader className="pb-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                  <Receipt className="size-5" />
                </div>
                <div>
                  <CardTitle>Platform Fees &amp; Tax Settings</CardTitle>
                  <CardDescription>
                    GST percentage, platform fee, packaging, delivery, and custom surcharges
                  </CardDescription>
                </div>
              </div>
              <Button size="sm" onClick={handleSaveFees} disabled={isSavingFees}>
                <Save className="size-3.5" />
                <span>{isSavingFees ? 'Saving…' : 'Save Fees & Taxes'}</span>
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[
                { key: 'platformFee', toggleKey: 'platformFeeEnabled', label: 'Platform Fee (₹)', hint: 'Charged per order' },
                { key: 'taxPercent', toggleKey: 'taxEnabled', label: 'Tax / GST (%)', hint: 'Government GST rate' },
                { key: 'baseDeliveryFee', toggleKey: 'deliveryFeeEnabled', label: 'Base Delivery Fee (₹)', hint: 'Standard shipping fee' },
                { key: 'packagingFee', toggleKey: 'packagingFeeEnabled', label: 'Packaging Fee (₹)', hint: 'Handling & packaging' },
                { key: 'surgeFee', toggleKey: 'surgeFeeEnabled', label: 'Surge Surcharge (₹)', hint: 'High demand / weather fee' },
              ].map((item) => (
                <div
                  key={item.key}
                  className="rounded-2xl border border-[#e2ece8] bg-[#fafdfc] p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <Label>{item.label}</Label>
                    <Switch
                      checked={Boolean(fees[item.toggleKey])}
                      onCheckedChange={(checked) =>
                        setFees({ ...fees, [item.toggleKey]: checked })
                      }
                    />
                  </div>
                  <Input
                    type="number"
                    value={fees[item.key]}
                    onChange={(e) => setFees({ ...fees, [item.key]: Number(e.target.value) })}
                    className="h-9 font-mono"
                  />
                  <p className="text-[11px] text-slate-500">{item.hint}</p>
                </div>
              ))}
            </div>

            <div className="border-t border-[#e2ece8] pt-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-2xl border border-[#e2ece8] bg-[#fafdfc] p-4 space-y-2">
                <Label>Default Platform Commission (%)</Label>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  value={fees.defaultCommissionPercent}
                  onChange={(e) => setFees({ ...fees, defaultCommissionPercent: Number(e.target.value) })}
                  className="h-9 font-mono"
                />
                <p className="text-[11px] text-slate-500">Fallback % when seller has no custom rate</p>
              </div>
              <div className="rounded-2xl border border-[#e2ece8] bg-[#fafdfc] p-4 space-y-2">
                <Label>Default Fixed Commission (₹)</Label>
                <Input
                  type="number"
                  min={0}
                  value={fees.defaultCommissionFlat}
                  onChange={(e) => setFees({ ...fees, defaultCommissionFlat: Number(e.target.value) })}
                  className="h-9 font-mono"
                />
                <p className="text-[11px] text-slate-500">Flat per-order commission fee</p>
              </div>
              <div className="rounded-2xl border border-[#e2ece8] bg-[#fafdfc] p-4 space-y-2">
                <Label>Minimum Seller Payout (₹)</Label>
                <Input
                  type="number"
                  min={0}
                  value={fees.minPayoutAmount}
                  onChange={(e) => setFees({ ...fees, minPayoutAmount: Number(e.target.value) })}
                  className="h-9 font-mono"
                />
                <p className="text-[11px] text-slate-500">Minimum available balance to request payout</p>
              </div>
            </div>

            <div className="border-t border-[#e2ece8] pt-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-slate-900">Custom Surcharges &amp; Fees</h4>
                  <p className="text-[11px] text-slate-500">
                    Night fee, festival charge, special handling
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setIsCustomFeeModalOpen(true)}
                >
                  <Plus className="size-3.5" />
                  Add Custom Fee
                </Button>
              </div>

              {fees.customFees?.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {fees.customFees.map((cf, idx) => (
                    <div
                      key={cf._id || idx}
                      className="flex items-center justify-between rounded-xl border border-[#e2ece8] bg-white p-3.5"
                    >
                      <div>
                        <p className="text-xs font-bold text-slate-900">{cf.name}</p>
                        <p className="text-xs font-extrabold text-[#044e4a]">₹{cf.amount}</p>
                        {cf.description && (
                          <p className="text-[11px] text-slate-500">{cf.description}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <Switch
                          checked={Boolean(cf.isEnabled)}
                          onCheckedChange={() => handleToggleCustomFee(idx)}
                        />
                        <Button
                          size="iconSm"
                          variant="ghost"
                          onClick={() => handleDeleteCustomFee(idx)}
                          className="text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs italic text-slate-400">No custom surcharges active.</p>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Emergency Maintenance + Versioning + Feature Flags */}
      {(activeTab === 'ALL' || activeTab === 'EMERGENCY') && (
        <div className="space-y-5">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div
                    className={`flex size-10 items-center justify-center rounded-xl ${
                      formData.isMaintenanceMode
                        ? 'bg-rose-50 text-rose-600'
                        : 'bg-[#e7f6f1] text-[#044e4a]'
                    }`}
                  >
                    <ShieldAlert className="size-5" />
                  </div>
                  <div>
                    <CardTitle>Emergency App Kill-Switch &amp; Maintenance</CardTitle>
                    <CardDescription>
                      Lock customer checkout during scheduled downtime
                    </CardDescription>
                  </div>
                </div>
                <Switch
                  checked={Boolean(formData.isMaintenanceMode)}
                  onCheckedChange={(checked) => handleChange('isMaintenanceMode', checked)}
                />
              </div>
            </CardHeader>
            {formData.isMaintenanceMode && (
              <CardContent>
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 space-y-2">
                  <Label className="text-rose-800">Maintenance Banner Message</Label>
                  <Input
                    value={formData.maintenanceMessage}
                    onChange={(e) => handleChange('maintenanceMessage', e.target.value)}
                    className="border-rose-200"
                  />
                </div>
              </CardContent>
            )}
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>App Versioning &amp; Force Update</CardTitle>
              <CardDescription>
                Minimum supported version and store update link
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label>Min Supported Version</Label>
                <Input
                  value={formData.minSupportedVersion}
                  onChange={(e) => handleChange('minSupportedVersion', e.target.value)}
                  className="font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Latest Store Version</Label>
                <Input
                  value={formData.latestVersion}
                  onChange={(e) => handleChange('latestVersion', e.target.value)}
                  className="font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Play Store Deep Link</Label>
                <Input
                  value={formData.playStoreUrl}
                  onChange={(e) => handleChange('playStoreUrl', e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Server-Driven Feature Flags</CardTitle>
              <CardDescription>
                Toggle business modules and payment options
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {[
                { key: 'enableFood', label: 'Food Delivery Module' },
                { key: 'enableGrocery', label: '10-Min Quick Mart' },
                { key: 'enableCOD', label: 'Cash on Delivery (COD)' },
                { key: 'enableWallet', label: 'In-App Wallet' },
                { key: 'enableLiveRiderMap', label: 'Live Rider GPS Map' },
              ].map((flag) => (
                <div
                  key={flag.key}
                  className="flex items-center justify-between rounded-xl border border-[#e2ece8] bg-[#fafdfc] px-4 py-3"
                >
                  <span className="text-xs font-semibold text-slate-800">{flag.label}</span>
                  <Switch
                    checked={Boolean(formData[flag.key])}
                    onCheckedChange={(checked) => handleChange(flag.key, checked)}
                  />
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Custom Fee Dialog */}
      <Dialog open={isCustomFeeModalOpen} onOpenChange={setIsCustomFeeModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Custom Cart Surcharge</DialogTitle>
            <DialogDescription>
              Create a custom fee line item such as festival or late-night handling.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAddCustomFee} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label>Fee Name *</Label>
              <Input
                required
                placeholder="e.g. Festival Surcharge"
                value={newFee.name}
                onChange={(e) => setNewFee({ ...newFee, name: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Amount (₹) *</Label>
              <Input
                type="number"
                required
                value={newFee.amount}
                onChange={(e) => setNewFee({ ...newFee, amount: Number(e.target.value) })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Customer Description</Label>
              <Input
                placeholder="e.g. Late night delivery support"
                value={newFee.description}
                onChange={(e) => setNewFee({ ...newFee, description: e.target.value })}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsCustomFeeModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit">Add Fee</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};
