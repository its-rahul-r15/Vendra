import React, { useState, useEffect, useCallback } from 'react';
import {
  Landmark,
  CreditCard,
  RotateCcw,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Banknote,
  Plus,
} from 'lucide-react';
import { api } from '@/services/api';
import { useApp } from '@/context/AppContext';
import { formatPaise, rupeesToPaise } from '@/utils/formatters';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

const PAYOUT_VARIANT = {
  PAID: 'success',
  APPROVED: 'info',
  REQUESTED: 'warning',
  DRAFT: 'secondary',
  REJECTED: 'destructive',
};

export const Payouts = () => {
  const { sellers, showToast } = useApp();
  const [activeTab, setActiveTab] = useState('PAYOUTS');
  const [statusFilter, setStatusFilter] = useState('all');
  const [payouts, setPayouts] = useState([]);
  const [payments, setPayments] = useState([]);
  const [returnsList, setReturnsList] = useState([]);
  const [loading, setLoading] = useState(true);

  const [markPaidModal, setMarkPaidModal] = useState({ open: false, item: null, utr: '', notes: '' });
  const [rejectModal, setRejectModal] = useState({ open: false, item: null, reason: '' });
  const [createModal, setCreateModal] = useState({ open: false, vendorId: '', amount: '', notes: '' });
  const [submitting, setSubmitting] = useState(false);

  const loadFinanceData = useCallback(async () => {
    setLoading(true);
    try {
      const [payoutRes, payRes, retRes] = await Promise.allSettled([
        api.getPayouts({ status: statusFilter, limit: 100 }),
        api.getPayments({ limit: 100 }),
        api.getReturns({ limit: 100 }),
      ]);
      if (payoutRes.status === 'fulfilled') {
        setPayouts(payoutRes.value?.settlements || []);
      }
      if (payRes.status === 'fulfilled') {
        setPayments(payRes.value?.payments || []);
      }
      if (retRes.status === 'fulfilled') {
        setReturnsList(retRes.value?.returns || []);
      }
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadFinanceData();
  }, [loadFinanceData]);

  const handleApprove = async (id) => {
    try {
      await api.approvePayout(id);
      showToast('Payout approved! Ready to mark paid.');
      loadFinanceData();
    } catch (err) {
      showToast(err.response?.data?.message || err.message, 'error');
    }
  };

  const handleConfirmReject = async (e) => {
    e.preventDefault();
    if (!rejectModal.item) return;
    setSubmitting(true);
    try {
      await api.rejectPayout(rejectModal.item._id, rejectModal.reason || 'Rejected by admin');
      showToast('Payout request rejected', 'info');
      setRejectModal({ open: false, item: null, reason: '' });
      loadFinanceData();
    } catch (err) {
      showToast(err.response?.data?.message || err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmMarkPaid = async (e) => {
    e.preventDefault();
    if (!markPaidModal.item) return;
    setSubmitting(true);
    try {
      await api.markPayoutPaid(markPaidModal.item._id, {
        payoutTransactionId: markPaidModal.utr.trim() || undefined,
        notes: markPaidModal.notes.trim() || undefined,
      });
      showToast('Payout marked as PAID and ledger updated!');
      setMarkPaidModal({ open: false, item: null, utr: '', notes: '' });
      loadFinanceData();
    } catch (err) {
      showToast(err.response?.data?.message || err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreatePayout = async (e) => {
    e.preventDefault();
    if (!createModal.vendorId || !createModal.amount) return;
    setSubmitting(true);
    try {
      await api.createPayout({
        vendorId: createModal.vendorId,
        amountPaise: rupeesToPaise(createModal.amount),
        notes: createModal.notes.trim() || 'Admin manual settlement',
      });
      showToast('Seller settlement created!');
      setCreateModal({ open: false, vendorId: '', amount: '', notes: '' });
      loadFinanceData();
    } catch (err) {
      showToast(err.response?.data?.message || err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleProcessReturnRefund = async (order) => {
    const amountPaise = order.refund?.amountPaise || order.pricing?.totalPaise || 0;
    if (!window.confirm(`Execute Razorpay/ledger refund of ${formatPaise(amountPaise)} for ${order.orderNumber}?`)) {
      return;
    }
    try {
      await api.processRefund(order._id, {
        amountPaise,
        reason: order.returnRequest?.reason || 'Return refund processed by admin',
        reasonCode: 'CUSTOMER_REQUEST',
        refundTo: 'ORIGINAL',
      });
      showToast('Refund executed & ledger debited!');
      loadFinanceData();
    } catch (err) {
      showToast(err.response?.data?.message || err.message, 'error');
    }
  };

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-xl sm:text-2xl font-extrabold">
                Payouts, Payments &amp; Returns
              </CardTitle>
              <CardDescription>
                Approve seller payout requests, track gateway transactions, and settle return refunds
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" onClick={loadFinanceData}>
                <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </Button>
              <Button size="sm" onClick={() => setCreateModal({ open: true, vendorId: sellers[0]?.id || '', amount: '', notes: '' })}>
                <Plus className="size-3.5" />
                <span>New Settlement</span>
              </Button>
            </div>
          </div>

          <Tabs value={activeTab} onValueChange={setActiveTab} className="mt-3">
            <TabsList>
              <TabsTrigger value="PAYOUTS">
                <Landmark className="size-3.5" /> Seller Payouts ({payouts.length})
              </TabsTrigger>
              <TabsTrigger value="PAYMENTS">
                <CreditCard className="size-3.5" /> Payment Transactions ({payments.length})
              </TabsTrigger>
              <TabsTrigger value="RETURNS">
                <RotateCcw className="size-3.5" /> Return Requests ({returnsList.length})
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </CardHeader>

        <CardContent>
          {activeTab === 'PAYOUTS' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {['all', 'REQUESTED', 'APPROVED', 'PAID', 'REJECTED'].map((st) => (
                  <Button
                    key={st}
                    size="sm"
                    variant={statusFilter === st ? 'default' : 'outline'}
                    onClick={() => setStatusFilter(st)}
                    className="h-8 text-xs"
                  >
                    {st === 'all' ? 'All' : st}
                  </Button>
                ))}
              </div>

              <div className="rounded-2xl border border-[#edf4f1] overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Seller</TableHead>
                      <TableHead>Bank / Method</TableHead>
                      <TableHead>Amount</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>UTR / Ref</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {payouts.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} className="py-10 text-center text-xs text-slate-400">
                          No seller payout settlements found.
                        </TableCell>
                      </TableRow>
                    ) : (
                      payouts.map((st) => (
                        <TableRow key={st._id}>
                          <TableCell>
                            <div className="font-bold text-slate-900 text-xs">{st.vendorId?.name || 'Seller'}</div>
                            <div className="text-[11px] text-slate-500">
                              {new Date(st.createdAt).toLocaleDateString('en-IN')}
                            </div>
                          </TableCell>
                          <TableCell className="text-xs text-slate-600">
                            <div>{st.payoutMethod || 'BANK_TRANSFER'}</div>
                            <div className="text-[11px] text-slate-400">
                              {st.bankSnapshot?.accountLast4 ? `****${st.bankSnapshot.accountLast4} · ${st.bankSnapshot.ifsc}` : st.vendorId?.kyc?.upiId || '—'}
                            </div>
                          </TableCell>
                          <TableCell className="font-extrabold text-slate-900">
                            {formatPaise(st.netPayablePaise || 0)}
                          </TableCell>
                          <TableCell>
                            <Badge variant={PAYOUT_VARIANT[st.status] || 'secondary'}>{st.status}</Badge>
                          </TableCell>
                          <TableCell className="font-mono text-xs text-slate-500">
                            {st.payoutTransactionId || '—'}
                          </TableCell>
                          <TableCell className="text-right space-x-1.5">
                            {st.status === 'REQUESTED' && (
                              <>
                                <Button size="sm" variant="outline" onClick={() => handleApprove(st._id)} className="h-7 text-xs">
                                  <CheckCircle2 className="size-3 text-emerald-600" /> Approve
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => setRejectModal({ open: true, item: st, reason: '' })}
                                  className="h-7 text-xs text-rose-600"
                                >
                                  <XCircle className="size-3" /> Reject
                                </Button>
                              </>
                            )}
                            {['REQUESTED', 'APPROVED', 'DRAFT'].includes(st.status) && (
                              <Button
                                size="sm"
                                onClick={() => setMarkPaidModal({ open: true, item: st, utr: '', notes: '' })}
                                className="h-7 text-xs"
                              >
                                <Banknote className="size-3" /> Mark Paid
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}

          {activeTab === 'PAYMENTS' && (
            <div className="rounded-2xl border border-[#edf4f1] overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Order #</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Method</TableHead>
                    <TableHead>Gateway ID</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {payments.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="py-10 text-center text-xs text-slate-400">
                        No payment records found.
                      </TableCell>
                    </TableRow>
                  ) : (
                    payments.map((p) => (
                      <TableRow key={p._id}>
                        <TableCell className="font-mono text-xs font-bold text-[#044e4a]">
                          {p.order?.orderNumber || String(p.order?._id || p.order).slice(-6)}
                        </TableCell>
                        <TableCell className="text-xs">
                          <div className="font-semibold text-slate-900">{p.user?.name || 'Customer'}</div>
                          <div className="text-[11px] text-slate-400">{p.user?.email || p.user?.phone}</div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">{p.method}</Badge>
                        </TableCell>
                        <TableCell className="font-mono text-xs text-slate-500">
                          {p.razorpayPaymentId || p.razorpayOrderId || '—'}
                        </TableCell>
                        <TableCell>
                          <Badge variant={p.status === 'paid' ? 'success' : p.status === 'failed' ? 'destructive' : 'warning'}>
                            {String(p.status || '').toUpperCase()}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right font-extrabold">
                          {formatPaise(p.amount || 0)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          )}

          {activeTab === 'RETURNS' && (
            <div className="rounded-2xl border border-[#edf4f1] overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Order #</TableHead>
                    <TableHead>Seller</TableHead>
                    <TableHead>Customer &amp; Reason</TableHead>
                    <TableHead>Return Status</TableHead>
                    <TableHead>Refund Status</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {returnsList.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="py-10 text-center text-xs text-slate-400">
                        No return requests found.
                      </TableCell>
                    </TableRow>
                  ) : (
                    returnsList.map((ord) => (
                      <TableRow key={ord._id}>
                        <TableCell className="font-mono text-xs font-bold text-[#044e4a]">
                          {ord.orderNumber}
                        </TableCell>
                        <TableCell className="text-xs font-semibold text-slate-800">
                          {ord.vendorId?.name || 'Seller'}
                        </TableCell>
                        <TableCell className="text-xs">
                          <div className="font-semibold text-slate-900">
                            {ord.customerId?.name || ord.user?.name || 'Customer'}
                          </div>
                          <div className="text-[11px] text-slate-500">{ord.returnRequest?.reason}</div>
                        </TableCell>
                        <TableCell>
                          <Badge variant={ord.returnRequest?.status === 'COMPLETED' || ord.returnRequest?.status === 'APPROVED' ? 'success' : ord.returnRequest?.status === 'REJECTED' ? 'destructive' : 'warning'}>
                            {ord.returnRequest?.status}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant={ord.refund?.status === 'COMPLETED' ? 'success' : 'secondary'}>
                            {ord.refund?.status || 'NONE'}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          {ord.returnRequest?.status === 'APPROVED' && ord.refund?.status !== 'COMPLETED' && (
                            <Button size="sm" onClick={() => handleProcessReturnRefund(ord)} className="h-7 text-xs">
                              Execute Refund
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Mark Paid Dialog */}
      <Dialog open={markPaidModal.open} onOpenChange={(o) => setMarkPaidModal({ ...markPaidModal, open: o })}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm Bank Transfer / UTR</DialogTitle>
            <DialogDescription>
              Settling {formatPaise(markPaidModal.item?.netPayablePaise || 0)} to {markPaidModal.item?.vendorId?.name}.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleConfirmMarkPaid} className="space-y-3">
            <div className="space-y-1.5">
              <Label>Bank UTR / Reference Number</Label>
              <Input
                placeholder="e.g. UTR3290482304"
                value={markPaidModal.utr}
                onChange={(e) => setMarkPaidModal({ ...markPaidModal, utr: e.target.value })}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Notes (optional)</Label>
              <Input
                placeholder="NEFT / IMPS transfer settled"
                value={markPaidModal.notes}
                onChange={(e) => setMarkPaidModal({ ...markPaidModal, notes: e.target.value })}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setMarkPaidModal({ open: false, item: null, utr: '', notes: '' })}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Recording…' : 'Confirm & Debit Ledger'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Reject Dialog */}
      <Dialog open={rejectModal.open} onOpenChange={(o) => setRejectModal({ ...rejectModal, open: o })}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Payout Request</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleConfirmReject} className="space-y-3">
            <div className="space-y-1.5">
              <Label>Rejection Reason</Label>
              <Input
                placeholder="e.g. Invalid bank IFSC"
                value={rejectModal.reason}
                onChange={(e) => setRejectModal({ ...rejectModal, reason: e.target.value })}
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRejectModal({ open: false, item: null, reason: '' })}>
                Cancel
              </Button>
              <Button type="submit" variant="destructive" disabled={submitting}>
                Reject Payout
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Create Payout Dialog */}
      <Dialog open={createModal.open} onOpenChange={(o) => setCreateModal({ ...createModal, open: o })}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Seller Settlement</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreatePayout} className="space-y-3">
            <div className="space-y-1.5">
              <Label>Select Seller</Label>
              <select
                value={createModal.vendorId}
                onChange={(e) => setCreateModal({ ...createModal, vendorId: e.target.value })}
                className="w-full rounded-xl border border-[#e2ece8] px-3 py-2 text-xs font-semibold"
                required
              >
                <option value="">Choose seller…</option>
                {sellers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Amount (₹)</Label>
              <Input
                type="number"
                min="1"
                value={createModal.amount}
                onChange={(e) => setCreateModal({ ...createModal, amount: e.target.value })}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Notes</Label>
              <Input
                value={createModal.notes}
                onChange={(e) => setCreateModal({ ...createModal, notes: e.target.value })}
                placeholder="Weekly payout batch"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateModal({ open: false, vendorId: '', amount: '', notes: '' })}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                Create Settlement
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};
