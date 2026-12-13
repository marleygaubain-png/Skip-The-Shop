import test from 'node:test';
import assert from 'node:assert/strict';
import type { LoyaltyMember } from '../types/booking';
import {
  applyStampDelta,
  buildReferralEmailCopy,
  buildReferralSmsCopy,
  computeLoyaltyDiscounts,
  filterLoyaltyMembers,
  findMemberForAppointment,
  findReferrerForAppointment,
  generateBaseReferralCode,
  normalizeReferralCodeInput,
  redeemLoyaltyReward,
  resolveUniqueReferralCode,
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
  const sms = buildReferralSmsCopy('jd4829', 'https://skiptheshopllc.vercel.app');
  assert.match(sms, /JD4829/);
  assert.match(sms, /https:\/\/skiptheshopllc\.vercel\.app/);
  assert.match(sms, /\$5 off/);

  const email = buildReferralEmailCopy('jd4829', 'https://skiptheshopllc.vercel.app');
  assert.match(email, /^Subject:/);
  assert.match(email, /JD4829/);
  assert.match(email, /https:\/\/skiptheshopllc\.vercel\.app/);
  assert.match(email, /\$5 off/);
});
