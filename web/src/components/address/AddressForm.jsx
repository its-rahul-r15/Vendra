import { useState } from 'react'
import { getStates, getDistricts, getCities } from '@/data/indiaLocations'
import { validatePincode, validateRequired } from '@/utils/validators'

const LABELS = ['Home', 'Work', 'Other']

export function AddressForm({
  onSubmit,
  onCancel,
  submitting = false,
  submitLabel = 'Save Address',
}) {
  const [form, setForm] = useState({
    label: 'Home',
    state: '',
    district: '',
    city: '',
    pincode: '',
    line1: '',
    line2: '',
  })
  const [errors, setErrors] = useState({})

  const states = getStates()
  const districts = getDistricts(form.state)
  const cities = getCities(form.state, form.district)

  function handleStateChange(nextState) {
    const nextDistricts = getDistricts(nextState)
    const autoDistrict = nextDistricts.length === 1 ? nextDistricts[0] : ''
    const nextCities = autoDistrict ? getCities(nextState, autoDistrict) : []
    const autoCity = nextCities.length === 1 ? nextCities[0] : ''

    setForm((prev) => ({
      ...prev,
      state: nextState,
      district: autoDistrict,
      city: autoCity,
    }))
    setErrors((prev) => ({ ...prev, state: '', district: '', city: '' }))
  }

  function handleDistrictChange(nextDistrict) {
    const nextCities = getCities(form.state, nextDistrict)
    const autoCity = nextCities.length === 1 ? nextCities[0] : ''

    setForm((prev) => ({
      ...prev,
      district: nextDistrict,
      city: autoCity,
    }))
    setErrors((prev) => ({ ...prev, district: '', city: '' }))
  }

  function handleSubmit(e) {
    e.preventDefault()
    const nextErrors = {}

    if (!form.state) nextErrors.state = 'Please select a state'
    if (!form.district) nextErrors.district = 'Please select a district'
    if (!form.city) nextErrors.city = 'Please select a city'

    const pinErr = validatePincode(form.pincode)
    if (pinErr) nextErrors.pincode = pinErr

    const lineErr = validateRequired(form.line1, 'House / Street address')
    if (lineErr) nextErrors.line1 = lineErr

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    onSubmit({
      label: form.label,
      state: form.state,
      district: form.district,
      city: form.city,
      pincode: form.pincode.trim(),
      line1: form.line1.trim(),
      line2: form.line2.trim(),
    })
  }

  const selectClass =
    'mt-1 w-full rounded-lg bg-white border border-slate-300 px-3 py-2.5 text-xs sm:text-sm font-semibold text-slate-900 outline-none focus:border-[#2874f0] disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed'
  const inputClass =
    'mt-1 w-full rounded-lg bg-white border border-slate-300 px-3 py-2.5 text-xs sm:text-sm font-semibold text-slate-900 outline-none focus:border-[#2874f0]'

  return (
    <form onSubmit={handleSubmit} className="space-y-3.5">
      <div>
        <label className="text-xs font-bold text-slate-800">Address Type</label>
        <div className="mt-1.5 flex flex-wrap gap-2">
          {LABELS.map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => setForm((prev) => ({ ...prev, label: l }))}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                form.label === l
                  ? 'bg-[#2874f0] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {l}
            </button>
          ))}
        </div>
      </div>

      {/* Cascading State -> District */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="text-xs font-bold text-slate-800">
            State <span className="text-rose-500">*</span>
          </label>
          <select
            value={form.state}
            onChange={(e) => handleStateChange(e.target.value)}
            className={selectClass}
          >
            <option value="">Select State</option>
            {states.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
          {errors.state ? <p className="text-[11px] text-rose-600 mt-1">{errors.state}</p> : null}
        </div>

        <div>
          <label className="text-xs font-bold text-slate-800">
            District <span className="text-rose-500">*</span>
          </label>
          <select
            value={form.district}
            disabled={!form.state}
            onChange={(e) => handleDistrictChange(e.target.value)}
            className={selectClass}
          >
            <option value="">
              {form.state ? 'Select District' : 'Select State first'}
            </option>
            {districts.map((dist) => (
              <option key={dist} value={dist}>
                {dist}
              </option>
            ))}
          </select>
          {errors.district ? (
            <p className="text-[11px] text-rose-600 mt-1">{errors.district}</p>
          ) : null}
        </div>
      </div>

      {/* Cascading City -> Pincode */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="text-xs font-bold text-slate-800">
            City / Town <span className="text-rose-500">*</span>
          </label>
          <select
            value={form.city}
            disabled={!form.district}
            onChange={(e) => {
              setForm((prev) => ({ ...prev, city: e.target.value }))
              setErrors((prev) => ({ ...prev, city: '' }))
            }}
            className={selectClass}
          >
            <option value="">
              {form.district ? 'Select City / Town' : 'Select District first'}
            </option>
            {cities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          {errors.city ? <p className="text-[11px] text-rose-600 mt-1">{errors.city}</p> : null}
        </div>

        <div>
          <label className="text-xs font-bold text-slate-800">
            Pincode <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            inputMode="numeric"
            maxLength={6}
            value={form.pincode}
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, '').slice(0, 6)
              setForm((prev) => ({ ...prev, pincode: digits }))
              setErrors((prev) => ({ ...prev, pincode: '' }))
            }}
            placeholder="6-digit pincode"
            className={inputClass}
          />
          {errors.pincode ? (
            <p className="text-[11px] text-rose-600 mt-1">{errors.pincode}</p>
          ) : null}
        </div>
      </div>

      <div>
        <label className="text-xs font-bold text-slate-800">
          House / Flat No., Building, Street <span className="text-rose-500">*</span>
        </label>
        <input
          type="text"
          value={form.line1}
          onChange={(e) => {
            setForm((prev) => ({ ...prev, line1: e.target.value }))
            setErrors((prev) => ({ ...prev, line1: '' }))
          }}
          placeholder="e.g. Flat 302, Green View Apartments, MG Road"
          className={inputClass}
        />
        {errors.line1 ? <p className="text-[11px] text-rose-600 mt-1">{errors.line1}</p> : null}
      </div>

      <div>
        <label className="text-xs font-bold text-slate-800">
          Area / Landmark (Optional)
        </label>
        <input
          type="text"
          value={form.line2}
          onChange={(e) => setForm((prev) => ({ ...prev, line2: e.target.value }))}
          placeholder="e.g. Near City Mall"
          className={inputClass}
        />
      </div>

      <div className="pt-2 flex flex-col-reverse sm:flex-row gap-2.5">
        {onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 rounded-xl bg-slate-100 hover:bg-slate-200 py-2.5 text-xs font-bold text-slate-700 transition cursor-pointer"
          >
            Cancel
          </button>
        ) : null}
        <button
          type="submit"
          disabled={submitting}
          className="flex-1 rounded-xl bg-[#2874f0] hover:bg-blue-700 py-2.5 text-xs font-extrabold uppercase tracking-wider text-white transition cursor-pointer disabled:opacity-50"
        >
          {submitting ? 'Saving...' : submitLabel}
        </button>
      </div>
    </form>
  )
}
