import React, { useMemo, useRef, useState, useEffect } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  ShoppingBag,
  Store,
  Layers,
  Sliders,
  Users,
  Bell,
  Database,
  ShieldAlert,
  LogOut,
  Search,
  Menu,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ExternalLink,
  Tag,
  Image as ImageIcon,
  Sparkles,
  History,
  RefreshCw,
  X,
  Landmark,
  MessageSquare,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/utils';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

const NAV_GROUPS = [
  {
    label: null,
    items: [{ name: 'Dashboard', path: '/', icon: LayoutDashboard }],
  },
  {
    label: 'Product Management',
    items: [
      { name: 'Products & Catalog', path: '/catalog', icon: Layers, hasArrow: true },
      { name: 'Master Data', path: '/master-data', icon: Database },
    ],
  },
  {
    label: 'Order Management',
    items: [
      { name: 'Orders', path: '/orders', icon: ShoppingBag, badgeKey: 'activeOrders' },
      { name: 'Payouts & Returns', path: '/payouts', icon: Landmark },
    ],
  },
  {
    label: 'User Management',
    items: [
      { name: 'Users', path: '/users', icon: Users },
      { name: 'Support & Reviews', path: '/support', icon: MessageSquare },
      {
        name: 'Sellers',
        path: '/sellers',
        icon: Store,
        children: [
          { name: 'All Sellers', path: '/sellers?view=all' },
          { name: 'Seller Grid', path: '/sellers?view=grid' },
          { name: 'Pending Sellers', path: '/sellers?view=pending' },
        ],
      },
    ],
  },
  {
    label: 'Content & Growth',
    items: [
      { name: 'Coupons', path: '/coupons', icon: Tag },
      { name: 'App Banners', path: '/banners', icon: ImageIcon },
      { name: 'Hero Showcase', path: '/hero-config', icon: Sparkles },
      { name: 'Push Alerts', path: '/notifications', icon: Bell },
    ],
  },
  {
    label: 'Reports & Settings',
    items: [
      { name: 'Settings & Config', path: '/remote-config', icon: Sliders },
      { name: 'Audit Logs', path: '/audit-logs', icon: History },
    ],
  },
];

function SidebarContent({
  collapsed = false,
  activeOrdersCount = 0,
  isBackendConnected = false,
  onNavigate,
}) {
  const location = useLocation();
  const isSellersActive = location.pathname.startsWith('/sellers');
  const [sellersOpen, setSellersOpen] = useState(isSellersActive);

  useEffect(() => {
    if (isSellersActive) setSellersOpen(true);
  }, [isSellersActive]);

  return (
    <div className="flex h-full flex-col bg-[#044e4a] text-white select-none">
      {/* Brand Header */}
      <div
        className={cn(
          'flex h-16 items-center border-b border-white/10 px-4 shrink-0',
          collapsed ? 'justify-center px-2' : 'gap-3'
        )}
      >
        <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/20 shadow-sm">
          <span className="text-lg font-extrabold tracking-tight text-white">V</span>
        </div>
        {!collapsed && (
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-lg font-extrabold tracking-tight text-white">Vendra</span>
              <span className="rounded-md bg-[#0e6f69] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-teal-100">
                Admin
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Grouped Navigation */}
      <nav className="sidebar-scroll flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {NAV_GROUPS.map((group, idx) => (
          <div key={group.label || `core-${idx}`} className="space-y-1">
            {group.label && !collapsed && (
              <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-widest text-amber-200/80">
                {group.label}
              </p>
            )}
            {group.label && collapsed && <div className="mx-2 my-2 h-px bg-white/10" />}

            {group.items.map((item) => {
              const Icon = item.icon;
              const badgeVal = item.badgeKey === 'activeOrders' && activeOrdersCount > 0 ? activeOrdersCount : null;

              if (item.children && !collapsed) {
                return (
                  <div key={item.path} className="space-y-1">
                    <button
                      type="button"
                      onClick={() => setSellersOpen((prev) => !prev)}
                      className={cn(
                        'w-full group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[13px] font-semibold transition-all duration-150 cursor-pointer',
                        isSellersActive
                          ? 'bg-[#dcf2ea] text-[#044e4a] shadow-xs'
                          : 'text-teal-100/80 hover:bg-white/10 hover:text-white'
                      )}
                    >
                      <Icon className="size-[18px] shrink-0" />
                      <span className="flex-1 text-left truncate">{item.name}</span>
                      <ChevronDown
                        className={cn(
                          'size-4 transition-transform shrink-0',
                          sellersOpen ? 'rotate-0' : '-rotate-90'
                        )}
                      />
                    </button>

                    {sellersOpen && (
                      <div className="ml-5 pl-3 border-l border-white/20 space-y-1 py-1">
                        {item.children.map((sub) => {
                          const currentFull = `${location.pathname}${location.search || ''}`;
                          const isSubActive =
                            currentFull === sub.path ||
                            (sub.path === '/sellers?view=all' &&
                              location.pathname === '/sellers' &&
                              !location.search);

                          return (
                            <NavLink
                              key={sub.path}
                              to={sub.path}
                              onClick={onNavigate}
                              className={cn(
                                'relative flex items-center rounded-lg px-3 py-1.5 text-xs transition',
                                isSubActive
                                  ? 'font-bold text-white'
                                  : 'font-medium text-teal-100/75 hover:text-white'
                              )}
                            >
                              {isSubActive && (
                                <span className="absolute -left-[15px] size-1.5 rounded-full bg-teal-300" />
                              )}
                              <span>{sub.name}</span>
                            </NavLink>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              }

              const linkEl = (
                <NavLink
                  key={item.path}
                  to={item.path}
                  end={item.path === '/'}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    cn(
                      'group flex items-center rounded-xl text-[13px] font-medium transition-all duration-150',
                      collapsed ? 'justify-center p-2.5' : 'gap-3 px-3.5 py-2.5',
                      isActive
                        ? 'bg-[#0e6f69] text-white font-semibold shadow-xs ring-1 ring-white/10'
                        : 'text-teal-100/80 hover:bg-white/10 hover:text-white'
                    )
                  }
                >
                  <Icon className="size-[18px] shrink-0" />
                  {!collapsed && (
                    <div className="flex flex-1 items-center justify-between min-w-0 gap-2">
                      <span className="truncate">{item.name}</span>
                      {badgeVal ? (
                        <span className="rounded-full bg-amber-300 px-2 py-0.5 text-[10px] font-extrabold text-[#044e4a]">
                          {badgeVal}
                        </span>
                      ) : item.hasArrow ? (
                        <ChevronRight className="size-3.5 opacity-60 group-hover:translate-x-0.5 transition-transform shrink-0" />
                      ) : null}
                    </div>
                  )}
                </NavLink>
              );

              if (collapsed) {
                return (
                  <Tooltip key={item.path}>
                    <TooltipTrigger asChild>{linkEl}</TooltipTrigger>
                    <TooltipContent side="right">
                      {item.name}
                      {badgeVal ? ` (${badgeVal})` : ''}
                    </TooltipContent>
                  </Tooltip>
                );
              }
              return linkEl;
            })}
          </div>
        ))}
      </nav>

      {/* Bottom API Status Card */}
      <div className={cn('border-t border-white/10 p-3 shrink-0', collapsed && 'flex justify-center')}>
        {collapsed ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <span
                className={cn(
                  'size-2.5 rounded-full block',
                  isBackendConnected ? 'bg-emerald-400' : 'bg-rose-400'
                )}
              />
            </TooltipTrigger>
            <TooltipContent side="right">
              Backend {isBackendConnected ? 'Connected' : 'Offline'}
            </TooltipContent>
          </Tooltip>
        ) : (
          <div className="flex items-center justify-between rounded-xl bg-[#033d3a] px-3 py-2 text-xs">
            <span className="flex items-center gap-2 text-teal-100/85 font-medium">
              <span
                className={cn(
                  'size-2 rounded-full',
                  isBackendConnected ? 'bg-emerald-400 animate-pulse' : 'bg-rose-400'
                )}
              />
              Backend API
            </span>
            <span
              className={cn(
                'text-[11px] font-bold',
                isBackendConnected ? 'text-emerald-300' : 'text-rose-300'
              )}
            >
              {isBackendConnected ? 'Live' : 'Offline'}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export const AdminLayout = () => {
  const {
    remoteConfig,
    toggleMaintenanceMode,
    orders,
    sellers,
    users,
    categories,
    toast,
    isBackendConnected,
    refetchAll,
  } = useApp();
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const searchBoxRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const activeOrders = useMemo(
    () => orders.filter((o) => o.status !== 'DELIVERED' && o.status !== 'CANCELLED'),
    [orders]
  );
  const pendingOrders = useMemo(
    () => orders.filter((o) => o.status === 'PENDING'),
    [orders]
  );

  // Instant live search across Orders, Sellers, Categories, and Users
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];

    const matches = [];
    orders
      .filter(
        (o) =>
          o.id?.toLowerCase().includes(q) ||
          o.customerName?.toLowerCase().includes(q) ||
          o.sellerName?.toLowerCase().includes(q)
      )
      .slice(0, 3)
      .forEach((o) =>
        matches.push({
          type: 'Order',
          title: `${o.id} — ${o.customerName}`,
          subtitle: `${o.status} • ${o.sellerName}`,
          path: '/orders',
        })
      );

    sellers
      .filter((s) => s.name?.toLowerCase().includes(q) || s.locality?.toLowerCase().includes(q))
      .slice(0, 3)
      .forEach((s) =>
        matches.push({
          type: 'Seller',
          title: s.name,
          subtitle: s.locality || s.category,
          path: '/sellers',
        })
      );

    categories
      .filter((c) => c.name?.toLowerCase().includes(q))
      .slice(0, 2)
      .forEach((c) =>
        matches.push({
          type: 'Category',
          title: c.name,
          subtitle: `${c.itemCount || 0} items`,
          path: '/catalog',
        })
      );

    users
      .filter(
        (u) =>
          u.name?.toLowerCase().includes(q) ||
          u.email?.toLowerCase().includes(q) ||
          u.phone?.toLowerCase().includes(q)
      )
      .slice(0, 3)
      .forEach((u) =>
        matches.push({
          type: 'User',
          title: u.name,
          subtitle: `${u.role} • ${u.email}`,
          path: '/users',
        })
      );

    return matches;
  }, [searchQuery, orders, sellers, categories, users]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const initials = user?.name
    ? user.name
        .split(' ')
        .map((part) => part[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    : 'AD';

  return (
    <TooltipProvider delayDuration={150}>
      <div className="flex h-dvh w-full overflow-hidden bg-[#eefaf6] text-slate-900 font-sans">
        {/* Light Floating Toast */}
        {toast && (
          <div className="fixed top-5 right-5 z-[60] flex items-center gap-3 rounded-2xl border border-[#dcebe6] bg-white px-4 py-3 shadow-xl text-xs sm:text-sm font-semibold text-slate-800 animate-in fade-in slide-in-from-top-3">
            <span
              className={cn(
                'size-2.5 rounded-full shrink-0',
                toast.type === 'warning'
                  ? 'bg-amber-500'
                  : toast.type === 'error'
                  ? 'bg-rose-500'
                  : 'bg-emerald-500'
              )}
            />
            <span>{toast.message}</span>
          </div>
        )}

        {/* Desktop Sidebar with edge collapse pill */}
        <aside
          className={cn(
            'relative hidden lg:flex shrink-0 flex-col transition-all duration-200 z-30 shadow-sm',
            collapsed ? 'w-[76px]' : 'w-64'
          )}
        >
          <SidebarContent
            collapsed={collapsed}
            activeOrdersCount={activeOrders.length}
            isBackendConnected={isBackendConnected}
          />
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            className="absolute -right-3.5 top-5 z-40 flex size-7 items-center justify-center rounded-full border border-[#d5e3de] bg-white text-slate-700 shadow-md hover:bg-[#eefaf6] hover:text-[#044e4a] transition cursor-pointer"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="size-4" /> : <ChevronLeft className="size-4" />}
          </button>
        </aside>

        {/* Mobile Drawer Sidebar */}
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetContent side="left" className="p-0 bg-[#044e4a] border-r-0" showClose={false}>
            <SidebarContent
              collapsed={false}
              activeOrdersCount={activeOrders.length}
              isBackendConnected={isBackendConnected}
              onNavigate={() => setMobileOpen(false)}
            />
          </SheetContent>
        </Sheet>

        {/* Main Workspace */}
        <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
          {/* Crisp White Top Header */}
          <header className="h-16 shrink-0 border-b border-[#e2ece8] bg-white px-4 sm:px-6 flex items-center justify-between gap-3 z-20">
            <div className="flex items-center gap-3 flex-1 min-w-0">
              {/* Mobile Menu Button */}
              <Button
                variant="outline"
                size="iconSm"
                className="lg:hidden shrink-0"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation menu"
              >
                <Menu className="size-4" />
              </Button>

              {/* Global Search Input */}
              <div ref={searchBoxRef} className="relative w-full max-w-md">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onFocus={() => setSearchOpen(true)}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSearchOpen(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setSearchOpen(false);
                  }}
                  placeholder="Search orders, sellers, users, categories..."
                  className="h-10 w-full rounded-full border border-[#e2ece8] bg-[#f7fbfa] pl-10 pr-9 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 outline-none transition focus:border-[#0d9488] focus:bg-white focus:ring-2 focus:ring-[#0d9488]/15"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    aria-label="Clear search"
                  >
                    <X className="size-3.5" />
                  </button>
                )}

                {searchOpen && searchQuery.trim() && (
                  <div className="absolute left-0 right-0 top-12 z-50 rounded-2xl border border-[#e2ece8] bg-white p-2 shadow-xl max-h-80 overflow-y-auto">
                    {searchResults.length === 0 ? (
                      <p className="px-3 py-4 text-center text-xs text-slate-500">
                        No matches found for &ldquo;{searchQuery}&rdquo;
                      </p>
                    ) : (
                      <div className="space-y-1">
                        {searchResults.map((res, i) => (
                          <button
                            key={`${res.type}-${i}`}
                            type="button"
                            onClick={() => {
                              navigate(res.path);
                              setSearchOpen(false);
                            }}
                            className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left hover:bg-[#eefaf6] transition cursor-pointer"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-xs font-bold text-slate-900">{res.title}</p>
                              <p className="truncate text-[11px] text-slate-500">{res.subtitle}</p>
                            </div>
                            <Badge variant="secondary" className="shrink-0">
                              {res.type}
                            </Badge>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Right Utility Controls */}
            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
              {remoteConfig.isMaintenanceMode && (
                <button
                  type="button"
                  onClick={toggleMaintenanceMode}
                  className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-100 transition cursor-pointer"
                  title="Storefront locked. Click to disable maintenance mode."
                >
                  <ShieldAlert className="size-3.5" />
                  <span>Maintenance On</span>
                </button>
              )}

              <Button
                variant="outline"
                size="sm"
                onClick={() => refetchAll()}
                className="hidden md:inline-flex rounded-full text-xs"
                title="Sync live data from backend"
              >
                <RefreshCw className="size-3.5 text-[#044e4a]" />
                <span>Sync</span>
              </Button>

              <a
                href={import.meta.env.VITE_CONSUMER_APP_URL || 'http://localhost:5173'}
                target="_blank"
                rel="noreferrer"
                className="hidden xl:inline-flex items-center gap-1.5 rounded-full border border-[#d5e3de] bg-[#f4fbf8] px-3 py-1.5 text-xs font-semibold text-[#044e4a] hover:bg-[#e7f6f1] transition"
              >
                <span>Storefront</span>
                <ExternalLink className="size-3" />
              </a>

              {/* Notifications Popover */}
              <Popover>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    className="relative flex size-9 items-center justify-center rounded-full border border-[#e2ece8] bg-white text-slate-600 hover:bg-[#eefaf6] hover:text-[#044e4a] transition cursor-pointer"
                    aria-label="Order notifications"
                  >
                    <Bell className="size-4" />
                    {pendingOrders.length > 0 && (
                      <span className="absolute -right-1 -top-1 flex size-4 items-center justify-center rounded-full bg-rose-600 text-[10px] font-bold text-white">
                        {pendingOrders.length > 9 ? '9+' : pendingOrders.length}
                      </span>
                    )}
                  </button>
                </PopoverTrigger>
                <PopoverContent className="w-80 p-0">
                  <div className="flex items-center justify-between border-b border-[#e2ece8] px-4 py-3">
                    <span className="text-xs font-bold text-slate-900">Live Alerts</span>
                    <Badge variant={pendingOrders.length > 0 ? 'warning' : 'secondary'}>
                      {pendingOrders.length} Pending
                    </Badge>
                  </div>
                  <div className="max-h-64 overflow-y-auto divide-y divide-[#edf4f1]">
                    {pendingOrders.length === 0 ? (
                      <p className="p-4 text-center text-xs text-slate-500">
                        All orders are caught up.
                      </p>
                    ) : (
                      pendingOrders.slice(0, 5).map((ord) => (
                        <button
                          key={ord.id}
                          type="button"
                          onClick={() => navigate('/orders')}
                          className="flex w-full items-center justify-between px-4 py-2.5 text-left hover:bg-[#f6fbf9] transition cursor-pointer"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-slate-900">
                              {ord.id} · {ord.customerName}
                            </p>
                            <p className="truncate text-[11px] text-slate-500">{ord.sellerName}</p>
                          </div>
                          <span className="text-[10px] font-semibold text-amber-700 shrink-0">
                            {ord.placedAt}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                  <div className="border-t border-[#e2ece8] p-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      className="w-full"
                      onClick={() => navigate('/orders')}
                    >
                      Open Live Orders
                    </Button>
                  </div>
                </PopoverContent>
              </Popover>

              {/* Profile Menu */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="flex items-center gap-2.5 rounded-full py-1 pl-1 pr-2 hover:bg-[#f4fbf8] transition cursor-pointer outline-none"
                  >
                    <Avatar className="size-8 border border-[#d5e3de]">
                      <AvatarFallback>{initials}</AvatarFallback>
                    </Avatar>
                    <div className="hidden sm:block text-left leading-tight">
                      <p className="text-xs font-bold text-slate-900 max-w-[110px] truncate">
                        {user?.name || 'Admin'}
                      </p>
                      <p className="text-[10px] font-medium text-slate-500 uppercase">
                        {user?.role || 'Master'}
                      </p>
                    </div>
                    <ChevronDown className="hidden sm:block size-3.5 text-slate-400" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  <DropdownMenuLabel className="truncate">
                    {user?.email || user?.name || 'Vendra Admin'}
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => navigate('/remote-config')}>
                    <Sliders className="size-3.5" />
                    Settings & Config
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => navigate('/audit-logs')}>
                    <History className="size-3.5" />
                    Audit Logs
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={handleLogout}
                    className="text-rose-600 focus:bg-rose-50 focus:text-rose-700"
                  >
                    <LogOut className="size-3.5" />
                    Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </header>

          {/* Mint Canvas + Rounded Inner Content */}
          <main className="flex-1 overflow-y-auto p-4 sm:p-6">
            <div className="mx-auto max-w-[1440px]">
              <Outlet />
            </div>
          </main>
        </div>
      </div>
    </TooltipProvider>
  );
};
