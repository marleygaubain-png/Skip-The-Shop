import type { ContactMessage, WebsiteReview } from '../types/booking';

export const REVIEW_LIMITS = {
  reviewerNameMax: 60,
  cityMax: 60,
  vehicleMax: 80,
  serviceTypeMax: 80,
  commentMin: 10,
  commentMax: 800,
} as const;

export const CONTACT_LIMITS = {
  nameMax: 80,
  emailMax: 160,
  topicMax: 80,
  vehicleMax: 80,
  messageMin: 10,
  messageMax: 1500,
} as const;

export interface ReviewDraftInput {
  reviewerName: string;
  city: string;
  vehicle: string;
  serviceType: string;
  rating: number;
  comment: string;
}

export interface ContactDraftInput {
  name: string;
  email: string;
  topic: string;
  vehicle: string;
  message: string;
}

export function sanitizeWebsiteReviewInput(
  input: ReviewDraftInput
): Omit<WebsiteReview, 'id' | 'createdAt' | 'source'> {
  const rawRating = Math.round(Number(input.rating));
  const rating = Number.isFinite(rawRating) ? Math.min(5, Math.max(1, rawRating)) : 5;
  return {
    reviewerName: String(input.reviewerName || '').trim().slice(0, REVIEW_LIMITS.reviewerNameMax),
    city: String(input.city || '').trim().slice(0, REVIEW_LIMITS.cityMax),
    vehicle: String(input.vehicle || '').trim().slice(0, REVIEW_LIMITS.vehicleMax),
    serviceType: String(input.serviceType || 'Mobile Oil Change')
      .trim()
      .slice(0, REVIEW_LIMITS.serviceTypeMax),
    rating,
    comment: String(input.comment || '').trim().slice(0, REVIEW_LIMITS.commentMax),
  };
}

export function validateWebsiteReviewInput(input: ReviewDraftInput): string | null {
  const clean = sanitizeWebsiteReviewInput(input);
  if (clean.reviewerName.length < 2) {
    return 'Please enter your name (at least 2 characters).';
  }
  if (clean.rating < 1 || clean.rating > 5) {
    return 'Please select a star rating between 1 and 5.';
  }
  if (clean.comment.length < REVIEW_LIMITS.commentMin) {
    return `Please share a brief review (at least ${REVIEW_LIMITS.commentMin} characters).`;
  }
  return null;
}

export function computeReviewSummary(reviews: WebsiteReview[]): {
  count: number;
  average: number;
} {
  if (!reviews.length) return { count: 0, average: 5.0 };
  const sum = reviews.reduce((acc, r) => acc + Math.min(5, Math.max(1, Number(r.rating) || 5)), 0);
  return {
    count: reviews.length,
    average: Math.round((sum / reviews.length) * 10) / 10,
  };
}

export function sanitizeContactMessageInput(
  input: ContactDraftInput
): Omit<ContactMessage, 'id' | 'createdAt'> {
  return {
    name: String(input.name || '').trim().slice(0, CONTACT_LIMITS.nameMax),
    email: String(input.email || '').trim().slice(0, CONTACT_LIMITS.emailMax),
    topic: String(input.topic || 'General Inquiry').trim().slice(0, CONTACT_LIMITS.topicMax),
    vehicle: String(input.vehicle || '').trim().slice(0, CONTACT_LIMITS.vehicleMax),
    message: String(input.message || '').trim().slice(0, CONTACT_LIMITS.messageMax),
  };
}

export function validateContactMessageInput(input: ContactDraftInput): string | null {
  const clean = sanitizeContactMessageInput(input);
  if (clean.name.length < 2) {
    return 'Please enter your name.';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean.email)) {
    return 'Please enter a valid email address so we can reply.';
  }
  if (clean.message.length < CONTACT_LIMITS.messageMin) {
    return `Please include at least ${CONTACT_LIMITS.messageMin} characters in your message.`;
  }
  return null;
}
