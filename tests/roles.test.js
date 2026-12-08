'use strict';
/* Roles in the data layer, run against the mock back end in js/db.js.
   What actually stops a write is firestore.rules, checked separately in rules-static.test.js and still never executed. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

function hub(seed) {
  const store = new Map();
  if (seed) store.set('hub_mock', JSON.stringify(seed));
  const localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k), clear: () => store.clear()
  };
  const sandbox = { localStorage, console, Date, JSON, Promise, Math, String, Number, Object, Array, Error, isNaN, parseInt, parseFloat, setTimeout, RegExp };
  sandbox.self = sandbox;
  sandbox.HUB_CONFIG = { mock: true };
  vm.createContext(sandbox);
  vm.runInContext(read('js/core.js'), sandbox);
  vm.runInContext(read('js/db.js'), sandbox);
  return { DB: sandbox.HubDB, read: () => JSON.parse(store.get('hub_mock') || '{}') };
}
/* Values come back from inside a VM sandbox, so their Array prototype is not the host's; copy before comparing. */
const arr = (x) => Array.from(x || []);
const blank = (email) => ({ user: { uid: 'u1', email }, vendors: {}, products: {}, orders: {}, leads: {}, reports: {}, claims: {}, offers: {}, redemptions: {}, ads: {}, auditLog: {}, dargahs: {} });

test('somebody who is not on the team has no roles at all', async () => {
  const h = hub(blank('someone@example.com'));
  assert.deepEqual(arr(await h.DB.adminRoles()), []);
  assert.equal(await h.DB.isAdmin(), false);
});

test('a team member with no roles recorded has the whole job', async () => {
  const h = hub(blank('admin@demo.test'));
  assert.deepEqual(arr(await h.DB.adminRoles()), ['all']);
  assert.equal(await h.DB.isAdmin(), true);
});

test('a member whose job is only dargahs gets exactly that role', async () => {
  const h = hub(blank('admin+dargahs@demo.test'));
  assert.deepEqual(arr(await h.DB.adminRoles()), ['dargahs']);
  assert.equal(await h.DB.isAdmin(), true, 'they are still on the team and can open the admin area');
});

test('being on the team is decided by the roles lookup, so the two can never disagree', async () => {
  for (const [email, expected] of [['admin@demo.test', true], ['admin+shop@demo.test', true], ['nobody@example.com', false]]) {
    const h = hub(blank(email));
    assert.equal(await h.DB.isAdmin(), (await h.DB.adminRoles()).length > 0, email);
    assert.equal(await h.DB.isAdmin(), expected, email);
  }
});

test('uploading dargah pages adds new ones, updates listed ones in place, and records one log entry', async () => {
  const seed = blank('admin+dargahs@demo.test');
  seed.dargahs = { 'imp-old': { id: 'imp-old', name: 'Dargah Old', tagline: 'Before' } };
  const h = hub(seed);
  const res = await h.DB.adminImport({ vendors: [], products: [], dargahs: [
    { id: 'imp-old', data: { name: 'Dargah Old', tagline: 'After' } },
    { id: 'imp-new', data: { name: 'Dargah New', tagline: 'Fresh' } }
  ] });
  assert.deepEqual(arr(res.skipped), []);
  const after = h.read();
  assert.equal(Object.keys(after.dargahs).length, 2, 'an update must not leave a second copy behind');
  assert.equal(after.dargahs['imp-old'].tagline, 'After');
  assert.equal(after.dargahs['imp-new'].name, 'Dargah New');
  const log = Object.values(after.auditLog);
  assert.equal(log.length, 1);
  assert.equal(log[0].action, 'import');
  assert.equal(log[0].coll, 'dargahs', 'a dargah-only upload is logged as such, not as mixed');
  assert.match(log[0].target, /2 dargahs/);
});

test('a page a keeper has taken over is left alone, named back to the uploader, and logged', async () => {
  const seed = blank('admin+dargahs@demo.test');
  seed.dargahs = { 'imp-keeper': { id: 'imp-keeper', name: 'Dargah Kept', ownerUid: 'keeper1', tagline: 'Theirs' } };
  const h = hub(seed);
  const res = await h.DB.adminImport({ vendors: [], products: [], dargahs: [{ id: 'imp-keeper', data: { name: 'Dargah Kept', tagline: 'Overwritten' } }] });
  assert.deepEqual(arr(res.skipped), ['imp-keeper']);
  assert.equal(h.read().dargahs['imp-keeper'].tagline, 'Theirs', "a keeper's own page must not be overwritten by an upload");
  assert.match(Object.values(h.read().auditLog)[0].detail, /1 left alone/);
});

test('an upload carrying vendors as well is logged as mixed, so a dargah-only upload stays recognisable', async () => {
  const h = hub(blank('admin@demo.test'));
  await h.DB.adminImport({ vendors: [{ id: 'v1', data: { name: 'Shop' } }], products: [], dargahs: [{ id: 'd1', data: { name: 'D' } }] });
  const log = Object.values(h.read().auditLog)[0];
  assert.equal(log.coll, 'mixed');
  assert.match(log.target, /1 vendors/);
  assert.match(log.target, /1 dargahs/);
});

test('the upload screen is a separate screen that only handles dargah files', () => {
  const up = read('js/upload.js');
  assert.match(up, /S\.adminupload = function/);
  assert.match(up, /roles\.indexOf\('all'\) >= 0 \|\| roles\.indexOf\('dargahs'\) >= 0/, 'it must check the role itself');
  assert.match(up, /head\.indexOf\('dargahn ?ame'\) < 0|head\.indexOf\('dargah_name'\) < 0/, 'a file without dargah_name must be refused');
  assert.match(up, /vendors: \[\], products: \[\]/, 'it must never send vendors or items');
  assert.ok(!/deleteDargah|adminDeleteDargah/.test(up), 'the upload screen must not be able to delete a page');
  assert.ok(!/adminSetStatus|adminSetOffer|adminSetClaim|saveAd|savePlans/.test(up), 'it must not reach another job');
  /* It reuses the same parser as the Import tab, so the two cannot drift apart. */
  assert.match(up, /I\.csvParse|HubImport/);
  assert.match(read('js/sell.js'), /root\.HubImport = \{/);
});

test('the admin screen hides tabs a member may not use, and loads only what they may read', () => {
  const sell = read('js/sell.js');
  assert.match(sell, /function may\(role\)/);
  assert.match(sell, /DB\.adminRoles\(\)\.then/);
  assert.match(sell, /may\('dargahs'\) \? DB\.adminDargahs\(\)/);
  assert.match(sell, /may\('shop'\) \? DB\.adminVendors\(\)/);
  assert.match(sell, /may\('all'\) \? DB\.adminClaims\(\)/);
  assert.match(sell, /if \(vis\.indexOf\(tab\) < 0\) tab = vis\[0\]/, 'a member must land on a tab they can actually use');
});

test('only the whole job sees a Delete button on a dargah page', () => {
  const sell = read('js/sell.js');
  const line = sell.split('\n').filter((l) => l.includes('data-gdel') && l.includes('btn'))[0];
  assert.ok(line, 'no dargah delete button found');
  assert.match(line, /may\('all'\) \?/, 'the Delete button must be behind the whole job');
  /* The buttons a dargahs-only member may use must not be hidden by the same check. */
  for (const marker of ['data-gchk', 'data-gx']) assert.ok(line.includes(marker), marker + ' should still be offered');
});

test('the moon sighting is saved through the data layer, logged, and open to the dargahs job', () => {
  const db = read('js/db.js');
  assert.match(db, /im\.saveHijri = function/);
  assert.equal((db.match(/'hijri-set'/g) || []).length, 2, 'both back ends must log it');
  const rules = read('firestore.rules');
  assert.match(rules, /can\('dargahs'\) && id == 'hijri'/);
  const screen = read('js/moonadmin.js');
  assert.match(screen, /roles\.indexOf\('all'\) >= 0 \|\| roles\.indexOf\('dargahs'\) >= 0/);
  assert.match(screen, /shiftForMonthStart/, 'the screen must work the shift out from the day entered');
  /* The form must not be duplicated: the offers screen now links to this one. */
  assert.ok(!/id="mn"/.test(read('js/offers.js')), 'the old inline moon form should be gone');
  assert.match(read('js/offers.js'), /#\/adminmoon/);
});

test('saving a month start records the shift and switches off automatic', async () => {
  const h = hub(blank('admin+dargahs@demo.test'));
  await h.DB.saveHijri(-1, false);
  const s = h.read();
  assert.deepEqual(s.hijri, { offset: -1, auto: false });
  const log = Object.values(s.auditLog);
  assert.equal(log.length, 1);
  assert.equal(log[0].action, 'hijri-set');
  assert.match(log[0].detail, /fixed shift -1/);
  await h.DB.saveHijri(0, true);
  assert.deepEqual(h.read().hijri, { offset: 0, auto: true });
  assert.match(Object.values(h.read().auditLog).map((r) => r.detail).join(' '), /automatic/);
});
