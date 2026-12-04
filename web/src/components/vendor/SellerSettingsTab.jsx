import { useEffect, useState } from 'react'
import { ImagePlus, Save } from 'lucide-react'
import { vendorsApi } from '@/api'
import { useUiStore } from '@/stores/ui.store'
import { resolveImage } from '@/utils/media'

export function SellerSettingsTab({ vendor, onUpdated }) {
  const toast = useUiStore((s) => s.toast)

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
  })
  const [saving, setSaving] = useState(false)
  const [uploadingField, setUploadingField] = useState('')

  useEffect(() => {
    if (!vendor) return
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
      bankAccountNumber: vendor.kyc?.bankAccountLast4 ? `****${vendor.kyc.bankAccountLast4}` : '',
      bankIfsc: vendor.kyc?.bankIfsc || '',
      upiId: vendor.kyc?.upiId || '',
    })
  }, [vendor])

  async function handleUpload(field, e) {
    const file = e.target.files?.[0]
    if (!file || !vendor?._id) return
    setUploadingField(field)
    try {
      const res = await vendorsApi.uploadMedia(file, vendor._id)
      if (res?.url) {
        setForm((prev) => ({ ...prev, [field]: res.url }))
        toast('Image uploaded', 'success')
      }
    } catch (err) {
      toast(err.message || 'Upload failed', 'error')
    } finally {
      setUploadingField('')
      e.target.value = ''
    }
  }

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)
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
          bankAccountNumber: form.bankAccountNumber.trim(),
          bankIfsc: form.bankIfsc.trim().toUpperCase(),
          upiId: form.upiId.trim(),
        },
      }
      const updated = await vendorsApi.updateSettings(payload, vendor._id)
      toast('Store settings saved', 'success')
      onUpdated?.(updated)
    } catch (err) {
      toast(err.message || 'Could not update settings', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSave} className="max-w-3xl space-y-6 animate-rise">
      {/* Store Profile */}
      <div className="rounded-3xl bg-white p-6 sm:p-8 shadow-[0_6px_24px_-12px_rgba(18,11,13,0.08)] space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black uppercase tracking-wider text-[#120b0d]">Store Profile</h3>
          <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={form.isOpen}
              onChange={(e) => setForm({ ...form, isOpen: e.target.checked })}
            />
            <span>{form.isOpen ? 'Store Open' : 'Store Closed'}</span>
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="text-xs font-bold text-[#120b0d]">Store Name</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="mt-1 w-full rounded-xl bg-[#f7f6f3] px-3.5 py-2.5 text-xs font-semibold outline-none"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-[#120b0d]">Support Phone</label>
            <input
              type="tel"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="mt-1 w-full rounded-xl bg-[#f7f6f3] px-3.5 py-2.5 text-xs font-semibold outline-none"
            />
          </div>
        </div>

        <div>
          <label className="text-xs font-bold text-[#120b0d]">Description</label>
          <textarea
            rows={2}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="mt-1 w-full rounded-xl bg-[#f7f6f3] px-3.5 py-2.5 text-xs font-medium outline-none"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-[#120b0d]">Store Logo</label>
              <label className="text-[11px] font-bold text-[#990024] cursor-pointer inline-flex items-center gap-1">
                <ImagePlus className="size-3" />
                <span>{uploadingField === 'logo' ? 'Uploading…' : 'Upload'}</span>
                <input type="file" accept="image/*" onChange={(e) => handleUpload('logo', e)} className="hidden" />
              </label>
            </div>
            <div className="mt-1 flex items-center gap-3">
              {form.logo ? (
                <img src={resolveImage(form.logo)} alt="Logo" className="size-10 rounded-xl object-cover bg-[#f7f6f3]" />
              ) : null}
              <input
                type="url"
                value={form.logo}
                onChange={(e) => setForm({ ...form, logo: e.target.value })}
                placeholder="https://..."
                className="flex-1 rounded-xl bg-[#f7f6f3] px-3 py-2 text-xs font-medium outline-none"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-[#120b0d]">Store Banner</label>
              <label className="text-[11px] font-bold text-[#990024] cursor-pointer inline-flex items-center gap-1">
                <ImagePlus className="size-3" />
                <span>{uploadingField === 'banner' ? 'Uploading…' : 'Upload'}</span>
                <input type="file" accept="image/*" onChange={(e) => handleUpload('banner', e)} className="hidden" />
              </label>
            </div>
            <input
              type="url"
              value={form.banner}
              onChange={(e) => setForm({ ...form, banner: e.target.value })}
              placeholder="https://..."
              className="mt-1 w-full rounded-xl bg-[#f7f6f3] px-3 py-2 text-xs font-medium outline-none"
            />
          </div>
        </div>
      </div>

      {/* Policies */}
      <div className="rounded-3xl bg-white p-6 sm:p-8 shadow-[0_6px_24px_-12px_rgba(18,11,13,0.08)] space-y-4">
        <h3 className="text-sm font-black uppercase tracking-wider text-[#120b0d]">Shipping & Return Policy</h3>
        <div>
          <label className="text-xs font-bold text-[#120b0d]">Shipping Policy</label>
          <textarea
            rows={2}
            value={form.shippingPolicy}
            onChange={(e) => setForm({ ...form, shippingPolicy: e.target.value })}
            className="mt-1 w-full rounded-xl bg-[#f7f6f3] px-3.5 py-2.5 text-xs font-medium outline-none"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2 items-center">
          <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={form.acceptsReturns}
              onChange={(e) => setForm({ ...form, acceptsReturns: e.target.checked })}
            />
            <span>Accept Customer Returns</span>
          </label>
          <div>
            <label className="text-xs font-bold text-[#120b0d]">Return Window (Days)</label>
            <input
              type="number"
              min="0"
              max="60"
              value={form.returnWindowDays}
              onChange={(e) => setForm({ ...form, returnWindowDays: e.target.value })}
              className="mt-1 w-full rounded-xl bg-[#f7f6f3] px-3.5 py-2 text-xs font-semibold outline-none"
            />
          </div>
        </div>

        <div>
          <label className="text-xs font-bold text-[#120b0d]">Return Terms</label>
          <textarea
            rows={2}
            value={form.returnPolicy}
            onChange={(e) => setForm({ ...form, returnPolicy: e.target.value })}
            className="mt-1 w-full rounded-xl bg-[#f7f6f3] px-3.5 py-2.5 text-xs font-medium outline-none"
          />
        </div>
      </div>

      {/* KYC & Bank */}
      <div className="rounded-3xl bg-white p-6 sm:p-8 shadow-[0_6px_24px_-12px_rgba(18,11,13,0.08)] space-y-4">
        <h3 className="text-sm font-black uppercase tracking-wider text-[#120b0d]">KYC & Bank Details</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="text-xs font-bold text-[#120b0d]">GSTIN</label>
            <input
              type="text"
              value={form.gstNumber}
              onChange={(e) => setForm({ ...form, gstNumber: e.target.value.toUpperCase() })}
              className="mt-1 w-full rounded-xl bg-[#f7f6f3] px-3.5 py-2.5 text-xs font-semibold outline-none"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-[#120b0d]">PAN</label>
            <input
              type="text"
              value={form.panNumber}
              onChange={(e) => setForm({ ...form, panNumber: e.target.value.toUpperCase() })}
              className="mt-1 w-full rounded-xl bg-[#f7f6f3] px-3.5 py-2.5 text-xs font-semibold outline-none"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-[#120b0d]">Bank Account Holder</label>
            <input
              type="text"
              value={form.bankAccountName}
              onChange={(e) => setForm({ ...form, bankAccountName: e.target.value })}
              className="mt-1 w-full rounded-xl bg-[#f7f6f3] px-3.5 py-2.5 text-xs font-semibold outline-none"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-[#120b0d]">Account Number</label>
            <input
              type="text"
              value={form.bankAccountNumber}
              onChange={(e) => setForm({ ...form, bankAccountNumber: e.target.value })}
              placeholder="Enter full number to update"
              className="mt-1 w-full rounded-xl bg-[#f7f6f3] px-3.5 py-2.5 text-xs font-semibold outline-none"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-[#120b0d]">IFSC Code</label>
            <input
              type="text"
              value={form.bankIfsc}
              onChange={(e) => setForm({ ...form, bankIfsc: e.target.value.toUpperCase() })}
              className="mt-1 w-full rounded-xl bg-[#f7f6f3] px-3.5 py-2.5 text-xs font-semibold outline-none"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-[#120b0d]">UPI ID (Optional)</label>
            <input
              type="text"
              value={form.upiId}
              onChange={(e) => setForm({ ...form, upiId: e.target.value })}
              className="mt-1 w-full rounded-xl bg-[#f7f6f3] px-3.5 py-2.5 text-xs font-semibold outline-none"
            />
          </div>
        </div>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="inline-flex items-center gap-2 rounded-2xl bg-[#120b0d] hover:bg-[#990024] text-white px-6 py-3 text-xs font-bold uppercase tracking-wider transition shadow-sm cursor-pointer disabled:opacity-50"
      >
        <Save className="size-4" />
        <span>{saving ? 'Saving…' : 'Save Store Settings'}</span>
      </button>
    </form>
  )
}
