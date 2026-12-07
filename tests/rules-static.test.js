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
  const n = (rules.match(/allow (read|get|list)[^:\n]*: if true;/g) || []).length;
  assert.equal(n, 4);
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
