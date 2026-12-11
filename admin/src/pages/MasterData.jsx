import React, { useState, useEffect } from 'react';
import { Plus, Trash2, Tag, Utensils, AlertTriangle } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { api } from '@/services/api';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export const MasterData = () => {
  const { showToast } = useApp();
  const [cuisines, setCuisines] = useState([]);
  const [dietaryTypes, setDietaryTypes] = useState([]);
  const [cancelReasons, setCancelReasons] = useState([]);

  const [newCuisine, setNewCuisine] = useState('');
  const [newDietary, setNewDietary] = useState('');
  const [newReason, setNewReason] = useState('');

  const normalizeItems = (list, key = 'name') =>
    (Array.isArray(list) ? list : []).map((item, idx) =>
      typeof item === 'string'
        ? { _id: `local-${idx}`, name: item }
        : { _id: item._id || item.id || `local-${idx}`, name: item[key] || item.name || item.reason || String(item) }
    );

  const loadAllMasters = async () => {
    const [cRes, dRes, rRes] = await Promise.allSettled([
      api.getMasters('cuisines'),
      api.getMasters('dietary-types'),
      api.getMasters('cancellation-reasons'),
    ]);

    if (cRes.status === 'fulfilled') {
      setCuisines(normalizeItems(cRes.value?.cuisines || cRes.value));
    }
    if (dRes.status === 'fulfilled') {
      setDietaryTypes(normalizeItems(dRes.value?.dietaryTypes || dRes.value));
    }
    if (rRes.status === 'fulfilled') {
      setCancelReasons(normalizeItems(rRes.value?.cancellationReasons || rRes.value, 'reason'));
    }
  };

  useEffect(() => {
    loadAllMasters();
  }, []);

  const addCuisine = async (e) => {
    e.preventDefault();
    if (!newCuisine.trim()) return;
    try {
      const res = await api.createMaster('cuisines', { name: newCuisine.trim() });
      const created = res?.record || res?.cuisine || res;
      setCuisines((prev) => [...prev, { _id: created?._id || `tmp-${Date.now()}`, name: newCuisine.trim() }]);
      setNewCuisine('');
      showToast('Cuisine tag saved to backend!');
    } catch (err) {
      showToast(`Failed to save cuisine: ${err.response?.data?.message || err.message}`, 'error');
    }
  };

  const addDietary = async (e) => {
    e.preventDefault();
    if (!newDietary.trim()) return;
    try {
      const res = await api.createMaster('dietary-types', { name: newDietary.trim() });
      const created = res?.record || res?.dietaryType || res;
      setDietaryTypes((prev) => [...prev, { _id: created?._id || `tmp-${Date.now()}`, name: newDietary.trim() }]);
      setNewDietary('');
      showToast('Dietary tag saved to backend!');
    } catch (err) {
      showToast(`Failed to save dietary tag: ${err.response?.data?.message || err.message}`, 'error');
    }
  };

  const addReason = async (e) => {
    e.preventDefault();
    if (!newReason.trim()) return;
    try {
      const res = await api.createMaster('cancellation-reasons', { name: newReason.trim(), role: 'all' });
      const created = res?.record || res?.cancellationReason || res;
      setCancelReasons((prev) => [...prev, { _id: created?._id || `tmp-${Date.now()}`, name: newReason.trim() }]);
      setNewReason('');
      showToast('Cancellation reason saved to backend!');
    } catch (err) {
      showToast(`Failed to save reason: ${err.response?.data?.message || err.message}`, 'error');
    }
  };

  const deleteMasterItem = async (type, item, setter) => {
    try {
      if (item._id && !String(item._id).startsWith('local-') && !String(item._id).startsWith('tmp-')) {
        await api.deleteMaster(type, item._id);
      }
      setter((prev) => prev.filter((x) => x._id !== item._id));
      showToast('Item removed from master data');
    } catch (err) {
      showToast(`Failed to delete item: ${err.response?.data?.message || err.message}`, 'error');
    }
  };

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <CardTitle className="text-xl sm:text-2xl font-extrabold">
            Master Data Dictionary
          </CardTitle>
          <CardDescription>
            Shared taxonomy tags used across search filters, catalogs, and cancellation workflows
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Cuisines */}
            <div className="rounded-2xl border border-[#e2ece8] bg-[#fafdfc] p-4 space-y-3.5">
              <div className="flex items-center gap-2 text-sm font-bold text-[#044e4a]">
                <Utensils className="size-4" />
                <span>Cuisines &amp; Categories</span>
              </div>
              <form onSubmit={addCuisine} className="flex gap-2">
                <Input
                  placeholder="Add cuisine..."
                  value={newCuisine}
                  onChange={(e) => setNewCuisine(e.target.value)}
                  className="h-9 text-xs"
                />
                <Button type="submit" size="iconSm">
                  <Plus className="size-4" />
                </Button>
              </form>
              <div className="space-y-1.5 max-h-80 overflow-y-auto">
                {cuisines.map((c, i) => (
                  <div
                    key={c._id || i}
                    className="flex items-center justify-between rounded-xl border border-[#e2ece8] bg-white px-3 py-2 text-xs"
                  >
                    <span className="font-medium text-slate-800">{c.name}</span>
                    <button
                      type="button"
                      onClick={() => deleteMasterItem('cuisines', c, setCuisines)}
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Dietary Tags */}
            <div className="rounded-2xl border border-[#e2ece8] bg-[#fafdfc] p-4 space-y-3.5">
              <div className="flex items-center gap-2 text-sm font-bold text-emerald-700">
                <Tag className="size-4" />
                <span>Dietary Tags</span>
              </div>
              <form onSubmit={addDietary} className="flex gap-2">
                <Input
                  placeholder="Add dietary tag..."
                  value={newDietary}
                  onChange={(e) => setNewDietary(e.target.value)}
                  className="h-9 text-xs"
                />
                <Button type="submit" size="iconSm">
                  <Plus className="size-4" />
                </Button>
              </form>
              <div className="space-y-1.5 max-h-80 overflow-y-auto">
                {dietaryTypes.map((d, i) => (
                  <div
                    key={d._id || i}
                    className="flex items-center justify-between rounded-xl border border-[#e2ece8] bg-white px-3 py-2 text-xs"
                  >
                    <span className="font-medium text-slate-800">{d.name}</span>
                    <button
                      type="button"
                      onClick={() => deleteMasterItem('dietary-types', d, setDietaryTypes)}
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Cancellation Reasons */}
            <div className="rounded-2xl border border-[#e2ece8] bg-[#fafdfc] p-4 space-y-3.5">
              <div className="flex items-center gap-2 text-sm font-bold text-rose-700">
                <AlertTriangle className="size-4" />
                <span>Cancellation Reasons</span>
              </div>
              <form onSubmit={addReason} className="flex gap-2">
                <Input
                  placeholder="Add reason..."
                  value={newReason}
                  onChange={(e) => setNewReason(e.target.value)}
                  className="h-9 text-xs"
                />
                <Button type="submit" size="iconSm" variant="destructive">
                  <Plus className="size-4" />
                </Button>
              </form>
              <div className="space-y-1.5 max-h-80 overflow-y-auto">
                {cancelReasons.map((r, i) => (
                  <div
                    key={r._id || i}
                    className="flex items-center justify-between rounded-xl border border-[#e2ece8] bg-white px-3 py-2 text-xs"
                  >
                    <span className="font-medium text-slate-700">{r.name}</span>
                    <button
                      type="button"
                      onClick={() => deleteMasterItem('cancellation-reasons', r, setCancelReasons)}
                      className="text-slate-400 hover:text-rose-600 ml-2 cursor-pointer"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
