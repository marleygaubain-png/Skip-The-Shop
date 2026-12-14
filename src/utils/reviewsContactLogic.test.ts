import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONTACT_LIMITS,
  REVIEW_LIMITS,
  computeReviewSummary,
  sanitizeContactMessageInput,
  sanitizeWebsiteReviewInput,
  validateContactMessageInput,
  validateWebsiteReviewInput,
} from './reviewsContactLogic';
import type { WebsiteReview } from '../types/booking';

test('sanitizeWebsiteReviewInput trims, clamps rating 1..5, and enforces max lengths', () => {
  const clean = sanitizeWebsiteReviewInput({
    reviewerName: '  Alex '.repeat(25),
    city: '  Layton, UT  ',
    vehicle: '  2023 Honda CR-V  ',
    serviceType: '',
    rating: 9,
    comment: '  Great service!  ',
  });

  assert.equal(clean.reviewerName.length, REVIEW_LIMITS.reviewerNameMax);
  assert.equal(clean.city, 'Layton, UT');
  assert.equal(clean.vehicle, '2023 Honda CR-V');
  assert.equal(clean.serviceType, 'Mobile Oil Change');
  assert.equal(clean.rating, 5);
  assert.equal(clean.comment, 'Great service!');

  const low = sanitizeWebsiteReviewInput({
    reviewerName: 'Sam',
    city: '',
    vehicle: '',
    serviceType: 'Basic Oil Change',
    rating: 0,
    comment: 'Quick and tidy oil change.',
  });
  assert.equal(low.rating, 1);
});

test('validateWebsiteReviewInput rejects missing name or short comment and accepts valid review', () => {
  assert.ok(
    validateWebsiteReviewInput({
      reviewerName: 'A',
      city: '',
      vehicle: '',
      serviceType: 'Full Service Oil Change',
      rating: 5,
      comment: 'Loved having my oil changed right in the driveway.',
    })
  );

  assert.ok(
    validateWebsiteReviewInput({
      reviewerName: 'Jordan',
      city: 'Sandy',
      vehicle: '2021 RAV4',
      serviceType: 'Full Service Oil Change',
      rating: 5,
      comment: 'Great!',
    })
  );

  assert.equal(
    validateWebsiteReviewInput({
      reviewerName: 'Jordan K.',
      city: 'Sandy',
      vehicle: '2021 RAV4',
      serviceType: 'Full Service Oil Change',
      rating: 5,
      comment: 'Fast, clean driveway oil change with zero upsell pressure.',
    }),
    null
  );
});

test('computeReviewSummary averages ratings rounded to 1 decimal place', () => {
  assert.deepEqual(computeReviewSummary([]), { count: 0, average: 5.0 });

  const sample: WebsiteReview[] = [
    {
      id: '1',
      reviewerName: 'A',
      city: '',
      vehicle: '',
      serviceType: 'Full Service',
      rating: 5,
      comment: 'Great service in my driveway!',
      source: 'cloud',
      createdAt: 1,
    },
    {
      id: '2',
      reviewerName: 'B',
      city: '',
      vehicle: '',
      serviceType: 'Basic Service',
      rating: 4,
      comment: 'Super convenient and honest pricing.',
      source: 'cloud',
      createdAt: 2,
    },
    {
      id: '3',
      reviewerName: 'C',
      city: '',
      vehicle: '',
      serviceType: 'Full Service',
      rating: 5,
      comment: 'Will definitely book again.',
      source: 'cloud',
      createdAt: 3,
    },
  ];
  assert.deepEqual(computeReviewSummary(sample), { count: 3, average: 4.7 });
});

test('validateContactMessageInput checks name, email format, and message length', () => {
  assert.ok(
    validateContactMessageInput({
      name: 'J',
      email: 'alex@example.com',
      topic: 'General Inquiry',
      vehicle: '',
      message: 'Do you service two vehicles in one visit?',
    })
  );

  assert.ok(
    validateContactMessageInput({
      name: 'Alex Morgan',
      email: 'not-an-email',
      topic: 'General Inquiry',
      vehicle: '',
      message: 'Do you service two vehicles in one visit?',
    })
  );

  assert.ok(
    validateContactMessageInput({
      name: 'Alex Morgan',
      email: 'alex@example.com',
      topic: 'General Inquiry',
      vehicle: '',
      message: 'Hi',
    })
  );

  assert.equal(
    validateContactMessageInput({
      name: 'Alex Morgan',
      email: 'alex@example.com',
      topic: 'Multi-Vehicle / Fleet Inquiry',
      vehicle: '2022 Ford F-150',
      message: 'Looking to schedule two cars in our driveway next Tuesday morning.',
    }),
    null
  );

  const long = sanitizeContactMessageInput({
    name: 'A'.repeat(200),
    email: 'test@example.com',
    topic: '',
    vehicle: 'Civic',
    message: 'B'.repeat(2000),
  });
  assert.equal(long.name.length, CONTACT_LIMITS.nameMax);
  assert.equal(long.topic, 'General Inquiry');
  assert.equal(long.message.length, CONTACT_LIMITS.messageMax);
});
