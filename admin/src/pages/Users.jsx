import React, { useState, useMemo } from 'react';
import {
  Search,
  Pencil,
  Ban,
  CheckCircle2,
  Users as UsersIcon,
  RefreshCw,
  Eye,
  MapPin,
  ShoppingBag,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { api } from '@/services/api';
import { Pagination } from '@/components/common/Pagination';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { formatPaise } from '@/utils/formatters';
import { cn } from '@/lib/utils';

function normalizeRole(rawRole) {
  const r = String(rawRole || 'CUSTOMER').toUpperCase();
  if (r === 'MERCHANT_OWNER' || r === 'RESTAURANT_OWNER') return 'VENDOR';
  if (r === 'DELIVERY_PARTNER') return 'RIDER';
  if (r === 'SUPER_ADMIN') return 'ADMIN';
  return r;
}

function getRolePillStyle(role) {
  switch (normalizeRole(role)) {
    case 'ADMIN':
      return { label: 'Admin', classes: 'bg-[#ffe4e8] text-[#be123c]' };
    case 'VENDOR':
      return { label: 'Seller', classes: 'bg-[#fef3c7] text-[#b45309]' };
    case 'RIDER':
      return { label: 'Rider', classes: 'bg-[#dbeafe] text-[#1d4ed8]' };
    default:
      return { label: 'Customer', classes: 'bg-[#dcfce7] text-[#15803d]' };
  }
}

function formatShortDate(dateValue) {
  if (!dateValue) return '—';
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export const Users = () => {
  const { users, setUsers, toggleUserStatus, showToast, refetchAll } = useApp();
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sortOrder, setSortOrder] = useState('NEWEST');
  const [selectedIds, setSelectedIds] = useState([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Edit User Dialog
  const [editingUser, setEditingUser] = useState(null);
  const [editRole, setEditRole] = useState('CUSTOMER');
  const [editActive, setEditActive] = useState(true);
  const [saving, setSaving] = useState(false);

  // Customer Profile & Orders Sheet
  const [detailSheet, setDetailSheet] = useState({ open: false, loading: false, user: null, orders: [] });

  const openUserDetail = async (u) => {
    setDetailSheet({ open: true, loading: true, user: u, orders: [] });
    try {
      const res = await api.getUserDetail(u.id);
      setDetailSheet({
        open: true,
        loading: false,
        user: res?.user || u,
        orders: res?.orders || [],
      });
    } catch {
      setDetailSheet((prev) => ({ ...prev, loading: false }));
    }
  };

  const filteredUsers = useMemo(() => {
    const q = search.toLowerCase().trim();
    const list = users.filter((u) => {
      const normalized = normalizeRole(u.role);
      const matchRole = roleFilter === 'ALL' || normalized === roleFilter;
      const matchStatus = statusFilter === 'ALL' || u.status === statusFilter;
      const matchSearch =
        !q ||
        (u.name || '').toLowerCase().includes(q) ||
        (u.phone || '').includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.id || '').toLowerCase().includes(q);
      return matchRole && matchStatus && matchSearch;
    });

    return [...list].sort((a, b) => {
      if (sortOrder === 'ORDERS') return (b.ordersCount || 0) - (a.ordersCount || 0);
      const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return sortOrder === 'OLDEST' ? ta - tb : tb - ta;
    });
  }, [users, roleFilter, statusFilter, sortOrder, search]);

  const paginatedUsers = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredUsers.slice(start, start + pageSize);
  }, [filteredUsers, page, pageSize]);

  const allOnPageSelected =
    paginatedUsers.length > 0 && paginatedUsers.every((u) => selectedIds.includes(u.id));

  const toggleSelectAll = () => {
    if (allOnPageSelected) {
      setSelectedIds((prev) => prev.filter((id) => !paginatedUsers.some((u) => u.id === id)));
    } else {
      setSelectedIds((prev) => [
        ...new Set([...prev, ...paginatedUsers.map((u) => u.id)]),
      ]);
    }
  };

  const toggleRow = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const openEditDialog = (u) => {
    setEditingUser(u);
    setEditRole(normalizeRole(u.role));
    setEditActive(u.status === 'ACTIVE');
  };

  const handleSaveUser = async (e) => {
    e.preventDefault();
    if (!editingUser) return;
    setSaving(true);
    try {
      await api.updateUser(editingUser.id, {
        role: editRole.toLowerCase(),
        isActive: editActive,
      });
      setUsers((prev) =>
        prev.map((u) =>
          u.id === editingUser.id
            ? { ...u, role: editRole, status: editActive ? 'ACTIVE' : 'BLOCKED' }
            : u
        )
      );
      showToast(`Updated ${editingUser.name}`);
      setEditingUser(null);
    } catch (err) {
      showToast(`Failed to update user: ${err.message}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Main Clean White Sheet matching reference */}
      <div className="rounded-3xl border border-[#e2ece8] bg-white p-5 sm:p-6 shadow-xs space-y-5">
        {/* Top Row: Title + Primary Action Button */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
              All Users
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {filteredUsers.length} {filteredUsers.length === 1 ? 'account' : 'accounts'} in directory
            </p>
          </div>

          <Button
            onClick={() => refetchAll?.()}
            className="rounded-xl px-4 h-10 text-xs font-bold shadow-xs"
          >
            <RefreshCw className="size-3.5" />
            <span>Sync Users</span>
          </Button>
        </div>

        {/* Search Left + Pill Filter Dropdowns Right */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative w-full lg:max-w-sm">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
            <Input
              placeholder="Search..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="h-10 rounded-full bg-[#f7fbfa] border-[#e2ece8] pl-10 text-xs sm:text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Select
              value={roleFilter}
              onValueChange={(val) => {
                setRoleFilter(val);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-auto min-w-[130px] rounded-full border-[#e2ece8] bg-[#f7fbfa] px-3.5 text-xs font-semibold text-slate-700">
                <SelectValue placeholder="Role" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Roles</SelectItem>
                <SelectItem value="CUSTOMER">Customer</SelectItem>
                <SelectItem value="VENDOR">Seller / Vendor</SelectItem>
                <SelectItem value="RIDER">Rider</SelectItem>
                <SelectItem value="ADMIN">Admin</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={statusFilter}
              onValueChange={(val) => {
                setStatusFilter(val);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-auto min-w-[135px] rounded-full border-[#e2ece8] bg-[#f7fbfa] px-3.5 text-xs font-semibold text-slate-700">
                <SelectValue placeholder="Active status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Status</SelectItem>
                <SelectItem value="ACTIVE">Active</SelectItem>
                <SelectItem value="BLOCKED">Inactive / Blocked</SelectItem>
              </SelectContent>
            </Select>

            <Select value={sortOrder} onValueChange={setSortOrder}>
              <SelectTrigger className="h-9 w-auto min-w-[120px] rounded-full border-[#e2ece8] bg-[#f7fbfa] px-3.5 text-xs font-semibold text-slate-700">
                <SelectValue placeholder="Date" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NEWEST">Newest First</SelectItem>
                <SelectItem value="OLDEST">Oldest First</SelectItem>
                <SelectItem value="ORDERS">Most Orders</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#cde5dd] bg-[#eefaf6] px-4 py-2.5 text-xs">
            <span className="font-bold text-[#044e4a]">
              {selectedIds.length} user{selectedIds.length > 1 ? 's' : ''} selected
            </span>
            <Button size="sm" variant="ghost" onClick={() => setSelectedIds([])}>
              Clear Selection
            </Button>
          </div>
        )}

        {/* Clean Minimalist Data Table */}
        <div className="rounded-2xl border border-[#edf4f1] overflow-hidden">
          {filteredUsers.length === 0 ? (
            <div className="py-14 text-center space-y-2">
              <UsersIcon className="mx-auto size-9 text-slate-300" />
              <p className="text-sm font-semibold text-slate-700">No users found</p>
              <p className="text-xs text-slate-500">
                Try adjusting your search or filter dropdowns.
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="bg-[#f8fcfb] hover:bg-[#f8fcfb]">
                  <TableHead className="w-10">
                    <input
                      type="checkbox"
                      checked={allOnPageSelected}
                      onChange={toggleSelectAll}
                      className="size-4 rounded border-slate-300 accent-[#044e4a] cursor-pointer"
                      aria-label="Select all users on page"
                    />
                  </TableHead>
                  <TableHead>ID</TableHead>
                  <TableHead>User</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Roles</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Active status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedUsers.map((u) => {
                  const rolePill = getRolePillStyle(u.role);
                  const isActive = u.status === 'ACTIVE';
                  const shortId = `#${String(u.id || '').slice(-5)}`;

                  return (
                    <TableRow key={u.id} data-state={selectedIds.includes(u.id) ? 'selected' : undefined}>
                      <TableCell>
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(u.id)}
                          onChange={() => toggleRow(u.id)}
                          className="size-4 rounded border-slate-300 accent-[#044e4a] cursor-pointer"
                          aria-label={`Select ${u.name}`}
                        />
                      </TableCell>
                      <TableCell className="font-mono text-xs font-semibold text-slate-600" title={u.id}>
                        {shortId}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-3 min-w-[160px]">
                          <Avatar className="size-8 border border-[#e2ece8]">
                            {u.avatar ? <AvatarImage src={u.avatar} alt={u.name} /> : null}
                            <AvatarFallback className="text-[11px]">
                              {(u.name?.[0] || 'U').toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-semibold text-slate-900 truncate max-w-[170px]">
                              {u.name}
                            </p>
                            {u.phone && u.phone !== 'N/A' && (
                              <p className="text-[11px] text-slate-400">{u.phone}</p>
                            )}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-slate-600 max-w-[200px] truncate">
                        {u.email}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={cn(
                              'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold',
                              rolePill.classes
                            )}
                          >
                            {rolePill.label}
                          </span>
                          {u.ordersCount > 0 && (
                            <span className="inline-flex items-center rounded-full bg-[#f1f5f4] px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                              {u.ordersCount} orders
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-slate-600 whitespace-nowrap">
                        {formatShortDate(u.createdAt)}
                      </TableCell>
                      <TableCell>
                        <span
                          className={cn(
                            'inline-flex items-center rounded-full px-3 py-0.5 text-[11px] font-bold',
                            isActive
                              ? 'bg-[#d1fae5] text-[#047857]'
                              : 'bg-[#e0f2fe] text-[#0369a1]'
                          )}
                        >
                          {isActive ? 'Active' : 'Inactive'}
                        </span>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openUserDetail(u)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-[#eefaf6] hover:text-[#044e4a] transition cursor-pointer"
                            title="View profile, addresses & orders"
                            aria-label={`View ${u.name}`}
                          >
                            <Eye className="size-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditDialog(u)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-[#eefaf6] hover:text-[#044e4a] transition cursor-pointer"
                            title="Edit role & status"
                            aria-label={`Edit ${u.name}`}
                          >
                            <Pencil className="size-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleUserStatus(u.id)}
                            className={cn(
                              'rounded-lg p-1.5 transition cursor-pointer',
                              isActive
                                ? 'text-slate-500 hover:bg-rose-50 hover:text-rose-600'
                                : 'text-emerald-600 hover:bg-emerald-50'
                            )}
                            title={isActive ? 'Deactivate / Block account' : 'Activate account'}
                            aria-label={isActive ? `Block ${u.name}` : `Activate ${u.name}`}
                          >
                            {isActive ? <Ban className="size-4" /> : <CheckCircle2 className="size-4" />}
                          </button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </div>
      </div>

      <Pagination
        currentPage={page}
        totalItems={filteredUsers.length}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
      />

      {/* Edit User Role & Status Dialog */}
      <Dialog open={Boolean(editingUser)} onOpenChange={(open) => !open && setEditingUser(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit User Account</DialogTitle>
            <DialogDescription>
              {editingUser?.name} ({editingUser?.email})
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveUser} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Assigned Role</Label>
              <Select value={editRole} onValueChange={setEditRole}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="CUSTOMER">Customer</SelectItem>
                  <SelectItem value="VENDOR">Seller / Vendor</SelectItem>
                  <SelectItem value="RIDER">Rider / Delivery Partner</SelectItem>
                  <SelectItem value="OPS_ADMIN">Ops Admin</SelectItem>
                  <SelectItem value="CATALOG_ADMIN">Catalog Admin</SelectItem>
                  <SelectItem value="SUPPORT_ADMIN">Support Admin</SelectItem>
                  <SelectItem value="FINANCE_ADMIN">Finance Admin</SelectItem>
                  <SelectItem value="ADMIN">Super Admin</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-[#e2ece8] bg-[#f7fbfa] px-4 py-3">
              <div>
                <p className="text-xs font-bold text-slate-900">Account Active</p>
                <p className="text-[11px] text-slate-500">
                  Allow this user to sign in and place or manage orders
                </p>
              </div>
              <Switch checked={editActive} onCheckedChange={setEditActive} />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditingUser(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Save Changes'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Customer Profile, Addresses & Orders Sheet */}
      <Sheet open={detailSheet.open} onOpenChange={(open) => setDetailSheet((prev) => ({ ...prev, open }))}>
        <SheetContent className="sm:max-w-lg overflow-y-auto">
          <SheetHeader>
            <SheetTitle>{detailSheet.user?.name || 'Customer Profile'}</SheetTitle>
            <SheetDescription>
              {detailSheet.user?.email} · {detailSheet.user?.phone || 'No phone'}
            </SheetDescription>
          </SheetHeader>

          <div className="mt-5 space-y-5">
            <div>
              <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                <MapPin className="size-3.5" /> Saved Addresses ({detailSheet.user?.addresses?.length || 0})
              </h4>
              {detailSheet.user?.addresses?.length ? (
                <div className="space-y-2">
                  {detailSheet.user.addresses.map((addr, idx) => (
                    <div key={addr._id || idx} className="rounded-xl border border-[#e2ece8] bg-[#fafdfc] p-3 text-xs">
                      <p className="font-bold text-slate-900">{addr.label || 'Address'}</p>
                      <p className="text-slate-600 mt-0.5">
                        {addr.line1}{addr.line2 ? `, ${addr.line2}` : ''}, {addr.city}, {addr.state} - {addr.pincode}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400">No saved addresses.</p>
              )}
            </div>

            <div>
              <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                <ShoppingBag className="size-3.5" /> Order History ({detailSheet.orders.length})
              </h4>
              {detailSheet.loading ? (
                <p className="text-xs text-slate-400">Loading order history…</p>
              ) : detailSheet.orders.length === 0 ? (
                <p className="text-xs text-slate-400">No orders placed yet.</p>
              ) : (
                <div className="space-y-2">
                  {detailSheet.orders.map((ord) => (
                    <div key={ord._id} className="flex items-center justify-between rounded-xl border border-[#e2ece8] p-3 text-xs">
                      <div>
                        <p className="font-mono font-bold text-[#044e4a]">{ord.orderNumber}</p>
                        <p className="text-[11px] text-slate-500">
                          {ord.vendorId?.name || ord.restaurant?.name || 'Store'} · {ord.orderStatus}
                        </p>
                      </div>
                      <span className="font-extrabold text-slate-900">
                        {formatPaise(ord.pricing?.totalPaise || ord.totalAmount || 0)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
};
