import { useEffect, useState } from 'react'
import { MessageSquareReply, Star } from 'lucide-react'
import { vendorsApi } from '@/api'
import { useUiStore } from '@/stores/ui.store'
import { Spinner } from '@/components/ui/Spinner'

export function SellerReviewsTab({ vendor }) {
  const toast = useUiStore((s) => s.toast)

  const [reviews, setReviews] = useState([])
  const [summary, setSummary] = useState({ ratingAverage: 0, ratingCount: 0 })
  const [loading, setLoading] = useState(true)
  const [repliedFilter, setRepliedFilter] = useState('all')
  const [replyDrafts, setReplyDrafts] = useState({})
  const [savingId, setSavingId] = useState('')

  useEffect(() => {
    if (!vendor?._id) return
    loadReviews()
  }, [vendor?._id, repliedFilter])

  async function loadReviews() {
    setLoading(true)
    try {
      const params = {}
      if (repliedFilter === 'replied') params.replied = 'true'
      if (repliedFilter === 'unreplied') params.replied = 'false'
      const res = await vendorsApi.myReviews(params, vendor._id)
      setReviews(res.reviews || [])
      setSummary({
        ratingAverage: res.ratingAverage || 0,
        ratingCount: res.ratingCount || 0,
      })
    } catch (err) {
      toast(err.message || 'Could not load reviews', 'error')
    } finally {
      setLoading(false)
    }
  }

  async function handleReply(reviewId) {
    const text = (replyDrafts[reviewId] || '').trim()
    if (text.length < 2) {
      toast('Enter a reply of at least 2 characters', 'error')
      return
    }
    setSavingId(reviewId)
    try {
      await vendorsApi.replyToReview(reviewId, text, vendor._id)
      toast('Reply published', 'success')
      loadReviews()
    } catch (err) {
      toast(err.message || 'Failed to post reply', 'error')
    } finally {
      setSavingId('')
    }
  }

  return (
    <div className="space-y-6 animate-rise">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="rounded-2xl bg-white px-5 py-3 shadow-xs flex items-center gap-2">
            <Star className="size-5 fill-amber-400 text-amber-400" />
            <span className="text-xl font-black text-[#120b0d]">
              {Number(summary.ratingAverage || 0).toFixed(1)}
            </span>
            <span className="text-xs text-[#6e686a]">({summary.ratingCount} ratings)</span>
          </div>
        </div>

        <select
          value={repliedFilter}
          onChange={(e) => setRepliedFilter(e.target.value)}
          className="h-10 rounded-xl bg-white px-3.5 text-xs font-bold text-[#120b0d] shadow-xs outline-none"
        >
          <option value="all">All Reviews</option>
          <option value="unreplied">Needs Reply</option>
          <option value="replied">Replied</option>
        </select>
      </div>

      {loading ? (
        <div className="flex justify-center py-20">
          <Spinner className="size-7 text-[#120b0d]" />
        </div>
      ) : !reviews.length ? (
        <div className="rounded-3xl bg-white p-12 text-center shadow-[0_6px_24px_-12px_rgba(18,11,13,0.08)]">
          <p className="text-base font-black text-[#120b0d]">No customer reviews yet</p>
          <p className="mt-1 text-xs text-[#6e686a]">Customer ratings on delivered orders will show up here.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {reviews.map((rev) => (
            <div
              key={rev._id}
              className="rounded-3xl bg-white p-5 sm:p-6 shadow-[0_6px_24px_-12px_rgba(18,11,13,0.08)] space-y-3"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-[#120b0d]">{rev.user?.name || 'Verified Buyer'}</p>
                  <p className="text-[11px] text-[#6e686a]">
                    {rev.order?.orderNumber ? `${rev.order.orderNumber} · ` : ''}
                    {new Date(rev.createdAt).toLocaleDateString('en-IN')}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1 text-xs font-black text-amber-700">
                  <Star className="size-3.5 fill-amber-400 text-amber-400" />
                  {rev.rating}/5
                </span>
              </div>

              {rev.text ? <p className="text-xs text-[#3b3738] leading-relaxed">{rev.text}</p> : null}

              {rev.sellerReply?.text ? (
                <div className="rounded-2xl bg-[#f7f6f3] p-3.5 text-xs">
                  <p className="font-bold text-[#990024]">Your Reply</p>
                  <p className="mt-0.5 text-[#120b0d]">{rev.sellerReply.text}</p>
                </div>
              ) : (
                <div className="flex gap-2 pt-1">
                  <input
                    type="text"
                    value={replyDrafts[rev._id] || ''}
                    onChange={(e) => setReplyDrafts({ ...replyDrafts, [rev._id]: e.target.value })}
                    placeholder="Write a public reply to this review..."
                    className="flex-1 rounded-xl bg-[#f7f6f3] px-3.5 py-2 text-xs font-medium outline-none"
                  />
                  <button
                    type="button"
                    disabled={savingId === rev._id}
                    onClick={() => handleReply(rev._id)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#120b0d] hover:bg-[#990024] text-white px-4 py-2 text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    <MessageSquareReply className="size-3.5" />
                    <span>Reply</span>
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
