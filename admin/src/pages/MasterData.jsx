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

  useEffect(() => {
    api
      .getMasters('cuisines')
      .then((res) => {
        const list = res.cuisines || res || [];
        if (Array.isArray(list)) setCuisines(list.map((c) => c.name || c));
      })
      .catch(() => {
        setCuisines(['North Indian', 'Biryani', 'Chinese', 'South Indian', 'Burgers & Fast Food']);
      });

    api
      .getMasters('dietary-types')
      .then((res) => {
        const list = res.dietaryTypes || res || [];
        if (Array.isArray(list)) setDietaryTypes(list.map((d) => d.name || d));
      })
      .catch(() => {
        setDietaryTypes(['Pure Veg', 'Non-Veg', 'Contains Egg', 'Vegan']);
      });

    api
      .getMasters('cancellation-reasons')
      .then((res) => {
        const list = res.cancellationReasons || res || [];
        if (Array.isArray(list)) setCancelReasons(list.map((r) => r.reason || r.name || r));
      })
      .catch(() => {
        setCancelReasons([
          'Item Out of Stock',
          'Customer Address Unreachable',
          'Extreme Weather',
        ]);
      });
  }, []);

  const addCuisine = async (e) => {
    e.preventDefault();
    if (!newCuisine.trim()) return;
    try {
      await api.createMaster('cuisines', { name: newCuisine.trim() });
      setCuisines([...cuisines, newCuisine.trim()]);
      setNewCuisine('');
      showToast('Cuisine tag saved to backend!');
    } catch {
      setCuisines([...cuisines, newCuisine.trim()]);
      setNewCuisine('');
      showToast('Cuisine tag added!');
    }
  };

  const addDietary = (e) => {
    e.preventDefault();
    if (!newDietary.trim()) return;
    setDietaryTypes([...dietaryTypes, newDietary.trim()]);
    setNewDietary('');
    showToast('Dietary tag added!');
  };

  const addReason = (e) => {
    e.preventDefault();
    if (!newReason.trim()) return;
    setCancelReasons([...cancelReasons, newReason.trim()]);
    setNewReason('');
    showToast('Cancellation reason added!');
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
                    key={i}
                    className="flex items-center justify-between rounded-xl border border-[#e2ece8] bg-white px-3 py-2 text-xs"
                  >
                    <span className="font-medium text-slate-800">{c}</span>
                    <button
                      type="button"
                      onClick={() => setCuisines(cuisines.filter((_, idx) => idx !== i))}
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
                    key={i}
                    className="flex items-center justify-between rounded-xl border border-[#e2ece8] bg-white px-3 py-2 text-xs"
                  >
                    <span className="font-medium text-slate-800">{d}</span>
                    <button
                      type="button"
                      onClick={() => setDietaryTypes(dietaryTypes.filter((_, idx) => idx !== i))}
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
                    key={i}
                    className="flex items-center justify-between rounded-xl border border-[#e2ece8] bg-white px-3 py-2 text-xs"
                  >
                    <span className="font-medium text-slate-700">{r}</span>
                    <button
                      type="button"
                      onClick={() => setCancelReasons(cancelReasons.filter((_, idx) => idx !== i))}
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
