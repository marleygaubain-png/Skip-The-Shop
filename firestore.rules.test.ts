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
  assert.doesNotMatch(rules, /'7:00 AM'|'6:00 PM'|'7:00 PM'/);
  assert.match(rules, /'8:00 AM'[\s\S]*?'5:00 PM'/);
});
