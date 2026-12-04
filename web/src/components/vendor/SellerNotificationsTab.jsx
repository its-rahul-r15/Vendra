import { Bell, CheckCheck } from 'lucide-react'
import { notificationsApi } from '@/api'
import { useUiStore } from '@/stores/ui.store'

export function SellerNotificationsTab({ notifications = [], onRefresh }) {
  const toast = useUiStore((s) => s.toast)

  async function markOne(id) {
    try {
      await notificationsApi.markRead(id)
      onRefresh?.()
    } catch {
      /* ignore */
    }
  }

  async function markAll() {
    try {
      await notificationsApi.markAllRead()
      toast('All notifications marked read', 'info')
      onRefresh?.()
    } catch {
      /* ignore */
    }
  }

  return (
    <div className="space-y-5 max-w-3xl animate-rise">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-black text-[#120b0d]">Seller Alerts & Notifications</h2>
          <p className="text-xs text-[#6e686a]">New orders, low stock warnings, return requests, and payouts</p>
        </div>
        {notifications.some((n) => !n.isRead) ? (
          <button
            type="button"
            onClick={markAll}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-bold text-[#120b0d] shadow-xs cursor-pointer"
          >
            <CheckCheck className="size-4" />
            <span>Mark All Read</span>
          </button>
        ) : null}
      </div>

      {!notifications.length ? (
        <div className="rounded-3xl bg-white p-12 text-center shadow-[0_6px_24px_-12px_rgba(18,11,13,0.08)]">
          <Bell className="mx-auto size-7 text-[#8c8587]" />
          <p className="mt-3 text-base font-black text-[#120b0d]">You are all caught up</p>
          <p className="mt-1 text-xs text-[#6e686a]">Alerts for new orders and low inventory will appear here.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {notifications.map((n) => (
            <div
              key={n._id}
              onClick={() => !n.isRead && markOne(n._id)}
              className={`rounded-2xl p-4 shadow-[0_4px_18px_-10px_rgba(18,11,13,0.08)] flex items-start justify-between gap-4 transition ${
                n.isRead ? 'bg-white' : 'bg-[#fdf2f4]/70 cursor-pointer'
              }`}
            >
              <div>
                <p className="text-xs font-black text-[#120b0d]">{n.title}</p>
                <p className="mt-1 text-xs text-[#5c5658]">{n.body}</p>
                <p className="mt-1.5 text-[10px] font-semibold text-[#8c8587]">
                  {new Date(n.createdAt).toLocaleString('en-IN')}
                </p>
              </div>
              {!n.isRead ? (
                <span className="size-2.5 rounded-full bg-[#990024] shrink-0 mt-1" />
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
