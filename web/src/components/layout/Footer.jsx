import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { feedApi } from '@/api'

export function Footer() {
  const [company, setCompany] = useState({
    brandName: 'vendra',
    email: '',
    address: '',
    socials: {},
  })

  useEffect(() => {
    let active = true
    feedApi
      .config()
      .then((data) => {
        if (!active) return
        if (data?.companyInfo) {
          setCompany((prev) => ({
            ...prev,
            ...data.companyInfo,
            socials: { ...prev.socials, ...(data.companyInfo.socials || {}) },
          }))
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  return (
    <footer className="mt-auto bg-white border-t border-slate-100 text-slate-700 py-8">
      <div className="container-app space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <span className="text-lg font-black tracking-tight text-slate-900">
              {company.brandName || 'vendra'}
            </span>
            {company.email ? (
              <div>
                <a
                  href={`mailto:${company.email}`}
                  className="text-sm font-semibold text-slate-700 hover:text-[#2874f0] hover:underline"
                >
                  {company.email}
                </a>
              </div>
            ) : null}
            {company.address ? (
              <p className="text-xs text-slate-500 max-w-xs whitespace-pre-line">
                {company.address}
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-6 text-sm font-semibold text-slate-700">
            <Link to="/categories" className="hover:text-[#2874f0]">
              Categories
            </Link>
            <Link to="/shops" className="hover:text-[#2874f0]">
              Stores
            </Link>
            <Link to="/orders" className="hover:text-[#2874f0]">
              Orders
            </Link>
            <Link to="/account" className="hover:text-[#2874f0]">
              Account
            </Link>
            <Link to="/vendor/dashboard" className="text-[#2874f0] hover:underline">
              Seller Portal
            </Link>
          </div>
        </div>

        <div className="pt-5 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <span>
            © {new Date().getFullYear()} {company.brandName || 'Vendra'}
          </span>
          <div className="flex items-center gap-4">
            <Link to="/categories" className="hover:text-slate-800">
              Terms
            </Link>
            <Link to="/categories" className="hover:text-slate-800">
              Privacy Policy
            </Link>
          </div>
        </div>
      </div>
    </footer>
  )
}
