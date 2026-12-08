'use strict';
/* Behaviour tests for the offer-code rules in the data layer, run against the mock back end in js/db.js.
   The mock mirrors the Firestore transaction in the same file: both refuse to attach one code to a second order.
   The live Firestore path additionally relies on firestore.rules and a transaction, which these tests do not execute. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

function newHub() {
  const store = new Map();
  const localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear()
  };
  const sandbox = { localStorage, console, Date, JSON, Promise, Math, String, Number, Object, Array, Error, isNaN, parseInt, parseFloat, setTimeout };
  sandbox.self = sandbox;
  sandbox.HUB_CONFIG = { mock: true };
  vm.createContext(sandbox);
  vm.runInContext(read('js/core.js'), sandbox);
  vm.runInContext(read('js/db.js'), sandbox);
  return { DB: sandbox.HubDB, Core: sandbox.NoorCore, localStorage };
}

/* Sets up an approved vendor with an approved percent offer for the current week, and returns one saved code. */
async function withCode(code) {
  const { DB, Core, localStorage } = newHub();
  assert.equal(DB.mode, 'mock');
  await DB.signIn('vendor@test.local');
  await DB.saveVendor({ name: 'V One', city: 'Hyderabad', about: 'x', type: 'shop', shopUrl: 'https://v.example', whatsapp: '919000000000', phone: '', contactEmail: '', delivery: '', address: '', map: '' });
  const bump = (f) => { const s = JSON.parse(localStorage.getItem('hub_mock')); f(s); localStorage.setItem('hub_mock', JSON.stringify(s)); return s; };
  const vid = Object.keys(JSON.parse(localStorage.getItem('hub_mock')).vendors)[0];
  bump((s) => { s.vendors[vid].status = 'approved'; });
  const week = Core.offerWeekKey(Date.now(), 0);
  const offerId = await DB.saveOffer({ title: 'Ten off', details: '', discount: '10%', week, kind: 'percent', value: 10, channel: 'both' });
  bump((s) => { s.offers[offerId].status = 'approved'; });
  const r = await DB.claimOffer({ id: offerId, vendorId: vid, week, kind: 'percent', value: 10, status: 'approved' }, code);
  const order = { vendorId: vid, vendorName: 'V One', buyerName: 'Buyer', buyerPhone: '919111111111', buyerAddress: 'Somewhere', note: '', items: [{ pid: 'p1', name: 'Thing', price: 100, qty: 2 }], total: 200 };
  return { DB, localStorage, code: r.code, week, order, orders: () => JSON.parse(localStorage.getItem('hub_mock')).orders };
}
const coded = (order, code) => Object.assign({}, order, { code, discount: 20, offerTitle: 'Ten off' });

test('a saved code attaches to the order it is used on', async () => {
  const h = await withCode('ABCD2345');
  const ids = await h.DB.createOrders([coded(h.order, h.code)]);
  assert.equal(ids.length, 1);
  const r = await h.DB.getRedemption(h.code);
  assert.equal(r.status, 'attached');
  assert.equal(r.orderId, ids[0]);
});

test('the same code cannot be attached to a second order, and no order is written when it is refused', async () => {
  const h = await withCode('BCDE3456');
  await h.DB.createOrders([coded(h.order, h.code)]);
  await assert.rejects(() => h.DB.createOrders([coded(h.order, h.code)]), /code-used/);
  assert.equal(Object.keys(h.orders()).length, 1, 'the refused order must not be written');
});

test('a code that does not exist is refused', async () => {
  const h = await withCode('CDEF4567');
  await assert.rejects(() => h.DB.createOrders([coded(h.order, 'ZZZZ9999')]), /code-missing/);
  assert.equal(Object.keys(h.orders()).length, 0);
});

test('a spent code cannot be attached to a new order', async () => {
  const h = await withCode('DEFG5678');
  await h.DB.redeemCode(h.code);
  assert.equal((await h.DB.getRedemption(h.code)).status, 'redeemed');
  await assert.rejects(() => h.DB.createOrders([coded(h.order, h.code)]), /code-used/);
});

test('orders without a code are unaffected and several vendors each get their own order', async () => {
  const h = await withCode('EFGH6789');
  const ids = await h.DB.createOrders([h.order, Object.assign({}, h.order, { vendorId: 'other', vendorName: 'V Two' })]);
  assert.equal(ids.length, 2);
  assert.equal((await h.DB.getRedemption(h.code)).status, 'issued', 'an unused code stays usable');
});

test('a code is attached to the right order when the cart holds more than one vendor', async () => {
  const h = await withCode('FGHI7891');
  const other = Object.assign({}, h.order, { vendorId: 'other', vendorName: 'V Two' });
  const ids = await h.DB.createOrders([other, coded(h.order, h.code)]);
  assert.equal(ids.length, 2);
  assert.equal((await h.DB.getRedemption(h.code)).orderId, ids[1]);
});
