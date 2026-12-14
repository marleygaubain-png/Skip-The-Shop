import { useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  MessageSquarePlus,
  Send,
  Star,
} from 'lucide-react';
import type { WebsiteReview } from '../types/booking';
import { GOOGLE_REVIEWS_URL } from '../utils/constants';
import {
  computeReviewSummary,
  validateWebsiteReviewInput,
  type ReviewDraftInput,
} from '../utils/reviewsContactLogic';

const SERVICE_OPTIONS = [
  'Full Service Oil Change',
  'Basic Oil Change',
  'Oil Change + Air Filter & Wipers',
  'Workplace Fleet Oil Change',
];

interface TestimonialsSectionProps {
  reviews: WebsiteReview[];
  onSubmitReview: (input: ReviewDraftInput) => Promise<void>;
  compact?: boolean;
  onViewAllReviews?: () => void;
}

export function TestimonialsSection({
  reviews,
  onSubmitReview,
  compact = false,
  onViewAllReviews,
}: TestimonialsSectionProps) {
  const [reviewerName, setReviewerName] = useState('');
  const [city, setCity] = useState('');
  const [vehicle, setVehicle] = useState('');
  const [serviceType, setServiceType] = useState(SERVICE_OPTIONS[0]);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedSuccess, setSubmittedSuccess] = useState(false);

  const summary = computeReviewSummary(reviews);
  const visibleReviews = compact ? reviews.slice(0, 4) : reviews;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmittedSuccess(false);

    const draft: ReviewDraftInput = {
      reviewerName,
      city,
      vehicle,
      serviceType,
      rating,
      comment,
    };

    const validationError = validateWebsiteReviewInput(draft);
    if (validationError) {
      setFormError(validationError);
      return;
    }

    setSubmitting(true);
    try {
      await onSubmitReview(draft);
      setReviewerName('');
      setCity('');
      setVehicle('');
      setServiceType(SERVICE_OPTIONS[0]);
      setRating(5);
      setComment('');
      setSubmittedSuccess(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save review right now.';
      setFormError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header + Rating Summary */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-crimson">
            Customer Testimonials
          </p>
          <h2 className="font-slab text-2xl sm:text-3xl font-extrabold text-charcoal mt-1">
            Trusted by Local Utah Drivers
          </h2>
          <p className="text-sm text-slate-600 mt-1.5 max-w-2xl">
            Read verified feedback or leave your own review on Google — or post directly right here
            on our website if you don&apos;t have a Google account.
          </p>
        </div>

        {summary.count > 0 ? (
          <div className="inline-flex items-center gap-3 bg-white border border-slate-200 rounded-xl px-4 py-2.5 shadow-sm self-start md:self-auto">
            <div className="flex items-center gap-0.5 text-amber-400" aria-hidden="true">
              {[1, 2, 3, 4, 5].map((n) => (
                <Star
                  key={n}
                  className={`w-4 h-4 ${
                    n <= Math.round(summary.average)
                      ? 'fill-amber-400 text-amber-400'
                      : 'text-slate-200'
                  }`}
                />
              ))}
            </div>
            <div className="text-left">
              <span className="font-slab font-extrabold text-base text-charcoal tabular-nums">
                {summary.average.toFixed(1)}
              </span>
              <span className="text-xs text-slate-500 ml-1.5">
                ({summary.count} {summary.count === 1 ? 'website review' : 'website reviews'})
              </span>
            </div>
          </div>
        ) : (
          <div className="inline-flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-4 py-2.5 shadow-sm self-start md:self-auto text-xs font-bold text-slate-600">
            <MessageSquarePlus className="w-4 h-4 text-crimson" aria-hidden="true" />
            <span>Be the first to post a website review</span>
          </div>
        )}
      </div>

      {/* Dual-Option Cards: Google Reviews + On-Site Website Review Form */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Option 1: Google Reviews Card */}
        <div className="lg:col-span-5 bg-charcoal text-white rounded-2xl p-6 sm:p-7 border border-charcoal-border shadow-xl flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-white/10 border border-white/15 text-xs font-bold uppercase tracking-wider text-amber-300">
              <Star className="w-3.5 h-3.5 fill-amber-300 text-amber-300" aria-hidden="true" />
              Option 1 · Google Business Profile
            </div>
            <h3 className="font-slab text-2xl font-extrabold leading-tight">
              Review Us on Google
            </h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              Have a Google account? Check out our customer ratings on Google Maps and share how
              your driveway or workplace oil change went so neighbors can find us easily.
            </p>
            <ul className="space-y-2 text-xs text-slate-300 pt-1">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                <span>Opens our official Google Business Profile in a new tab</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                <span>Great for sharing photos of your vehicle &amp; driveway service</span>
              </li>
            </ul>
          </div>

          <div className="pt-2 space-y-3">
            <a
              href={GOOGLE_REVIEWS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 bg-crimson hover:bg-crimson-dark text-white font-extrabold text-sm px-5 py-3.5 rounded-xl shadow-lg transition-colors"
            >
              <span>View &amp; Write a Google Review</span>
              <ExternalLink className="w-4 h-4" aria-hidden="true" />
            </a>
            <p className="text-[11px] text-slate-400 text-center">
              No Google account? Use the Website Review form right next door.
            </p>
          </div>
        </div>

        {/* Option 2: On-Site Website Review Form */}
        <div className="lg:col-span-7 bg-white rounded-2xl p-6 sm:p-7 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-crimson">
                <MessageSquarePlus className="w-4 h-4" aria-hidden="true" />
                Option 2 · Website Review (No Google Account Required)
              </span>
              <h3 className="font-slab text-xl font-extrabold text-charcoal mt-1">
                Leave a Review Directly on Our Site
              </h3>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {/* Star Picker */}
            <div>
              <span className="block text-xs font-bold text-slate-700 mb-1.5">
                Your Rating <span className="text-crimson">*</span>
              </span>
              <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Star rating">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    aria-label={`${star} ${star === 1 ? 'star' : 'stars'}`}
                    aria-pressed={rating === star}
                    className="p-1.5 rounded-lg hover:bg-amber-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-crimson transition-colors"
                  >
                    <Star
                      className={`w-6 h-6 ${
                        star <= rating
                          ? 'fill-amber-400 text-amber-400'
                          : 'text-slate-300'
                      }`}
                    />
                  </button>
                ))}
                <span className="ml-2 text-xs font-bold text-slate-600 tabular-nums">
                  {rating} / 5 Stars
                </span>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="review-name"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Your Name <span className="text-crimson">*</span>
                </label>
                <input
                  id="review-name"
                  type="text"
                  required
                  maxLength={60}
                  value={reviewerName}
                  onChange={(e) => setReviewerName(e.target.value)}
                  placeholder="e.g., Jordan K."
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-crimson focus:ring-2 focus:ring-crimson/20 outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="review-city"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  City (Optional)
                </label>
                <input
                  id="review-city"
                  type="text"
                  maxLength={60}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g., Riverton, UT"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-crimson focus:ring-2 focus:ring-crimson/20 outline-none"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="review-vehicle"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Vehicle (Optional)
                </label>
                <input
                  id="review-vehicle"
                  type="text"
                  maxLength={80}
                  value={vehicle}
                  onChange={(e) => setVehicle(e.target.value)}
                  placeholder="e.g., 2021 Toyota RAV4"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-crimson focus:ring-2 focus:ring-crimson/20 outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="review-service"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Service Completed
                </label>
                <select
                  id="review-service"
                  value={serviceType}
                  onChange={(e) => setServiceType(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-crimson focus:ring-2 focus:ring-crimson/20 outline-none"
                >
                  {SERVICE_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="review-comment"
                className="block text-xs font-bold text-slate-700 mb-1"
              >
                Your Review <span className="text-crimson">*</span>
              </label>
              <textarea
                id="review-comment"
                required
                rows={3}
                maxLength={800}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Tell neighbors how your mobile oil change went..."
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-crimson focus:ring-2 focus:ring-crimson/20 outline-none resize-y"
              />
            </div>

            {formError && (
              <div
                role="alert"
                className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-bold text-crimson"
              >
                {formError}
              </div>
            )}

            {submittedSuccess && (
              <div
                role="status"
                className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-bold text-emerald-800 flex items-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" aria-hidden="true" />
                <span>Thank you! Your review has been published to our Website Reviews feed.</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-charcoal hover:bg-crimson text-white font-extrabold text-sm px-6 py-3 rounded-xl transition-colors disabled:opacity-60"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span>{submitting ? 'Publishing Review...' : 'Post Website Review'}</span>
            </button>
          </form>
        </div>
      </div>

      {/* Live Website Reviews Feed */}
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h3 className="font-slab text-xl font-extrabold text-charcoal">
            Recent Website Reviews
          </h3>
          {compact && onViewAllReviews && reviews.length > 4 && (
            <button
              type="button"
              onClick={onViewAllReviews}
              className="text-xs font-extrabold text-crimson hover:text-crimson-dark underline"
            >
              View all {reviews.length} reviews →
            </button>
          )}
        </div>

        {visibleReviews.length === 0 ? (
          <div
            data-testid="website-reviews-feed"
            className="bg-white rounded-2xl p-8 border border-slate-200 text-center space-y-2"
          >
            <p className="font-slab text-lg font-extrabold text-charcoal">
              No Website Reviews Yet
            </p>
            <p className="text-sm text-slate-600 max-w-lg mx-auto">
              Had your oil changed by Skip The Shop L.L.C.? Share your experience using the review
              form above, or read and leave feedback on our Google Business Profile.
            </p>
          </div>
        ) : (
          <div
            data-testid="website-reviews-feed"
            className="grid sm:grid-cols-2 gap-4"
          >
            {visibleReviews.map((review) => (
              <article
                key={review.id}
                className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm flex flex-col justify-between gap-3"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-0.5" aria-label={`${review.rating} out of 5 stars`}>
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star
                          key={star}
                          className={`w-4 h-4 ${
                            star <= review.rating
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-slate-200'
                          }`}
                        />
                      ))}
                    </div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      {review.serviceType}
                    </span>
                  </div>

                  <p className="text-sm text-slate-700 leading-relaxed">
                    &ldquo;{review.comment}&rdquo;
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-extrabold text-charcoal">{review.reviewerName}</span>
                    {review.city && (
                      <span className="text-slate-500"> · {review.city}</span>
                    )}
                  </div>
                  {review.vehicle && (
                    <span className="font-semibold text-slate-500 truncate max-w-[180px]">
                      {review.vehicle}
                    </span>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

interface TestimonialsTabProps {
  reviews: WebsiteReview[];
  onSubmitReview: (input: ReviewDraftInput) => Promise<void>;
  onBookNow: () => void;
}

export function TestimonialsTab({
  reviews,
  onSubmitReview,
  onBookNow,
}: TestimonialsTabProps) {
  return (
    <section className="tab-panel-active max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-10">
      <TestimonialsSection reviews={reviews} onSubmitReview={onSubmitReview} />

      <div className="bg-charcoal text-white rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-charcoal-border">
        <div>
          <h3 className="font-slab text-xl font-extrabold">
            Ready for Your Own Driveway Oil Change?
          </h3>
          <p className="text-sm text-slate-300 mt-1">
            Schedule online in under 2 minutes and review your itemized quote before we arrive.
          </p>
        </div>
        <button
          type="button"
          onClick={onBookNow}
          className="bg-crimson hover:bg-crimson-dark text-white font-extrabold text-sm px-6 py-3.5 rounded-xl shadow transition-colors whitespace-nowrap"
        >
          Book Online Now →
        </button>
      </div>
    </section>
  );
}
