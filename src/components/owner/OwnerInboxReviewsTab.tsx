import { useMemo, useState, type FormEvent } from 'react';
import {
  Car,
  CheckCircle2,
  ExternalLink,
  Inbox,
  Loader2,
  Mail,
  MessageSquare,
  Search,
  Send,
  Star,
  Trash2,
} from 'lucide-react';
import type { ContactMessage, SiteBranding, WebsiteReview } from '../../types/booking';
import {
  BUSINESS_NAME,
  BUSINESS_PHONE_DISPLAY,
  DEFAULT_MECHANIC_NAME,
} from '../../utils/constants';
import {
  sendCustomerEmailViaApi,
  type EmailServiceStatus,
} from '../../utils/emailDeliveryClient';
import { escapeHtml } from '../../utils/quoteEmailTemplate';

interface OwnerInboxReviewsTabProps {
  contactMessages: ContactMessage[];
  websiteReviews: WebsiteReview[];
  siteBranding: SiteBranding;
  emailServiceStatus: EmailServiceStatus;
  getFirebaseIdToken: (forceRefresh?: boolean) => Promise<string | undefined>;
  onDeleteContactMessage: (messageId: string) => Promise<void>;
  onDeleteWebsiteReview: (reviewId: string) => Promise<void>;
  onShowToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

function formatTimestamp(ms: number): string {
  if (!ms || !Number.isFinite(ms)) return 'Just now';
  try {
    return new Date(ms).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return 'Recent';
  }
}

export function OwnerInboxReviewsTab({
  contactMessages,
  websiteReviews,
  siteBranding,
  emailServiceStatus,
  getFirebaseIdToken,
  onDeleteContactMessage,
  onDeleteWebsiteReview,
  onShowToast,
}: OwnerInboxReviewsTabProps) {
  const [section, setSection] = useState<'inbox' | 'reviews'>('inbox');
  const [searchQuery, setSearchQuery] = useState('');
  const [replyTargetId, setReplyTargetId] = useState<string | null>(null);
  const [replySubject, setReplySubject] = useState('');
  const [replyBody, setReplyBody] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [repliedIds, setRepliedIds] = useState<Record<string, boolean>>({});
  const [confirmDeleteMsgId, setConfirmDeleteMsgId] = useState<string | null>(null);
  const [confirmDeleteReviewId, setConfirmDeleteReviewId] = useState<string | null>(null);
  const [busyDeleteId, setBusyDeleteId] = useState<string | null>(null);

  const mechanicName = (siteBranding.mechanicName || '').trim() || DEFAULT_MECHANIC_NAME;

  const filteredMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return contactMessages;
    return contactMessages.filter((m) =>
      [m.name, m.email, m.topic, m.vehicle, m.message].join(' ').toLowerCase().includes(q)
    );
  }, [contactMessages, searchQuery]);

  const liveCloudReviews = useMemo(
    () => websiteReviews.filter((r) => r.source !== 'featured'),
    [websiteReviews]
  );

  const filteredReviews = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return liveCloudReviews;
    return liveCloudReviews.filter((r) =>
      [r.reviewerName, r.city, r.vehicle, r.serviceType, r.comment]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [liveCloudReviews, searchQuery]);

  const handleOpenReply = (msg: ContactMessage) => {
    const firstName = msg.name.trim().split(/\s+/)[0] || 'there';
    setReplyTargetId(msg.id);
    setReplySubject(`Re: ${msg.topic || 'Your Inquiry'} — ${BUSINESS_NAME}`);
    setReplyBody(
      `Hi ${firstName},\n\nThanks for reaching out to ${BUSINESS_NAME}!\n\n\n\nBest regards,\n${mechanicName}\n${BUSINESS_NAME}\nCall Only: ${BUSINESS_PHONE_DISPLAY}`
    );
  };

  const handleSendReply = async (e: FormEvent, msg: ContactMessage) => {
    e.preventDefault();
    if (!replyBody.trim()) {
      onShowToast('Please enter a reply message.', 'error');
      return;
    }
    setSendingReply(true);
    try {
      const token = await getFirebaseIdToken(false);
      const htmlParagraphs = replyBody
        .trim()
        .split(/\n{2,}/)
        .map(
          (p) =>
            `<p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#0f172a;">${escapeHtml(p).replace(/\n/g, '<br/>')}</p>`
        )
        .join('');

      const html = `<!DOCTYPE html><html><body style="margin:0;padding:20px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
        <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #cbd5e1;border-radius:12px;overflow:hidden;">
          <div style="background:#1B2A4A;color:#ffffff;padding:16px 22px;border-bottom:3px solid #D62828;">
            <strong style="font-size:16px;letter-spacing:0.03em;">SKIP THE SHOP L.L.C.</strong>
          </div>
          <div style="padding:22px;">
            ${htmlParagraphs}
            <hr style="border:none;border-top:1px solid #e2e8f0;margin:18px 0;" />
            <p style="margin:0;font-size:12px;color:#64748b;"><strong>Original Inquiry (${escapeHtml(msg.topic)}):</strong><br/>${escapeHtml(msg.message)}</p>
          </div>
        </div>
      </body></html>`;

      let res = await sendCustomerEmailViaApi({
        firebaseIdToken: token,
        to: msg.email,
        subject: replySubject.trim() || `Re: ${msg.topic} — ${BUSINESS_NAME}`,
        html,
        plainText: replyBody.trim(),
      });
      if (!res.sent && res.status === 401) {
        const fresh = await getFirebaseIdToken(true);
        if (fresh) {
          res = await sendCustomerEmailViaApi({
            firebaseIdToken: fresh,
            to: msg.email,
            subject: replySubject.trim() || `Re: ${msg.topic} — ${BUSINESS_NAME}`,
            html,
            plainText: replyBody.trim(),
          });
        }
      }

      if (res.sent) {
        setRepliedIds((prev) => ({ ...prev, [msg.id]: true }));
        setReplyTargetId(null);
        onShowToast(`Reply emailed to ${msg.email}!`);
      } else {
        onShowToast(
          res.error ||
            'Server email is not configured yet. Click "Open in Mail App" to send via Gmail/Apple Mail.',
          'error'
        );
      }
    } finally {
      setSendingReply(false);
    }
  };

  return (
    <section aria-label="Customer Inbox and Reviews Moderation" className="tab-panel-active space-y-6">
      {/* Header & Section Switcher */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="font-slab text-xl sm:text-2xl font-extrabold text-charcoal">
            Customer Inbox &amp; Reviews
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Read and reply to Contact Form inquiries and moderate live customer reviews posted on
            the website.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Inbox or Reviews"
          className="inline-flex items-center p-1 bg-white border border-slate-200 rounded-xl shadow-xs self-start md:self-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={section === 'inbox'}
            onClick={() => setSection('inbox')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-extrabold transition-colors ${
              section === 'inbox'
                ? 'bg-navy text-white shadow-xs'
                : 'text-slate-600 hover:text-navy'
            }`}
          >
            <Inbox className="w-4 h-4" aria-hidden="true" />
            <span>Customer Inquiries</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-black tabular-nums ${
                section === 'inbox' ? 'bg-crimson text-white' : 'bg-slate-200 text-navy'
              }`}
            >
              {contactMessages.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={section === 'reviews'}
            onClick={() => setSection('reviews')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-extrabold transition-colors ${
              section === 'reviews'
                ? 'bg-navy text-white shadow-xs'
                : 'text-slate-600 hover:text-navy'
            }`}
          >
            <Star className="w-4 h-4" aria-hidden="true" />
            <span>Live Website Reviews</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-black tabular-nums ${
                section === 'reviews' ? 'bg-amber-400 text-charcoal' : 'bg-slate-200 text-navy'
              }`}
            >
              {liveCloudReviews.length}
            </span>
          </button>
        </div>
      </div>

      {/* Search Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-3.5">
        <div className="relative">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              section === 'inbox'
                ? 'Search inquiries by customer name, email, topic, vehicle/VIN, or message...'
                : 'Search customer reviews by reviewer name, city, vehicle, or comment...'
            }
            className="w-full pl-10 pr-4 py-2 text-sm bg-offwhite border border-slate-200 rounded-xl text-navy focus:outline-none focus:bg-white focus:border-navy"
          />
        </div>
      </div>

      {section === 'inbox' ? (
        filteredMessages.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
            <MessageSquare className="w-8 h-8 text-slate-400 mx-auto" aria-hidden="true" />
            <h3 className="font-slab text-lg font-extrabold text-navy">
              {contactMessages.length === 0
                ? 'No Contact Form Inquiries Yet'
                : 'No Inquiries Match Your Search'}
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto">
              Every message submitted through the Contact Form on skiptheshop.site arrives here in
              real time and triggers an owner email alert.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredMessages.map((msg) => {
              const isReplying = replyTargetId === msg.id;
              const wasReplied = Boolean(repliedIds[msg.id]);
              const mailtoHref = `mailto:${encodeURIComponent(msg.email)}?subject=${encodeURIComponent(
                `Re: ${msg.topic || 'Your Inquiry'} — ${BUSINESS_NAME}`
              )}`;

              return (
                <article
                  key={msg.id}
                  className="bg-white rounded-2xl chrome-border overflow-hidden"
                >
                  <div className="bg-slate-50 border-b border-slate-200 px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-extrabold px-2.5 py-1 rounded-md bg-navy text-white">
                        {msg.topic || 'General Inquiry'}
                      </span>
                      {wasReplied && (
                        <span className="inline-flex items-center gap-1 text-xs font-extrabold px-2.5 py-1 rounded-md bg-emerald-100 text-emerald-900 border border-emerald-300">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                          <span>Replied</span>
                        </span>
                      )}
                      <span className="text-xs text-slate-500 font-semibold">
                        {formatTimestamp(msg.createdAt)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {confirmDeleteMsgId === msg.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busyDeleteId === msg.id}
                            onClick={async () => {
                              setBusyDeleteId(msg.id);
                              try {
                                await onDeleteContactMessage(msg.id);
                                setConfirmDeleteMsgId(null);
                                onShowToast('Inquiry deleted.', 'info');
                              } finally {
                                setBusyDeleteId(null);
                              }
                            }}
                            className="bg-crimson hover:bg-crimson-dark text-white font-extrabold text-xs px-2.5 py-1 rounded-lg"
                          >
                            {busyDeleteId === msg.id ? 'Deleting...' : 'Confirm Delete'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteMsgId(null)}
                            className="text-xs font-bold text-slate-500 hover:text-navy px-2 py-1"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteMsgId(msg.id)}
                          className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-crimson px-2 py-1 rounded-lg hover:bg-red-50 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="p-5 space-y-3.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h3 className="font-slab text-lg font-extrabold text-navy">{msg.name}</h3>
                        <a
                          href={mailtoHref}
                          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-crimson hover:underline"
                        >
                          <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{msg.email}</span>
                        </a>
                      </div>

                      {msg.vehicle && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-navy bg-offwhite border border-slate-200 px-3 py-1.5 rounded-xl self-start sm:self-auto">
                          <Car className="w-3.5 h-3.5 text-crimson" aria-hidden="true" />
                          <span>{msg.vehicle}</span>
                        </span>
                      )}
                    </div>

                    <div className="rounded-xl bg-offwhite border border-slate-200 p-4 text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
                      {msg.message}
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          isReplying ? setReplyTargetId(null) : handleOpenReply(msg)
                        }
                        className="inline-flex items-center gap-1.5 bg-navy hover:bg-navy-light text-white font-extrabold text-xs px-4 py-2.5 rounded-xl transition-colors"
                      >
                        <Send className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{isReplying ? 'Close Reply Composer' : 'Reply via Email'}</span>
                      </button>

                      <a
                        href={mailtoHref}
                        className="inline-flex items-center gap-1.5 bg-white hover:bg-slate-50 border border-slate-300 text-navy font-bold text-xs px-3.5 py-2.5 rounded-xl transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5 text-crimson" aria-hidden="true" />
                        <span>Open in Mail App</span>
                      </a>
                    </div>

                    {isReplying && (
                      <form
                        onSubmit={(e) => void handleSendReply(e, msg)}
                        className="mt-3 rounded-xl bg-slate-50 border border-navy/20 p-4 space-y-3"
                      >
                        <div>
                          <label className="block text-xs font-extrabold uppercase tracking-wider text-navy mb-1">
                            Subject
                          </label>
                          <input
                            type="text"
                            required
                            value={replySubject}
                            onChange={(e) => setReplySubject(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-navy focus:outline-none focus:border-navy"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-extrabold uppercase tracking-wider text-navy mb-1">
                            Message to {msg.email}
                          </label>
                          <textarea
                            rows={5}
                            required
                            value={replyBody}
                            onChange={(e) => setReplyBody(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-800 focus:outline-none focus:border-navy"
                          />
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-500">
                            {emailServiceStatus.configured
                              ? `Sends directly via ${emailServiceStatus.provider?.toUpperCase()}`
                              : 'Configure RESEND_API_KEY or SMTP in Payments & Staff for 1-click sending, or use Open in Mail App.'}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setReplyTargetId(null)}
                              className="text-xs font-bold text-slate-600 hover:text-navy px-3 py-2"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              disabled={sendingReply}
                              className="inline-flex items-center gap-1.5 bg-crimson hover:bg-crimson-dark disabled:opacity-60 text-white font-extrabold text-xs px-4 py-2.5 rounded-xl"
                            >
                              {sendingReply ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                              ) : (
                                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                              <span>{sendingReply ? 'Sending...' : 'Send Reply Now'}</span>
                            </button>
                          </div>
                        </div>
                      </form>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : filteredReviews.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
          <Star className="w-8 h-8 text-amber-400 mx-auto" aria-hidden="true" />
          <h3 className="font-slab text-lg font-extrabold text-navy">
            {liveCloudReviews.length === 0
              ? 'No Customer-Submitted Website Reviews Yet'
              : 'No Reviews Match Your Search'}
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto">
            Reviews submitted through the Testimonials tab appear here so you can remove spam or
            unverified entries anytime.
          </p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {filteredReviews.map((rev) => (
            <article
              key={rev.id}
              className="bg-white rounded-2xl chrome-border p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1 text-amber-400">
                      {Array.from({ length: 5 }, (_, idx) => (
                        <Star
                          key={idx}
                          className={`w-4 h-4 ${
                            idx < rev.rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
                          }`}
                          aria-hidden="true"
                        />
                      ))}
                    </div>
                    <h3 className="font-slab text-base font-extrabold text-navy mt-1">
                      {rev.reviewerName}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {[rev.city, rev.vehicle, rev.serviceType].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <span className="text-[11px] text-slate-400 font-semibold shrink-0">
                    {formatTimestamp(rev.createdAt)}
                  </span>
                </div>

                <p className="text-sm text-slate-700 leading-relaxed bg-offwhite border border-slate-200 rounded-xl p-3.5">
                  &ldquo;{rev.comment}&rdquo;
                </p>
              </div>

              <div className="flex items-center justify-end pt-2 border-t border-slate-100">
                {confirmDeleteReviewId === rev.id ? (
                  <div className="inline-flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyDeleteId === rev.id}
                      onClick={async () => {
                        setBusyDeleteId(rev.id);
                        try {
                          await onDeleteWebsiteReview(rev.id);
                          setConfirmDeleteReviewId(null);
                          onShowToast('Review removed from website.', 'info');
                        } finally {
                          setBusyDeleteId(null);
                        }
                      }}
                      className="bg-crimson hover:bg-crimson-dark text-white font-extrabold text-xs px-3 py-1.5 rounded-lg"
                    >
                      {busyDeleteId === rev.id ? 'Removing...' : 'Confirm Remove'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteReviewId(null)}
                      className="text-xs font-bold text-slate-500 hover:text-navy px-2 py-1"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteReviewId(rev.id)}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-crimson px-2.5 py-1.5 rounded-lg hover:bg-red-50 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Remove Review</span>
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
