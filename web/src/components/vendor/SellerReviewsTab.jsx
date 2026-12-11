import { useEffect, useState } from 'react';
import { ChevronDown, HelpCircle, MessageSquareReply, Star } from 'lucide-react';
import { vendorsApi } from '@/api';
import { useUiStore } from '@/stores/ui.store';
import { Spinner } from '@/components/ui/Spinner';

export function SellerReviewsTab({ vendor }) {
  const toast = useUiStore((s) => s.toast);
  const [subTab, setSubTab] = useState('reviews');
  const [reviews, setReviews] = useState([]);
  const [summary, setSummary] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [repliedFilter, setRepliedFilter] = useState('all');
  const [replyDrafts, setReplyDrafts] = useState({});
  const [answerDrafts, setAnswerDrafts] = useState({});
  const [savingId, setSavingId] = useState(null);

  const load = async () => {
    if (!vendor?._id) return;
    setLoading(true);
    try {
      if (subTab === 'reviews') {
        const params =
          repliedFilter === 'all'
            ? {}
            : { replied: repliedFilter === 'replied' ? 'true' : 'false' };
        const data = await vendorsApi.myReviews(params, vendor._id);
        setReviews(data.reviews || []);
        setSummary(data.summary || null);
      } else {
        const data = await vendorsApi.myQuestions({}, vendor._id);
        setQuestions(data.questions || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [vendor?._id, repliedFilter, subTab]);

  const handleAnswer = async (questionId) => {
    const text = (answerDrafts[questionId] || '').trim();
    if (!text) return;
    setSavingId(questionId);
    try {
      await vendorsApi.answerQuestion(questionId, text, vendor._id);
      toast('Answer published', 'success');
      setAnswerDrafts((prev) => ({ ...prev, [questionId]: '' }));
      load();
    } catch (err) {
      toast(err.message || 'Could not post answer', 'error');
    } finally {
      setSavingId(null);
    }
  };

  const handleReply = async (reviewId) => {
    const text = (replyDrafts[reviewId] || '').trim();
    if (!text) return;
    setSavingId(reviewId);
    try {
      await vendorsApi.replyToReview(reviewId, text, vendor._id);
      toast('Reply posted', 'success');
      setReplyDrafts((prev) => ({ ...prev, [reviewId]: '' }));
      load();
    } catch (err) {
      toast(err.message || 'Could not post reply', 'error');
    } finally {
      setSavingId(null);
    }
  };

  const avgRating = Number(
    summary?.ratingAverage ?? vendor?.ratingAverage ?? 0
  ).toFixed(1);
  const totalCount = summary?.ratingCount ?? vendor?.ratingCount ?? reviews.length;

  return (
    <div className="rounded-3xl border border-[#e2ece8] bg-white p-5 sm:p-6 shadow-xs">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-extrabold tracking-tight text-slate-900">
            {subTab === 'reviews' ? 'Customer Reviews' : 'Product Q&A'}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Build buyer trust by responding quickly to product &amp; delivery feedback
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-full border border-[#d5e3de] bg-[#f7fbfa] p-1">
            <button
              type="button"
              onClick={() => setSubTab('reviews')}
              className={`rounded-full px-3.5 py-1 text-xs font-bold transition cursor-pointer ${
                subTab === 'reviews' ? 'bg-[#044e4a] text-white' : 'text-slate-600'
              }`}
            >
              Reviews
            </button>
            <button
              type="button"
              onClick={() => setSubTab('qa')}
              className={`rounded-full px-3.5 py-1 text-xs font-bold transition cursor-pointer ${
                subTab === 'qa' ? 'bg-[#044e4a] text-white' : 'text-slate-600'
              }`}
            >
              Q&amp;A
            </button>
          </div>

          {/* Rating Summary Pill */}
          <div className="inline-flex items-center gap-2 rounded-full bg-[#fef1a2] px-4 py-2 text-xs font-bold text-slate-900">
            <Star className="h-4 w-4 fill-amber-500 text-amber-500" />
            <span>{avgRating}</span>
            <span className="text-slate-600 font-semibold">
              ({totalCount} {totalCount === 1 ? 'review' : 'reviews'})
            </span>
          </div>

          {subTab === 'reviews' ? (
            <div className="relative">
              <select
                value={repliedFilter}
                onChange={(e) => setRepliedFilter(e.target.value)}
                className="appearance-none rounded-full border border-[#d5e3de] bg-[#f7fbfa] py-2 pl-4 pr-9 text-xs font-semibold text-slate-700 outline-none focus:border-[#0d9488]"
              >
                <option value="all">All Reviews</option>
                <option value="unreplied">Needs Reply</option>
                <option value="replied">Replied</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            </div>
          ) : null}
        </div>
      </div>

      {/* Reviews or Q&A List */}
      <div className="mt-6">
        {loading ? (
          <div className="flex justify-center py-14">
            <Spinner />
          </div>
        ) : subTab === 'qa' ? (
          questions.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#d5e3de] bg-[#f7fbfa] py-14 text-center text-sm text-slate-500">
              No buyer questions yet.
            </div>
          ) : (
            <div className="space-y-4">
              {questions.map((q) => (
                <div
                  key={q._id}
                  className="rounded-2xl border border-[#e2ece8] bg-[#fcfefe] p-4 sm:p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <HelpCircle className="size-4 text-[#044e4a]" />
                      <span className="text-sm font-bold text-slate-900">
                        {q.userId?.name || 'Customer'}
                      </span>
                      {q.listingId?.itemId?.name ? (
                        <span className="rounded-full bg-[#eefaf6] px-2.5 py-0.5 text-[11px] font-semibold text-[#044e4a]">
                          {q.listingId.itemId.name}
                        </span>
                      ) : null}
                    </div>
                    <span className="text-[11px] text-slate-400">
                      {q.createdAt ? new Date(q.createdAt).toLocaleDateString('en-IN') : '—'}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-slate-800">{q.question}</p>
                  {q.answer?.text ? (
                    <div className="rounded-2xl border border-[#d0ebe1] bg-[#eefaf6] px-4 py-3 text-xs text-slate-700">
                      <span className="font-bold text-[#044e4a]">Your Answer: </span>
                      {q.answer.text}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        value={answerDrafts[q._id] || ''}
                        onChange={(e) =>
                          setAnswerDrafts((prev) => ({ ...prev, [q._id]: e.target.value }))
                        }
                        placeholder="Write a helpful answer for buyers..."
                        className="flex-1 rounded-full border border-[#d5e3de] bg-white px-4 py-2 text-xs text-slate-800 outline-none placeholder:text-slate-400 focus:border-[#0d9488]"
                      />
                      <button
                        type="button"
                        disabled={savingId === q._id || !(answerDrafts[q._id] || '').trim()}
                        onClick={() => handleAnswer(q._id)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#044e4a] px-4 py-2 text-xs font-bold text-white hover:bg-[#06635e] disabled:opacity-45 cursor-pointer"
                      >
                        {savingId === q._id ? 'Sending...' : 'Answer'}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )
        ) : reviews.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#d5e3de] bg-[#f7fbfa] py-14 text-center text-sm text-slate-500">
            No customer reviews match this filter yet.
          </div>
        ) : (
          <div className="space-y-4">
            {reviews.map((rev) => (
              <div
                key={rev._id}
                className="rounded-2xl border border-[#e2ece8] bg-[#fcfefe] p-4 sm:p-5 transition-colors hover:border-[#cde0d9]"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        {rev.user?.name || 'Verified Buyer'}
                      </span>
                      {rev.productName ? (
                        <span className="rounded-full bg-[#cad8fd] px-2.5 py-0.5 text-[11px] font-semibold text-slate-800">
                          {rev.productName}
                        </span>
                      ) : null}
                      {rev.order?.orderNumber && (
                        <span className="rounded-full bg-[#eefaf6] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#044e4a]">
                          #{rev.order.orderNumber}
                        </span>
                      )}
                      {rev.sellerReply?.text ? (
                        <span className="rounded-full bg-[#d1fae5] px-2.5 py-0.5 text-[10px] font-bold text-[#047857]">
                          Replied
                        </span>
                      ) : (
                        <span className="rounded-full bg-[#fef3c7] px-2.5 py-0.5 text-[10px] font-bold text-[#b45309]">
                          Needs reply
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {rev.createdAt
                        ? new Date(rev.createdAt).toLocaleDateString('en-IN')
                        : '—'}
                    </p>
                  </div>

                  <div className="flex items-center gap-0.5 rounded-full bg-amber-50 px-2.5 py-1">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star
                        key={i}
                        className={`h-3.5 w-3.5 ${
                          i < (rev.rating || 0)
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-slate-200'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                {rev.text && (
                  <p className="mt-3 text-sm leading-relaxed text-slate-700">
                    {rev.text}
                  </p>
                )}

                {rev.sellerReply?.text ? (
                  <div className="mt-3.5 rounded-2xl border border-[#d0ebe1] bg-[#eefaf6] px-4 py-3 text-xs text-slate-700">
                    <span className="font-bold text-[#044e4a]">Your Reply: </span>
                    {rev.sellerReply.text}
                  </div>
                ) : (
                  <div className="mt-3.5 flex flex-col gap-2 sm:flex-row">
                    <input
                      value={replyDrafts[rev._id] || ''}
                      onChange={(e) =>
                        setReplyDrafts((prev) => ({
                          ...prev,
                          [rev._id]: e.target.value,
                        }))
                      }
                      placeholder="Write a polite public response to this review..."
                      className="flex-1 rounded-full border border-[#d5e3de] bg-white px-4 py-2 text-xs text-slate-800 outline-none placeholder:text-slate-400 focus:border-[#0d9488]"
                    />
                    <button
                      type="button"
                      disabled={
                        savingId === rev._id || !(replyDrafts[rev._id] || '').trim()
                      }
                      onClick={() => handleReply(rev._id)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#044e4a] px-4 py-2 text-xs font-bold text-white hover:bg-[#06635e] disabled:opacity-45"
                    >
                      <MessageSquareReply className="h-3.5 w-3.5" />
                      {savingId === rev._id ? 'Sending...' : 'Reply'}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
