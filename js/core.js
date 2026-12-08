/* Noor core logic — pure functions, no DOM, no network. Tested in node (see noor-dev/tests). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NoorCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var KAABA = { lat: 21.422487, lon: 39.826206 };
  var EARTH_KM = 6371.0088;
  var DAY = 86400000;

  function rad(d) { return d * Math.PI / 180; }
  function deg(r) { return r * 180 / Math.PI; }

  /* ---------- Qibla ---------- */

  // Initial great-circle bearing from (lat, lon) to the Kaaba, degrees clockwise from true north.
  function qiblaBearing(lat, lon) {
    var p1 = rad(lat), p2 = rad(KAABA.lat), dl = rad(KAABA.lon - lon);
    var y = Math.sin(dl) * Math.cos(p2);
    var x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
    return (deg(Math.atan2(y, x)) + 360) % 360;
  }

  function distanceKm(lat, lon) {
    var p1 = rad(lat), p2 = rad(KAABA.lat), dp = p2 - p1, dl = rad(KAABA.lon - lon);
    var a = Math.sin(dp / 2) * Math.sin(dp / 2) +
            Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
    return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(a)));
  }

  var POINTS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  function compassPoint(d) { return POINTS[Math.round((((d % 360) + 360) % 360) / 22.5) % 16]; }

  // Signed shortest rotation from a to b, in (-180, 180].
  function angleDiff(a, b) {
    var d = ((b - a) % 360 + 540) % 360 - 180;
    return d === -180 ? 180 : d;
  }

  // Device heading (degrees clockwise from north) from a deviceorientation event-like object.
  // iOS exposes webkitCompassHeading directly; Android's absolute alpha is counter-clockwise.
  function headingFromEvent(e) {
    if (typeof e.webkitCompassHeading === 'number' && !isNaN(e.webkitCompassHeading)) return e.webkitCompassHeading;
    if (e.absolute === true && typeof e.alpha === 'number') return (360 - e.alpha) % 360;
    return null; // relative alpha is not a compass heading — do not guess
  }

  /* ---------- Halqa schedule (fixed wall-clock time in one timezone) ---------- */

  var HALQA = { weekday: 6, hour: 20, minute: 30, durationMin: 60, offsetMin: 330, earlyMin: 15 };

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function istDateString(ms, offsetMin) { return new Date(ms + offsetMin * 60000).toISOString().slice(0, 10); }

  // nowMs: epoch ms. Returns the current-or-next occurrence and what state it is in.
  function nextHalqa(nowMs, cfg) {
    var o = Object.assign({}, HALQA, cfg || {});
    var wall = new Date(nowMs + o.offsetMin * 60000);       // UTC fields hold the local wall clock
    var ahead = (o.weekday - wall.getUTCDay() + 7) % 7;
    var start = Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth(), wall.getUTCDate() + ahead, o.hour, o.minute) - o.offsetMin * 60000;
    var end = start + o.durationMin * 60000;
    if (nowMs >= end) { start += 7 * DAY; end += 7 * DAY; }
    var state = 'upcoming';
    if (nowMs >= start && nowMs < end) state = 'live';
    else if (nowMs >= start - o.earlyMin * 60000 && nowMs < start) state = 'opening';
    return { start: start, end: end, state: state, msUntilStart: start - nowMs, weekKey: istDateString(start, o.offsetMin) };
  }

  function formatCountdown(ms) {
    if (ms <= 0) return 'now';
    var m = Math.floor(ms / 60000), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60);
    m = m % 60;
    if (d > 0) return d + 'd ' + h + 'h';
    if (h > 0) return h + 'h ' + m + 'm';
    return Math.max(1, m) + 'm';
  }

  /* ---------- Calendar file (.ics) with a weekly repeat and an alarm ---------- */

  function icsEscape(s) {
    return String(s).replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
  }

  // RFC 5545: lines max 75 octets, continuation lines start with one space.
  function icsFold(line) {
    var out = [], bytes = 0, cur = '';
    for (var ch of line) {
      var n = unescape(encodeURIComponent(ch)).length;
      if (bytes + n > (out.length === 0 ? 75 : 74)) { out.push(cur); cur = ''; bytes = 0; }
      cur += ch; bytes += n;
    }
    out.push(cur);
    return out.map(function (l, i) { return i === 0 ? l : ' ' + l; }).join('\r\n');
  }

  function icsLocal(ms, offsetMin) {
    var d = new Date(ms + offsetMin * 60000);
    return d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + 'T' + pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + '00';
  }
  function icsUtc(ms) {
    var d = new Date(ms);
    return d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + 'T' + pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + pad(d.getUTCSeconds()) + 'Z';
  }

  function buildHalqaICS(nowMs, opts) {
    var o = Object.assign({
      title: 'Halqa-e-Zikr', description: '', location: '', url: '',
      alarmMin: 30, uid: 'halqa-weekly@noor-app'
    }, opts || {});
    var h = nextHalqa(nowMs, o.schedule);
    var cfg = Object.assign({}, HALQA, o.schedule || {});
    var lines = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Noor//Halqa//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      'BEGIN:VTIMEZONE', 'TZID:Asia/Kolkata',
      'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'TZOFFSETFROM:+0530', 'TZOFFSETTO:+0530', 'TZNAME:IST', 'END:STANDARD',
      'END:VTIMEZONE',
      'BEGIN:VEVENT',
      'UID:' + o.uid,
      'DTSTAMP:' + icsUtc(nowMs),
      'DTSTART;TZID=Asia/Kolkata:' + icsLocal(h.start, cfg.offsetMin),
      'DTEND;TZID=Asia/Kolkata:' + icsLocal(h.end, cfg.offsetMin),
      'RRULE:FREQ=WEEKLY;BYDAY=SA',
      'SUMMARY:' + icsEscape(o.title)
    ];
    if (o.description) lines.push('DESCRIPTION:' + icsEscape(o.description));
    if (o.location) lines.push('LOCATION:' + icsEscape(o.location));
    if (o.url) lines.push('URL:' + o.url);
    lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEscape(o.title + ' starts soon'),
               'TRIGGER:-PT' + o.alarmMin + 'M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR');
    return lines.map(icsFold).join('\r\n') + '\r\n';
  }

  /* ---------- Classifying YouTube uploads ---------- */

  var SERIES = {
    madrasa: { name: '5 Minutes Madrasa', cadence: 'Daily' },
    imaniyat: { name: 'Dars-e-Imaniyat wa Aqaayid', cadence: 'Course' },
    islaah: { name: "Weekly Islaahe Aqaayed-o-A'maal", cadence: 'Weekly' },
    sunnat: { name: 'Sunnat-wo-Masayil', cadence: 'Lecture series' },
    mahfil: { name: "32nd Year's — 7 Days Mahafile Zikre Aal-o-Ashaabe Rasul ﷺ", cadence: 'Special series' },
    other: { name: 'More classes', cadence: 'Lecture' }
  };

  var SPEAKER_PATTERNS = [
    ['shahbaz', /Shahbaz\s+Anwari/i], ['khaleel', /Khaleelullah/i], ['muzaffer', /Muzaffer\s+Ali/i],
    ['shakir', /Shakir\s+Siddiqui/i], ['irfan', /Irfan\s+Khan/i], ['mujahid', /Mujahid/i]
  ];

  function classifyUpload(title, description) {
    var text = (title || '') + '\n' + (description || '');
    var key = 'other', ep = '', m;
    if (/5\s*Minutes\s*(ka\s*)?Madrasa/i.test(text)) { key = 'madrasa'; m = /Day\s*#?\s*(\d+)/i.exec(text); if (m) ep = 'Day ' + m[1]; }
    else if (/Mahaf\w*\s+Zikr|7\s*Days\s+Mahaf/i.test(text)) { key = 'mahfil'; m = /Day[_\s:#]*(\d+)/i.exec(text); if (m) ep = 'Day ' + m[1]; }
    else if (/Islaah\w*\s+Aq\w+/i.test(text)) { key = 'islaah'; m = /Lecture\s*#?\s*(\d+)/i.exec(text); if (m) ep = 'Lecture ' + m[1]; }
    else if (/Sunnat[\s-]*wo[\s-]*Masayil/i.test(text)) key = 'sunnat';
    else if (/Dars-e-Imaniyat|^\s*D#\d+/i.test(text)) { key = 'imaniyat'; m = /Dars\s*#?\s*(\d+)|D#\s*(\d+)/i.exec(text); if (m) ep = 'Dars ' + (m[1] || m[2]); }
    var spk = null;
    for (var i = 0; i < SPEAKER_PATTERNS.length; i++) if (SPEAKER_PATTERNS[i][1].test(text)) { spk = SPEAKER_PATTERNS[i][0]; break; }
    return { series: SERIES[key].name, cadence: SERIES[key].cadence, ep: ep, spk: spk };
  }

  // Combine hand-curated entries (richer, trusted) with the live feed (newer, automatic).
  function mergeFeed(curated, feed) {
    var byId = {};
    curated.forEach(function (c) { byId[c.yt] = c; });
    var seen = {}, out = [];
    (feed || []).forEach(function (f) {
      if (seen[f.id]) return;
      seen[f.id] = true;
      var base = byId[f.id];
      if (base) out.push(Object.assign({}, base, { publishedAt: f.publishedAt, live: true }));
      else {
        var k = classifyUpload(f.title, f.description);
        out.push({ series: k.series, cadence: k.cadence, ep: k.ep, title: f.title, spk: k.spk, ch: 'darulilm', yt: f.id, publishedAt: f.publishedAt, live: true });
      }
    });
    curated.forEach(function (c) { if (!seen[c.yt]) out.push(Object.assign({}, c)); });
    return out.sort(function (a, b) { return (Date.parse(b.publishedAt || 0) || 0) - (Date.parse(a.publishedAt || 0) || 0); });
  }

  // Channel id -> its "uploads" playlist id (YouTube's documented UC -> UU convention).
  function uploadsPlaylistId(channelId) { return /^UC/.test(channelId) ? 'UU' + channelId.slice(2) : null; }

  /* ---------- Prayer times (calculated on the device, works offline) ----------
   * Sun position from the NOAA / Meeus low-precision formulas. Cross-checked against the open-source
   * "adhan" library in noor-dev/tests/prayer.test.js. Times are exact moments (ms), shown in the place's own time zone. */

  var METHODS = {
    karachi: { name: 'Karachi (Univ. of Islamic Sciences)', fajr: 18, isha: 18 },
    mwl:     { name: 'Muslim World League', fajr: 18, isha: 17 },
    isna:    { name: 'North America (ISNA)', fajr: 15, isha: 15 },
    egypt:   { name: 'Egyptian General Authority', fajr: 19.5, isha: 17.5 },
    makkah:  { name: 'Umm al-Qura (Makkah)', fajr: 18.5, ishaInterval: 90, noDhuhrPad: true }
  };
  var PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

  function julianDay0(y, m, d) {           // Julian day at 00:00 UT of the calendar date
    if (m <= 2) { y -= 1; m += 12; }
    var A = Math.floor(y / 100), B = 2 - A + Math.floor(A / 4);
    return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
  }
  function sunPos(jd) {                    // declination (deg) and equation of time (minutes)
    var T = (jd - 2451545) / 36525;
    var L0 = (280.46646 + T * (36000.76983 + 0.0003032 * T)) % 360;
    var M = 357.52911 + T * (35999.05029 - 0.0001537 * T), Mr = rad(M);
    var e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
    var Cc = Math.sin(Mr) * (1.914602 - T * (0.004817 + 0.000014 * T)) + Math.sin(2 * Mr) * (0.019993 - 0.000101 * T) + Math.sin(3 * Mr) * 0.000289;
    var omega = 125.04 - 1934.136 * T;
    var lambda = L0 + Cc - 0.00569 - 0.00478 * Math.sin(rad(omega));
    var eps = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60 + 0.00256 * Math.cos(rad(omega));
    var decl = deg(Math.asin(Math.sin(rad(eps)) * Math.sin(rad(lambda))));
    var yy = Math.pow(Math.tan(rad(eps / 2)), 2), L0r = rad(L0);
    var eot = 4 * deg(yy * Math.sin(2 * L0r) - 2 * e * Math.sin(Mr) + 4 * e * yy * Math.sin(Mr) * Math.cos(2 * L0r) -
                      0.5 * yy * yy * Math.sin(4 * L0r) - 1.25 * e * e * Math.sin(2 * Mr));
    return { decl: decl, eot: eot };
  }
  function hourAngleHours(lat, decl, alt) {
    var c = (Math.sin(rad(alt)) - Math.sin(rad(lat)) * Math.sin(rad(decl))) / (Math.cos(rad(lat)) * Math.cos(rad(decl)));
    return (c < -1 || c > 1) ? NaN : deg(Math.acos(c)) / 15;
  }

  // Raw moments (ms) for one calendar date at a place; NaN where the sun never reaches that angle.
  function rawTimes(y, m, d, lat, lon, method, asrFactor) {
    var jd0 = julianDay0(y, m, d), base = Date.UTC(y, m - 1, d);
    function at(t) { return sunPos(jd0 + t / 24); }
    var transit = 12 - lon / 15;
    for (var i = 0; i < 3; i++) transit = 12 - lon / 15 - at(transit).eot / 60;
    function ev(alt, sign) {
      var t = transit;
      for (var k = 0; k < 4; k++) { var h = hourAngleHours(lat, at(t).decl, alt); if (isNaN(h)) return NaN; t = transit + sign * h; }
      return t;
    }
    var decl = at(transit).decl;
    var asrAlt = deg(Math.atan(1 / (asrFactor + Math.tan(rad(Math.abs(lat - decl))))));
    function ms(h) { return isNaN(h) ? NaN : base + h * 3600000; }
    var sunset = ev(-0.8333, 1);
    return {
      fajr: ms(ev(-method.fajr, -1)), sunrise: ms(ev(-0.8333, -1)),
      dhuhr: ms(transit + (method.noDhuhrPad ? 0 : 1 / 60)), asr: ms(ev(asrAlt, 1)), maghrib: ms(sunset),
      isha: method.ishaInterval ? ms(sunset + method.ishaInterval / 60) : ms(ev(-method.isha, 1))
    };
  }

  function nextDate(y, m, d, n) { var t = new Date(Date.UTC(y, m - 1, d + n)); return [t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()]; }
  var minute = 60000;
  function roundMin(v) { return isNaN(v) ? v : Math.round(v / minute) * minute; }

  // opts: {method:'karachi'|..., asr:'standard'|'hanafi'}. Returns {fajr,sunrise,dhuhr,asr,maghrib,isha} (ms) or null when the sun does not rise/set.
  function prayerTimes(y, m, d, lat, lon, opts) {
    opts = opts || {};
    var method = METHODS[opts.method] || METHODS.karachi, factor = opts.asr === 'hanafi' ? 2 : 1;
    var t = rawTimes(y, m, d, lat, lon, method, factor);
    if (isNaN(t.sunrise) || isNaN(t.maghrib)) return null;
    if (Math.abs(lat) > 48 || isNaN(t.fajr) || isNaN(t.isha)) {
      // Far from the equator the twilight angle may not be reached, or the nights are very short:
      // limit Fajr and Isha to one seventh of the night (a common, accepted rule).
      var n = nextDate(y, m, d, 1), tn = rawTimes(n[0], n[1], n[2], lat, lon, method, factor);
      if (isNaN(tn.sunrise)) return null;
      var portion = (tn.sunrise - t.maghrib) / 7;
      var fajrLimit = t.sunrise - portion, ishaLimit = t.maghrib + portion;
      t.fajr = isNaN(t.fajr) ? fajrLimit : Math.max(t.fajr, fajrLimit);
      if (!method.ishaInterval) t.isha = isNaN(t.isha) ? ishaLimit : Math.min(t.isha, ishaLimit);
    }
    var out = {}; Object.keys(t).forEach(function (k) { out[k] = roundMin(t[k]); });
    return out;
  }

  function civilDate(ms, tz) {              // "YYYY-MM-DD" as seen in the time zone
    var s = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
    return s.split('-').map(Number);
  }

  // What is the next prayer, and when? Rolls over to tomorrow's Fajr after Isha.
  function nextPrayer(nowMs, lat, lon, tz, opts) {
    var ymd = civilDate(nowMs, tz), today = prayerTimes(ymd[0], ymd[1], ymd[2], lat, lon, opts);
    if (!today) return null;
    for (var i = 0; i < PRAYERS.length; i++) {
      if (today[PRAYERS[i]] > nowMs) return { name: PRAYERS[i], at: today[PRAYERS[i]], times: today, msUntil: today[PRAYERS[i]] - nowMs };
    }
    var n = nextDate(ymd[0], ymd[1], ymd[2], 1), tom = prayerTimes(n[0], n[1], n[2], lat, lon, opts);
    if (!tom) return null;
    return { name: 'fajr', at: tom.fajr, times: today, tomorrow: tom, msUntil: tom.fajr - nowMs };
  }

  function formatClock(ms, tz) {
    try { return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', timeZone: tz }); }
    catch (e) { return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }
  }

  /* ---------- weekly offers: one business time zone ----------
     A week runs from Thursday 00:00 to the next Thursday 00:00 India time (Asia/Kolkata, UTC+5:30, no daylight saving),
     whatever time zone the phone is in. A saved deal lasts until that end, which is the end of Wednesday. A week is named
     by its Thursday ("YYYY-MM-DD"). */
  var IST_MIN = 330;
  function istParts(ms) { var d = new Date(ms + IST_MIN * 60000); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), dow: d.getUTCDay() }; }
  function offerWeekKey(ms, weeksAhead) {
    var p = istParts(ms), back = (p.dow + 3) % 7;
    return new Date(Date.UTC(p.y, p.m - 1, p.d - back + 7 * (weeksAhead || 0))).toISOString().slice(0, 10);
  }
  function offerWeekStartMs(key) { var q = String(key).split('-'); return Date.UTC(+q[0], +q[1] - 1, +q[2]) - IST_MIN * 60000; }
  function offerWeekEndMs(key) { return offerWeekStartMs(key) + 7 * DAY; }
  function isOfferWeekCurrent(key, ms) { return ms >= offerWeekStartMs(key) && ms < offerWeekEndMs(key); }
  function isThursdayKey(key) { var q = String(key).split('-'); return /^\d{4}-\d{2}-\d{2}$/.test(key) && new Date(Date.UTC(+q[0], +q[1] - 1, +q[2])).getUTCDay() === 4; }

  /* ---------- order integrity ----------
     Dargah Hub never takes payment: the vendor confirms the order and collects from the buyer. So an order's lines are
     checked when the vendor reads them, rather than trusted. Compares each line with the vendor's current price list and
     with the order's own stated total, and reports what does not add up. Pure: no DOM, no network.
     items:    [{ pid, name, price, qty }] as stored on the order
     total:    the order's stated total
     products: the vendor's current items, [{ id, raw, price }]
     Money is compared in whole paise to keep floating point out of it. */
  function checkOrderLines(items, total, products) {
    var list = Array.isArray(items) ? items : [], now = Array.isArray(products) ? products : [];
    var cents = function (n) { return Math.round((typeof n === 'number' && isFinite(n) ? n : 0) * 100); };
    var find = function (pid) {
      for (var i = 0; i < now.length; i++) { var p = now[i]; if (String(p.raw != null ? p.raw : p.id) === String(pid) || String(p.id) === String(pid)) return p; }
      return null;
    };
    var lineTotal = 0, priceChanged = [], unknown = [], bad = [];
    list.forEach(function (it) {
      var qty = typeof it.qty === 'number' && it.qty > 0 ? it.qty : 0, price = cents(it.price);
      if (!qty || price < 0 || !(typeof it.price === 'number' && isFinite(it.price))) bad.push(String(it.name || it.pid || ''));
      lineTotal += price * qty;
      var p = find(it.pid);
      if (!p) { unknown.push(String(it.name || it.pid || '')); return; }
      if (cents(p.price) !== price) priceChanged.push({ name: String(it.name || p.name || ''), was: it.price, now: p.price });
    });
    var stated = cents(total);
    return {
      statedTotal: stated / 100, lineTotal: lineTotal / 100,
      totalMismatch: stated !== lineTotal,
      priceChanged: priceChanged, unknownItems: unknown, badLines: bad,
      ok: stated === lineTotal && !priceChanged.length && !unknown.length && !bad.length
    };
  }

  /* ---------- directory verification ----------
     A dargah page listed from public sources should be re-checked from time to time, and a page the keeper confirmed
     carries the date they confirmed it. Given the stored "YYYY-MM-DD" (India dates), says where it stands.
     Returns { state: 'never' | 'current' | 'due', ageDays }. staleDays defaults to 365. */
  function verificationState(lastVerified, nowMs, staleDays) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(lastVerified || ''));
    if (!m) return { state: 'never', ageDays: null };
    var then = Date.UTC(+m[1], +m[2] - 1, +m[3]);
    /* Date.UTC rolls impossible dates over (month 13, day 45), so check it round-trips to what was written. */
    if (!isFinite(then) || new Date(then).toISOString().slice(0, 10) !== m[0]) return { state: 'never', ageDays: null };
    var today = Date.UTC(istParts(nowMs).y, istParts(nowMs).m - 1, istParts(nowMs).d);
    var age = Math.round((today - then) / DAY);
    if (age < 0) return { state: 'current', ageDays: age };
    return { state: age >= (staleDays || 365) ? 'due' : 'current', ageDays: age };
  }
  /* Today in India as "YYYY-MM-DD": the date to stamp on a check recorded now. */
  function istToday(nowMs) { var p = istParts(nowMs); return p.y + '-' + pad(p.m) + '-' + pad(p.d); }

  /* ---------- sponsored slots ----------
     An ad shows only while it is switched on and inside its own dates. Dates are India dates ("YYYY-MM-DD"), inclusive
     at both ends, and either may be left out for "from now" or "until further notice". Ads are never invented by the
     app: an admin enters each one, and nothing is shown unless it passes here. */
  function adRunning(ad, nowMs) {
    if (!ad || ad.active !== true) return false;
    var today = istToday(nowMs);
    var from = String(ad.startsOn || ''), to = String(ad.endsOn || '');
    var dateOk = function (v) { return /^\d{4}-\d{2}-\d{2}$/.test(v); };
    if (from && !dateOk(from)) return false;
    if (to && !dateOk(to)) return false;
    if (from && today < from) return false;
    if (to && today > to) return false;
    return true;
  }
  /* The plans an admin has set, cleaned up for display. Anything malformed is dropped rather than shown half-built. */
  function cleanPlans(raw) {
    var list = raw && Array.isArray(raw.plans) ? raw.plans : [];
    return list.filter(function (p) {
      return p && typeof p.name === 'string' && p.name.trim().length > 1 && typeof p.price === 'number' && isFinite(p.price) && p.price >= 0;
    }).map(function (p) {
      return {
        id: String(p.id || p.name).slice(0, 40), name: p.name.trim().slice(0, 60), price: Math.round(p.price * 100) / 100,
        period: ['year', 'month', 'once'].indexOf(p.period) >= 0 ? p.period : 'year',
        features: (Array.isArray(p.features) ? p.features : []).filter(function (f) { return typeof f === 'string' && f.trim(); }).map(function (f) { return f.trim().slice(0, 120); }).slice(0, 8),
        note: typeof p.note === 'string' ? p.note.slice(0, 200) : ''
      };
    }).slice(0, 6);
  }

  /* ---------- uploading dargah pages ----------
     A page's id is made from its name and city, so a different spelling makes a different id and would add a second
     page instead of correcting the first. Given the rows about to be uploaded and the pages already listed, says which
     rows look like a page that is already there under another id, so the person uploading can check before saving.
     Matching ignores case, punctuation, and the words that nearly every name starts with. */
  function normName(s) {
    return String(s || '').toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .replace(/\b(dargah|darbar|mazar|mazaar|astana|khanqah|hazrat|hz|syed|sayyed|shah|baba|sarkar|r a|ra|rh|rahmatullah|alaih|alaihi|sahib|saheb|the|of|at|in)\b/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }
  function findLookalikes(rows, existing) {
    var byId = {}, byName = {};
    (existing || []).forEach(function (e) {
      byId[e.id] = e;
      var k = normName(e.name);
      if (k) { byName[k] = byName[k] || []; byName[k].push(e); }
    });
    return (rows || []).map(function (row) {
      var name = (row.data && row.data.name) || row.name || '';
      var known = byId[row.id] || null;
      var same = known ? [] : (byName[normName(name)] || []);
      return { id: row.id, name: name, city: (row.data && row.data.city) || row.city || '', updates: known, lookalikes: same };
    });
  }

  /* ---------- moon sighting ----------
     Hijri dates come from the built-in Umm al-Qura calendar, which can run a day or two away from what the moon
     committee announces locally. The app corrects that with a whole-day shift of the civil date before reading the
     calendar (see HubMoon.shift). These two work out that shift from the thing an admin actually knows: the day the
     new month was announced. Pure, so it can be tested. */
  var UQ = null;
  /* The Hijri date is one shared date, announced in Hyderabad, so it is read from the India civil date of the instant
     and never from the reader's own calendar day. Someone in New York sees the same Urs date as someone in Hyderabad. */
  function hijriUnderShift(dateMs, shiftDays) {
    try {
      UQ = UQ || new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC' });
      var p = istParts(dateMs), noonUtc = Date.UTC(p.y, p.m - 1, p.d, 12);
      var o = {};
      UQ.formatToParts(new Date(noonUtc + (shiftDays || 0) * DAY)).forEach(function (x) { if (x.type !== 'literal') o[x.type] = parseInt(x.value, 10); });
      return (o.day && o.month && o.year) ? { d: o.day, m: o.month, y: o.year } : null;
    } catch (e) { return null; }
  }
  /* The shift that makes the given civil day read as the 1st of a Hijri month. Smallest shift wins; null if the day is
     further than maxShift (2 days by default) from where the calendar puts the month start, which usually means the
     date was entered wrongly. */
  function shiftForMonthStart(dateMs, maxShift) {
    var max = maxShift == null ? 2 : maxShift, order = [0], k;
    for (k = 1; k <= max; k++) { order.push(-k); order.push(k); }
    for (k = 0; k < order.length; k++) {
      var h = hijriUnderShift(dateMs, order[k]);
      if (h && h.d === 1) return order[k];
    }
    return null;
  }

  return {
    KAABA: KAABA, HALQA: HALQA, SERIES: SERIES,
    qiblaBearing: qiblaBearing, distanceKm: distanceKm, compassPoint: compassPoint,
    angleDiff: angleDiff, headingFromEvent: headingFromEvent,
    nextHalqa: nextHalqa, formatCountdown: formatCountdown, buildHalqaICS: buildHalqaICS,
    classifyUpload: classifyUpload, mergeFeed: mergeFeed, uploadsPlaylistId: uploadsPlaylistId,
    METHODS: METHODS, PRAYERS: PRAYERS, prayerTimes: prayerTimes, nextPrayer: nextPrayer, civilDate: civilDate, formatClock: formatClock,
    checkOrderLines: checkOrderLines, verificationState: verificationState, istToday: istToday, adRunning: adRunning, cleanPlans: cleanPlans, normName: normName, findLookalikes: findLookalikes, hijriUnderShift: hijriUnderShift, shiftForMonthStart: shiftForMonthStart,
    offerWeekKey: offerWeekKey, offerWeekStartMs: offerWeekStartMs, offerWeekEndMs: offerWeekEndMs, isOfferWeekCurrent: isOfferWeekCurrent, isThursdayKey: isThursdayKey
  };
});
