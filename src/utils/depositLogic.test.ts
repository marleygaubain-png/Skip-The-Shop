import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeEffectiveDepositAmount,
  computeRemainingBalance,
  DEFAULT_FLAT_DEPOSIT_AMOUNT,
  resolveAppointmentDepositState,
  sanitizePaymentSettingsInput,
} from './depositLogic.ts';

describe('depositLogic — Slot Deposit Capping, Balance Accounting & P2P State', () => {
  it('defaults flat slot deposit to $25.00 and caps deposit when totalQuote < $25.00', () => {
    assert.equal(DEFAULT_FLAT_DEPOSIT_AMOUNT, 25);

    assert.equal(
      computeEffectiveDepositAmount({
        totalQuote: 98.5,
        configuredDepositAmount: 25,
        depositRequired: true,
      }),
      25
    );

    // Loyalty credit brings total quote down to $15.00 -> deposit caps at $15.00
    assert.equal(
      computeEffectiveDepositAmount({
        totalQuote: 15,
        configuredDepositAmount: 25,
        depositRequired: true,
      }),
      15
    );

    // $0.00 total quote or waived deposit -> $0.00 due
    assert.equal(
      computeEffectiveDepositAmount({
        totalQuote: 0,
        configuredDepositAmount: 25,
        depositRequired: true,
      }),
      0
    );
    assert.equal(
      computeEffectiveDepositAmount({
        totalQuote: 110,
        configuredDepositAmount: 25,
        depositRequired: false,
      }),
      0
    );
  });

  it('deducts paid deposit from remaining balance and zeroes balance when final payment is paid', () => {
    assert.equal(
      computeRemainingBalance({
        totalQuote: 112.4,
        depositPaidAmount: 25,
        finalPaymentStatus: 'unpaid',
      }),
      87.4
    );

    assert.equal(
      computeRemainingBalance({
        totalQuote: 112.4,
        depositPaidAmount: 25,
        finalPaymentStatus: 'paid',
      }),
      0
    );
  });

  it('resolves Quoted, P2P Pending Verification, Paid, Waived, and Completed payment states accurately', () => {
    // 1. Quoted with unpaid $25 deposit -> requires payment to confirm
    const unpaidQuoted = resolveAppointmentDepositState({
      status: 'Quoted',
      totalQuote: 105,
      depositRequired: true,
      depositAmount: 25,
      depositStatus: 'unpaid',
      depositPaidAmount: 0,
    });
    assert.equal(unpaidQuoted.depositAmount, 25);
    assert.equal(unpaidQuoted.needsPaymentToConfirm, true);
    assert.equal(unpaidQuoted.remainingBalance, 105);

    // 2. Customer reports Venmo transfer -> pending_verification (still requires owner verification before Confirmed)
    const pendingVenmo = resolveAppointmentDepositState({
      status: 'Quoted',
      totalQuote: 105,
      depositRequired: true,
      depositAmount: 25,
      depositStatus: 'pending_verification',
      depositPaymentMethod: 'venmo',
      depositPaidAmount: 0,
    });
    assert.equal(pendingVenmo.isPendingVerification, true);
    assert.equal(pendingVenmo.needsPaymentToConfirm, true);
    assert.equal(pendingVenmo.badgeTone, 'amber');
    assert.match(pendingVenmo.badgeLabel, /Venmo/);

    // 3. Stripe Checkout paid -> confirmed, $80.00 remaining balance due after service
    const paidStripe = resolveAppointmentDepositState({
      status: 'Confirmed',
      totalQuote: 105,
      depositRequired: true,
      depositAmount: 25,
      depositStatus: 'paid',
      depositPaidAmount: 25,
      depositPaymentMethod: 'stripe',
      finalPaymentStatus: 'unpaid',
    });
    assert.equal(paidStripe.isPaid, true);
    assert.equal(paidStripe.needsPaymentToConfirm, false);
    assert.equal(paidStripe.remainingBalance, 80);

    // 4. Owner waived deposit on a Quoted appointment -> customer can confirm directly with $0 deposit
    const waived = resolveAppointmentDepositState({
      status: 'Quoted',
      totalQuote: 95,
      depositRequired: false,
      depositAmount: 0,
      depositStatus: 'waived',
    });
    assert.equal(waived.isWaived, true);
    assert.equal(waived.needsPaymentToConfirm, false);
    assert.equal(waived.remainingBalance, 95);
  });

  it('sanitizes SitePaymentSettings and disables P2P channels that lack a valid handle', () => {
    const clean = sanitizePaymentSettingsInput({
      depositEnabled: true,
      defaultDepositAmount: 9999,
      refundPolicyText: '  Custom refund policy  ',
      venmoEnabled: true,
      venmoHandle: '  @SkipTheShopUT  ',
      zelleEnabled: true,
      zelleHandle: '   ', // blank handle must auto-disable zelleEnabled
      cashAppEnabled: false,
      cashAppHandle: '$SkipTheShop',
    });

    assert.equal(clean.defaultDepositAmount, 500);
    assert.equal(clean.refundPolicyText, 'Custom refund policy');
    assert.equal(clean.venmoEnabled, true);
    assert.equal(clean.venmoHandle, '@SkipTheShopUT');
    assert.equal(clean.zelleEnabled, false);
    assert.equal(clean.zelleHandle, '');
    assert.equal(clean.cashAppEnabled, false);
  });
});
