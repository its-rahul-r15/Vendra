import { useEffect, useState } from 'react';
import { Banknote, IndianRupee, Landmark, RefreshCw, Send, TrendingUp, X } from 'lucide-react';
import { vendorsApi } from '@/api';
import { formatINRFromPaise } from '@/utils/money';
import { useUiStore } from '@/stores/ui.store';
import { Spinner } from '@/components/ui/Spinner';

const SETTLEMENT_BADGE = {
  settled: 'bg-[#d1fae5] text-[#047857]',
  paid: 'bg-[#d1fae5] text-[#047857]',
  completed: 'bg-[#d1fae5] text-[#047857]',
  approved: 'bg-[#dbeafe] text-[#1d4ed8]',
  processing: 'bg-[#dbeafe] text-[#1d4ed8]',
  requested: 'bg-[#fef3c7] text-[#b45309]',
  pending: 'bg-[#fef3c7] text-[#b45309]',
  rejected: 'bg-[#ffe4e8] text-[#be123c]',
  failed: 'bg-[#ffe4e8] text-[#be123c]',
};

export function SellerEarningsTab({ vendor }) {
  const toast = useUiStore((s) => s.toast);
  const [earnings, setEarnings] = useState(null);
  const [payouts, setPayouts] = useState(null);
  const [loading, setLoading] = useState(true);
  const [payoutModal, setPayoutModal] = useState(false);
  const [payoutAmountRupees, setPayoutAmountRupees] = useState('');
  const [payoutMethod, setPayoutMethod] = useState('BANK_TRANSFER');
  const [payoutNotes, setPayoutNotes] = useState('');
  const [requesting, setRequesting] = useState(false);

  const load = async () => {
    if (!vendor?._id) return;
    setLoading(true);
    try {
      const [e, p] = await Promise.all([
        vendorsApi.myEarnings({}, vendor._id),
        vendorsApi.myPayouts({}, vendor._id),
      ]);
      setEarnings(e);
      setPayouts(p);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [vendor?._id]);

  if (loading && !earnings) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center rounded-3xl border border-[#e2ece8] bg-white">
        <Spinner />
      </div>
    );
  }

  const s = earnings?.summary || {};
  const entries = earnings?.entries || [];
  const settlements = payouts?.settlements || [];

  function openRequestModal() {
    setPayoutAmountRupees(s.availableBalancePaise ? String(Math.floor(s.availableBalancePaise / 100)) : '');
    setPayoutMethod(vendor?.kyc?.bankAccountLast4 ? 'BANK_TRANSFER' : 'UPI');
    setPayoutNotes('');
    setPayoutModal(true);
  }

  async function handleRequestPayout(e) {
    e.preventDefault();
    const amountPaise = Math.round(Number(payoutAmountRupees || 0) * 100);
    if (amountPaise <= 0) {
      toast('Enter a valid payout amount', 'error');
      return;
    }
    setRequesting(true);
    try {
      await vendorsApi.requestPayout({ amountPaise, payoutMethod, notes: payoutNotes.trim() }, vendor._id);
      toast('Payout request submitted for admin approval!', 'success');
      setPayoutModal(false);
      await load();
    } catch (err) {
      toast(err.message || 'Could not request payout', 'error');
    } finally {
      setRequesting(false);
    }
  }

  const kpis = [
    {
      label: 'Available Payout',
      value: formatINRFromPaise(s.availableBalancePaise || 0),
      pill: `Pending: ${formatINRFromPaise(s.inProcessingPaise || 0)}`,
      bg: 'bg-[#c9f0e8]',
      icon: Banknote,
    },
    {
      label: 'Net Earnings & Settled',
      value: formatINRFromPaise(s.netEarningsPaise || 0),
      pill: `Settled: ${formatINRFromPaise(s.settledPaise || 0)}`,
      bg: 'bg-[#cad8fd]',
      icon: Landmark,
    },
    {
      label: 'Gross Sales',
      value: formatINRFromPaise(s.grossSalesPaise || 0),
      pill: 'Delivered orders',
      bg: 'bg-[#fef1a2]',
      icon: TrendingUp,
    },
    {
      label: `Platform Commission (${s.commissionPercent || 0}%)`,
      value: formatINRFromPaise(s.commissionPaise || 0),
      pill: `Refunds: ${formatINRFromPaise(s.refundsPaise || 0)}`,
      bg: 'bg-[#fddcf0]',
      icon: IndianRupee,
    },
  ];

  return (
    <div className="space-y-5">
      <div className="rounded-3xl border border-[#e2ece8] bg-white p-5 sm:p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold tracking-tight text-slate-900">
              Earnings &amp; Settlements
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Commission breakdown, order ledger credits, and bank payouts
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openRequestModal}
              disabled={(s.availableBalancePaise || 0) <= 0}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#044e4a] px-4 py-2 text-xs font-bold text-white hover:bg-[#033b38] disabled:opacity-45 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              Request Payout
            </button>
            <button
              type="button"
              onClick={load}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#d5e3de] bg-[#f7fbfa] px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-[#eefaf6] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {kpis.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.label}
                className={`${card.bg} flex flex-col justify-between rounded-2xl p-4 sm:p-5 transition-transform hover:-translate-y-0.5`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-700">{card.label}</p>
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-white/80 text-[#044e4a]">
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap items-end justify-between gap-2">
                  <span className="text-xl font-extrabold tracking-tight text-slate-900">
                    {card.value}
                  </span>
                  <span className="rounded-full bg-white px-2.5 py-1 text-[10px] font-bold text-slate-700 shadow-2xs">
                    {card.pill}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Order Earnings Ledger */}
      <div className="rounded-3xl border border-[#e2ece8] bg-white p-5 sm:p-6 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">Order Earnings Ledger</h3>
            <p className="text-xs text-slate-500">
              {entries.length} {entries.length === 1 ? 'transaction' : 'transactions'} recorded
            </p>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#e2ece8] bg-[#f7fbfa] text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="rounded-l-xl px-4 py-3">Order</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Description</th>
                <th className="px-4 py-3">Date</th>
                <th className="rounded-r-xl px-4 py-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef4f1]">
              {entries.map((entry) => {
                const isDebit = (entry.debitPaise || 0) > 0;
                const amount = isDebit ? entry.debitPaise : entry.creditPaise || 0;
                return (
                  <tr key={entry._id} className="transition-colors hover:bg-[#f7fbfa]/70">
                    <td className="px-4 py-3.5 font-mono text-xs font-bold text-slate-800">
                      {entry.orderId?.orderNumber || '—'}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="inline-flex rounded-full bg-[#eefaf6] px-2.5 py-0.5 text-[11px] font-semibold capitalize text-[#044e4a]">
                        {(entry.type || '').replace(/_/g, ' ') || 'entry'}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">
                      {entry.description || '—'}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-500">
                      {entry.at ? new Date(entry.at).toLocaleDateString('en-IN') : '—'}
                    </td>
                    <td
                      className={`px-4 py-3.5 text-right text-xs font-extrabold ${
                        isDebit ? 'text-[#be123c]' : 'text-[#047857]'
                      }`}
                    >
                      {isDebit ? '−' : '+'}
                      {formatINRFromPaise(amount)}
                    </td>
                  </tr>
                );
              })}
              {entries.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-sm text-slate-400">
                    No earnings transactions recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Settlement & Payout History */}
      <div className="rounded-3xl border border-[#e2ece8] bg-white p-5 sm:p-6 shadow-xs">
        <div>
          <h3 className="text-base font-extrabold text-slate-900">
            Settlement &amp; Payout History
          </h3>
          <p className="text-xs text-slate-500">
            Scheduled and completed payouts to your linked bank account
          </p>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[600px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#e2ece8] bg-[#f7fbfa] text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="rounded-l-xl px-4 py-3">Settlement Window</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Transaction / UTR</th>
                <th className="rounded-r-xl px-4 py-3 text-right">Net Payout</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef4f1]">
              {settlements.map((st) => {
                const statusKey = (st.status || 'pending').toLowerCase();
                const badgeClass =
                  SETTLEMENT_BADGE[statusKey] || 'bg-slate-100 text-slate-700';
                return (
                  <tr key={st._id} className="transition-colors hover:bg-[#f7fbfa]/70">
                    <td className="px-4 py-3.5 text-xs font-semibold text-slate-800">
                      {st.windowStart
                        ? new Date(st.windowStart).toLocaleDateString('en-IN')
                        : '—'}{' '}
                      &ndash;{' '}
                      {st.windowEnd
                        ? new Date(st.windowEnd).toLocaleDateString('en-IN')
                        : '—'}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold capitalize ${badgeClass}`}
                      >
                        {st.status || 'pending'}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-500">
                      {st.payoutTransactionId || 'Pending transfer'}
                    </td>
                    <td className="px-4 py-3.5 text-right text-sm font-extrabold text-[#044e4a]">
                      {formatINRFromPaise(st.netPayablePaise || 0)}
                    </td>
                  </tr>
                );
              })}
              {settlements.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-12 text-center text-sm text-slate-400">
                    No settlement payouts have been processed yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Request Payout Modal */}
      {payoutModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleRequestPayout}
            className="w-full max-w-md rounded-3xl border border-[#e2ece8] bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">Request Bank Payout</h3>
                <p className="text-xs text-slate-500">
                  Available balance: {formatINRFromPaise(s.availableBalancePaise || 0)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayoutModal(false)}
                className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Payout Amount (₹)
              </label>
              <input
                type="number"
                min="1"
                max={Math.floor((s.availableBalancePaise || 0) / 100)}
                value={payoutAmountRupees}
                onChange={(e) => setPayoutAmountRupees(e.target.value)}
                required
                className="w-full rounded-xl border border-[#d5e3de] px-3.5 py-2.5 text-sm font-bold text-slate-900 outline-none focus:border-[#044e4a]"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Payout Method
              </label>
              <select
                value={payoutMethod}
                onChange={(e) => setPayoutMethod(e.target.value)}
                className="w-full rounded-xl border border-[#d5e3de] px-3.5 py-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-[#044e4a]"
              >
                <option value="BANK_TRANSFER">
                  Bank Transfer {vendor?.kyc?.bankAccountLast4 ? `(****${vendor.kyc.bankAccountLast4})` : ''}
                </option>
                <option value="UPI">
                  UPI {vendor?.kyc?.upiId ? `(${vendor.kyc.upiId})` : ''}
                </option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Notes (optional)
              </label>
              <input
                type="text"
                value={payoutNotes}
                onChange={(e) => setPayoutNotes(e.target.value)}
                placeholder="Weekly settlement request"
                className="w-full rounded-xl border border-[#d5e3de] px-3.5 py-2.5 text-xs text-slate-800 outline-none focus:border-[#044e4a]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPayoutModal(false)}
                className="rounded-xl border border-[#d5e3de] px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={requesting}
                className="rounded-xl bg-[#044e4a] px-4 py-2 text-xs font-bold text-white hover:bg-[#033b38] disabled:opacity-50 cursor-pointer"
              >
                {requesting ? 'Submitting…' : 'Submit Request'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
