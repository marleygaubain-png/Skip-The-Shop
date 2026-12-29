import test from 'node:test';
import assert from 'node:assert/strict';
import type { LoyaltyMember } from '../types/booking';
import {
  applyOwnerMemberEdit,
  applyStampDelta,
  buildReferralEmailCopy,
  buildReferralSmsCopy,
  computeLoyaltyDiscounts,
  filterLoyaltyMembers,
  findMemberForAppointment,
  findReferrerForAppointment,
  generateBaseReferralCode,
  getLoyaltyMemberTier,
  normalizeReferralCodeInput,
  planCompletionLoyaltyFulfillment,
  redeemLoyaltyReward,
  resolveUniqueReferralCode,
  STAMP_EFFECTIVE_VALUE_DOLLARS,
  validateReferralUsageEligibility,
} from './loyaltyLogic';

function createTestMember(overrides: Partial<LoyaltyMember> = {}): LoyaltyMember {
  return {
    uid: 'user-john-1',
    firstName: 'John',
    lastName: 'Doe',
    name: 'John Doe',
    email: 'john.doe@example.com',
    phone: '(385) 555-4829',
    stamps: 0,
    availableRewards: 0,
    lifetimeServices: 0,
    referralCode: 'JD4829',
    history: [],
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
    ...overrides,
  };
}

test('generateBaseReferralCode formats FirstInitial + LastInitial + last 4 digits of phone', () => {
  assert.equal(generateBaseReferralCode('John', 'Doe', '385-555-4829'), 'JD4829');
  assert.equal(generateBaseReferralCode('  sarah ', 'o\'connor', '(801) 444-9012'), 'SO9012');
  assert.equal(generateBaseReferralCode('Ryan', 'Greaux', '+1 385.333.8263'), 'RG8263');
});

test('resolveUniqueReferralCode appends single digit suffix on collision', () => {
  assert.equal(resolveUniqueReferralCode('JD4829', []), 'JD4829');
  assert.equal(resolveUniqueReferralCode('JD4829', ['JD4829']), 'JD48292');
  assert.equal(resolveUniqueReferralCode('jd4829', ['JD4829', 'JD48292']), 'JD48293');
});

test('normalizeReferralCodeInput trims, uppercases, and strips punctuation/spaces', () => {
  assert.equal(normalizeReferralCodeInput(' jd-4829 '), 'JD4829');
  assert.equal(normalizeReferralCodeInput('rg 8263!'), 'RG8263');
});

test('applyStampDelta increments stamps 0->1->2->3 and rolls over at 4th stamp to unlock $35 reward', () => {
  const m0 = createTestMember({ stamps: 3, availableRewards: 0, lifetimeServices: 3 });
  const { nextMember, unlockedRewardsCount } = applyStampDelta(m0, 1, {
    note: 'Completed oil change STS-4012',
    appointmentCode: 'STS-4012',
    incrementLifetimeServices: true,
    now: 1710000000000,
  });

  assert.equal(unlockedRewardsCount, 1);
  assert.equal(nextMember.stamps, 0);
  assert.equal(nextMember.availableRewards, 1);
  assert.equal(nextMember.lifetimeServices, 4);
  assert.equal(nextMember.history.length, 2);
  assert.equal(nextMember.history[0].type, 'reward-unlocked');
  assert.equal(nextMember.history[1].type, 'stamp');
  assert.equal(nextMember.history[1].appointmentCode, 'STS-4012');
});

test('applyStampDelta clamps negative manual adjustments at 0 without going negative', () => {
  const m0 = createTestMember({ stamps: 0, availableRewards: 1 });
  const { nextMember } = applyStampDelta(m0, -1, {
    note: 'Manual adjustment',
    type: 'manual-adjustment',
  });
  assert.equal(nextMember.stamps, 0);
  assert.equal(nextMember.availableRewards, 1);
});

test('redeemLoyaltyReward decrements availableRewards and appends redemption history', () => {
  const m = createTestMember({ availableRewards: 2 });
  const res = redeemLoyaltyReward(m, {
    note: 'Redeemed $35 labor credit on STS-5501',
    appointmentCode: 'STS-5501',
    now: 1710005000000,
  });
  assert.equal(res.redeemed, true);
  assert.equal(res.nextMember.availableRewards, 1);
  assert.equal(res.nextMember.history[0].type, 'reward-redeemed');
  assert.equal(res.nextMember.history[0].deltaRewards, -1);

  const emptyMember = createTestMember({ availableRewards: 0 });
  const failRes = redeemLoyaltyReward(emptyMember, { note: 'Attempt' });
  assert.equal(failRes.redeemed, false);
  assert.equal(failRes.nextMember.availableRewards, 0);
});

test('computeLoyaltyDiscounts computes -$35 reward and -$5 referral cleanly without negative labor', () => {
  const basicWithReward = computeLoyaltyDiscounts({
    laborPrice: 35,
    applyLoyaltyReward: true,
    hasValidReferralCode: false,
  });
  assert.equal(basicWithReward.rewardDiscount, 35);
  assert.equal(basicWithReward.estimatedLaborAfterDiscounts, 0);

  const fullWithBoth = computeLoyaltyDiscounts({
    laborPrice: 50,
    applyLoyaltyReward: true,
    hasValidReferralCode: true,
  });
  assert.equal(fullWithBoth.rewardDiscount, 35);
  assert.equal(fullWithBoth.referralDiscount, 5);
  assert.equal(fullWithBoth.totalDiscount, 40);
  assert.equal(fullWithBoth.estimatedLaborAfterDiscounts, 10);

  const guestReferral = computeLoyaltyDiscounts({
    laborPrice: 50,
    applyLoyaltyReward: false,
    hasValidReferralCode: true,
  });
  assert.equal(guestReferral.referralDiscount, 5);
  assert.equal(guestReferral.estimatedLaborAfterDiscounts, 45);
});

test('findMemberForAppointment and findReferrerForAppointment match by UID, email, phone, or code', () => {
  const members = [
    createTestMember({ uid: 'u1', email: 'alice@example.com', phone: '385-555-1111', referralCode: 'AS1111' }),
    createTestMember({ uid: 'u2', email: 'bob@example.com', phone: '801-555-2222', referralCode: 'BJ2222' }),
  ];

  assert.equal(
    findMemberForAppointment({ customerUid: null, email: 'ALICE@example.com', phone: '' }, members)?.uid,
    'u1'
  );
  assert.equal(
    findMemberForAppointment({ customerUid: null, email: '', phone: '(801) 555-2222' }, members)?.uid,
    'u2'
  );
  assert.equal(
    findReferrerForAppointment({ referrerUid: '', referralCodeUsed: 'as1111' }, members)?.uid,
    'u1'
  );
});

test('filterLoyaltyMembers searches across name, email, phone digits, and referral code', () => {
  const members = [
    createTestMember({ uid: 'u1', firstName: 'John', lastName: 'Doe', name: 'John Doe', phone: '(385) 555-4829', referralCode: 'JD4829' }),
    createTestMember({ uid: 'u2', firstName: 'Maya', lastName: 'Patel', name: 'Maya Patel', email: 'maya@utah.io', phone: '801-444-7711', referralCode: 'MP7711' }),
  ];

  assert.equal(filterLoyaltyMembers(members, 'jd4829').length, 1);
  assert.equal(filterLoyaltyMembers(members, '7711').length, 1);
  assert.equal(filterLoyaltyMembers(members, 'maya@utah').length, 1);
  assert.equal(filterLoyaltyMembers(members, '').length, 2);
});

test('buildReferralSmsCopy and buildReferralEmailCopy include referral code, URL, and $5 off', () => {
  const sms = buildReferralSmsCopy('jd4829', 'https://www.skiptheshop.site');
  assert.match(sms, /JD4829/);
  assert.match(sms, /https:\/\/www\.skiptheshop\.site/);
  assert.match(sms, /\$5 off/);

  const email = buildReferralEmailCopy('jd4829', 'https://www.skiptheshop.site');
  assert.match(email, /^Subject:/);
  assert.match(email, /JD4829/);
  assert.match(email, /https:\/\/www\.skiptheshop\.site/);
  assert.match(email, /\$5 off/);

  // Fallback when siteUrl is blank defaults to https://www.skiptheshop.site
  assert.match(buildReferralSmsCopy('jd4829', ''), /https:\/\/www\.skiptheshop\.site/);
  assert.match(buildReferralEmailCopy('jd4829', ''), /https:\/\/www\.skiptheshop\.site/);
});

test('validateReferralUsageEligibility requires sign-in and blocks self-referral by code or UID', () => {
  const guestAttempt = validateReferralUsageEligibility({
    currentUid: null,
    code: 'JD4829',
  });
  assert.equal(guestAttempt.allowed, false);
  assert.match(guestAttempt.error || '', /sign in|create a free/i);

  const ownCodeAttempt = validateReferralUsageEligibility({
    currentUid: 'user-john-1',
    currentMemberCode: 'JD4829',
    code: 'jd-4829',
  });
  assert.equal(ownCodeAttempt.allowed, false);
  assert.match(ownCodeAttempt.error || '', /own referral code/i);

  const ownUidAttempt = validateReferralUsageEligibility({
    currentUid: 'user-john-1',
    currentMemberCode: null,
    code: 'JD4829',
    referrerUid: 'user-john-1',
  });
  assert.equal(ownUidAttempt.allowed, false);
  assert.match(ownUidAttempt.error || '', /own referral code/i);

  const validFriendAttempt = validateReferralUsageEligibility({
    currentUid: 'user-sarah-2',
    currentMemberCode: 'SC1024',
    code: 'JD4829',
    referrerUid: 'user-john-1',
  });
  assert.equal(validFriendAttempt.allowed, true);
});

test('planCompletionLoyaltyFulfillment auto-awards referrer +1 bonus stamp and customer +1 stamp immediately on completion', () => {
  const john = createTestMember({
    uid: 'user-john-1',
    name: 'John Doe',
    email: 'john@example.com',
    phone: '(385) 555-4829',
    stamps: 3,
    availableRewards: 0,
    referralCode: 'JD4829',
  });
  const sarah = createTestMember({
    uid: 'user-sarah-2',
    name: 'Sarah Chen',
    email: 'sarah@example.com',
    phone: '(385) 555-1024',
    stamps: 1,
    availableRewards: 1,
    referralCode: 'SC1024',
  });

  // 1. Standard paid referral booking -> auto-awards BOTH Sarah (+1) and John (+1 referral bonus)
  const paidReferralPlan = planCompletionLoyaltyFulfillment(
    {
      customerUid: 'user-sarah-2',
      email: 'sarah@example.com',
      phone: '(385) 555-1024',
      applyLoyaltyReward: false,
      loyaltyRewardRedeemed: false,
      loyaltyStampAwarded: false,
      referralCodeUsed: 'JD4829',
      referrerUid: 'user-john-1',
      referrerStampAwarded: false,
    },
    [john, sarah]
  );
  assert.equal(paidReferralPlan.shouldAwardCustomerStamp, true);
  assert.equal(paidReferralPlan.customerMember?.uid, 'user-sarah-2');
  assert.equal(paidReferralPlan.shouldAwardReferrerStamp, true);
  assert.equal(paidReferralPlan.referrerMember?.uid, 'user-john-1');
  assert.equal(paidReferralPlan.shouldRedeemReward, false);

  // 2. Already awarded -> idempotent (never double-awards)
  const alreadyAwardedPlan = planCompletionLoyaltyFulfillment(
    {
      customerUid: 'user-sarah-2',
      email: 'sarah@example.com',
      phone: '(385) 555-1024',
      applyLoyaltyReward: false,
      loyaltyRewardRedeemed: false,
      loyaltyStampAwarded: true,
      referralCodeUsed: 'JD4829',
      referrerUid: 'user-john-1',
      referrerStampAwarded: true,
    },
    [john, sarah]
  );
  assert.equal(alreadyAwardedPlan.shouldAwardCustomerStamp, false);
  assert.equal(alreadyAwardedPlan.shouldAwardReferrerStamp, false);

  // 3. Self-referral guard -> never auto-awards referrer bonus to self
  const selfRefPlan = planCompletionLoyaltyFulfillment(
    {
      customerUid: 'user-john-1',
      email: 'john@example.com',
      phone: '(385) 555-4829',
      applyLoyaltyReward: false,
      loyaltyRewardRedeemed: false,
      loyaltyStampAwarded: false,
      referralCodeUsed: 'JD4829',
      referrerUid: 'user-john-1',
      referrerStampAwarded: false,
    },
    [john, sarah]
  );
  assert.equal(selfRefPlan.shouldAwardReferrerStamp, false);
  assert.equal(selfRefPlan.referrerMember, null);

  // 4. $35 reward redemption booking -> auto-redeems reward, does not auto-award free-labor stamp
  const rewardPlan = planCompletionLoyaltyFulfillment(
    {
      customerUid: 'user-sarah-2',
      email: 'sarah@example.com',
      phone: '(385) 555-1024',
      applyLoyaltyReward: true,
      loyaltyRewardRedeemed: false,
      loyaltyStampAwarded: false,
      referralCodeUsed: '',
      referrerUid: '',
      referrerStampAwarded: false,
    },
    [john, sarah]
  );
  assert.equal(rewardPlan.shouldRedeemReward, true);
  assert.equal(rewardPlan.shouldAwardCustomerStamp, false);
});

test('applyOwnerMemberEdit updates profile and balances, clamps bounds, and records history', () => {
  const m = createTestMember({
    firstName: 'John',
    lastName: 'Doe',
    name: 'John Doe',
    phone: '(385) 555-4829',
    stamps: 1,
    availableRewards: 0,
    lifetimeServices: 1,
  });

  const edited = applyOwnerMemberEdit(m, {
    firstName: 'Jonathan',
    lastName: 'Doe-Smith',
    phone: '(801) 555-9900',
    stamps: 7, // should clamp to 4
    availableRewards: 2,
    lifetimeServices: 6,
    note: 'Migrated paper punch card visits',
    now: 1715000000000,
  });

  assert.equal(edited.uid, m.uid);
  assert.equal(edited.email, m.email);
  assert.equal(edited.referralCode, m.referralCode);
  assert.equal(edited.firstName, 'Jonathan');
  assert.equal(edited.lastName, 'Doe-Smith');
  assert.equal(edited.name, 'Jonathan Doe-Smith');
  assert.equal(edited.phone, '(801) 555-9900');
  assert.equal(edited.stamps, 4);
  assert.equal(edited.availableRewards, 2);
  assert.equal(edited.lifetimeServices, 6);
  assert.equal(edited.history.length, 1);
  assert.equal(edited.history[0].note, 'Migrated paper punch card visits');
  assert.equal(edited.history[0].deltaStamps, 3);
  assert.equal(edited.history[0].deltaRewards, 2);

  // Unchanged edit should not append a duplicate history item
  const unchanged = applyOwnerMemberEdit(edited, {
    firstName: 'Jonathan',
    lastName: 'Doe-Smith',
    phone: '(801) 555-9900',
    stamps: 4,
    availableRewards: 2,
    lifetimeServices: 6,
    now: 1715000005000,
  });
  assert.equal(unchanged.history.length, 1);
});

test('getLoyaltyMemberTier resolves Member, Silver Driveway Club, and Gold Pit Crew tiers', () => {
  assert.equal(STAMP_EFFECTIVE_VALUE_DOLLARS, 8.75);

  const brandNew = getLoyaltyMemberTier(0);
  assert.equal(brandNew.id, 'member');
  assert.equal(brandNew.label, 'Driveway Member');
  assert.equal(brandNew.nextTierLabel, 'Silver Driveway Club');
  assert.equal(brandNew.servicesToNextTier, 4);

  const almostSilver = getLoyaltyMemberTier(3);
  assert.equal(almostSilver.id, 'member');
  assert.equal(almostSilver.servicesToNextTier, 1);

  const silver = getLoyaltyMemberTier(4);
  assert.equal(silver.id, 'silver');
  assert.equal(silver.label, 'Silver Driveway Club');
  assert.equal(silver.nextTierLabel, 'Gold Pit Crew');
  assert.equal(silver.servicesToNextTier, 6);

  const gold = getLoyaltyMemberTier(10);
  assert.equal(gold.id, 'gold');
  assert.equal(gold.label, 'Gold Pit Crew');
  assert.equal(gold.nextTierLabel, null);
  assert.equal(gold.servicesToNextTier, 0);

  // Negative/invalid counts clamp cleanly to 0
  assert.equal(getLoyaltyMemberTier(-5).id, 'member');
});
