import React, { useState, useEffect, useCallback } from 'react';
import { MessageSquare, Star, Eye, EyeOff, RefreshCw, Send } from 'lucide-react';
import { api } from '@/services/api';
import { useApp } from '@/context/AppContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export const Support = () => {
  const { showToast } = useApp();
  const [activeTab, setActiveTab] = useState('TICKETS');
  const [tickets, setTickets] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [tRes, rRes] = await Promise.allSettled([
        api.getSupportTickets({ limit: 50 }),
        api.getAdminReviews({ limit: 50 }),
      ]);
      if (tRes.status === 'fulfilled') setTickets(tRes.value?.tickets || []);
      if (rRes.status === 'fulfilled') setReviews(rRes.value?.reviews || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleToggleReview = async (review) => {
    try {
      const nextVis = !review.isVisible;
      await api.toggleReviewVisibility(review._id, nextVis);
      setReviews((prev) => prev.map((r) => (r._id === review._id ? { ...r, isVisible: nextVis } : r)));
      showToast(nextVis ? 'Review is now visible' : 'Review hidden from storefront');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSendReply = async (e) => {
    e.preventDefault();
    if (!selectedTicket || !replyText.trim()) return;
    setSending(true);
    try {
      const updated = await api.replySupportTicket(selectedTicket._id, replyText.trim());
      setSelectedTicket(updated);
      setReplyText('');
      showToast('Reply sent');
      loadData();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSending(false);
    }
  };

  const handleStatusChange = async (ticketId, status) => {
    try {
      const updated = await api.updateSupportTicketStatus(ticketId, status);
      if (selectedTicket?._id === ticketId) setSelectedTicket(updated);
      showToast(`Ticket marked ${status}`);
      loadData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-xl sm:text-2xl font-extrabold">
                Support Tickets &amp; Review Moderation
              </CardTitle>
              <CardDescription>
                Resolve customer/seller complaints and moderate marketplace product reviews
              </CardDescription>
            </div>
            <Button size="sm" variant="outline" onClick={loadData}>
              <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </Button>
          </div>

          <Tabs value={activeTab} onValueChange={setActiveTab} className="mt-3">
            <TabsList>
              <TabsTrigger value="TICKETS">
                <MessageSquare className="size-3.5" /> Support Tickets ({tickets.length})
              </TabsTrigger>
              <TabsTrigger value="REVIEWS">
                <Star className="size-3.5" /> Review Moderation ({reviews.length})
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </CardHeader>

        <CardContent>
          {activeTab === 'TICKETS' && (
            <div className="rounded-2xl border border-[#edf4f1] overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Subject</TableHead>
                    <TableHead>User</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {tickets.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="py-10 text-center text-xs text-slate-400">
                        No support tickets found.
                      </TableCell>
                    </TableRow>
                  ) : (
                    tickets.map((t) => (
                      <TableRow key={t._id}>
                        <TableCell className="font-semibold text-slate-900 text-xs">{t.subject}</TableCell>
                        <TableCell className="text-xs text-slate-600">
                          {t.user?.name || 'User'} ({t.user?.phone || '—'})
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">{t.category}</Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant={t.status === 'resolved' || t.status === 'closed' ? 'success' : 'warning'}>
                            {t.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button size="sm" variant="outline" onClick={() => setSelectedTicket(t)} className="h-7 text-xs">
                            View &amp; Reply
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          )}

          {activeTab === 'REVIEWS' && (
            <div className="rounded-2xl border border-[#edf4f1] overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Customer</TableHead>
                    <TableHead>Seller / Order</TableHead>
                    <TableHead>Rating</TableHead>
                    <TableHead>Review</TableHead>
                    <TableHead>Visibility</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {reviews.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="py-10 text-center text-xs text-slate-400">
                        No customer reviews found.
                      </TableCell>
                    </TableRow>
                  ) : (
                    reviews.map((r) => (
                      <TableRow key={r._id}>
                        <TableCell className="text-xs font-semibold text-slate-900">
                          {r.user?.name || 'Customer'}
                        </TableCell>
                        <TableCell className="text-xs text-slate-600">
                          <div>{r.vendorId?.name || 'Seller'}</div>
                          <div className="font-mono text-[11px] text-slate-400">{r.order?.orderNumber || ''}</div>
                        </TableCell>
                        <TableCell className="font-bold text-amber-600 text-xs">{r.rating} ★</TableCell>
                        <TableCell className="text-xs text-slate-700 max-w-xs truncate">{r.text || '—'}</TableCell>
                        <TableCell>
                          <Badge variant={r.isVisible ? 'success' : 'destructive'}>
                            {r.isVisible ? 'Visible' : 'Hidden'}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleToggleReview(r)}
                            className="h-7 text-xs"
                          >
                            {r.isVisible ? <EyeOff className="size-3" /> : <Eye className="size-3" />}
                            <span>{r.isVisible ? 'Hide' : 'Show'}</span>
                          </Button>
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

      <Dialog open={Boolean(selectedTicket)} onOpenChange={(open) => !open && setSelectedTicket(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{selectedTicket?.subject}</DialogTitle>
          </DialogHeader>
          <div className="max-h-64 overflow-y-auto space-y-2 py-2">
            {(selectedTicket?.messages || []).map((m, idx) => (
              <div key={idx} className="rounded-xl border border-[#e2ece8] bg-[#fafdfc] p-3 text-xs">
                <span className="font-bold uppercase text-[10px] text-[#044e4a]">{m.senderRole}</span>
                <p className="mt-1 text-slate-800">{m.text}</p>
              </div>
            ))}
          </div>
          <form onSubmit={handleSendReply} className="flex gap-2">
            <Input
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder="Write reply..."
              required
            />
            <Button type="submit" disabled={sending}>
              <Send className="size-3.5" />
            </Button>
          </form>
          <DialogFooter className="justify-between">
            <div className="flex gap-1.5">
              <Button size="sm" variant="outline" onClick={() => handleStatusChange(selectedTicket._id, 'resolved')}>
                Mark Resolved
              </Button>
              <Button size="sm" variant="ghost" onClick={() => handleStatusChange(selectedTicket._id, 'closed')}>
                Close
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
