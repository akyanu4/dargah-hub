'use strict';
/* STATIC checks on firestore.rules text. These do not run the rules. Real behaviour needs the Firebase emulator
   (see docs/QA_TEST_PLAN.md, section "Rules emulator tests", not yet executed). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const rules = fs.readFileSync(__dirname + '/../firestore.rules', 'utf8');
const block = (name) => { const i = rules.indexOf('match /' + name + '/'); assert.ok(i >= 0, name + ' block missing'); return rules.slice(i, i + 900); };

test('rules use version 2 and every top-level collection is explicitly matched', () => {
  assert.match(rules, /rules_version\s*=\s*'2'/);
  for (const c of ['admins', 'vendors', 'products', 'orders', 'leads', 'reports', 'dargahs', 'claims', 'offers', 'redemptions'])
    assert.ok(rules.includes('match /' + c + '/'), c);
});
test('no catch-all and no unconditional write', () => {
  assert.doesNotMatch(rules, /match \/\{document=\*\*\}/);
  assert.doesNotMatch(rules, /allow [^:\n]*(write|create|update|delete)[^:\n]*: if true;/);
});
test('the set of unconditional public reads is exactly the reviewed one (see SECURITY_AUDIT.md); adding one must be deliberate', () => {
  /* Reviewed and intended: dargah pages, one redemption looked up by its own code, settings (the moon-sighting shift
     and the published plans), and ads. Each is content the app shows to a visitor who is not signed in.
     If this count changes, say in SECURITY_AUDIT.md which collection was opened and why. */
  const n = (rules.match(/allow (read|get|list)[^:\n]*: if true;/g) || []).length;
  assert.equal(n, 5);
});
test('admin documents can never be written from a client', () => {
  assert.match(block('admins'), /allow write: if false/);
});
test('keeper edits cannot change status, owner, hidden, name or verified', () => {
  const b = block('dargahs');
  const m = /affectedKeys\(\)\.hasOnly\(\[([^\]]*)\]/.exec(b); assert.ok(m, 'keeper key list');
  const keys = m[1].replace(/['\s]/g, '').split(',');
  for (const bad of ['ownerUid', 'hidden', 'name', 'verified', 'status', 'photos', 'gallery', 'videos', 'sources']) assert.ok(!keys.includes(bad), bad);
});
test('keeper confirm values are constrained', () => {
  assert.match(rules, /d\.get\('confirmed', true\) == true/);
  assert.match(rules, /d\.get\('lastVerified', ''\)\.size\(\) <= 10/);
});
test('claims need a role from the list, an optional https evidence link and a fixed per-person-per-page id', () => {
  assert.match(rules, /d\.role in \['sajjada-nasheen'/);
  assert.match(rules, /evidenceUrl[^\n]*matches\('\^https:\/\/\[\^ \]\+\$'\)/);
  assert.match(block('claims'), /id == request\.auth\.uid \+ '__' \+ request\.resource\.data\.targetType/);
  assert.match(block('claims'), /allow update, delete: if isAdmin\(\)/);
});

test('vercel.json carries the security headers; the CSP is Report-Only until verified on a preview deploy', () => {
  const v = JSON.parse(fs.readFileSync(__dirname + '/../vercel.json', 'utf8'));
  const keys = v.headers[0].headers.map((x) => x.key);
  for (const k of ['Strict-Transport-Security', 'X-Content-Type-Options', 'X-Frame-Options', 'Referrer-Policy', 'Permissions-Policy', 'Content-Security-Policy-Report-Only']) assert.ok(keys.includes(k), k);
  assert.ok(!keys.includes('Content-Security-Policy'));
});

test('offers and redemptions require a Thursday week; audit log is admin-create and immutable', () => {
  assert.equal((rules.match(/toMillis\(\) % 604800000 == 0/g) || []).length, 2);
  const a = block('auditLog');
  assert.match(a, /allow create: if isAdmin\(\)/); assert.match(a, /allow update, delete: if false/); assert.match(a, /allow read: if isAdmin\(\)/);
});
test('the Thursday arithmetic is right: 1970-01-01 is a Thursday and multiples of 7 days from it are Thursdays', () => {
  for (const s of ['2026-12-03', '2026-12-31', '2028-02-24']) assert.equal(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8)) % 604800000, 0, s);
  assert.notEqual(Date.UTC(2026, 11, 4) % 604800000, 0);
});

test('admin claims screen shows role and evidence link (guards against a silent failed edit)', () => {
  const s = fs.readFileSync(__dirname + '/../js/sell.js', 'utf8');
  assert.ok(s.includes('Role: ') && s.includes('Evidence link'));
});

test('every demo vendor, product and ad is flagged sample:true, and the app hides samples unless platform.showSamples is true', () => {
  for (const f of ['vendors', 'products', 'ads']) {
    const a = JSON.parse(fs.readFileSync(__dirname + '/../data/' + f + '.json', 'utf8'));
    assert.ok(a.length > 0 && a.every((x) => x.sample === true), f);
  }
  const app = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  assert.ok(app.includes('showSamples === true') && app.includes('r[2].filter(keep)') && app.includes('r[4].filter(keep)'));
  assert.notEqual(JSON.parse(fs.readFileSync(__dirname + '/../data/platform.json', 'utf8')).showSamples, true);
});

test('every admin action that changes data writes an audit entry, in both back ends', () => {
  const d = fs.readFileSync(__dirname + '/../js/db.js', 'utf8');
  for (const a of ['vendor-status', 'vendor-verified', 'vendor-delete', 'offer-status', 'claim-status', 'dargah-owner', 'dargah-update', 'dargah-delete', 'lead-status', 'report-status', 'product-hidden'])
    assert.equal((d.match(new RegExp("'" + a + "'", 'g')) || []).length, 2, a + ' must be logged in the live and mock back ends');
  assert.ok(d.includes('im.adminAuditLog'));
});

test('ads are admin-only to write, readable by anyone, and bounded', () => {
  const a = block('ads');
  assert.match(a, /allow read: if true/);
  assert.match(a, /allow create, update: if isAdmin\(\) && okAd\(request\.resource\.data\)/);
  assert.match(a, /allow delete: if isAdmin\(\)/);
  assert.match(rules, /d\.slot in \['home','shop','dargah'\]/);
  assert.match(rules, /d\.active is bool/);
});
test('settings allows only the two known documents, each with its own shape', () => {
  const s = block('settings');
  assert.match(s, /id == 'hijri'/); assert.match(s, /id == 'plans'/);
  assert.match(s, /allow write: if isAdmin\(\)/);
  assert.ok(!/allow write: if isAdmin\(\);/.test(s), 'an admin must not be able to write any settings document');
});
test('firestore.rules brackets balance', () => {
  let d = 0;
  for (const ch of rules) { if ('({['.includes(ch)) d++; else if (')}]'.includes(ch)) d--; assert.ok(d >= 0, 'closed too early'); }
  assert.equal(d, 0);
});
