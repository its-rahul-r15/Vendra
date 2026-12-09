import { Bell, CheckCheck } from 'lucide-react';
import { notificationsApi } from '@/api';
import { useUiStore } from '@/stores/ui.store';

export function SellerNotificationsTab({ notifications = [], onRefresh }) {
  const toast = useUiStore((s) => s.toast);
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const markRead = async (id) => {
    try {
      await notificationsApi.markRead(id);
      onRefresh?.();
    } catch {
      /* ignore */
    }
  };

  const markAllRead = async () => {
    try {
      await notificationsApi.markAllRead();
      toast('All notifications marked read', 'success');
      onRefresh?.();
    } catch (err) {
      toast(err.message || 'Could not mark notifications read', 'error');
    }
  };

  return (
    <div className="rounded-3xl border border-[#e2ece8] bg-white p-5 sm:p-6 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#eefaf6] text-[#044e4a]">
            <Bell className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold tracking-tight text-slate-900">
              Store Notifications
            </h2>
            <p className="text-xs text-slate-500">
              {unreadCount > 0
                ? `${unreadCount} unread alert${unreadCount === 1 ? '' : 's'}`
                : 'You are all caught up'}
            </p>
          </div>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={markAllRead}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#044e4a] px-4 py-2 text-xs font-bold text-white hover:bg-[#06635e]"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            Mark All Read
          </button>
        )}
      </div>

      <div className="mt-5 space-y-3">
        {notifications.map((n) => (
          <button
            key={n._id}
            type="button"
            onClick={() => !n.isRead && markRead(n._id)}
            className={`w-full rounded-2xl border p-4 text-left transition-all ${
              n.isRead
                ? 'border-[#e2ece8] bg-white hover:border-[#cde0d9]'
                : 'border-[#bae6d8] bg-[#eefaf6] hover:bg-[#e3f6ef]'
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                {!n.isRead && (
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#044e4a]" />
                )}
                <p className="text-sm font-bold text-slate-900">{n.title}</p>
              </div>
              <span className="text-[11px] font-medium text-slate-400">
                {n.createdAt
                  ? new Date(n.createdAt).toLocaleString('en-IN')
                  : '—'}
              </span>
            </div>
            {n.body && (
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                {n.body}
              </p>
            )}
          </button>
        ))}

        {notifications.length === 0 && (
          <div className="rounded-2xl border border-dashed border-[#d5e3de] bg-[#f7fbfa] py-14 text-center text-sm text-slate-500">
            No notifications yet.
          </div>
        )}
      </div>
    </div>
  );
}
