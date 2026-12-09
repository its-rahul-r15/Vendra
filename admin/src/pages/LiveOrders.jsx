import React, { useState, useMemo, useCallback } from 'react';
import {
  ShoppingBag,
  Search,
  CheckCircle,
  XCircle,
  Bike,
  Eye,
  RotateCcw,
  Download,
  Mail,
  Receipt,
  RefreshCw,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { formatRupees } from '@/utils/formatters';
import { Pagination } from '@/components/common/Pagination';
import { api } from '@/services/api';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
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
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';

function getOrderStatusPill(status) {
  switch (status) {
    case 'DELIVERED':
      return 'bg-[#d1fae5] text-[#047857]';
    case 'CANCELLED':
      return 'bg-[#ffe4e8] text-[#be123c]';
    case 'PENDING':
      return 'bg-[#fef3c7] text-[#b45309]';
    case 'PREPARING':
    case 'READY':
      return 'bg-[#dbeafe] text-[#1d4ed8]';
    case 'OUT_FOR_DELIVERY':
      return 'bg-[#e0f2fe] text-[#0369a1]';
    case 'CONFIRMED':
      return 'bg-[#ede9fe] text-[#6d28d9]';
    default:
      return 'bg-slate-100 text-slate-700';
  }
}

function formatShortDate(dateValue, fallback) {
  if (!dateValue) return fallback || '—';
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return fallback || '—';
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export const LiveOrders = () => {
  const { orders, updateOrderStatus, showToast, refetchAll } = useApp();
  const [selectedFilter, setSelectedFilter] = useState('ALL');
  const [paymentFilter, setPaymentFilter] = useState('ALL');
  const [extraFilter, setExtraFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [selectedOrders, setSelectedOrders] = useState([]);
  const [showDetailSheet, setShowDetailSheet] = useState(false);
  const [detailOrder, setDetailOrder] = useState(null);
  const [showRefundModal, setShowRefundModal] = useState(false);
  const [refundOrder, setRefundOrder] = useState(null);
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const [invoiceOrder, setInvoiceOrder] = useState(null);

  const toggleSelectOrder = useCallback((orderId) => {
    setSelectedOrders((prev) =>
      prev.includes(orderId) ? prev.filter((id) => id !== orderId) : [...prev, orderId]
    );
  }, []);

  const clearSelection = useCallback(() => setSelectedOrders([]), []);

  const handleRefund = (order) => {
    setRefundOrder(order);
    setShowRefundModal(true);
  };

  const processRefund = async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const payload = {
      amountPaise: Number(formData.get('amountPaise')),
      reason: formData.get('reason'),
      reasonCode: formData.get('reasonCode'),
      refundTo: formData.get('refundTo'),
      notes: formData.get('notes'),
    };
    try {
      await api.processRefund(refundOrder.rawId || refundOrder.id, payload);
      showToast('Refund processed successfully', 'success');
      setShowRefundModal(false);
      setRefundOrder(null);
      refetchAll?.();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to process refund', 'error');
    }
  };

  const handleGenerateInvoice = (order) => {
    setInvoiceOrder(order);
    setShowInvoiceModal(true);
  };

  const generateInvoice = async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    try {
      await api.generateInvoice(invoiceOrder.rawId || invoiceOrder.id, {
        gstNumber: formData.get('gstNumber'),
      });
      showToast('Invoice generated successfully', 'success');
      setShowInvoiceModal(false);
      setInvoiceOrder(null);
      refetchAll?.();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to generate invoice', 'error');
    }
  };

  const sendInvoice = async (order) => {
    const target = order || invoiceOrder;
    if (!target) return;
    try {
      await api.sendInvoice(target.rawId || target.id);
      showToast('Invoice sent to customer', 'success');
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to send invoice', 'error');
    }
  };

  const handleDownloadInvoice = async (order) => {
    try {
      const blob = await api.downloadInvoice(order.rawId || order.id);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `invoice-${order.invoice?.invoiceNumber || order.orderNumber || order.id}.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      showToast('Invoice downloaded successfully', 'success');
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to download invoice', 'error');
    }
  };

  const handleBulkStatusUpdate = async (status) => {
    const reason = window.prompt(`Enter reason for bulk ${status} update:`);
    if (!reason) return;
    try {
      const rawIds = selectedOrders.map((id) => {
        const ord = orders.find((o) => o.id === id);
        return ord?.rawId || id;
      });
      const result = await api.bulkUpdateOrderStatus(rawIds, status, reason);
      showToast(
        `Bulk update: ${result.success?.length || 0} succeeded, ${result.failed?.length || 0} failed`
      );
      clearSelection();
      refetchAll?.();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to bulk update', 'error');
    }
  };

  const handleBulkRefund = () => {
    if (selectedOrders.length === 1) {
      const order = orders.find((o) => o.id === selectedOrders[0]);
      if (order) handleRefund(order);
    } else {
      showToast('Please select a single order for refund', 'error');
    }
  };

  const handleViewDetail = async (order) => {
    try {
      const response = await api.getOrderDetail(order.rawId || order.id);
      setDetailOrder(response.order || response);
      setShowDetailSheet(true);
    } catch {
      showToast('Failed to load order details', 'error');
    }
  };

  const filteredOrders = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return orders.filter((order) => {
      const matchesFilter = selectedFilter === 'ALL' || order.status === selectedFilter;
      const matchesPayment =
        paymentFilter === 'ALL' ||
        String(order.paymentMethod || '').toUpperCase() === paymentFilter;
      const matchesExtra =
        extraFilter === 'ALL' ||
        (extraFilter === 'REFUND' && order.refund?.status && order.refund.status !== 'NONE') ||
        (extraFilter === 'NO_INVOICE' &&
          (order.invoice?.status || 'NOT_GENERATED') === 'NOT_GENERATED');
      const sellerTitle = order.sellerName || order.restaurantName || '';
      const matchesSearch =
        !q ||
        (order.id || '').toLowerCase().includes(q) ||
        (order.customerName || '').toLowerCase().includes(q) ||
        (order.customerPhone || '').includes(q) ||
        sellerTitle.toLowerCase().includes(q);
      return matchesFilter && matchesPayment && matchesExtra && matchesSearch;
    });
  }, [orders, selectedFilter, paymentFilter, extraFilter, searchQuery]);

  const paginatedOrders = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredOrders.slice(start, start + pageSize);
  }, [filteredOrders, page, pageSize]);

  const allOnPageSelected =
    paginatedOrders.length > 0 && paginatedOrders.every((o) => selectedOrders.includes(o.id));

  const toggleSelectAll = () => {
    if (allOnPageSelected) {
      setSelectedOrders((prev) => prev.filter((id) => !paginatedOrders.some((o) => o.id === id)));
    } else {
      setSelectedOrders((prev) => [...new Set([...prev, ...paginatedOrders.map((o) => o.id)])]);
    }
  };

  return (
    <div className="space-y-4">
      {/* Main Clean White Sheet */}
      <div className="rounded-3xl border border-[#e2ece8] bg-white p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
              All Orders
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {filteredOrders.length} {filteredOrders.length === 1 ? 'order' : 'orders'} synced
            </p>
          </div>
          <Button onClick={() => refetchAll?.()} className="rounded-xl px-4 h-10 text-xs font-bold">
            <RefreshCw className="size-3.5" />
            <span>Sync Orders</span>
          </Button>
        </div>

        {/* Search Left + Pill Dropdowns Right */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative w-full lg:max-w-sm">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
            <Input
              placeholder="Search..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              className="h-10 rounded-full bg-[#f7fbfa] border-[#e2ece8] pl-10 text-xs sm:text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Select
              value={selectedFilter}
              onValueChange={(val) => {
                setSelectedFilter(val);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-auto min-w-[140px] rounded-full border-[#e2ece8] bg-[#f7fbfa] px-3.5 text-xs font-semibold text-slate-700">
                <SelectValue placeholder="Order status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Status ({orders.length})</SelectItem>
                <SelectItem value="PENDING">Pending</SelectItem>
                <SelectItem value="PREPARING">Preparing</SelectItem>
                <SelectItem value="OUT_FOR_DELIVERY">Out for Delivery</SelectItem>
                <SelectItem value="DELIVERED">Delivered</SelectItem>
                <SelectItem value="CANCELLED">Cancelled</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={paymentFilter}
              onValueChange={(val) => {
                setPaymentFilter(val);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-auto min-w-[130px] rounded-full border-[#e2ece8] bg-[#f7fbfa] px-3.5 text-xs font-semibold text-slate-700">
                <SelectValue placeholder="Payment" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Payments</SelectItem>
                <SelectItem value="ONLINE">Online</SelectItem>
                <SelectItem value="COD">COD</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={extraFilter}
              onValueChange={(val) => {
                setExtraFilter(val);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-auto min-w-[145px] rounded-full border-[#e2ece8] bg-[#f7fbfa] px-3.5 text-xs font-semibold text-slate-700">
                <SelectValue placeholder="Filter" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Invoices</SelectItem>
                <SelectItem value="NO_INVOICE">No Invoice Yet</SelectItem>
                <SelectItem value="REFUND">Refund Activity</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {selectedOrders.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#cde5dd] bg-[#eefaf6] p-3">
            <Badge variant="default">{selectedOrders.length} selected</Badge>
            <Button size="sm" variant="outline" onClick={() => handleBulkStatusUpdate('PREPARING')}>
              Mark Preparing
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => handleBulkStatusUpdate('OUT_FOR_DELIVERY')}
            >
              Mark Out for Delivery
            </Button>
            <Button size="sm" onClick={() => handleBulkStatusUpdate('DELIVERED')}>
              Mark Delivered
            </Button>
            <Button size="sm" variant="secondary" onClick={handleBulkRefund}>
              Refund
            </Button>
            <Button size="sm" variant="ghost" onClick={clearSelection}>
              Clear
            </Button>
          </div>
        )}

        {/* Clean Minimalist Orders Table */}
        <div className="rounded-2xl border border-[#edf4f1] overflow-hidden">
          {filteredOrders.length === 0 ? (
            <div className="py-14 text-center space-y-2">
              <ShoppingBag className="mx-auto size-10 text-slate-300" />
              <p className="text-sm font-semibold text-slate-700">No orders found</p>
              <p className="text-xs text-slate-500">
                Try changing the search query or filter dropdowns.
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
                      aria-label="Select all orders on page"
                    />
                  </TableHead>
                  <TableHead>ID</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Seller</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Payment</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Total</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedOrders.map((order) => {
                  const isSelected = selectedOrders.includes(order.id);
                  const sellerLabel = order.sellerName || order.restaurantName || 'Seller Partner';

                  return (
                    <TableRow key={order.id} data-state={isSelected ? 'selected' : undefined}>
                      <TableCell>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectOrder(order.id)}
                          className="size-4 rounded border-slate-300 accent-[#044e4a] cursor-pointer"
                          aria-label={`Select order ${order.id}`}
                        />
                      </TableCell>
                      <TableCell className="font-mono text-xs font-bold text-[#044e4a]">
                        #{String(order.id || '').slice(-6)}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2.5 min-w-[150px]">
                          <Avatar className="size-8 border border-[#e2ece8]">
                            <AvatarFallback className="text-[11px]">
                              {(order.customerName?.[0] || 'C').toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-semibold text-slate-900 truncate max-w-[150px]">
                              {order.customerName}
                            </p>
                            <p className="text-[11px] text-slate-400">{order.customerPhone}</p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-xs font-medium text-slate-700 max-w-[150px] truncate">
                        {sellerLabel}
                      </TableCell>
                      <TableCell>
                        <span
                          className={cn(
                            'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap',
                            getOrderStatusPill(order.status)
                          )}
                        >
                          {order.status}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span className="inline-flex items-center rounded-full bg-[#f1f5f4] px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                          {order.paymentMethod}
                        </span>
                      </TableCell>
                      <TableCell className="text-xs text-slate-600 whitespace-nowrap">
                        {formatShortDate(order.createdAt, order.placedAt)}
                      </TableCell>
                      <TableCell className="font-extrabold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatRupees(order.totalAmount)}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => handleViewDetail(order)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-[#eefaf6] hover:text-[#044e4a] transition cursor-pointer"
                            title="View full order details"
                          >
                            <Eye className="size-4" />
                          </button>

                          {order.status === 'PENDING' && (
                            <button
                              type="button"
                              onClick={() => updateOrderStatus(order.id, 'PREPARING')}
                              className="rounded-lg p-1.5 text-amber-600 hover:bg-amber-50 transition cursor-pointer"
                              title="Accept & Mark Preparing"
                            >
                              <CheckCircle className="size-4" />
                            </button>
                          )}

                          {order.status === 'PREPARING' && (
                            <button
                              type="button"
                              onClick={() => updateOrderStatus(order.id, 'OUT_FOR_DELIVERY')}
                              className="rounded-lg p-1.5 text-sky-600 hover:bg-sky-50 transition cursor-pointer"
                              title="Handover to Rider"
                            >
                              <Bike className="size-4" />
                            </button>
                          )}

                          {order.status === 'OUT_FOR_DELIVERY' && (
                            <button
                              type="button"
                              onClick={() => updateOrderStatus(order.id, 'DELIVERED')}
                              className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50 transition cursor-pointer"
                              title="Mark Delivered"
                            >
                              <CheckCircle className="size-4" />
                            </button>
                          )}

                          {order.status === 'DELIVERED' &&
                            order.invoice?.status === 'NOT_GENERATED' && (
                              <button
                                type="button"
                                onClick={() => handleGenerateInvoice(order)}
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-[#eefaf6] hover:text-[#044e4a] transition cursor-pointer"
                                title="Generate Invoice"
                              >
                                <Receipt className="size-4" />
                              </button>
                            )}

                          {order.invoice?.status === 'GENERATED' && (
                            <>
                              <button
                                type="button"
                                onClick={() => sendInvoice(order)}
                                className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50 transition cursor-pointer"
                                title="Send Invoice"
                              >
                                <Mail className="size-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDownloadInvoice(order)}
                                className="rounded-lg p-1.5 text-[#044e4a] hover:bg-[#eefaf6] transition cursor-pointer"
                                title="Download Invoice PDF"
                              >
                                <Download className="size-4" />
                              </button>
                            </>
                          )}

                          {order.status === 'DELIVERED' &&
                            order.payment?.status === 'paid' &&
                            order.refund?.status === 'NONE' && (
                              <button
                                type="button"
                                onClick={() => handleRefund(order)}
                                className="rounded-lg p-1.5 text-amber-600 hover:bg-amber-50 transition cursor-pointer"
                                title="Process Refund"
                              >
                                <RotateCcw className="size-4" />
                              </button>
                            )}

                          {['PENDING', 'PREPARING', 'OUT_FOR_DELIVERY'].includes(order.status) && (
                            <button
                              type="button"
                              onClick={() => {
                                const reason = window.prompt(
                                  'Enter cancellation reason:',
                                  'Item unavailable'
                                );
                                if (reason) updateOrderStatus(order.id, 'CANCELLED', reason);
                              }}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition cursor-pointer"
                              title="Cancel Order"
                            >
                              <XCircle className="size-4" />
                            </button>
                          )}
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

      {/* Order Detail Slide-Over Sheet */}
      <Sheet open={showDetailSheet} onOpenChange={setShowDetailSheet}>
        <SheetContent side="right" className="max-w-xl overflow-y-auto p-0">
          {detailOrder && (
            <>
              <SheetHeader className="bg-[#f6fbf9]">
                <div className="flex items-center justify-between pr-8">
                  <div>
                    <SheetTitle>
                      Order #{detailOrder.orderNumber || detailOrder._id || detailOrder.id}
                    </SheetTitle>
                    <SheetDescription>
                      Complete order metadata, items, fulfillment, and timeline
                    </SheetDescription>
                  </div>
                  {detailOrder.invoice?.status === 'GENERATED' && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleDownloadInvoice(detailOrder)}
                    >
                      <Download className="size-3.5" />
                      PDF
                    </Button>
                  )}
                </div>
              </SheetHeader>

              <div className="p-5 space-y-5 text-xs">
                <div className="grid grid-cols-2 gap-3 rounded-2xl border border-[#e2ece8] bg-[#fafdfc] p-4">
                  <div>
                    <p className="text-slate-400 font-semibold">Status</p>
                    <p className="mt-0.5 font-bold text-slate-900">
                      {detailOrder.orderStatus || detailOrder.status}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400 font-semibold">Payment</p>
                    <p className="mt-0.5 font-bold text-slate-900">
                      {detailOrder.paymentMethod || detailOrder.payment?.method}
                    </p>
                  </div>
                  <div className="col-span-2">
                    <p className="text-slate-400 font-semibold">Customer</p>
                    <p className="mt-0.5 font-bold text-slate-900">
                      {detailOrder.user?.name || detailOrder.customerName || 'N/A'} ·{' '}
                      {detailOrder.user?.phone || detailOrder.customerPhone || 'N/A'}
                    </p>
                  </div>
                  <div className="col-span-2">
                    <p className="text-slate-400 font-semibold">Seller</p>
                    <p className="mt-0.5 font-bold text-slate-900">
                      {detailOrder.restaurant?.name ||
                        detailOrder.vendorId?.name ||
                        detailOrder.restaurantName ||
                        'N/A'}
                    </p>
                  </div>
                  <div className="col-span-2">
                    <p className="text-slate-400 font-semibold">Delivery Address</p>
                    <p className="mt-0.5 text-slate-700">
                      {detailOrder.deliveryAddress?.line1 || ''}{' '}
                      {detailOrder.deliveryAddress?.city || ''} {detailOrder.address || ''}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400 font-semibold">Total</p>
                    <p className="mt-0.5 text-sm font-extrabold text-[#044e4a]">
                      {formatRupees(detailOrder.totalAmount || detailOrder.pricing?.totalPaise || 0)}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400 font-semibold">Invoice / Refund</p>
                    <p className="mt-0.5 font-semibold text-slate-800 capitalize">
                      {detailOrder.invoice?.status?.toLowerCase() || 'not_generated'} /{' '}
                      {detailOrder.refund?.status?.toLowerCase() || 'none'}
                    </p>
                  </div>
                </div>

                <div>
                  <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Items
                  </h4>
                  <div className="divide-y divide-[#edf4f1] rounded-xl border border-[#e2ece8] px-3">
                    {(detailOrder.items || []).map((item, idx) => {
                      const itemName =
                        item.menuItem?.name ||
                        item.itemId?.name ||
                        item.name ||
                        item.product?.name ||
                        'Item';
                      const itemPrice =
                        item.pricePaise ||
                        item.price ||
                        item.menuItem?.price ||
                        item.itemId?.price ||
                        0;
                      const itemQty = item.quantity || item.qty || 1;
                      return (
                        <div key={idx} className="flex items-center justify-between py-2">
                          <span className="text-slate-800">
                            <strong className="text-[#044e4a]">{itemQty}x</strong> {itemName}
                          </span>
                          <span className="font-bold text-slate-900">
                            {formatRupees(itemPrice * itemQty)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Timeline
                  </h4>
                  <div className="space-y-2">
                    {(detailOrder.timeline || []).length === 0 ? (
                      <p className="text-slate-400">No timeline events recorded yet.</p>
                    ) : (
                      (detailOrder.timeline || []).map((t, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl border border-[#edf4f1] bg-[#fafdfc] px-3 py-2 flex flex-wrap items-center gap-2 text-[11px]"
                        >
                          <span className="font-mono text-slate-400">
                            {new Date(t.at).toLocaleString()}
                          </span>
                          <Badge variant="secondary">{t.status}</Badge>
                          <span className="text-slate-600">
                            by {t.actor?.role} {t.reason ? `— ${t.reason}` : ''}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* Refund Dialog */}
      <Dialog
        open={showRefundModal}
        onOpenChange={(open) => {
          setShowRefundModal(open);
          if (!open) setRefundOrder(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Process Refund</DialogTitle>
            <DialogDescription>
              Order: {refundOrder?.id} — {refundOrder?.customerName}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={processRefund} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Refund Amount (Paise)</Label>
              <Input
                type="number"
                name="amountPaise"
                required
                min="1"
                max={refundOrder?.pricing?.totalPaise || (refundOrder?.totalAmount || 0) * 100}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Reason</Label>
              <Textarea name="reason" required rows={3} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Reason Code</Label>
                <select
                  name="reasonCode"
                  required
                  className="flex h-10 w-full rounded-xl border border-[#d5e3de] bg-white px-3 text-sm text-slate-900 outline-none focus:border-[#0d9488]"
                >
                  <option value="QUALITY">Quality Issue</option>
                  <option value="LATE_DELIVERY">Late Delivery</option>
                  <option value="WRONG_ITEM">Wrong Item</option>
                  <option value="CUSTOMER_REQUEST">Customer Request</option>
                  <option value="CANCELLED_BEFORE_PREP">Cancelled Before Prep</option>
                  <option value="OUT_OF_STOCK">Out of Stock</option>
                  <option value="DAMAGED">Damaged</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Refund To</Label>
                <select
                  name="refundTo"
                  required
                  className="flex h-10 w-full rounded-xl border border-[#d5e3de] bg-white px-3 text-sm text-slate-900 outline-none focus:border-[#0d9488]"
                >
                  <option value="ORIGINAL">Original Payment Method</option>
                  <option value="WALLET">Customer Wallet</option>
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                </select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Notes (Optional)</Label>
              <Textarea name="notes" rows={2} />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setShowRefundModal(false);
                  setRefundOrder(null);
                }}
              >
                Cancel
              </Button>
              <Button type="submit">Process Refund</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Invoice Dialog */}
      <Dialog
        open={showInvoiceModal}
        onOpenChange={(open) => {
          setShowInvoiceModal(open);
          if (!open) setInvoiceOrder(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Generate Invoice</DialogTitle>
            <DialogDescription>
              Order: {invoiceOrder?.id} — {invoiceOrder?.customerName}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={generateInvoice} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Customer GSTIN (Optional)</Label>
              <Input type="text" name="gstNumber" placeholder="Enter GSTIN" />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setShowInvoiceModal(false);
                  setInvoiceOrder(null);
                }}
              >
                Cancel
              </Button>
              <Button type="submit">Generate Invoice</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Pagination
        currentPage={page}
        totalItems={filteredOrders.length}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
      />
    </div>
  );
};
