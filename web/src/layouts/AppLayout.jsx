import { Outlet, useLocation } from 'react-router-dom'
import { Header } from '@/components/layout/Header'
import { Footer } from '@/components/layout/Footer'
import { CartDock } from '@/components/layout/CartDock'
import { Toaster } from '@/components/ui/Toaster'

export function AppLayout() {
  const { pathname } = useLocation()
  const hideDock = pathname.startsWith('/cart') || pathname.startsWith('/checkout')
  const isProductPage = pathname.startsWith('/products/')

  return (
    <div className="flex min-h-dvh flex-col bg-white text-[#111827]">
      <Header />
      <main className="flex-1 pb-16">
        <Outlet />
      </main>
      <Footer />
      {!hideDock ? (
        <div className={isProductPage ? 'hidden sm:block' : ''}>
          <CartDock />
        </div>
      ) : null}
      <Toaster />
    </div>
  )
}
