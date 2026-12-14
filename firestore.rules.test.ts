import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');
const rules = fs.readFileSync(rulesPath, 'utf8');
const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));

test('firestore.rules exists and starts with rules_version = 2 and global default-deny', () => {
  assert.match(rules, /^rules_version\s*=\s*'2';/);
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
});

test('PII Isolation: appointments never allows unauthenticated or blanket list/get reads', () => {
  const apptBlockMatch = rules.match(/match \/appointments\/\{appointmentId\}\s*\{[\s\S]*?allow delete:[\s\S]*?\}/);
  assert.ok(apptBlockMatch, 'Expected /appointments/{appointmentId} match block');
  const apptBlock = apptBlockMatch[0];
  assert.doesNotMatch(apptBlock, /allow (read|get|list): if true;/);
  assert.doesNotMatch(apptBlock, /allow list: if isSignedIn\(\);/);
  assert.match(apptBlock, /existing\(\)\.customerUid == request\.auth\.uid \|\| isAdmin\(\)/);
  assert.match(apptBlock, /resource\.data\.customerUid == request\.auth\.uid \|\| isAdmin\(\)/);
});

test('Validation Blueprint: appointments and siteSettings match firebase-blueprint.json', () => {
  const apptProps = Object.keys(blueprint.entities.Appointment.properties);
  for (const field of apptProps) {
    assert.ok(rules.includes(`'${field}'`), `Expected appointment field '${field}' in firestore.rules`);
  }
  const brandingProps = Object.keys(blueprint.entities.SiteBranding.properties);
  for (const field of brandingProps) {
    assert.ok(rules.includes(`'${field}'`), `Expected branding field '${field}' in firestore.rules`);
  }
  assert.match(rules, /function isValidAppointment\(data\)/);
  assert.match(rules, /function isValidSiteBranding\(data\)/);
  assert.match(rules, /data\.keys\(\)\.hasAll\(/);
  assert.match(rules, /data\.keys\(\)\.hasOnly\(/);
});

test('Dirty Dozen Guards: email_verified, request.time, terminal lock, owner blocks, and siteSettings', () => {
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  assert.match(rules, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rules, /incoming\(\)\.updatedAt == request\.time/);
  assert.match(rules, /isNonTerminalAppointment\(\)/);
  assert.match(rules, /incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(/);
  assert.match(rules, /incoming\(\)\.status == 'Blocked'[\s\S]*?incoming\(\)\.appointmentId == 'OWNER_BLOCK'/);
  assert.match(rules, /match \/siteSettings\/\{settingId\}[\s\S]*?allow list: if false;/);
  assert.match(rules, /settingId == 'branding'[\s\S]*?isValidSiteBranding\(incoming\(\)\)[\s\S]*?isAdmin\(\)/);
  assert.match(rules, /data\.engine\.size\(\) >= 1/);
  assert.match(rules, /data\.partBrandPreferences is string && data\.partBrandPreferences\.size\(\) <= 320/);
  assert.match(rules, /data\.mechanicPhotoDataUrl is string && data\.mechanicPhotoDataUrl\.size\(\) <= 240000/);
  assert.match(rules, /data\.mechanicName is string && data\.mechanicName\.size\(\) <= 80/);
  assert.match(rules, /data\.mechanicBio is string && data\.mechanicBio\.size\(\) <= 5000/);
  assert.doesNotMatch(rules, /'7:00 AM'|'6:00 PM'|'7:00 PM'/);
  assert.match(rules, /'8:00 AM'[\s\S]*?'5:00 PM'/);
});

test('Driveway Rewards Anti-Abuse & PII Isolation: loyaltyMembers & referralCodes', () => {
  const loyaltyProps = Object.keys(blueprint.entities.LoyaltyMember.properties);
  for (const field of loyaltyProps) {
    assert.ok(rules.includes(`'${field}'`), `Expected loyalty member field '${field}' in firestore.rules`);
  }
  const refProps = Object.keys(blueprint.entities.ReferralCode.properties);
  for (const field of refProps) {
    assert.ok(rules.includes(`'${field}'`), `Expected referral code field '${field}' in firestore.rules`);
  }

  // Members cannot list other members or self-grant stamps/rewards
  assert.match(rules, /match \/loyaltyMembers\/\{memberId\}[\s\S]*?allow list: if isAdmin\(\);/);
  assert.match(rules, /incoming\(\)\.stamps == 0[\s\S]*?incoming\(\)\.availableRewards == 0/);
  assert.match(rules, /request\.auth\.uid == memberId &&[\s\S]*?affectedKeys\(\)\.hasOnly\(\[\s*'firstName', 'lastName', 'name', 'phone', 'updatedAt'\s*\]\)/);

  // Referral codes require authentication for single-doc get and never allow public listing
  assert.match(rules, /match \/referralCodes\/\{codeId\}[\s\S]*?allow get: if isValidReferralCodeId\(codeId\) && isSignedIn\(\)[\s\S]*?allow list: if isAdmin\(\);/);

  // Self-referral & spoofed referrerUid blocked server-side on initial appointment creation
  assert.match(rules, /data\.referrerUid != request\.auth\.uid/);
  assert.match(rules, /get\(\/databases\/\$\(database\)\/documents\/referralCodes\/\$\(data\.referralCodeUsed\)\)\.data\.ownerUid != request\.auth\.uid/);
});

test('Itemized Invoice & Per-Add-On Supply Validation: quoteLineItems, airFilterSupply, wiperSupply', () => {
  assert.match(rules, /function isValidSupplySource\(val\)/);
  assert.match(rules, /function isValidQuoteLineItems\(q\)/);
  assert.match(rules, /function isValidQuoteOilLine\(item\)/);
  assert.match(rules, /function isValidQuotePartLine\(item\)/);
  assert.match(rules, /function isValidQuoteWiperLine\(item\)/);
  assert.match(rules, /\(!\('quoteLineItems' in data\) \|\| data\.quoteLineItems == null\)/);
  assert.match(rules, /'totalQuote', 'quoteLineItems',/);
});

test('My Garage Subcollection: Master Gate, field validation, and owner isolation', () => {
  const garageProps = Object.keys(blueprint.entities.GarageVehicle.properties);
  for (const field of garageProps) {
    assert.ok(rules.includes(`'${field}'`), `Expected garage vehicle field '${field}' in firestore.rules`);
  }
  assert.match(rules, /function isValidGarageVehicle\(data\)/);
  assert.match(rules, /match \/garage\/\{vehicleId\}/);
  assert.match(rules, /exists\(\/databases\/\$\(database\)\/documents\/loyaltyMembers\/\$\(memberId\)\)/);
});

test('Travel Fee Validation & Anti-Tamper Rules: all 8 travel fields validated and customer cannot self-waive', () => {
  for (const field of [
    'distanceMiles',
    'freeRadiusMiles',
    'travelRatePerMile',
    'billableTravelMiles',
    'calculatedTravelFee',
    'finalTravelFee',
    'travelFeeWaived',
    'isOutsideStandardRadius',
  ]) {
    assert.ok(rules.includes(`'${field}'`), `Expected travel field '${field}' in firestore.rules`);
  }
  assert.match(rules, /\(!\('travelFeeWaived' in data\) \|\| data\.travelFeeWaived == false\)/);
  assert.match(rules, /data\.finalTravelFee == data\.calculatedTravelFee/);
  assert.match(rules, /'billableTravelMiles', 'calculatedTravelFee', 'finalTravelFee'/);
});

test('Customer Optional Service Removal Guards: only optional add-ons removable with verified math', () => {
  assert.match(rules, /function isUnchangedOptionalLineOrRemoved\(oldLine, newLine\)/);
  assert.match(rules, /function isUnchangedWiperLineOrRemoved\(oldLine, newLine\)/);
  assert.match(rules, /function sumQuoteLineItems\(q\)/);
  assert.match(rules, /function isValidCustomerQuoteConfirmWithRemovals\(\)/);
  assert.match(rules, /incoming\(\)\.quoteLineItems\.oil == existing\(\)\.quoteLineItems\.oil/);
  assert.match(rules, /incoming\(\)\.quoteLineItems\.oilFilter == existing\(\)\.quoteLineItems\.oilFilter/);
  assert.match(rules, /existing\(\)\.addons\.hasAll\(incoming\(\)\.addons\)/);
  assert.match(rules, /isValidCustomerQuoteConfirmWithRemovals\(\)/);
});

test('Appointment update validator strictly validates changed fields without blocking pre-existing legacy docs', () => {
  assert.match(rules, /function isValidAppointmentUpdate\(data\)/);
  assert.match(rules, /allow update: if isValidId\(appointmentId\) &&[\s\S]*?isValidAppointmentUpdate\(incoming\(\)\)/);
  assert.match(rules, /request\.auth\.token\.email\.lower\(\) == 'marleygaubain@gmail\.com'/);
  assert.match(rules, /match \/deactivatedAccounts\/\{accountId\}/);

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
    'status',
    'quoteUpdatedAt',
    'updatedAt',
  ]) {
    assert.ok(
      allowlist.includes(`'${field}'`),
      `Expected ownerSendQuoteCloud key '${field}' in admin affectedKeys allowlist`
    );
  }
});



