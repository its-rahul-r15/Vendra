import { useState, useRef, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Search,
  ShoppingCart,
  User,
  X,
  ChevronDown,
  Store,
  Layers,
  Package,
  LogOut,
  Tag,
} from 'lucide-react'
import { useAuthStore } from '@/stores/auth.store'
import { useCartStore } from '@/stores/cart.store'

export function Header() {
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
  const logout = useAuthStore((s) => s.logout)
  const itemCount = useCartStore((s) => s.itemCount)

  const [query, setQuery] = useState('')
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const [moreMenuOpen, setMoreMenuOpen] = useState(false)

  const userMenuRef = useRef(null)
  const moreMenuRef = useRef(null)

  useEffect(() => {
    function handleOutsideClick(e) {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setUserMenuOpen(false)
      }
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target)) {
        setMoreMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutsideClick)
    return () => document.removeEventListener('mousedown', handleOutsideClick)
  }, [])

  function handleSearch(e) {
    e.preventDefault()
    if (query.trim()) {
      navigate(`/search?q=${encodeURIComponent(query.trim())}`)
    } else {
      navigate('/search')
    }
  }

  return (
    <header className="sticky top-0 z-50 bg-white border-b border-slate-100">
      <div className="container-app py-2.5 sm:py-3">
        <div className="flex items-center justify-between gap-3 sm:gap-6">
          {/* Left: Brand Logo */}
          <Link to="/" className="flex items-center gap-2 shrink-0">
            <div className="size-8 rounded-lg bg-[#2874f0] text-white flex items-center justify-center font-black text-base">
              V
            </div>
            <span className="text-xl font-black tracking-tight text-slate-900">
              vendra
            </span>
          </Link>

          {/* Center-Left: Search Bar (Desktop) */}
          <form
            onSubmit={handleSearch}
            className="hidden md:flex flex-1 max-w-2xl items-center h-10 rounded-lg border border-sky-300 bg-[#f0f5ff]/70 px-3.5 transition-colors focus-within:bg-white focus-within:border-[#2874f0]"
          >
            <Search className="size-4 text-slate-500 shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search for Products, Brands and More"
              className="w-full bg-transparent px-3 text-sm font-medium text-slate-800 outline-none placeholder:text-slate-500"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="text-slate-400 hover:text-slate-700 cursor-pointer p-1"
                aria-label="Clear search"
              >
                <X className="size-3.5" />
              </button>
            ) : null}
          </form>

          {/* Right: Login, More, Cart */}
          <div className="flex items-center gap-1 sm:gap-3 shrink-0">
            <div className="relative" ref={userMenuRef}>
              {user ? (
                <button
                  type="button"
                  onClick={() => setUserMenuOpen((v) => !v)}
                  className="flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100 transition cursor-pointer"
                >
                  <span className="size-6 rounded-full bg-[#2874f0]/10 text-[#2874f0] flex items-center justify-center text-xs font-black">
                    {user.name?.[0]?.toUpperCase() || 'U'}
                  </span>
                  <span className="hidden sm:inline max-w-[100px] truncate">
                    {user.name?.split(' ')[0] || 'Account'}
                  </span>
                  <ChevronDown className="size-3.5 text-slate-500" />
                </button>
              ) : (
                <div className="flex items-center">
                  <Link
                    to="/login"
                    className="flex items-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-[#2874f0] hover:text-white transition"
                  >
                    <User className="size-4" />
                    <span>Login</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => setUserMenuOpen((v) => !v)}
                    className="hidden sm:grid place-items-center p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                    aria-label="Account menu"
                  >
                    <ChevronDown className="size-3.5" />
                  </button>
                </div>
              )}

              {userMenuOpen ? (
                <div className="absolute right-0 mt-2 w-52 rounded-xl bg-white border border-slate-200 shadow-lg py-1.5 z-50 text-sm">
                  {user ? (
                    <>
                      <Link
                        to="/account"
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2 text-slate-700 hover:bg-slate-50 hover:text-[#2874f0] font-medium"
                      >
                        <User className="size-4" />
                        <span>My Profile</span>
                      </Link>
                      <Link
                        to="/orders"
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2 text-slate-700 hover:bg-slate-50 hover:text-[#2874f0] font-medium"
                      >
                        <Package className="size-4" />
                        <span>Orders</span>
                      </Link>
                      <Link
                        to="/vendor/dashboard"
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2 text-slate-700 hover:bg-slate-50 hover:text-[#2874f0] font-medium"
                      >
                        <Store className="size-4" />
                        <span>Seller Portal</span>
                      </Link>
                      <div className="my-1 border-t border-slate-100" />
                      <button
                        type="button"
                        onClick={() => {
                          setUserMenuOpen(false)
                          logout()
                          navigate('/')
                        }}
                        className="flex w-full items-center gap-2.5 px-4 py-2 text-rose-600 hover:bg-rose-50 font-medium cursor-pointer"
                      >
                        <LogOut className="size-4" />
                        <span>Logout</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <Link
                        to="/login"
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center justify-between px-4 py-2.5 text-slate-800 hover:bg-slate-50 font-semibold border-b border-slate-100"
                      >
                        <span>New customer?</span>
                        <span className="text-[#2874f0] font-bold">Sign In</span>
                      </Link>
                      <Link
                        to="/orders"
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2 text-slate-700 hover:bg-slate-50 font-medium"
                      >
                        <Package className="size-4" />
                        <span>Orders</span>
                      </Link>
                      <Link
                        to="/vendor/register"
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2 text-slate-700 hover:bg-slate-50 font-medium"
                      >
                        <Store className="size-4" />
                        <span>Become a Seller</span>
                      </Link>
                    </>
                  )}
                </div>
              ) : null}
            </div>

            <div className="relative hidden sm:block" ref={moreMenuRef}>
              <button
                type="button"
                onClick={() => setMoreMenuOpen((v) => !v)}
                className="flex items-center gap-1 rounded-lg px-2.5 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100 transition cursor-pointer"
              >
                <span>More</span>
                <ChevronDown className="size-3.5 text-slate-500" />
              </button>

              {moreMenuOpen ? (
                <div className="absolute right-0 mt-2 w-48 rounded-xl bg-white border border-slate-200 shadow-lg py-1.5 z-50 text-sm">
                  <Link
                    to="/categories"
                    onClick={() => setMoreMenuOpen(false)}
                    className="flex items-center gap-2.5 px-4 py-2 text-slate-700 hover:bg-slate-50 hover:text-[#2874f0] font-medium"
                  >
                    <Layers className="size-4" />
                    <span>All Categories</span>
                  </Link>
                  <Link
                    to="/shops"
                    onClick={() => setMoreMenuOpen(false)}
                    className="flex items-center gap-2.5 px-4 py-2 text-slate-700 hover:bg-slate-50 hover:text-[#2874f0] font-medium"
                  >
                    <Store className="size-4" />
                    <span>Stores</span>
                  </Link>
                  <Link
                    to="/search?filter=deals"
                    onClick={() => setMoreMenuOpen(false)}
                    className="flex items-center gap-2.5 px-4 py-2 text-slate-700 hover:bg-slate-50 hover:text-[#2874f0] font-medium"
                  >
                    <Tag className="size-4" />
                    <span>Deals</span>
                  </Link>
                  <Link
                    to="/vendor/dashboard"
                    onClick={() => setMoreMenuOpen(false)}
                    className="flex items-center gap-2.5 px-4 py-2 text-slate-700 hover:bg-slate-50 hover:text-[#2874f0] font-medium"
                  >
                    <Store className="size-4" />
                    <span>Seller Portal</span>
                  </Link>
                </div>
              ) : null}
            </div>

            <Link
              to="/cart"
              aria-label="View Shopping Cart"
              className="relative flex items-center gap-2 rounded-lg px-2.5 sm:px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100 transition"
            >
              <div className="relative">
                <ShoppingCart className="size-5 text-slate-800" />
                {itemCount > 0 ? (
                  <span className="absolute -top-2 -right-2 grid min-w-4.5 h-4.5 place-items-center rounded-full bg-[#ff6161] px-1 text-[10px] font-black text-white">
                    {itemCount}
                  </span>
                ) : null}
              </div>
              <span className="hidden sm:inline">Cart</span>
            </Link>
          </div>
        </div>

        {/* Mobile Search Bar */}
        <form
          onSubmit={handleSearch}
          className="mt-2.5 flex md:hidden items-center h-10 rounded-lg border border-sky-300 bg-[#f0f5ff]/70 px-3 focus-within:bg-white focus-within:border-[#2874f0]"
        >
          <Search className="size-4 text-slate-500 shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search for Products, Brands and More"
            className="w-full bg-transparent px-2.5 text-sm font-medium text-slate-800 outline-none placeholder:text-slate-500"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="text-slate-400 hover:text-slate-700 p-1"
            >
              <X className="size-3.5" />
            </button>
          ) : null}
        </form>
      </div>
    </header>
  )
}
