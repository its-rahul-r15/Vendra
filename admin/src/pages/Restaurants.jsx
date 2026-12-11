import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Store,
  Plus,
  Search,
  Star,
  MapPin,
  Phone,
  Percent,
  CheckCircle,
  X,
  UtensilsCrossed,
  ShieldCheck,
  ShieldAlert,
  Trash2,
  RefreshCw,
  Building2,
  AlertCircle,
  Eye,
  Pencil,
  Download,
  Zap,
  Sparkles,
  ShoppingBag,
  Globe,
  Cpu,
  Crown,
  ArrowLeft,
  User,
  Mail,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { api } from '@/services/api';
import { formatPaise, formatRupees, rupeesToPaise } from '@/utils/formatters';
import { Pagination } from '@/components/common/Pagination';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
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

const STORE_EMBLEMS = [
  { bg: 'bg-rose-500', Icon: Zap },
  { bg: 'bg-indigo-600', Icon: Sparkles },
  { bg: 'bg-amber-500', Icon: Globe },
  { bg: 'bg-violet-600', Icon: Crown },
  { bg: 'bg-teal-600', Icon: Store },
  { bg: 'bg-blue-600', Icon: Cpu },
  { bg: 'bg-lime-600', Icon: ShoppingBag },
];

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

export const Restaurants = () => {
  const { sellers, orders, toggleSellerStatus, showToast, refetchAll } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const viewParam = searchParams.get('view') || 'all';
  const activeView = ['all', 'grid', 'pending'].includes(viewParam) ? viewParam : 'all';

  const setView = (nextView) => {
    setSearchParams(nextView === 'all' ? {} : { view: nextView });
    setPage(1);
  };

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sortOrder, setSortOrder] = useState('NEWEST');
  const [selectedIds, setSelectedIds] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newRest, setNewRest] = useState({
    name: '',
    category: 'General',
    cuisine: '',
    locality: '',
    phone: '',
    commissionRate: 10,
  });

  // Quick Edit Seller Dialog
  const [editingSeller, setEditingSeller] = useState(null);
  const [editActive, setEditActive] = useState(true);
  const [editVerified, setEditVerified] = useState(false);
  const [editCommission, setEditCommission] = useState(15);
  const [savingEdit, setSavingEdit] = useState(false);

  // Seller Applications State
  const [applications, setApplications] = useState([]);
  const [loadingApps, setLoadingApps] = useState(false);
  const [applicationsError, setApplicationsError] = useState('');
  const [appStatusFilter, setAppStatusFilter] = useState('ALL');
  const [rejectModal, setRejectModal] = useState({ open: false, app: null, reason: '' });
  const [actionInProgress, setActionInProgress] = useState(false);

  const loadApplications = useCallback(async () => {
    setLoadingApps(true);
    try {
      const data = await api.getSellerApplications({ status: 'all' });
      const list = data?.vendors || data?.applications || data?.items || data;
      if (!Array.isArray(list)) throw new Error('Unexpected seller applications response');
      setApplications(
        list.map((vendor) => {
          const application = vendor.sellerApplication || {};
          const approval = vendor.approval || {};
          const owner =
            vendor.ownerId && typeof vendor.ownerId === 'object' ? vendor.ownerId : {};
          return {
            ...vendor,
            status: approval.status || vendor.status || 'pending',
            businessName: application.businessName || vendor.name,
            businessType: application.businessType || vendor.type,
            ownerName: application.ownerName || owner.name,
            phone: application.businessPhone || vendor.contact?.phone || owner.phone,
            email: application.businessEmail || vendor.contact?.email || owner.email,
            gstNumber: application.gstNumber || vendor.kyc?.gstNumber,
            address: application.businessAddress || vendor.address,
            rejectionReason: approval.adminNote,
          };
        })
      );
      setApplicationsError('');
    } catch (err) {
      setApplications([]);
      setApplicationsError(
        err.response?.data?.message || err.message || 'Could not load seller applications'
      );
    } finally {
      setLoadingApps(false);
    }
  }, []);

  useEffect(() => {
    loadApplications();
  }, [loadApplications]);

  const pendingAppsCount = useMemo(
    () => applications.filter((a) => (a.status || 'PENDING').toUpperCase() === 'PENDING').length,
    [applications]
  );

  // Aggregate real order stats (total sales + item counts) per seller from live orders
  const sellerOrderStats = useMemo(() => {
    const map = new Map();
    (orders || []).forEach((ord) => {
      const key = String(ord.sellerName || '').trim().toLowerCase();
      if (!key) return;
      const entry = map.get(key) || { totalSales: 0, itemCount: 0, orderCount: 0 };
      entry.totalSales += Number(ord.totalAmount || 0);
      entry.orderCount += 1;
      entry.itemCount += (ord.items || []).reduce((acc, it) => acc + Number(it.qty || 1), 0);
      map.set(key, entry);
    });
    return map;
  }, [orders]);

  const enrichedSellers = useMemo(() => {
    return (sellers || []).map((s) => {
      const ordStats = sellerOrderStats.get(String(s.name || '').trim().toLowerCase()) || {
        totalSales: 0,
        itemCount: 0,
        orderCount: 0,
      };
      return {
        ...s,
        totalSales: ordStats.totalSales,
        totalItemsDisplay: s.itemCount ?? ordStats.itemCount,
      };
    });
  }, [sellers, sellerOrderStats]);

  const [selectedRestForMenu, setSelectedRestForMenu] = useState(null);
  const [selectedRestIndex, setSelectedRestIndex] = useState(0);
  const [menuCategories, setMenuCategories] = useState([]);
  const [loadingMenu, setLoadingMenu] = useState(false);
  const [dishSearch, setDishSearch] = useState('');
  const [activeMenuCat, setActiveMenuCat] = useState('ALL');
  const [selectedDishIds, setSelectedDishIds] = useState([]);
  const [previewDish, setPreviewDish] = useState(null);
  const [isAddDishOpen, setIsAddDishOpen] = useState(false);
  const [newDish, setNewDish] = useState({
    name: '',
    categoryName: 'Main Course',
    price: '',
    description: '',
    isVeg: true,
    image: '',
  });

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const filteredSellers = useMemo(() => {
    const q = search.toLowerCase().trim();
    const list = enrichedSellers.filter((r) => {
      const matchStatus =
        statusFilter === 'ALL' ||
        (statusFilter === 'ACTIVE' && r.isOpen) ||
        (statusFilter === 'INACTIVE' && !r.isOpen);
      const matchSearch =
        !q ||
        (r.name || '').toLowerCase().includes(q) ||
        (r.ownerName || '').toLowerCase().includes(q) ||
        (r.email || '').toLowerCase().includes(q) ||
        (r.phone || '').includes(q) ||
        (r.locality || '').toLowerCase().includes(q);
      return matchStatus && matchSearch;
    });

    return [...list].sort((a, b) => {
      if (sortOrder === 'TOP_SALES') return (b.totalSales || 0) - (a.totalSales || 0);
      const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return sortOrder === 'OLDEST' ? ta - tb : tb - ta;
    });
  }, [enrichedSellers, statusFilter, sortOrder, search]);

  const paginatedSellers = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredSellers.slice(start, start + pageSize);
  }, [filteredSellers, page, pageSize]);

  const allOnPageSelected =
    paginatedSellers.length > 0 && paginatedSellers.every((s) => selectedIds.includes(s.id));

  const toggleSelectAll = () => {
    if (allOnPageSelected) {
      setSelectedIds((prev) => prev.filter((id) => !paginatedSellers.some((s) => s.id === id)));
    } else {
      setSelectedIds((prev) => [...new Set([...prev, ...paginatedSellers.map((s) => s.id)])]);
    }
  };

  const toggleRow = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleExportCsv = () => {
    const rows = [
      ['ID', 'Seller', 'Email', 'Phone', 'Store Name', 'Status', 'Total Item', 'Total Sales (INR)', 'Date'],
      ...filteredSellers.map((s) => [
        s.id,
        s.ownerName || s.name,
        s.email || '',
        s.phone || '',
        s.name,
        s.isOpen ? 'Active' : 'Inactive',
        s.totalItemsDisplay || 0,
        s.totalSales || 0,
        formatShortDate(s.createdAt),
      ]),
    ];
    const csv = rows
      .map((row) => row.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `sellers-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast(`Exported ${filteredSellers.length} sellers to CSV`);
  };

  const openEditSeller = (rest) => {
    setEditingSeller(rest);
    setEditActive(Boolean(rest.isOpen));
    setEditVerified(Boolean(rest.isVerified));
    setEditCommission(rest.commissionRate ?? 15);
  };

  const handleSaveSellerEdit = async (e) => {
    e.preventDefault();
    if (!editingSeller) return;
    setSavingEdit(true);
    try {
      await Promise.all([
        api.updateRestaurantStatus(editingSeller.id, {
          isAcceptingOrders: editActive,
          isActive: editActive,
          isVerified: editVerified,
        }),
        api.updateSellerCommission(editingSeller.id, {
          percent: Number(editCommission),
        }),
      ]);
      showToast(`${editingSeller.name} updated`);
      setSelectedRestForMenu((prev) =>
        prev && prev.id === editingSeller.id
          ? { ...prev, isOpen: editActive, isVerified: editVerified, commissionRate: Number(editCommission) }
          : prev
      );
      setEditingSeller(null);
      refetchAll();
    } catch (err) {
      showToast(`Failed to update seller: ${err.message}`, 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleSuspendSeller = async (rest) => {
    const isSuspended = rest.approvalStatus === 'suspended';
    if (!isSuspended && !window.confirm(`Suspend seller "${rest.name}"? Their store will stop accepting orders.`)) {
      return;
    }
    try {
      if (isSuspended) {
        await api.reactivateSeller(rest.id);
        showToast(`${rest.name} reactivated!`);
      } else {
        await api.suspendSeller(rest.id, 'Suspended by platform admin');
        showToast(`${rest.name} suspended`, 'warning');
      }
      setEditingSeller(null);
      refetchAll();
    } catch (err) {
      showToast(`Action failed: ${err.response?.data?.message || err.message}`, 'error');
    }
  };

  const handleApproveApp = async (app) => {
    const name = app.businessName || app.name || 'this seller';
    if (!window.confirm(`Approve seller "${name}"? This will activate their vendor store.`)) return;
    setActionInProgress(true);
    try {
      await api.approveSellerApplication(app._id);
      showToast(`Seller "${name}" approved and onboarded!`, 'success');
      loadApplications();
      refetchAll();
    } catch (err) {
      showToast(err.response?.data?.message || err.message || 'Failed to approve seller', 'error');
    } finally {
      setActionInProgress(false);
    }
  };

  const handleConfirmReject = async (e) => {
    e.preventDefault();
    if (!rejectModal.app) return;
    setActionInProgress(true);
    try {
      await api.rejectSellerApplication(rejectModal.app._id, rejectModal.reason);
      showToast(
        `Application for "${rejectModal.app.businessName || rejectModal.app.name}" rejected.`,
        'info'
      );
      setRejectModal({ open: false, app: null, reason: '' });
      loadApplications();
    } catch (err) {
      showToast(
        err.response?.data?.message || err.message || 'Failed to reject application',
        'error'
      );
    } finally {
      setActionInProgress(false);
    }
  };

  const handleAddRestaurant = async (e) => {
    e.preventDefault();
    if (!newRest.name) {
      showToast('Please fill all required fields', 'error');
      return;
    }
    try {
      const slugBase = newRest.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
      await api.createVendor({
        name: newRest.name.trim(),
        slug: `${slugBase || 'seller'}-${Date.now().toString().slice(-4)}`,
        type: 'retail_store',
        vertical: 'commerce',
        contact: {
          phone: newRest.phone || '+91 98000 00000',
        },
        location: { type: 'Point', coordinates: [77.209, 28.6139] },
        address: {
          line1: newRest.locality || 'City Centre',
          city: 'New Delhi',
          state: 'Delhi',
          pincode: '110001',
        },
        commission: {
          percent: Number(newRest.commissionRate) || 10,
          flatPaise: 0,
        },
        approval: { status: 'approved' },
        isActive: true,
        isOpen: true,
      });
      setIsModalOpen(false);
      setNewRest({
        name: '',
        category: 'General',
        cuisine: '',
        locality: '',
        phone: '',
        commissionRate: 10,
      });
      showToast(`Seller "${newRest.name}" onboarded successfully!`);
      refetchAll();
    } catch (err) {
      showToast(`Failed to onboard seller: ${err.message}`, 'error');
    }
  };

  const handleToggleVerification = async (rest) => {
    const nextVal = !rest.isVerified;
    try {
      await api.updateRestaurantStatus(rest.id, { isVerified: nextVal });
      showToast(`${rest.name} verification set to ${nextVal ? 'VERIFIED' : 'UNVERIFIED'}`);
      refetchAll();
    } catch (err) {
      showToast(`Failed to update verification: ${err.message}`, 'error');
    }
  };

  const handleOpenMenu = async (rest, idx = 0) => {
    setSelectedRestForMenu(rest);
    setSelectedRestIndex(idx);
    setDishSearch('');
    setActiveMenuCat('ALL');
    setSelectedDishIds([]);
    setLoadingMenu(true);
    try {
      const data = await api.getRestaurantMenu(rest.id);
      setMenuCategories(Array.isArray(data) ? data : []);
    } catch (err) {
      showToast(`Could not load store menu: ${err.message}`, 'error');
      setMenuCategories([]);
    } finally {
      setLoadingMenu(false);
    }
  };

  const handleToggleDish = async (dish) => {
    if (!selectedRestForMenu) return;
    try {
      await api.toggleRestaurantMenuItemAvailability(selectedRestForMenu.id, dish._id);
      setMenuCategories((prev) =>
        prev.map((cat) => ({
          ...cat,
          items: (cat.items || []).map((it) =>
            it._id === dish._id ? { ...it, isAvailable: !it.isAvailable } : it
          ),
        }))
      );
      showToast(`Availability updated for ${dish.name}!`);
    } catch (err) {
      showToast(`Failed to toggle item: ${err.message}`, 'error');
    }
  };

  const handleDeleteDish = async (dish) => {
    if (!selectedRestForMenu) return;
    if (!window.confirm(`Permanently remove "${dish.name}" from ${selectedRestForMenu.name}?`)) return;
    try {
      await api.deleteRestaurantMenuItem(selectedRestForMenu.id, dish._id);
      setMenuCategories((prev) =>
        prev.map((cat) => ({
          ...cat,
          items: (cat.items || []).filter((it) => it._id !== dish._id),
        }))
      );
      showToast(`Item "${dish.name}" deleted!`);
    } catch (err) {
      showToast(`Failed to delete item: ${err.message}`, 'error');
    }
  };

  const handleAddDish = async (e) => {
    e.preventDefault();
    if (!selectedRestForMenu || !newDish.name.trim() || !newDish.price) return;
    try {
      const categoriesList = await api.getCommerceCategories(false, 'commerce');
      const matchedCat = categoriesList.find(
        (c) => String(c.name || '').toLowerCase() === String(newDish.categoryName || '').toLowerCase()
      ) || categoriesList[0];

      if (matchedCat?._id) {
        await api.createVendorProduct({
          vendorId: selectedRestForMenu.id,
          vertical: 'commerce',
          name: newDish.name.trim(),
          categoryId: matchedCat._id,
          description: newDish.description.trim(),
          pricePaise: rupeesToPaise(newDish.price),
          mrpPaise: rupeesToPaise(newDish.price),
          media: newDish.image ? [{ url: newDish.image, type: 'image', isPrimary: true }] : [],
          stock: { track: true, available: 25, reserved: 0 },
          isAvailable: true,
        });
      } else {
        await api.addRestaurantMenuItem(selectedRestForMenu.id, {
          name: newDish.name.trim(),
          category: newDish.categoryName,
          price: rupeesToPaise(newDish.price),
          description: newDish.description.trim(),
          isVeg: Boolean(newDish.isVeg),
          isAvailable: true,
          images: newDish.image ? [newDish.image] : [],
        });
      }
      showToast(`"${newDish.name}" added to store catalog!`);
      setIsAddDishOpen(false);
      setNewDish({
        name: '',
        categoryName: 'Main Course',
        price: '',
        description: '',
        isVeg: true,
        image: '',
      });
      handleOpenMenu(selectedRestForMenu);
    } catch (err) {
      showToast(`Failed to add item: ${err.message}`, 'error');
    }
  };

  const allDishes = menuCategories.flatMap((cat) =>
    (cat.items || []).map((it) => ({ ...it, catName: cat.name || 'General' }))
  );

  const filteredDishes = allDishes.filter((dish) => {
    const matchCat = activeMenuCat === 'ALL' || dish.catName === activeMenuCat;
    const matchSearch =
      dish.name.toLowerCase().includes(dishSearch.toLowerCase()) ||
      (dish.description || '').toLowerCase().includes(dishSearch.toLowerCase());
    return matchCat && matchSearch;
  });

  // Aggregate per-item sales from live orders for the selected seller
  const itemSalesMap = useMemo(() => {
    const map = new Map();
    if (!selectedRestForMenu) return map;
    const targetSeller = String(selectedRestForMenu.name || '').trim().toLowerCase();
    (orders || []).forEach((ord) => {
      if (String(ord.sellerName || '').trim().toLowerCase() !== targetSeller) return;
      (ord.items || []).forEach((it) => {
        const itemName = String(it.name || '').trim().toLowerCase();
        if (!itemName) return;
        const qty = Number(it.qty || 1);
        const income = Number(it.price || 0) * qty;
        const prev = map.get(itemName) || { qty: 0, income: 0 };
        map.set(itemName, { qty: prev.qty + qty, income: prev.income + income });
      });
    });
    return map;
  }, [orders, selectedRestForMenu]);

  const filteredApps = useMemo(() => {
    const q = search.toLowerCase().trim();
    return applications.filter((app) => {
      const status = (app.status || 'PENDING').toUpperCase();
      const matchStatus = appStatusFilter === 'ALL' || status === appStatusFilter;
      const matchQuery =
        !q ||
        (app.businessName || app.name || '').toLowerCase().includes(q) ||
        (app.ownerName || app.applicantName || app.user?.name || '').toLowerCase().includes(q) ||
        (app.phone || app.contactPhone || '').includes(q) ||
        (app.gstNumber || '').toLowerCase().includes(q);
      return matchStatus && matchQuery;
    });
  }, [applications, appStatusFilter, search]);

  const pageTitle =
    activeView === 'grid'
      ? 'Seller Grid'
      : activeView === 'pending'
      ? 'Pending Sellers'
      : 'All Seller';

  const selectedEmblem = STORE_EMBLEMS[selectedRestIndex % STORE_EMBLEMS.length];
  const SelectedEmblemIcon = selectedEmblem.Icon;
  const availableDishCount = allDishes.filter((d) => d.isAvailable !== false).length;
  const totalStockUnits = allDishes.reduce((acc, d) => acc + Number(d.stockQty || 0), 0);

  const allDishesSelected =
    filteredDishes.length > 0 && filteredDishes.every((d) => selectedDishIds.includes(d._id));

  const toggleAllDishes = () => {
    if (allDishesSelected) {
      setSelectedDishIds([]);
    } else {
      setSelectedDishIds(filteredDishes.map((d) => d._id));
    }
  };

  const toggleDishRow = (dishId) => {
    setSelectedDishIds((prev) =>
      prev.includes(dishId) ? prev.filter((id) => id !== dishId) : [...prev, dishId]
    );
  };

  return (
    <div className="space-y-4">
      {selectedRestForMenu ? (
        <div className="space-y-5">
          {/* Top Bar: <- Seller Details  ...  Edit */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setSelectedRestForMenu(null)}
              className="inline-flex items-center gap-2.5 text-lg sm:text-xl font-extrabold text-slate-900 hover:text-[#044e4a] transition cursor-pointer"
            >
              <ArrowLeft className="size-5" />
              <span>Seller Details</span>
            </button>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => openEditSeller(selectedRestForMenu)}
                className="rounded-full px-5 h-9 text-xs font-semibold bg-white"
              >
                Edit
              </Button>
            </div>
          </div>

          {/* Mint-Teal Hero Card matching screenshot */}
          <div className="rounded-3xl bg-[#c9f0e8]/80 border border-[#b2e5db] p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center gap-5">
              <div className="flex size-20 shrink-0 items-center justify-center rounded-2xl bg-white shadow-xs">
                <span
                  className={cn(
                    'flex size-12 items-center justify-center rounded-full text-white shadow-sm',
                    selectedEmblem.bg
                  )}
                >
                  <SelectedEmblemIcon className="size-6" />
                </span>
              </div>

              <div className="min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
                    {selectedRestForMenu.name}
                  </h2>
                  <span
                    className={cn(
                      'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold',
                      selectedRestForMenu.isOpen
                        ? 'bg-white text-[#047857]'
                        : 'bg-white/80 text-slate-600'
                    )}
                  >
                    {selectedRestForMenu.isOpen ? 'Active' : 'Inactive'}
                  </span>
                </div>
                <p className="text-xs font-medium text-slate-600 font-mono">
                  Seller ID: #{String(selectedRestForMenu.id || '').slice(-5)}
                </p>

                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-0.5 text-xs text-slate-700 font-medium">
                  <span className="inline-flex items-center gap-1.5">
                    <User className="size-3.5 text-slate-600" />
                    <span>{selectedRestForMenu.ownerName || selectedRestForMenu.name}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="size-3.5 text-slate-600" />
                    <span>{selectedRestForMenu.phone}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Mail className="size-3.5 text-slate-600" />
                    <span>{selectedRestForMenu.email || '—'}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="size-3.5 text-slate-600 shrink-0" />
                    <span>{selectedRestForMenu.locality}</span>
                  </span>
                </div>
              </div>
            </div>

            {/* 3 White Metric Cards inside Mint Hero */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-2xl bg-white p-4 sm:p-5 shadow-2xs">
                <p className="text-xs font-medium text-slate-600">Total Products</p>
                <p className="mt-2.5 text-xl sm:text-2xl font-extrabold text-slate-900 tabular-nums">
                  {allDishes.length || selectedRestForMenu.totalItemsDisplay || 0} pcs
                </p>
              </div>

              <div className="rounded-2xl bg-white p-4 sm:p-5 shadow-2xs">
                <p className="text-xs font-medium text-slate-600">Total Stock</p>
                <p className="mt-2.5 text-xl sm:text-2xl font-extrabold text-slate-900 tabular-nums">
                  {totalStockUnits > 0 ? `${totalStockUnits} pcs` : `${availableDishCount} in stock`}
                </p>
              </div>

              <div className="rounded-2xl bg-white p-4 sm:p-5 shadow-2xs">
                <p className="text-xs font-medium text-slate-600">Total Revenue</p>
                <p className="mt-2.5 text-xl sm:text-2xl font-extrabold text-slate-900 tabular-nums">
                  {formatPaise(selectedRestForMenu.totalSales || 0)}
                </p>
              </div>
            </div>
          </div>

          {/* White Products / Menu Table Card */}
          <div className="rounded-3xl border border-[#e2ece8] bg-white p-5 sm:p-6 shadow-xs space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="relative w-full lg:max-w-sm">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
                <Input
                  value={dishSearch}
                  onChange={(e) => setDishSearch(e.target.value)}
                  placeholder="Search..."
                  className="h-10 rounded-full bg-[#f7fbfa] border-[#e2ece8] pl-10 text-xs sm:text-sm"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Select value={activeMenuCat} onValueChange={setActiveMenuCat}>
                  <SelectTrigger className="h-9 w-auto min-w-[140px] rounded-full border-[#e2ece8] bg-[#f7fbfa] px-3.5 text-xs font-semibold text-slate-700">
                    <SelectValue placeholder="Category" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Items ({allDishes.length})</SelectItem>
                    {menuCategories.map((c) => (
                      <SelectItem key={c._id || c.name} value={c.name}>
                        {c.name} ({(c.items || []).length})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Button
                  size="sm"
                  onClick={() => setIsAddDishOpen(true)}
                  className="rounded-xl h-9 px-4 text-xs font-bold"
                >
                  <Plus className="size-3.5" />
                  <span>Add Item</span>
                </Button>
              </div>
            </div>

            <div className="rounded-2xl border border-[#edf4f1] overflow-hidden">
              {loadingMenu ? (
                <div className="py-12 text-center text-xs text-slate-500">
                  Loading store products from database…
                </div>
              ) : filteredDishes.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <p className="text-sm font-semibold text-slate-700">No items found</p>
                  <Button size="sm" variant="secondary" onClick={() => setIsAddDishOpen(true)}>
                    <Plus className="size-3.5" />
                    Add First Item
                  </Button>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="bg-[#f8fcfb] hover:bg-[#f8fcfb]">
                      <TableHead className="w-10">
                        <input
                          type="checkbox"
                          checked={allDishesSelected}
                          onChange={toggleAllDishes}
                          className="size-4 rounded border-slate-300 accent-[#044e4a] cursor-pointer"
                          aria-label="Select all items"
                        />
                      </TableHead>
                      <TableHead>ID</TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>Stock</TableHead>
                      <TableHead>Price</TableHead>
                      <TableHead>Sold Out</TableHead>
                      <TableHead>Income</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredDishes.map((dish) => {
                      const statsForItem = itemSalesMap.get(
                        String(dish.name || '').trim().toLowerCase()
                      ) || { qty: 0, income: 0 };
                      const dishThumb = Array.isArray(dish.images) ? dish.images[0] : dish.image;
                      const isInStock = dish.isAvailable !== false;

                      return (
                        <TableRow
                          key={dish._id}
                          data-state={selectedDishIds.includes(dish._id) ? 'selected' : undefined}
                        >
                          <TableCell>
                            <input
                              type="checkbox"
                              checked={selectedDishIds.includes(dish._id)}
                              onChange={() => toggleDishRow(dish._id)}
                              className="size-4 rounded border-slate-300 accent-[#044e4a] cursor-pointer"
                              aria-label={`Select ${dish.name}`}
                            />
                          </TableCell>
                          <TableCell className="font-mono text-xs font-semibold text-slate-600">
                            #{String(dish._id || '').slice(-5)}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2.5 min-w-[160px]">
                              {dishThumb ? (
                                <img
                                  src={dishThumb}
                                  alt={dish.name}
                                  className="size-8 rounded-lg border border-[#e2ece8] object-cover shrink-0 bg-slate-50"
                                />
                              ) : (
                                <span
                                  className={cn(
                                    'flex size-8 shrink-0 items-center justify-center rounded-lg border text-[10px] font-bold bg-[#fafdfc]',
                                    dish.isVeg
                                      ? 'border-emerald-300 text-emerald-600'
                                      : 'border-rose-300 text-rose-600'
                                  )}
                                >
                                  ●
                                </span>
                              )}
                              <span className="font-semibold text-slate-900 truncate max-w-[190px]">
                                {dish.name}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="text-xs font-medium text-slate-600">
                            {dish.catName}
                          </TableCell>
                          <TableCell>
                            <button
                              type="button"
                              onClick={() => handleToggleDish(dish)}
                              className={cn(
                                'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold cursor-pointer transition',
                                isInStock
                                  ? 'bg-[#d1fae5] text-[#047857] hover:bg-emerald-200/70'
                                  : 'bg-[#ffe4e8] text-[#be123c] hover:bg-rose-200/70'
                              )}
                              title="Click to toggle stock status"
                            >
                              {isInStock ? 'In Stock' : 'Sold Out'}
                            </button>
                          </TableCell>
                          <TableCell className="font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                            {formatRupees(dish.price ? dish.price / 100 : 0)}
                          </TableCell>
                          <TableCell className="text-xs text-slate-600 tabular-nums whitespace-nowrap">
                            {statsForItem.qty} pcs
                          </TableCell>
                          <TableCell className="font-bold text-slate-900 tabular-nums whitespace-nowrap">
                            {formatPaise(statsForItem.income)}
                          </TableCell>
                          <TableCell className="text-xs text-slate-600 whitespace-nowrap">
                            {formatShortDate(dish.createdAt || selectedRestForMenu.createdAt)}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="inline-flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => setPreviewDish(dish)}
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-[#eefaf6] hover:text-[#044e4a] transition cursor-pointer"
                                title="View Item Details"
                              >
                                <Eye className="size-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteDish(dish)}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition cursor-pointer"
                                title="Delete Item"
                              >
                                <Trash2 className="size-4" />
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
        </div>
      ) : (
        <>
          <div className="rounded-3xl border border-[#e2ece8] bg-white p-5 sm:p-6 shadow-xs space-y-5">
        {/* Header Row matching reference: Title left, Add Seller + Export right */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
              {pageTitle}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {activeView === 'pending'
                ? `${pendingAppsCount} pending onboarding request${pendingAppsCount === 1 ? '' : 's'}`
                : `${filteredSellers.length} seller store${filteredSellers.length === 1 ? '' : 's'} registered`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              onClick={() => setIsModalOpen(true)}
              className="rounded-xl px-4 h-9 text-xs font-bold shadow-xs"
            >
              <Plus className="size-3.5" />
              <span>Add Seller</span>
            </Button>

            {activeView === 'pending' ? (
              <Button
                variant="outline"
                onClick={loadApplications}
                disabled={loadingApps}
                className="rounded-xl px-4 h-9 text-xs font-bold"
              >
                <RefreshCw className={`size-3.5 ${loadingApps ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </Button>
            ) : (
              <Button
                onClick={handleExportCsv}
                className="rounded-xl px-4 h-9 text-xs font-bold shadow-xs"
              >
                <Download className="size-3.5" />
                <span>Export</span>
              </Button>
            )}
          </div>
        </div>

        {/* Search Left + Pill Controls / Dropdowns Right */}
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

          <div className="flex flex-wrap items-center gap-2">
            <Select value={activeView} onValueChange={setView}>
              <SelectTrigger className="h-9 w-auto min-w-[140px] rounded-full border-[#e2ece8] bg-[#f7fbfa] px-3.5 text-xs font-semibold text-slate-700">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Sellers ({sellers.length})</SelectItem>
                <SelectItem value="grid">Seller Grid</SelectItem>
                <SelectItem value="pending">
                  Pending Sellers{pendingAppsCount > 0 ? ` (${pendingAppsCount})` : ''}
                </SelectItem>
              </SelectContent>
            </Select>

            {activeView === 'pending' ? (
              <Select value={appStatusFilter} onValueChange={setAppStatusFilter}>
                <SelectTrigger className="h-9 w-auto min-w-[130px] rounded-full border-[#e2ece8] bg-[#f7fbfa] px-3.5 text-xs font-semibold text-slate-700">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Status</SelectItem>
                  <SelectItem value="PENDING">Pending</SelectItem>
                  <SelectItem value="APPROVED">Approved</SelectItem>
                  <SelectItem value="REJECTED">Rejected</SelectItem>
                </SelectContent>
              </Select>
            ) : (
              <>
                <Select
                  value={statusFilter}
                  onValueChange={(val) => {
                    setStatusFilter(val);
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="h-9 w-auto min-w-[125px] rounded-full border-[#e2ece8] bg-[#f7fbfa] px-3.5 text-xs font-semibold text-slate-700">
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Status</SelectItem>
                    <SelectItem value="ACTIVE">Active</SelectItem>
                    <SelectItem value="INACTIVE">Inactive</SelectItem>
                  </SelectContent>
                </Select>

                <Select value={sortOrder} onValueChange={setSortOrder}>
                  <SelectTrigger className="h-9 w-auto min-w-[120px] rounded-full border-[#e2ece8] bg-[#f7fbfa] px-3.5 text-xs font-semibold text-slate-700">
                    <SelectValue placeholder="Date" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NEWEST">Newest</SelectItem>
                    <SelectItem value="OLDEST">Oldest</SelectItem>
                    <SelectItem value="TOP_SALES">Top Sales</SelectItem>
                  </SelectContent>
                </Select>
              </>
            )}
          </div>
        </div>

        {/* VIEW 1: ALL SELLERS TABLE (Exact match to screenshot) */}
        {activeView === 'all' && (
          <div className="rounded-2xl border border-[#edf4f1] overflow-hidden">
            {filteredSellers.length === 0 ? (
              <div className="py-14 text-center space-y-2">
                <Store className="mx-auto size-9 text-slate-300" />
                <p className="text-sm font-semibold text-slate-700">No sellers found</p>
                <p className="text-xs text-slate-500">
                  Try clearing search or onboarding a new seller.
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
                        aria-label="Select all sellers on page"
                      />
                    </TableHead>
                    <TableHead>ID</TableHead>
                    <TableHead>Seller</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Phone Number</TableHead>
                    <TableHead>Store Name</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Total Item</TableHead>
                    <TableHead>Total Sales</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedSellers.map((rest, idx) => {
                    const emblem = STORE_EMBLEMS[idx % STORE_EMBLEMS.length];
                    const EmblemIcon = emblem.Icon;
                    const isSelected = selectedIds.includes(rest.id);
                    const shortId = `#${String(rest.id || '').slice(-5)}`;

                    return (
                      <TableRow key={rest.id} data-state={isSelected ? 'selected' : undefined}>
                        <TableCell>
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleRow(rest.id)}
                            className="size-4 rounded border-slate-300 accent-[#044e4a] cursor-pointer"
                            aria-label={`Select ${rest.name}`}
                          />
                        </TableCell>
                        <TableCell className="font-mono text-xs font-semibold text-slate-600">
                          {shortId}
                        </TableCell>
                        <TableCell className="font-semibold text-slate-800 whitespace-nowrap">
                          {rest.ownerName || rest.name}
                        </TableCell>
                        <TableCell className="text-xs text-slate-600 max-w-[180px] truncate">
                          {rest.email || '—'}
                        </TableCell>
                        <TableCell className="text-xs text-slate-600 whitespace-nowrap">
                          {rest.phone}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2.5 min-w-[150px]">
                            <span
                              className={cn(
                                'flex size-7 shrink-0 items-center justify-center rounded-full text-white shadow-2xs',
                                emblem.bg
                              )}
                            >
                              <EmblemIcon className="size-3.5" />
                            </span>
                            <span className="font-semibold text-slate-900 truncate max-w-[150px]">
                              {rest.name}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <span
                            className={cn(
                              'inline-flex items-center rounded-full px-3 py-0.5 text-[11px] font-bold',
                              rest.isOpen
                                ? 'bg-[#d1fae5] text-[#047857]'
                                : 'bg-[#e7f6f1] text-[#0f766e]'
                            )}
                          >
                            {rest.isOpen ? 'Active' : 'Inactive'}
                          </span>
                        </TableCell>
                        <TableCell className="text-xs font-medium text-slate-700 whitespace-nowrap">
                          {rest.totalItemsDisplay ?? 0} pcs
                        </TableCell>
                        <TableCell className="font-bold text-slate-900 tabular-nums whitespace-nowrap">
                          {formatPaise(rest.totalSales || 0)}
                        </TableCell>
                        <TableCell className="text-xs text-slate-600 whitespace-nowrap">
                          {formatShortDate(rest.createdAt)}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => handleOpenMenu(rest, idx)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-[#eefaf6] hover:text-[#044e4a] transition cursor-pointer"
                              title="View Seller Details"
                              aria-label={`View ${rest.name}`}
                            >
                              <Eye className="size-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditSeller(rest)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-[#eefaf6] hover:text-[#044e4a] transition cursor-pointer"
                              title="Edit Seller Status & Verification"
                              aria-label={`Edit ${rest.name}`}
                            >
                              <Pencil className="size-4" />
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
        )}

        {/* VIEW 2: SELLER GRID */}
        {activeView === 'grid' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {paginatedSellers.map((rest, idx) => {
              const emblem = STORE_EMBLEMS[idx % STORE_EMBLEMS.length];
              const EmblemIcon = emblem.Icon;
              return (
                <div
                  key={rest.id}
                  className="rounded-2xl border border-[#e2ece8] bg-white p-5 flex flex-col justify-between gap-4 hover:border-[#bfd8d0] transition shadow-2xs"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={cn(
                            'flex size-10 shrink-0 items-center justify-center rounded-2xl text-white shadow-xs',
                            emblem.bg
                          )}
                        >
                          <EmblemIcon className="size-5" />
                        </span>
                        <div className="min-w-0">
                          <h3 className="font-bold text-slate-900 text-base truncate">{rest.name}</h3>
                          <p className="text-[11px] text-slate-500 truncate">{rest.ownerName}</p>
                        </div>
                      </div>
                      <Badge variant="warning" className="shrink-0">
                        <Star className="size-3 fill-current" />
                        <span>
                          {typeof rest.rating === 'object' && rest.rating !== null
                            ? rest.rating.average || 4.5
                            : rest.rating || 4.5}
                        </span>
                      </Badge>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <Badge variant={rest.category === 'Grocery' ? 'success' : 'secondary'}>
                        {rest.category}
                      </Badge>
                      <button
                        type="button"
                        onClick={() => handleToggleVerification(rest)}
                        className="cursor-pointer"
                      >
                        <Badge variant={rest.isVerified ? 'info' : 'outline'}>
                          {rest.isVerified ? (
                            <>
                              <ShieldCheck className="size-3" /> Verified
                            </>
                          ) : (
                            <>
                              <ShieldAlert className="size-3" /> Unverified
                            </>
                          )}
                        </Badge>
                      </button>
                    </div>

                    <div className="space-y-1 text-xs text-slate-600">
                      <div className="flex items-center gap-1.5">
                        <MapPin className="size-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{rest.locality}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Phone className="size-3.5 text-slate-400 shrink-0" />
                        <span>{rest.phone}</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 rounded-xl border border-[#edf4f1] bg-[#f7fbfa] p-2.5 text-xs">
                      <div>
                        <p className="text-[10px] text-slate-500">Total Sales</p>
                        <p className="font-extrabold text-[#044e4a]">
                          {formatPaise(rest.totalSales || 0)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-slate-500">Commission</p>
                        <p className="font-bold text-slate-900 flex items-center gap-0.5">
                          {rest.commissionRate}
                          <Percent className="size-3 text-slate-500" />
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2.5 border-t border-[#edf4f1] pt-3">
                    <div className="flex items-center justify-between">
                      <span
                        className={cn(
                          'text-xs font-bold',
                          rest.isOpen ? 'text-emerald-700' : 'text-slate-500'
                        )}
                      >
                        {rest.isOpen ? 'Active & Open' : 'Inactive / Closed'}
                      </span>
                      <Switch
                        checked={Boolean(rest.isOpen)}
                        onCheckedChange={() => toggleSellerStatus(rest.id)}
                      />
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full"
                      onClick={() => handleOpenMenu(rest, idx)}
                    >
                      <UtensilsCrossed className="size-3.5 text-[#044e4a]" />
                      <span>View Seller Details</span>
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* VIEW 3: PENDING SELLERS / ONBOARDING APPLICATIONS */}
        {activeView === 'pending' && (
          <div className="rounded-2xl border border-[#edf4f1] overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="bg-[#f8fcfb] hover:bg-[#f8fcfb]">
                  <TableHead>Business</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Tax / GST</TableHead>
                  <TableHead>Contact</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Review</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loadingApps ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-12 text-center text-slate-400">
                      <RefreshCw className="mx-auto mb-2 size-5 animate-spin text-[#044e4a]" />
                      Loading seller applications…
                    </TableCell>
                  </TableRow>
                ) : applicationsError ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-12 text-center text-rose-600">
                      <AlertCircle className="mx-auto mb-2 size-5" />
                      {applicationsError}
                    </TableCell>
                  </TableRow>
                ) : filteredApps.length ? (
                  filteredApps.map((app) => {
                    const status = (app.status || 'PENDING').toUpperCase();
                    const isPending = status === 'PENDING';
                    const isApproved = status === 'APPROVED';

                    return (
                      <TableRow key={app._id}>
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <div className="grid size-9 place-items-center rounded-xl bg-[#e7f6f1] text-[#044e4a] shrink-0">
                              <Building2 className="size-4" />
                            </div>
                            <div>
                              <p className="font-bold text-slate-900">
                                {app.businessName || app.name || 'Vendor Shop'}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {app.address?.city || app.address?.line1 || 'City not provided'}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="capitalize">
                            {app.category || app.vertical || 'Commerce'}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          {app.gstNumber || app.taxId || (
                            <span className="text-slate-400 italic">Not provided</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <p className="font-semibold text-slate-900">
                            {app.applicantName || app.ownerName || app.user?.name || 'Applicant'}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {app.phone || app.contactPhone || app.user?.phone || 'N/A'}
                          </p>
                        </TableCell>
                        <TableCell>
                          <span
                            className={cn(
                              'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold',
                              isApproved
                                ? 'bg-[#d1fae5] text-[#047857]'
                                : status === 'REJECTED'
                                ? 'bg-[#ffe4e8] text-[#be123c]'
                                : 'bg-[#fef3c7] text-[#b45309]'
                            )}
                          >
                            {status}
                          </span>
                          {app.rejectionReason && (
                            <p
                              className="mt-1 max-w-xs truncate text-[11px] text-rose-600"
                              title={app.rejectionReason}
                            >
                              {app.rejectionReason}
                            </p>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          {isPending ? (
                            <div className="flex justify-end gap-2">
                              <Button
                                size="sm"
                                disabled={actionInProgress}
                                onClick={() => handleApproveApp(app)}
                              >
                                <CheckCircle className="size-3.5" />
                                Approve
                              </Button>
                              <Button
                                size="sm"
                                variant="softDestructive"
                                disabled={actionInProgress}
                                onClick={() => setRejectModal({ open: true, app, reason: '' })}
                              >
                                <X className="size-3.5" />
                                Reject
                              </Button>
                            </div>
                          ) : (
                            <span className="text-xs italic text-slate-400">
                              {isApproved ? 'Active in System' : 'Rejected'}
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })
                ) : (
                  <TableRow>
                    <TableCell colSpan={6} className="py-12 text-center text-slate-500">
                      No seller applications found in this filter.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

          {activeView !== 'pending' && (
            <Pagination
              currentPage={page}
              totalItems={filteredSellers.length}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
              pageSizeOptions={[10, 20, 50]}
            />
          )}
        </>
      )}

      {/* Quick Edit Seller Dialog */}
      <Dialog open={Boolean(editingSeller)} onOpenChange={(open) => !open && setEditingSeller(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Seller — {editingSeller?.name}</DialogTitle>
            <DialogDescription>
              Update store status and verification badge
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveSellerEdit} className="space-y-4">
            <div className="flex items-center justify-between rounded-xl border border-[#e2ece8] bg-[#f7fbfa] px-4 py-3">
              <div>
                <p className="text-xs font-bold text-slate-900">Store Active</p>
                <p className="text-[11px] text-slate-500">Allow store to accept orders</p>
              </div>
              <Switch checked={editActive} onCheckedChange={setEditActive} />
            </div>

            <div className="flex items-center justify-between rounded-xl border border-[#e2ece8] bg-[#f7fbfa] px-4 py-3">
              <div>
                <p className="text-xs font-bold text-slate-900">Verified Seller</p>
                <p className="text-[11px] text-slate-500">Display verified badge on storefront</p>
              </div>
              <Switch checked={editVerified} onCheckedChange={setEditVerified} />
            </div>

            <div className="space-y-1.5">
              <Label>Seller Commission (%)</Label>
              <Input
                type="number"
                min={0}
                max={100}
                step="0.5"
                value={editCommission}
                onChange={(e) => setEditCommission(e.target.value)}
              />
            </div>

            {editingSeller?.kyc && (
              <div className="rounded-xl border border-[#e2ece8] bg-slate-50 p-3 text-[11px] space-y-1">
                <p className="font-bold text-slate-700">KYC &amp; Bank Snapshot</p>
                <p>GST: {editingSeller.kyc.gstNumber || '—'} · PAN: {editingSeller.kyc.panNumber || '—'}</p>
                <p>
                  Bank:{' '}
                  {editingSeller.kyc.bankAccountLast4
                    ? `****${editingSeller.kyc.bankAccountLast4} (${editingSeller.kyc.bankIfsc})`
                    : editingSeller.kyc.upiId || 'Not configured'}
                </p>
              </div>
            )}

            <DialogFooter className="flex flex-wrap justify-between gap-2">
              {editingSeller && (
                <Button
                  type="button"
                  variant={editingSeller.approvalStatus === 'suspended' ? 'outline' : 'destructive'}
                  onClick={() => handleToggleSuspendSeller(editingSeller)}
                  className="mr-auto"
                >
                  {editingSeller.approvalStatus === 'suspended' ? 'Reactivate Seller' : 'Suspend Seller'}
                </Button>
              )}
              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={() => setEditingSeller(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={savingEdit}>
                  {savingEdit ? 'Saving…' : 'Save Changes'}
                </Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Item Preview Dialog */}
      <Dialog open={Boolean(previewDish)} onOpenChange={(open) => !open && setPreviewDish(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{previewDish?.name}</DialogTitle>
            <DialogDescription>Category: {previewDish?.catName}</DialogDescription>
          </DialogHeader>
          {previewDish && (
            <div className="space-y-4 text-xs">
              <div className="flex items-center justify-between rounded-xl border border-[#e2ece8] bg-[#fafdfc] p-3.5">
                <span className="font-semibold text-slate-600">Price</span>
                <span className="text-sm font-extrabold text-[#044e4a]">
                  {formatRupees(previewDish.price ? previewDish.price / 100 : 0)}
                </span>
              </div>
              {previewDish.description && (
                <div className="rounded-xl border border-[#e2ece8] p-3.5 text-slate-600">
                  {previewDish.description}
                </div>
              )}
              <div className="flex items-center justify-between rounded-xl border border-[#e2ece8] bg-[#f7fbfa] px-4 py-3">
                <span className="font-bold text-slate-900">In Stock</span>
                <Switch
                  checked={previewDish.isAvailable !== false}
                  onCheckedChange={() => {
                    handleToggleDish(previewDish);
                    setPreviewDish((prev) =>
                      prev ? { ...prev, isAvailable: prev.isAvailable === false } : null
                    );
                  }}
                />
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Add Dish Dialog */}
      <Dialog open={isAddDishOpen} onOpenChange={setIsAddDishOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Item to Menu</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAddDish} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label>Item Name *</Label>
              <Input
                required
                placeholder="e.g. Paneer Butter Masala"
                value={newDish.name}
                onChange={(e) => setNewDish({ ...newDish, name: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Price (₹) *</Label>
                <Input
                  type="number"
                  required
                  placeholder="249"
                  value={newDish.price}
                  onChange={(e) => setNewDish({ ...newDish, price: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Category</Label>
                <Input
                  value={newDish.categoryName}
                  onChange={(e) => setNewDish({ ...newDish, categoryName: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Textarea
                rows={2}
                value={newDish.description}
                onChange={(e) => setNewDish({ ...newDish, description: e.target.value })}
              />
            </div>
            <div className="flex items-center justify-between rounded-xl border border-[#e2ece8] bg-[#f7fbfa] px-3.5 py-2.5">
              <span className="text-xs font-semibold text-slate-800">Pure Vegetarian</span>
              <Switch
                checked={newDish.isVeg}
                onCheckedChange={(checked) => setNewDish({ ...newDish, isVeg: checked })}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsAddDishOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save Item</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add Seller Dialog */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Onboard New Seller Partner</DialogTitle>
            <DialogDescription>Create a storefront account directly in the system.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAddRestaurant} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label>Store Name *</Label>
              <Input
                required
                placeholder="e.g. Vendra Tech Hub"
                value={newRest.name}
                onChange={(e) => setNewRest({ ...newRest, name: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Vertical *</Label>
                <select
                  value={newRest.category}
                  onChange={(e) => setNewRest({ ...newRest, category: e.target.value })}
                  className="flex h-10 w-full rounded-xl border border-[#d5e3de] bg-white px-3 text-sm text-slate-900 outline-none focus:border-[#0d9488]"
                >
                  <option value="General">General / Commerce</option>
                  <option value="Food">Food &amp; Restaurants</option>
                  <option value="Grocery">Quick Grocery / Mart</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Commission %</Label>
                <Input
                  type="number"
                  value={newRest.commissionRate}
                  onChange={(e) =>
                    setNewRest({ ...newRest, commissionRate: Number(e.target.value) })
                  }
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Specialties / Description *</Label>
              <Input
                required
                placeholder="e.g. Electronics, Accessories"
                value={newRest.cuisine}
                onChange={(e) => setNewRest({ ...newRest, cuisine: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Locality / Area</Label>
                <Input
                  placeholder="Sector 18, Noida"
                  value={newRest.locality}
                  onChange={(e) => setNewRest({ ...newRest, locality: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Contact Phone</Label>
                <Input
                  placeholder="+91 98000 00000"
                  value={newRest.phone}
                  onChange={(e) => setNewRest({ ...newRest, phone: e.target.value })}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save Partner</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Reject Application Dialog */}
      <Dialog
        open={rejectModal.open}
        onOpenChange={(open) => !open && setRejectModal({ open: false, app: null, reason: '' })}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-rose-700">
              <AlertCircle className="size-5" />
              <span>Reject Application</span>
            </DialogTitle>
            <DialogDescription>
              Provide a rejection reason for{' '}
              <strong>{rejectModal.app?.businessName || rejectModal.app?.name}</strong>.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleConfirmReject} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Rejection Reason *</Label>
              <Textarea
                required
                rows={3}
                placeholder="e.g. Incomplete GST documentation or invalid address"
                value={rejectModal.reason}
                onChange={(e) => setRejectModal({ ...rejectModal, reason: e.target.value })}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setRejectModal({ open: false, app: null, reason: '' })}
              >
                Cancel
              </Button>
              <Button type="submit" variant="destructive" disabled={actionInProgress}>
                {actionInProgress ? 'Rejecting…' : 'Confirm Rejection'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};
