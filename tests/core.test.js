'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/core.js');

test('Qibla bearing: Hyderabad, New York, London', () => {
  assert.ok(Math.abs(C.qiblaBearing(17.385, 78.4867) - 283.5) < 1.5);
  assert.ok(Math.abs(C.qiblaBearing(40.7128, -74.006) - 58.5) < 1.5);
  assert.ok(Math.abs(C.qiblaBearing(51.5074, -0.1278) - 118.9) < 1.5);
});
test('distance to the Kaaba from Hyderabad is about 4,070 km', () => {
  const km = C.distanceKm(17.385, 78.4867);
  assert.ok(km > 4000 && km < 4150, String(km));
});
test('angleDiff takes the short way round', () => {
  assert.equal(C.angleDiff(350, 10), 20);
  assert.equal(C.angleDiff(10, 350), -20);
  assert.equal(C.angleDiff(0, 180) === 180 || C.angleDiff(0, 180) === -180, true);
});
test('compass heading is only taken from a real compass reading', () => {
  assert.equal(C.headingFromEvent({ alpha: 90, absolute: false }), null);   // relative alpha is not a heading
  assert.equal(C.headingFromEvent({ alpha: 90, absolute: true }), 270);
  assert.equal(C.headingFromEvent({ webkitCompassHeading: 123 }), 123);
});
test('compassPoint names', () => {
  assert.equal(C.compassPoint(0), 'N'); assert.equal(C.compassPoint(90), 'E'); assert.equal(C.compassPoint(283), 'WNW');
});

test('prayer times are in order and plausible (Hyderabad, Karachi method, Hanafi Asr)', () => {
  const t = C.prayerTimes(2026, 12, 7, 17.385, 78.4867, { method: 'karachi', asr: 'hanafi' });
  const order = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
  for (let i = 1; i < order.length; i++) assert.ok(t[order[i]] > t[order[i - 1]], order[i]);
  const hm = (ms) => C.formatClock(ms, 'Asia/Kolkata');
  assert.match(hm(t.dhuhr), /^(11|12):\d\d/);          // solar noon in Hyderabad is about 12:10
  assert.match(hm(t.fajr), /^0?5:/);                    // December: Fajr is before 6
});
test('Hanafi Asr is later than Shafi Asr', () => {
  const h = C.prayerTimes(2026, 6, 21, 21.4225, 39.8262, { method: 'mwl', asr: 'hanafi' });
  const s = C.prayerTimes(2026, 6, 21, 21.4225, 39.8262, { method: 'mwl', asr: 'shafi' });
  assert.ok(h.asr > s.asr);
});
test('prayer times follow the place, not the phone: DST city on a DST day', () => {
  const t = C.prayerTimes(2026, 7, 1, 51.5074, -0.1278, { method: 'mwl', asr: 'shafi' });
  const clock = C.formatClock(t.dhuhr, 'Europe/London');
  assert.match(clock, /^1:|^01:|^13:/);                  // BST: solar noon is about 13:00
});

/* Weekly offers: Thursday 00:00 to Thursday 00:00 India time (Asia/Kolkata), for every phone. */
const ms = (iso) => Date.parse(iso);
test('offer week key: Wednesday 23:59:59 IST is still last week, Thursday 00:00 IST starts the new one', () => {
  assert.equal(C.offerWeekKey(ms('2026-12-02T18:29:59Z')), '2026-11-26');
  assert.equal(C.offerWeekKey(ms('2026-12-02T18:30:00Z')), '2026-12-03');
});
test('offer week key is the same for a phone in any time zone (it only depends on the instant)', () => {
  const t = ms('2026-12-03T05:00:00Z');   // Thursday 10:30 IST, Wednesday 21:00 in Los Angeles
  const old = process.env.TZ;
  for (const tz of ['America/Los_Angeles', 'Asia/Kolkata', 'Pacific/Auckland', 'UTC']) { process.env.TZ = tz; assert.equal(C.offerWeekKey(t), '2026-12-03', tz); }
  process.env.TZ = old;
});
test('offer week boundaries: month, year and leap year', () => {
  assert.equal(C.offerWeekKey(ms('2026-12-31T05:00:00Z')), '2026-12-31');                  // Thursday, month and year end
  assert.equal(C.offerWeekKey(ms('2027-01-03T06:30:00Z')), '2026-12-31');                  // the next Sunday is still the same week
  assert.equal(C.offerWeekKey(ms('2027-01-06T18:29:00Z')), '2026-12-31');                  // Wednesday 23:59 IST
  assert.equal(C.offerWeekKey(ms('2027-01-06T18:30:00Z')), '2027-01-07');
  assert.equal(C.offerWeekKey(ms('2028-02-29T06:00:00Z')), '2028-02-24');                  // leap day is in the week of 24 Feb
  assert.equal(C.offerWeekKey(ms('2028-03-01T06:00:00Z')), '2028-02-24');
  assert.equal(C.offerWeekKey(ms('2028-03-01T18:30:00Z')), '2028-03-02');                  // Thursday 2 Mar 00:00 IST
});
test('offer weeks ahead', () => {
  assert.equal(C.offerWeekKey(ms('2026-12-07T06:00:00Z'), 0), '2026-12-03');
  assert.equal(C.offerWeekKey(ms('2026-12-07T06:00:00Z'), 1), '2026-12-10');
  assert.equal(C.offerWeekKey(ms('2026-12-28T06:00:00Z'), 1), '2026-12-31');
});
test('a saved deal expires at the end of Wednesday India time and an expired offer cannot be used', () => {
  const wk = '2026-12-03';
  assert.equal(C.offerWeekStartMs(wk), ms('2026-12-02T18:30:00Z'));
  assert.equal(C.offerWeekEndMs(wk), ms('2026-12-09T18:30:00Z'));
  assert.equal(C.isOfferWeekCurrent(wk, ms('2026-12-02T18:29:59Z')), false);   // not open yet
  assert.equal(C.isOfferWeekCurrent(wk, ms('2026-12-02T18:30:00Z')), true);
  assert.equal(C.isOfferWeekCurrent(wk, ms('2026-12-09T18:29:59Z')), true);    // Wednesday 23:59:59
  assert.equal(C.isOfferWeekCurrent(wk, ms('2026-12-09T18:30:00Z')), false);   // expired
});
test('only a Thursday is a valid offer week', () => {
  assert.equal(C.isThursdayKey('2026-12-03'), true);
  assert.equal(C.isThursdayKey('2026-12-04'), false);
  assert.equal(C.isThursdayKey('2026-12-3'), false);
  assert.equal(C.isThursdayKey('nonsense'), false);
});

/* Order integrity. Dargah Hub takes no payment, so an order's lines are checked when the vendor reads them. */
const line = (over) => Object.assign({ pid: 'p1', name: 'Attar 12 ml', price: 250, qty: 2 }, over || {});
test('an order whose lines match the vendor price list and its own total is clean', () => {
  const c = C.checkOrderLines([line()], 500, [{ id: 'p1', price: 250 }]);
  assert.equal(c.ok, true); assert.equal(c.lineTotal, 500); assert.equal(c.totalMismatch, false);
});
test('a tampered total is reported, with both figures', () => {
  const c = C.checkOrderLines([line()], 1, [{ id: 'p1', price: 250 }]);
  assert.equal(c.ok, false); assert.equal(c.totalMismatch, true); assert.equal(c.statedTotal, 1); assert.equal(c.lineTotal, 500);
});
test('a tampered line price is reported against the vendor current price', () => {
  const c = C.checkOrderLines([line({ price: 1 })], 2, [{ id: 'p1', price: 250 }]);
  assert.equal(c.ok, false);
  assert.deepEqual(c.priceChanged, [{ name: 'Attar 12 ml', was: 1, now: 250 }]);
});
test('an item no longer in the vendor list is reported, not silently priced', () => {
  const c = C.checkOrderLines([line()], 500, []);
  assert.equal(c.ok, false); assert.deepEqual(c.unknownItems, ['Attar 12 ml']);
});
test('a product matches by its raw id as well as its display id', () => {
  assert.equal(C.checkOrderLines([line()], 500, [{ id: 'f-p1', raw: 'p1', price: 250 }]).ok, true);
});
test('nonsense quantities and prices are flagged rather than counted', () => {
  const c = C.checkOrderLines([line({ qty: 0 }), line({ pid: 'p2', name: 'Oud', price: 'free' })], 500, [{ id: 'p1', price: 250 }, { id: 'p2', price: 300 }]);
  assert.equal(c.ok, false); assert.equal(c.badLines.length, 2);
});
test('money is compared in paise, so repeating decimals do not raise a false alarm', () => {
  const c = C.checkOrderLines([line({ price: 0.1, qty: 3 })], 0.3, [{ id: 'p1', price: 0.1 }]);
  assert.equal(c.totalMismatch, false, '0.1 x 3 must equal 0.3');
});
test('an order with no items and a total is flagged', () => {
  assert.equal(C.checkOrderLines([], 999, []).ok, false);
});

/* Directory verification: a listed page should be re-checked, and the page shows when it last was. */
const T = Date.parse('2026-12-07T12:00:00Z');
test('a page that was never checked is marked so, not treated as current', () => {
  for (const v of ['', null, undefined, 'nonsense', '2026-13-45', '18-10-2026']) assert.equal(C.verificationState(v, T).state, 'never', String(v));
});
test('a check inside a year is current, and older than a year is due', () => {
  assert.equal(C.verificationState('2026-10-18', T).state, 'current');
  assert.equal(C.verificationState('2026-01-01', T).state, 'current');
  assert.equal(C.verificationState('2025-01-01', T).state, 'due');
});
test('the one-year boundary is exact and the window is adjustable', () => {
  assert.equal(C.verificationState('2025-12-08', T).ageDays, 364);
  assert.equal(C.verificationState('2025-12-08', T).state, 'current');
  assert.equal(C.verificationState('2025-12-07', T).ageDays, 365);
  assert.equal(C.verificationState('2025-12-07', T).state, 'due');
  assert.equal(C.verificationState('2026-10-18', T, 30).state, 'due', 'a 30-day window makes a 50-day-old check due');
});
test('the date stamped on a check is the India date, not the date where the admin is sitting', () => {
  assert.equal(C.istToday(Date.parse('2026-12-07T18:35:00Z')), '2026-12-08', 'past midnight in India');
  assert.equal(C.istToday(Date.parse('2026-12-07T18:25:00Z')), '2026-12-07');
  const old = process.env.TZ;
  for (const tz of ['America/Los_Angeles', 'Pacific/Auckland', 'UTC']) { process.env.TZ = tz; assert.equal(C.istToday(T), '2026-12-07', tz); }
  process.env.TZ = old;
});

/* Sponsored slots. Nothing is shown unless an admin switched it on and today is inside its dates. */
const NOW = Date.parse('2026-12-07T12:00:00Z');   // 2026-12-07 in India
test('an ad shows only when it is switched on', () => {
  assert.equal(C.adRunning({ active: true }, NOW), true);
  assert.equal(C.adRunning({ active: false }, NOW), false);
  assert.equal(C.adRunning({}, NOW), false, 'missing means off');
  assert.equal(C.adRunning({ active: 'true' }, NOW), false, 'only a real true counts');
  assert.equal(C.adRunning(null, NOW), false);
});
test('an ad runs between its dates, inclusive at both ends', () => {
  assert.equal(C.adRunning({ active: true, startsOn: '2026-12-07' }, NOW), true, 'first day counts');
  assert.equal(C.adRunning({ active: true, endsOn: '2026-12-07' }, NOW), true, 'last day counts');
  assert.equal(C.adRunning({ active: true, startsOn: '2026-12-08' }, NOW), false, 'not started');
  assert.equal(C.adRunning({ active: true, endsOn: '2026-12-06' }, NOW), false, 'finished');
  assert.equal(C.adRunning({ active: true, startsOn: '2026-12-01', endsOn: '2026-12-31' }, NOW), true);
});
test('an ad with a date that is not a date does not show', () => {
  for (const bad of ['soon', '07-12-2026', '2026-12', '2026/12/07'])
    assert.equal(C.adRunning({ active: true, startsOn: bad }, NOW), false, bad);
});
test('ad dates follow India, so a slot does not end a day early for a reader abroad', () => {
  const lateIndia = Date.parse('2026-12-07T19:00:00Z');   // already the 8th in India
  assert.equal(C.adRunning({ active: true, endsOn: '2026-12-07' }, lateIndia), false);
  assert.equal(C.adRunning({ active: true, endsOn: '2026-12-07' }, Date.parse('2026-12-07T18:00:00Z')), true);
});

/* Listing plans. Half-built entries are dropped rather than shown to a vendor. */
test('a plan needs a name and a real price', () => {
  const out = C.cleanPlans({ plans: [
    { name: 'Basic', price: 0 },
    { name: 'x', price: 10 },
    { name: 'No price' },
    { name: 'Text price', price: '1200' },
    { price: 500 },
    { name: 'Negative', price: -5 }
  ] });
  assert.deepEqual(out.map((p) => p.name), ['Basic']);
});
test('a free plan is kept, not dropped as falsy', () => {
  assert.equal(C.cleanPlans({ plans: [{ name: 'Free listing', price: 0 }] })[0].price, 0);
});
test('plan periods fall back to a year, and features are tidied', () => {
  const p = C.cleanPlans({ plans: [{ name: 'Shop', price: 1200, period: 'fortnight', features: ['  A page  ', '', 7, 'Offers'] }] })[0];
  assert.equal(p.period, 'year');
  assert.deepEqual(p.features, ['A page', 'Offers']);
});
test('at most six plans and eight features are shown, and prices keep two decimals', () => {
  const many = Array.from({ length: 10 }, (_, i) => ({ name: 'Plan ' + i, price: 1, features: Array(12).fill('f') }));
  const out = C.cleanPlans({ plans: many });
  assert.equal(out.length, 6);
  assert.equal(out[0].features.length, 8);
  assert.equal(C.cleanPlans({ plans: [{ name: 'Odd', price: 99.999 }] })[0].price, 100);
});
test('no plans at all is an empty list, never an error', () => {
  for (const raw of [null, undefined, {}, { plans: null }, { plans: 'none' }]) assert.deepEqual(C.cleanPlans(raw), []);
});

/* Uploading dargah pages: a page is matched by an id made from its name and city, so a different spelling would add a
   second page rather than correct the first. The upload preview warns about that before anything is saved. */
const ex = [
  { id: 'imp-dargah-aghapura-hyderabad', name: 'Dargah Aghapura', city: 'Hyderabad' },
  { id: 'imp-dargah-haji-ali-mumbai', name: 'Dargah Haji Ali', city: 'Mumbai' }
];
const row = (id, name, city) => ({ id, data: { name, city } });
test('a row whose id is already listed is an update, with no warning', () => {
  const r = C.findLookalikes([row('imp-dargah-aghapura-hyderabad', 'Dargah Aghapura', 'Hyderabad')], ex)[0];
  assert.ok(r.updates); assert.deepEqual(r.lookalikes, []);
});
test('a differently spelled name for a page already listed is flagged', () => {
  for (const name of ['Hazrat Dargah Aghapura', 'dargah  aghapura', 'Dargah Aghapura (R.A.)', 'Mazar Aghapura']) {
    const r = C.findLookalikes([row('imp-x-' + name.length, name, 'Hyderabad')], ex)[0];
    assert.equal(r.lookalikes.length, 1, name + ' should have been flagged');
    assert.equal(r.lookalikes[0].name, 'Dargah Aghapura');
  }
});
test('a genuinely different dargah is not flagged', () => {
  for (const name of ['Dargah Bandar Nawaz', 'Dargah Aghapura East', 'Dargah Yousufain']) {
    assert.deepEqual(C.findLookalikes([row('imp-new', name, 'Hyderabad')], ex)[0].lookalikes, [], name);
  }
});
test('the name is read from where the import puts it, not guessed', () => {
  /* buildDargahPack returns { id, data: { name, ... } }; reading row.name instead gives undefined. */
  assert.equal(C.findLookalikes([row('imp-a', 'Dargah Example', 'Pune')], [])[0].name, 'Dargah Example');
  assert.equal(C.findLookalikes([{ id: 'imp-b', name: 'Flat Shape', city: 'Pune' }], [])[0].name, 'Flat Shape');
});
test('the common words in a dargah name are ignored when comparing, but something must be left', () => {
  assert.equal(C.normName('Dargah Hazrat Syed Shah Baba R.A.'), '');
  assert.equal(C.normName('Dargah Aghapura'), 'aghapura');
  assert.deepEqual(C.findLookalikes([row('imp-c', 'Dargah Hazrat Baba', 'X')], ex)[0].lookalikes, [], 'an all-common name must not match everything');
});
test('no pages listed yet, or no rows, is handled without error', () => {
  assert.deepEqual(C.findLookalikes([], ex), []);
  assert.deepEqual(C.findLookalikes(null, null), []);
  assert.equal(C.findLookalikes([row('imp-a', 'Dargah One', 'X')], [])[0].lookalikes.length, 0);
});

/* Moon sighting. The committee in Hyderabad may announce a different day from the built-in calendar, so an admin
   enters the day the month began and the app works out the whole-day shift from that. */
const noon = (ymd) => { const p = ymd.split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2], 6, 30); };
test('the built-in calendar is read correctly', () => {
  /* Umm al-Qura puts Rajab 1448 at 10 December 2026. */
  assert.deepEqual(C.hijriUnderShift(noon('2026-12-10'), 0), { d: 1, m: 7, y: 1448 });
  assert.deepEqual(C.hijriUnderShift(noon('2026-12-09'), 0), { d: 29, m: 6, y: 1448 });
});
test('a month that begins exactly where the calendar says needs no shift', () => {
  assert.equal(C.shiftForMonthStart(noon('2026-12-10')), 0);
});
test('a month announced a day late shifts back, a day early shifts forward', () => {
  assert.equal(C.shiftForMonthStart(noon('2026-12-11')), -1);
  assert.equal(C.shiftForMonthStart(noon('2026-12-09')), 1);
});
test('the shift found always makes that day read as the 1st', () => {
  for (const day of ['2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12']) {
    const sh = C.shiftForMonthStart(noon(day));
    assert.notEqual(sh, null, day);
    assert.equal(C.hijriUnderShift(noon(day), sh).d, 1, day + ' should read as the 1st under shift ' + sh);
  }
});
test('a day too far from any month start is refused rather than silently clamped', () => {
  assert.equal(C.shiftForMonthStart(noon('2026-12-15')), null);
  assert.equal(C.shiftForMonthStart(noon('2026-12-20')), null);
});
test('the smallest shift is preferred when more than one would work', () => {
  const sh = C.shiftForMonthStart(noon('2026-12-10'));
  assert.equal(sh, 0, 'must not pick a larger shift than needed');
});
test('the shift never exceeds what the stored setting allows', () => {
  for (let i = 0; i < 60; i++) {
    const ms = noon('2026-11-01') + i * 86400000;
    const sh = C.shiftForMonthStart(ms);
    if (sh !== null) assert.ok(sh >= -2 && sh <= 2, 'shift ' + sh + ' is outside what firestore.rules accepts');
  }
});
test('it works for a later month too, and respects a 30-day month', () => {
  /* Rajab 1448 runs 30 days, so Shaban begins 9 January 2027, not the 8th. */
  assert.deepEqual(C.hijriUnderShift(noon('2027-01-08'), 0), { d: 30, m: 7, y: 1448 });
  assert.deepEqual(C.hijriUnderShift(noon('2027-01-09'), 0), { d: 1, m: 8, y: 1448 });
  assert.equal(C.shiftForMonthStart(noon('2027-01-09')), 0);
  assert.equal(C.shiftForMonthStart(noon('2027-01-10')), -1);
});
test('a shift moves the whole calendar, so other dates move with the month start', () => {
  const sh = C.shiftForMonthStart(noon('2026-12-11'));
  assert.deepEqual(C.hijriUnderShift(noon('2026-12-12'), sh), { d: 2, m: 7, y: 1448 });
  assert.deepEqual(C.hijriUnderShift(noon('2026-12-17'), sh), { d: 7, m: 7, y: 1448 });
});

test('the Hijri date is the India date, so a reader abroad sees the same Urs date', () => {
  /* 2026-12-08 05:00 UTC is already the 8th in India but still the 7th in Los Angeles. */
  const inst = Date.parse('2026-12-08T05:00:00Z');
  const old = process.env.TZ;
  const seen = [];
  for (const tz of ['America/Los_Angeles', 'Asia/Kolkata', 'Pacific/Auckland', 'UTC']) {
    process.env.TZ = tz;
    seen.push(JSON.stringify(C.hijriUnderShift(inst, 0)));
  }
  process.env.TZ = old;
  assert.equal(new Set(seen).size, 1, 'the Hijri date must not change with the reader: ' + seen.join(' | '));
});
test('a fixed shift still lands on the India date, not the reader\'s', () => {
  const inst = Date.parse('2026-12-10T05:00:00Z');          // 10 December in India
  assert.deepEqual(C.hijriUnderShift(inst, 0), { d: 1, m: 7, y: 1448 });
  /* Jumada al-Akhirah 1448 runs 29 days, so a day earlier is the 29th, not the 30th. */
  assert.deepEqual(C.hijriUnderShift(inst, -1), { d: 29, m: 6, y: 1448 });
  assert.deepEqual(C.hijriUnderShift(inst, 1), { d: 2, m: 7, y: 1448 });
});
