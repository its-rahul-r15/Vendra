import React, { useState, useEffect } from 'react';
import { Tag, Plus, Trash2, Calendar } from 'lucide-react';
import { api } from '@/services/api';
import { useApp } from '@/context/AppContext';
import { formatPaise, rupeesToPaise } from '@/utils/formatters';
import { Pagination } from '@/components/common/Pagination';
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

export const Coupons = () => {
  const { showToast } = useApp();
  const [coupons, setCoupons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(9);
  const [formData, setFormData] = useState({
    code: '',
    discountType: 'PERCENTAGE',
    discountValue: 20,
    minOrderAmount: 299,
    maxDiscount: 100,
    expiresInDays: 30,
    description: '',
  });

  const loadCoupons = async () => {
    setLoading(true);
    try {
      const items = await api.getCoupons();
      setCoupons(Array.isArray(items) ? items : []);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCoupons();
  }, []);

  const handleToggle = async (id) => {
    try {
      await api.toggleCoupon(id);
      showToast('Coupon status updated!');
      setCoupons((prev) =>
        prev.map((c) => (c._id === id ? { ...c, isActive: !c.isActive } : c))
      );
    } catch (err) {
      showToast(`Failed to toggle coupon: ${err.message}`, 'error');
    }
  };

  const handleDelete = async (id) => {
    try {
      await api.deleteCoupon(id);
      showToast('Coupon deleted!');
      setCoupons((prev) => prev.filter((c) => c._id !== id));
    } catch (err) {
      showToast(`Failed to delete coupon: ${err.message}`, 'error');
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!formData.code.trim()) return;
    try {
      const expiry = new Date();
      expiry.setDate(expiry.getDate() + Number(formData.expiresInDays));

      const isPercent = formData.discountType === 'PERCENTAGE';
      await api.createCoupon({
        code: formData.code.trim().toUpperCase(),
        discountType: isPercent ? 'percent' : 'flat',
        value: isPercent ? Number(formData.discountValue) : rupeesToPaise(formData.discountValue),
        minOrderAmount: rupeesToPaise(formData.minOrderAmount),
        maxDiscount: isPercent ? rupeesToPaise(formData.maxDiscount) : undefined,
        expiresAt: expiry.toISOString(),
        description:
          formData.description ||
          (isPercent
            ? `${formData.discountValue}% OFF on orders above ₹${formData.minOrderAmount}`
            : `Flat ₹${formData.discountValue} OFF on orders above ₹${formData.minOrderAmount}`),
        isActive: true,
      });

      showToast(`Coupon ${formData.code.toUpperCase()} created successfully!`);
      setIsModalOpen(false);
      setFormData({
        code: '',
        discountType: 'PERCENTAGE',
        discountValue: 20,
        minOrderAmount: 299,
        maxDiscount: 100,
        expiresInDays: 30,
        description: '',
      });
      loadCoupons();
    } catch (err) {
      showToast(`Failed to create coupon: ${err.message}`, 'error');
    }
  };

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <CardTitle className="text-xl sm:text-2xl font-extrabold">
                Coupons &amp; Promo Codes
              </CardTitle>
              <CardDescription>
                Create and manage discount codes for web and mobile checkout
              </CardDescription>
            </div>
            <Button size="sm" onClick={() => setIsModalOpen(true)}>
              <Plus className="size-4" />
              <span>Create Promo Code</span>
            </Button>
          </div>
        </CardHeader>

        <CardContent>
          {loading ? (
            <p className="py-12 text-center text-xs text-slate-400">Loading coupons…</p>
          ) : coupons.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#d5e3de] py-14 text-center space-y-2">
              <Tag className="mx-auto size-9 text-slate-300" />
              <h4 className="text-sm font-bold text-slate-700">No Active Coupons Found</h4>
              <p className="text-xs text-slate-500">
                Click &ldquo;Create Promo Code&rdquo; to launch your first promotional offer.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {coupons.slice((page - 1) * pageSize, page * pageSize).map((coupon) => (
                <div
                  key={coupon._id}
                  className="rounded-2xl border border-[#e2ece8] bg-white p-5 flex flex-col justify-between gap-4 hover:border-[#bfd8d0] transition shadow-2xs"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-xl bg-[#e7f6f1] px-3 py-1 font-mono text-sm font-extrabold tracking-wider text-[#044e4a]">
                        {coupon.code}
                      </span>
                      <Badge variant={coupon.isActive ? 'success' : 'outline'}>
                        {coupon.isActive ? 'ACTIVE' : 'INACTIVE'}
                      </Badge>
                    </div>
                    <p className="text-xs font-medium text-slate-700">
                      {coupon.description || 'Special Discount Offer'}
                    </p>
                    <div className="space-y-1 text-[11px] text-slate-500 pt-1">
                      <p>
                        Min Order:{' '}
                        <strong className="text-slate-900">
                          {formatPaise(coupon.minOrderAmount)}
                        </strong>
                      </p>
                      {coupon.maxDiscount && (
                        <p>
                          Max Discount:{' '}
                          <strong className="text-slate-900">
                            {formatPaise(coupon.maxDiscount)}
                          </strong>
                        </p>
                      )}
                      {coupon.expiresAt && (
                        <p className="flex items-center gap-1">
                          <Calendar className="size-3" />
                          <span>Expires: {new Date(coupon.expiresAt).toLocaleDateString()}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-[#edf4f1] pt-3">
                    <div className="flex items-center gap-2">
                      <Switch
                        checked={Boolean(coupon.isActive)}
                        onCheckedChange={() => handleToggle(coupon._id)}
                        aria-label={`Toggle ${coupon.code}`}
                      />
                      <span className="text-xs font-semibold text-slate-600">
                        {coupon.isActive ? 'Live' : 'Paused'}
                      </span>
                    </div>
                    <Button
                      size="iconSm"
                      variant="ghost"
                      onClick={() => handleDelete(coupon._id)}
                      className="text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                      title="Delete Coupon"
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Pagination
        currentPage={page}
        totalItems={coupons.length}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
        pageSizeOptions={[6, 9, 18]}
      />

      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Promo Code</DialogTitle>
            <DialogDescription>Configure discount rules and validity period.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label>Coupon Code *</Label>
              <Input
                required
                placeholder="e.g. VENDRA50, WELCOME100"
                value={formData.code}
                onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                className="font-mono uppercase"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Discount Type</Label>
                <select
                  value={formData.discountType}
                  onChange={(e) => setFormData({ ...formData, discountType: e.target.value })}
                  className="flex h-10 w-full rounded-xl border border-[#d5e3de] bg-white px-3 text-sm text-slate-900 outline-none focus:border-[#0d9488]"
                >
                  <option value="PERCENTAGE">Percentage (%)</option>
                  <option value="FLAT">Flat Amount (₹)</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>
                  {formData.discountType === 'PERCENTAGE' ? 'Discount %' : 'Flat Off (₹)'}
                </Label>
                <Input
                  type="number"
                  value={formData.discountValue}
                  onChange={(e) => setFormData({ ...formData, discountValue: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Min Order Amount (₹)</Label>
                <Input
                  type="number"
                  value={formData.minOrderAmount}
                  onChange={(e) => setFormData({ ...formData, minOrderAmount: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Max Cap (₹)</Label>
                <Input
                  type="number"
                  value={formData.maxDiscount}
                  onChange={(e) => setFormData({ ...formData, maxDiscount: e.target.value })}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Validity (Days)</Label>
              <Input
                type="number"
                value={formData.expiresInDays}
                onChange={(e) => setFormData({ ...formData, expiresInDays: e.target.value })}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Offer Description</Label>
              <Input
                placeholder="e.g. 50% OFF up to ₹100 on orders above ₹299"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Publish Coupon</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};
