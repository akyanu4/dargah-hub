'use strict';
/* STATIC checks on firestore.rules text. These do not run the rules. Real behaviour needs the Firebase emulator
   (see docs/QA_TEST_PLAN.md, section "Rules emulator tests", not yet executed). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const rules = fs.readFileSync(__dirname + '/../firestore.rules', 'utf8');
/* The whole `match /<name>/{...} { ... }` block, found by matching braces rather than by a fixed length,
   so a long rule is never silently cut in half. */
const block = (name) => {
  const i = rules.indexOf('match /' + name + '/');
  assert.ok(i >= 0, name + ' block missing');
  const open = rules.indexOf('{', rules.indexOf('}', i));
  let depth = 0;
  for (let k = open; k < rules.length; k++) {
    if (rules[k] === '{') depth++;
    else if (rules[k] === '}') { depth--; if (depth === 0) return rules.slice(i, k + 1); }
  }
  assert.fail(name + ' block never closes');
};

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
  assert.match(block('claims'), /allow update, delete: if isFullAdmin\(\)/);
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
  assert.match(a, /allow create, update: if can\('ads'\) && okAd\(request\.resource\.data\)/);
  assert.match(a, /allow delete: if can\('ads'\)/);
  assert.match(rules, /d\.slot in \['home','shop','dargah'\]/);
  assert.match(rules, /d\.active is bool/);
});
test('settings allows only the two known documents, each with its own shape', () => {
  const s = block('settings');
  assert.match(s, /id == 'hijri'/); assert.match(s, /id == 'plans'/);
  assert.match(s, /can\('dargahs'\) && id == 'hijri'/, 'the moon sighting belongs to the dargah job: Urs dates depend on it');
  assert.match(s, /can\('ads'\) && id == 'plans'/);
  assert.ok(!/allow write: if isAdmin\(\);/.test(s), 'an admin must not be able to write any settings document');
});
test('firestore.rules brackets balance', () => {
  let d = 0;
  for (const ch of rules) { if ('({['.includes(ch)) d++; else if (')}]'.includes(ch)) d--; assert.ok(d >= 0, 'closed too early'); }
  assert.equal(d, 0);
});

/* Roles: different team members do different jobs, enforced in the rules and not only in the interface. */
test('an admin document with no roles list keeps the whole job, so existing admins are unaffected', () => {
  assert.ok(rules.includes("function adminRoles()") && rules.includes(".data.get('roles', ['all'])"), 'roles must default to the whole job');
  assert.ok(rules.includes("adminRoles().hasAny(['all', role])"), "'all' must satisfy every role check");
  assert.ok(rules.includes("function isFullAdmin() { return can('all'); }"));
});

test('someone whose only role is uploading dargahs cannot write anywhere else', () => {
  /* The point: no write outside the dargah pages may be satisfied by membership of the team alone. A rule guarded by a
     bare isAdmin() would let the dargah uploader approve vendors or offers, which is the mistake this test catches.
     Writes open to the public on purpose (a buyer placing an order, a visitor sending an enquiry) are a separate
     question, covered by the rule validators and the public-read test above. */
  for (const coll of ['vendors', 'products', 'orders', 'leads', 'reports', 'offers', 'redemptions', 'ads', 'claims']) {
    for (const line of block(coll).split('\n').filter((l) => /allow[^:]*(create|update|delete|write)/.test(l))) {
      assert.ok(!/\bisAdmin\(\)/.test(line), coll + ' grants a write to any team member: ' + line.trim());
    }
  }
});

test('uploading and correcting dargah pages needs the dargahs role; deleting one needs the whole job', () => {
  const d = block('dargahs');
  assert.match(d, /allow create: if can\('dargahs'\);/);
  assert.match(d, /allow update: if can\('dargahs'\) \|\|/, 'a keeper may still edit their own page');
  assert.match(d, /allow delete: if isFullAdmin\(\);/);
});

test('deciding who controls a dargah page, and every delete, stays with the whole job', () => {
  assert.match(block('claims'), /allow update, delete: if isFullAdmin\(\)/);
  for (const coll of ['vendors', 'orders', 'leads', 'reports', 'redemptions'])
    assert.match(block(coll), /allow delete: if isFullAdmin\(\);/, coll);
});

test('every team member can still read the admin area and must still write to the audit log', () => {
  assert.match(block('auditLog'), /allow create: if isAdmin\(\)/);
  assert.match(block('auditLog'), /allow read: if isAdmin\(\)/);
  assert.match(block('auditLog'), /allow update, delete: if false/);
  for (const coll of ['leads', 'reports', 'claims']) assert.match(block(coll), /allow read: if isAdmin\(\)/, coll);
});

test('nobody can grant themselves a role: the admins collection is still unwritable from a client', () => {
  assert.match(block('admins'), /allow write: if false/);
});

test('the data layer reads the same roles, and defaults the same way', () => {
  const db = fs.readFileSync(__dirname + '/../js/db.js', 'utf8');
  assert.match(db, /im\.adminRoles = function/);
  assert.match(db, /Array\.isArray\(r\) && r\.length \? r : \['all'\]/, 'no roles must mean the whole job');
  assert.match(db, /im\.isAdmin = function \(\) \{ return im\.adminRoles\(\)/);
});
