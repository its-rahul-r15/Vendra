import { useEffect, useState } from 'react';
import {
  Building2,
  ImagePlus,
  Landmark,
  MapPin,
  Save,
  ShieldCheck,
  Store,
} from 'lucide-react';
import { vendorsApi } from '@/api';
import { useUiStore } from '@/stores/ui.store';
import { resolveImage } from '@/utils/media';

const INPUT_CLASS =
  'w-full rounded-xl border border-[#d5e3de] bg-white px-3.5 py-2.5 text-xs font-medium text-slate-800 outline-none placeholder:text-slate-400 focus:border-[#0d9488] focus:ring-2 focus:ring-[#0d9488]/15 transition';

const LABEL_CLASS = 'mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500';

export function SellerSettingsTab({ vendor, onUpdated }) {
  const toast = useUiStore((s) => s.toast);

  const [form, setForm] = useState({
    name: '',
    description: '',
    isOpen: true,
    phone: '',
    email: '',
    logo: '',
    banner: '',
    line1: '',
    city: '',
    state: '',
    pincode: '',
    shippingPolicy: '',
    acceptsReturns: true,
    returnWindowDays: '7',
    returnPolicy: '',
    panNumber: '',
    gstNumber: '',
    bankAccountName: '',
    bankAccountNumber: '',
    bankIfsc: '',
    upiId: '',
  });
  const [saving, setSaving] = useState(false);
  const [uploadingField, setUploadingField] = useState('');

  useEffect(() => {
    if (!vendor) return;
    setForm({
      name: vendor.name || '',
      description: vendor.description || '',
      isOpen: vendor.isOpen !== false,
      phone: vendor.contact?.phone || '',
      email: vendor.contact?.email || '',
      logo: vendor.images?.logo || '',
      banner: vendor.images?.banner || '',
      line1: vendor.address?.line1 || '',
      city: vendor.address?.city || '',
      state: vendor.address?.state || '',
      pincode: vendor.address?.pincode || '',
      shippingPolicy: vendor.policies?.shippingPolicy || '',
      acceptsReturns: vendor.policies?.acceptsReturns !== false,
      returnWindowDays: String(vendor.policies?.returnWindowDays ?? 7),
      returnPolicy: vendor.policies?.returnPolicy || '',
      panNumber: vendor.kyc?.panNumber || '',
      gstNumber: vendor.kyc?.gstNumber || '',
      bankAccountName: vendor.kyc?.bankAccountName || '',
      bankAccountNumber: vendor.kyc?.bankAccountLast4
        ? `****${vendor.kyc.bankAccountLast4}`
        : '',
      bankIfsc: vendor.kyc?.bankIfsc || '',
      upiId: vendor.kyc?.upiId || '',
    });
  }, [vendor]);

  async function handleUpload(field, e) {
    const file = e.target.files?.[0];
    if (!file || !vendor?._id) return;
    setUploadingField(field);
    try {
      const res = await vendorsApi.uploadMedia(file, vendor._id);
      if (res?.url) {
        setForm((prev) => ({ ...prev, [field]: res.url }));
        toast('Image uploaded', 'success');
      }
    } catch (err) {
      toast(err.message || 'Upload failed', 'error');
    } finally {
      setUploadingField('');
      e.target.value = '';
    }
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim(),
        isOpen: form.isOpen,
        contact: { phone: form.phone.trim(), email: form.email.trim() },
        images: { logo: form.logo.trim(), banner: form.banner.trim() },
        address: {
          line1: form.line1.trim(),
          city: form.city.trim(),
          state: form.state.trim(),
          pincode: form.pincode.trim(),
        },
        policies: {
          shippingPolicy: form.shippingPolicy.trim(),
          acceptsReturns: form.acceptsReturns,
          returnWindowDays: Number(form.returnWindowDays) || 0,
          returnPolicy: form.returnPolicy.trim(),
        },
        kyc: {
          panNumber: form.panNumber.trim().toUpperCase(),
          gstNumber: form.gstNumber.trim().toUpperCase(),
          bankAccountName: form.bankAccountName.trim(),
          ...(form.bankAccountNumber.trim() && !form.bankAccountNumber.trim().startsWith('*')
            ? { bankAccountNumber: form.bankAccountNumber.trim() }
            : {}),
          bankIfsc: form.bankIfsc.trim().toUpperCase(),
          upiId: form.upiId.trim(),
        },
      };
      const updated = await vendorsApi.updateSettings(payload, vendor._id);
      toast('Store settings saved', 'success');
      onUpdated?.(updated);
    } catch (err) {
      toast(err.message || 'Could not update settings', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSave} className="space-y-5">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#e2ece8] bg-white p-5 sm:p-6 shadow-xs">
        <div>
          <h2 className="text-lg font-extrabold tracking-tight text-slate-900">
            Store Settings &amp; KYC
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Update storefront branding, warehouse pickup address, policies, and payout details
          </p>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-full bg-[#044e4a] px-5 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#06635e] disabled:opacity-50"
        >
          <Save className="h-3.5 w-3.5" />
          {saving ? 'Saving Changes...' : 'Save Store Settings'}
        </button>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        {/* Store Profile */}
        <section className="rounded-3xl border border-[#e2ece8] bg-white p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#eefaf6] text-[#044e4a]">
                <Store className="h-4 w-4" />
              </span>
              <h3 className="text-sm font-extrabold text-slate-900">Store Profile</h3>
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#d5e3de] bg-[#f7fbfa] px-3 py-1.5 text-xs font-bold text-slate-700">
              <input
                type="checkbox"
                checked={form.isOpen}
                onChange={(e) => setForm({ ...form, isOpen: e.target.checked })}
                className="accent-[#044e4a]"
              />
              <span className={form.isOpen ? 'text-[#047857]' : 'text-slate-500'}>
                {form.isOpen ? 'Store Open' : 'Store Closed'}
              </span>
            </label>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className={LABEL_CLASS}>Store Name</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className={INPUT_CLASS}
                placeholder="e.g. Style Hub India"
              />
            </div>

            <div className="sm:col-span-2">
              <label className={LABEL_CLASS}>About Your Store</label>
              <textarea
                rows={3}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className={INPUT_CLASS}
                placeholder="Describe what your store specializes in..."
              />
            </div>

            <div>
              <label className={LABEL_CLASS}>Support Phone</label>
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className={INPUT_CLASS}
                placeholder="+91 98XXXXXXXX"
              />
            </div>

            <div>
              <label className={LABEL_CLASS}>Support Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className={INPUT_CLASS}
                placeholder="support@store.com"
              />
            </div>
          </div>

          {/* Branding Media */}
          <div className="grid gap-4 pt-2 sm:grid-cols-2">
            <div className="rounded-2xl border border-[#e2ece8] bg-[#f7fbfa] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">Store Logo</span>
                <label className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-white border border-[#d5e3de] px-2.5 py-1 text-[11px] font-bold text-[#044e4a] hover:bg-[#eefaf6]">
                  <ImagePlus className="h-3 w-3" />
                  {uploadingField === 'logo' ? 'Uploading...' : 'Upload'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleUpload('logo', e)}
                  />
                </label>
              </div>
              {form.logo && (
                <img
                  src={resolveImage(form.logo)}
                  alt="Store logo"
                  className="h-16 w-16 rounded-2xl border border-[#e2ece8] bg-white object-cover"
                />
              )}
              <input
                value={form.logo}
                onChange={(e) => setForm({ ...form, logo: e.target.value })}
                placeholder="Logo URL"
                className={INPUT_CLASS}
              />
            </div>

            <div className="rounded-2xl border border-[#e2ece8] bg-[#f7fbfa] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">Store Banner</span>
                <label className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-white border border-[#d5e3de] px-2.5 py-1 text-[11px] font-bold text-[#044e4a] hover:bg-[#eefaf6]">
                  <ImagePlus className="h-3 w-3" />
                  {uploadingField === 'banner' ? 'Uploading...' : 'Upload'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleUpload('banner', e)}
                  />
                </label>
              </div>
              {form.banner && (
                <img
                  src={resolveImage(form.banner)}
                  alt="Store banner"
                  className="h-16 w-full rounded-xl border border-[#e2ece8] bg-white object-cover"
                />
              )}
              <input
                value={form.banner}
                onChange={(e) => setForm({ ...form, banner: e.target.value })}
                placeholder="Banner URL"
                className={INPUT_CLASS}
              />
            </div>
          </div>
        </section>

        {/* Pickup Address & Policies */}
        <div className="space-y-5">
          <section className="rounded-3xl border border-[#e2ece8] bg-white p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#eefaf6] text-[#044e4a]">
                <MapPin className="h-4 w-4" />
              </span>
              <h3 className="text-sm font-extrabold text-slate-900">
                Store Pickup Address
              </h3>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className={LABEL_CLASS}>Address Line</label>
                <input
                  value={form.line1}
                  onChange={(e) => setForm({ ...form, line1: e.target.value })}
                  className={INPUT_CLASS}
                  placeholder="Shop / Warehouse no., Street"
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>City</label>
                <input
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>State</label>
                <input
                  value={form.state}
                  onChange={(e) => setForm({ ...form, state: e.target.value })}
                  className={INPUT_CLASS}
                />
              </div>
              <div className="sm:col-span-2">
                <label className={LABEL_CLASS}>Pincode</label>
                <input
                  value={form.pincode}
                  onChange={(e) => setForm({ ...form, pincode: e.target.value })}
                  className={INPUT_CLASS}
                  placeholder="6-digit PIN"
                />
              </div>
            </div>
          </section>

          <section className="rounded-3xl border border-[#e2ece8] bg-white p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#eefaf6] text-[#044e4a]">
                  <ShieldCheck className="h-4 w-4" />
                </span>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Shipping &amp; Return Policies
                </h3>
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#d5e3de] bg-[#f7fbfa] px-3 py-1.5 text-xs font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={form.acceptsReturns}
                  onChange={(e) =>
                    setForm({ ...form, acceptsReturns: e.target.checked })
                  }
                  className="accent-[#044e4a]"
                />
                Accepts Returns
              </label>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className={LABEL_CLASS}>Shipping Policy</label>
                <input
                  value={form.shippingPolicy}
                  onChange={(e) =>
                    setForm({ ...form, shippingPolicy: e.target.value })
                  }
                  className={INPUT_CLASS}
                  placeholder="e.g. Ships within 24 hours via courier"
                />
              </div>

              <div>
                <label className={LABEL_CLASS}>Return Window (Days)</label>
                <input
                  type="number"
                  min={0}
                  max={30}
                  value={form.returnWindowDays}
                  onChange={(e) =>
                    setForm({ ...form, returnWindowDays: e.target.value })
                  }
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label className={LABEL_CLASS}>Return Policy Note</label>
                <input
                  value={form.returnPolicy}
                  onChange={(e) =>
                    setForm({ ...form, returnPolicy: e.target.value })
                  }
                  className={INPUT_CLASS}
                  placeholder="Unused with original tags"
                />
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* KYC & Bank Payout Details */}
      <section className="rounded-3xl border border-[#e2ece8] bg-white p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#eefaf6] text-[#044e4a]">
              <Landmark className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                KYC &amp; Bank Payout Details
              </h3>
              <p className="text-[11px] text-slate-500">
                Tax registration and verified bank account for weekly settlements
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#eefaf6] px-3 py-1 text-[11px] font-bold text-[#044e4a]">
            <Building2 className="h-3.5 w-3.5" />
            Encrypted Payout Vault
          </span>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className={LABEL_CLASS}>PAN Number</label>
            <input
              value={form.panNumber}
              onChange={(e) => setForm({ ...form, panNumber: e.target.value })}
              className={`${INPUT_CLASS} uppercase font-mono`}
              placeholder="ABCDE1234F"
            />
          </div>
          <div>
            <label className={LABEL_CLASS}>GSTIN (Optional)</label>
            <input
              value={form.gstNumber}
              onChange={(e) => setForm({ ...form, gstNumber: e.target.value })}
              className={`${INPUT_CLASS} uppercase font-mono`}
              placeholder="27ABCDE1234F1Z5"
            />
          </div>
          <div>
            <label className={LABEL_CLASS}>Account Holder Name</label>
            <input
              value={form.bankAccountName}
              onChange={(e) =>
                setForm({ ...form, bankAccountName: e.target.value })
              }
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className={LABEL_CLASS}>Bank Account Number</label>
            <input
              value={form.bankAccountNumber}
              onChange={(e) =>
                setForm({ ...form, bankAccountNumber: e.target.value })
              }
              className={`${INPUT_CLASS} font-mono`}
              placeholder="Re-enter to change"
            />
          </div>
          <div>
            <label className={LABEL_CLASS}>IFSC Code</label>
            <input
              value={form.bankIfsc}
              onChange={(e) => setForm({ ...form, bankIfsc: e.target.value })}
              className={`${INPUT_CLASS} uppercase font-mono`}
              placeholder="HDFC0001234"
            />
          </div>
          <div>
            <label className={LABEL_CLASS}>UPI ID (Optional)</label>
            <input
              value={form.upiId}
              onChange={(e) => setForm({ ...form, upiId: e.target.value })}
              className={INPUT_CLASS}
              placeholder="merchant@okicici"
            />
          </div>
        </div>
      </section>
    </form>
  );
}
