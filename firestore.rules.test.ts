import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');
const rules = fs.readFileSync(rulesPath, 'utf8');
const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));

test('firestore.rules starts with rules_version = 2 once, contains zero if true, and locks /privateConfig recursively', () => {
  assert.match(rules, /^rules_version\s*=\s*'2';/);
  assert.equal((rules.match(/rules_version\s*=/g) || []).length, 1);
  assert.doesNotMatch(rules, /allow\s+[^:]+:\s*if\s+true\s*;/);
  assert.match(rules, /match \/privateConfig\/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
});

test('PII Isolation: appointments never allows unauthenticated or blanket list/get reads', () => {
  const apptBlockMatch = rules.match(
    /match \/appointments\/\{appointmentId\}\s*\{[\s\S]*?allow delete:[\s\S]*?\}/
  );
  assert.ok(apptBlockMatch, 'Expected /appointments/{appointmentId} match block');
  const apptBlock = apptBlockMatch[0];
  assert.doesNotMatch(apptBlock, /allow (read|get|list): if true;/);
  assert.doesNotMatch(apptBlock, /allow list: if isSignedIn\(\);/);
  assert.match(apptBlock, /isAdmin\(\) \|\|\s*\(resource != null && existing\(\)\.customerUid == request\.auth\.uid\)/);
  assert.match(apptBlock, /isAdmin\(\) \|\| resource\.data\.customerUid == request\.auth\.uid/);
});

test('Validation Blueprint: appointments, siteSettings, and adminEmails match firebase-blueprint.json', () => {
  const apptProps = Object.keys(blueprint.entities.Appointment.properties);
  for (const field of apptProps) {
    assert.ok(rules.includes(`'${field}'`), `Expected appointment field '${field}' in firestore.rules`);
  }
  const brandingProps = Object.keys(blueprint.entities.SiteBranding.properties);
  for (const field of brandingProps) {
    assert.ok(rules.includes(`'${field}'`), `Expected branding field '${field}' in firestore.rules`);
  }
  const paymentProps = Object.keys(blueprint.entities.SitePaymentSettings.properties);
  for (const field of paymentProps) {
    assert.ok(rules.includes(`'${field}'`), `Expected payment setting field '${field}' in firestore.rules`);
  }
  assert.match(rules, /function isValidAppointment\(data\)/);
  assert.match(rules, /function isValidSiteBranding\(data\)/);
  assert.match(rules, /function isValidSitePaymentSettings\(data\)/);
  assert.match(rules, /function isValidAdminEmailDoc\(data, emailId\)/);
  assert.match(rules, /data\.keys\(\)\.hasAll\(/);
  assert.match(rules, /data\.keys\(\)\.hasOnly\(/);
});

test('Security & Deposit Guards: verified admin bootstrap, request.time, deposit gates, and atomic slot locks', () => {
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  assert.match(rules, /request\.auth\.token\.email\.lower\(\) == 'marleygaubain@gmail\.com'/);
  assert.match(rules, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rules, /incoming\(\)\.updatedAt == request\.time/);
  assert.match(rules, /isNonTerminalAppointment\(\)/);
  assert.match(rules, /canCustomerConfirmDirectly\(\)/);
  assert.match(rules, /isValidCustomerP2pDepositSubmission\(\)/);
  assert.match(rules, /hasAtomicAppointmentSlotLock\(/);
  assert.match(rules, /isAppointmentSlotReleasedAfter\(/);
  assert.match(rules, /incoming\(\)\.status == 'Blocked'[\s\S]*?incoming\(\)\.appointmentId == 'OWNER_BLOCK'/);
  assert.match(rules, /match \/siteSettings\/\{settingId\}[\s\S]*?allow list: if false;/);
  assert.match(rules, /settingId == 'branding' && isValidSiteBranding\(incoming\(\)\)/);
  assert.match(rules, /settingId == 'payments' && isValidSitePaymentSettings\(incoming\(\)\)/);
  assert.doesNotMatch(rules, /'7:00 AM'|'6:00 PM'|'7:00 PM'/);
  assert.match(rules, /'8:00 AM'[\s\S]*?'5:00 PM'/);
});

test('Driveway Rewards Anti-Abuse & PII Isolation: loyaltyMembers & atomic referralCodes bijection', () => {
  const loyaltyProps = Object.keys(blueprint.entities.LoyaltyMember.properties);
  for (const field of loyaltyProps) {
    assert.ok(rules.includes(`'${field}'`), `Expected loyalty member field '${field}' in firestore.rules`);
  }
  const refProps = Object.keys(blueprint.entities.ReferralCode.properties);
  for (const field of refProps) {
    assert.ok(rules.includes(`'${field}'`), `Expected referral code field '${field}' in firestore.rules`);
  }

  assert.match(rules, /match \/loyaltyMembers\/\{memberId\}[\s\S]*?allow list: if isAdmin\(\);/);
  assert.match(rules, /incoming\(\)\.stamps == 0[\s\S]*?incoming\(\)\.availableRewards == 0/);
  assert.match(
    rules,
    /request\.auth\.uid == memberId &&[\s\S]*?affectedKeys\(\)\.hasOnly\(\[\s*'firstName', 'lastName', 'name', 'phone', 'updatedAt'\s*\]\)/
  );
  assert.match(
    rules,
    /existsAfter\(\/databases\/\$\(database\)\/documents\/referralCodes\/\$\(incoming\(\)\.referralCode\)\)/
  );
  assert.match(rules, /data\.get\('referrerUid', ''\) != request\.auth\.uid/);
});

test('My Garage Subcollection: owner isolation, deactivated account guard, and pre-loyalty vehicle save support', () => {
  const garageProps = Object.keys(blueprint.entities.GarageVehicle.properties);
  for (const field of garageProps) {
    assert.ok(rules.includes(`'${field}'`), `Expected garage vehicle field '${field}' in firestore.rules`);
  }
  assert.match(rules, /function isValidGarageVehicle\(data\)/);
  assert.match(rules, /match \/garage\/\{vehicleId\}/);
  assert.match(
    rules,
    /!exists\(\/databases\/\$\(database\)\/documents\/deactivatedAccounts\/\$\(memberId\)\)/
  );
});

test('Travel Fee & Deposit Anti-Tamper Rules: initial bookings cannot self-waive fees or forge paid deposits', () => {
  for (const field of [
    'distanceMiles',
    'freeRadiusMiles',
    'travelRatePerMile',
    'billableTravelMiles',
    'calculatedTravelFee',
    'finalTravelFee',
    'travelFeeWaived',
    'isOutsideStandardRadius',
    'depositRequired',
    'depositAmount',
    'depositStatus',
    'depositPaidAmount',
  ]) {
    assert.ok(rules.includes(`'${field}'`), `Expected field '${field}' in firestore.rules`);
  }
  assert.match(rules, /data\.travelFeeWaived == false/);
  assert.match(rules, /data\.finalTravelFee == data\.calculatedTravelFee/);
  assert.match(rules, /data\.get\('depositPaidAmount', 0\) == 0/);
  assert.match(rules, /areImmutableFieldsUnchanged\(\[\s*'code', 'customerUid', 'createdAt',\s*'stripeCheckoutSessionId', 'stripePaymentIntentId'\s*\]\)/);
});

test('Customer Optional Service Removal Guards: pure boolean delta verifier preserves custom discounts', () => {
  assert.match(rules, /function isUnchangedOptionalLineOrRemoved\(oldLine, newLine\)/);
  assert.match(rules, /function isUnchangedWiperLineOrRemoved\(oldLine, newLine\)/);
  assert.match(rules, /function matchesExpectedRemovedCost\(/);
  assert.match(rules, /function isValidMapOptionalRemovalMath\(/);
  assert.match(rules, /function isValidCustomerQuoteConfirmWithRemovals\(appointmentId\)/);
  assert.match(rules, /newQ\.oil == oldQ\.oil/);
  assert.match(rules, /newQ\.oilFilter == oldQ\.oilFilter/);
  assert.match(rules, /existing\(\)\.addons\.hasAll\(incoming\(\)\.addons\)/);
});

test('Admin update allowlist covers quote, travel, loyalty, deposit, and final payment fields', () => {
  const adminKeysBlock = rules.match(/\(isAdmin\(\) &&[\s\S]*?affectedKeys\(\)\.hasOnly\(\[([\s\S]*?)\]\)/);
  assert.ok(adminKeysBlock, 'Expected admin affectedKeys allowlist on appointments update');
  const allowlist = adminKeysBlock[1];
  for (const field of [
    'laborPrice',
    'partsQuote',
    'totalQuote',
    'quoteLineItems',
    'mechanicNote',
    'distanceFromBaseMiles',
    'distanceMiles',
    'freeRadiusMiles',
    'travelRatePerMile',
    'billableTravelMiles',
    'calculatedTravelFee',
    'finalTravelFee',
    'travelFeeWaived',
    'isOutsideStandardRadius',
    'depositRequired',
    'depositAmount',
    'depositStatus',
    'depositPaidAmount',
    'depositPaidAt',
    'depositPaymentMethod',
    'finalPaymentStatus',
    'finalPaymentMethod',
    'status',
    'quoteUpdatedAt',
    'updatedAt',
  ]) {
    assert.ok(
      allowlist.includes(`'${field}'`),
      `Expected admin update key '${field}' in admin affectedKeys allowlist`
    );
  }
});
