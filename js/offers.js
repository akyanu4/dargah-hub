/* Dargah Hub weekly offers. Every Thursday a new week starts: vendors post offers that run from that Thursday to the next Thursday,
   the Hub team approves them, and people visit the shops. Also: the vendor screen (#/myoffers), the admin screen (#/adminoffers)
   and the optional "Get offer alerts" button (OneSignal web push). Payment is never taken here. */
(function (root) {
  'use strict';
  var S = root.HubScreens = root.HubScreens || {}, DB = root.HubDB;
  function H() { return root.HubApp; }
  function D() { return H().D(); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function digits(s) { return String(s || '').replace(/\D/g, ''); }
  function note(t, ok) { return '<div class="note ' + (ok ? 'ok' : 'err') + '" role="status">' + esc(t) + '</div>'; }
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  /* ---------- the Thursday to Thursday week ---------- */
  /* Weeks follow India time (Asia/Kolkata) for everyone, so a vendor in Hyderabad and a visitor abroad see the same week. See NoorCore.offerWeekKey. */
  var CORE = root.NoorCore;
  function fmt(d) { try { return d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }); } catch (e) { return d.toISOString().slice(0, 10); } }
  function weeks() { return [0, 1].map(function (o) { var a = CORE.offerWeekKey(Date.now(), o), b = CORE.offerWeekKey(Date.now(), o + 1); return { key: a, name: o ? 'Next week' : 'This week', range: fmt(new Date(CORE.offerWeekStartMs(a))) + ' to ' + fmt(new Date(CORE.offerWeekStartMs(b))) }; }); }
  function offersFor(wk) { return (D().offers || []).filter(function (o) { return o.week === wk; }); }
  function vendorOf(id) { return H().vendor(id); }

  /* ---------- offer codes ---------- */
  var ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  function newCode() { var a = new Uint8Array(8), out = ''; (root.crypto || root.msCrypto).getRandomValues(a); for (var i = 0; i < 8; i++) out += ALPHA.charAt(a[i] % ALPHA.length); return out; }
  function showCode(c) { return String(c).slice(0, 4) + '-' + String(c).slice(4); }
  function cleanCode(t) { return String(t || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  function weekEnd(wk) { return new Date(CORE.offerWeekEndMs(wk)); }
  function weekStart(wk) { return new Date(CORE.offerWeekStartMs(wk)); }
  function isCurrent(wk) { return CORE.isOfferWeekCurrent(wk, Date.now()); }
  function myCodes() { var a = lsGet('hub_codes', []); return Array.isArray(a) ? a : []; }
  function codeFor(offerId) { return myCodes().filter(function (c) { return c.offerId === offerId; })[0]; }
  function claimArea(o) {
    var c = codeFor(o.id);
    if (c) return '<div class="claim" data-for="' + esc(o.id) + '">' + codeBox(c) + '</div>';
    if (!isCurrent(o.week)) return '<div class="muted">Codes open on ' + esc(fmt(weekStart(o.week))) + '.</div>';
    return '<div class="claim" data-for="' + esc(o.id) + '"><button class="btn full" type="button" data-claim="' + esc(o.id) + '">Save this deal</button><div class="muted">Save it now and use it any day until Wednesday.</div></div>';
  }
  /* A saved deal lasts until the end of Wednesday, when the next Thursday week of offers begins. */
  function until(c) { return weekEnd(c.week).getTime(); }
  function lastDay(c) { return new Date(until(c) - 12 * 36e5); }
  function left(c) { var d = Math.ceil((until(c) - Date.now()) / 864e5); return d <= 0 ? 'expired' : d === 1 ? 'last day' : d + ' days left'; }
  function codeBox(c) {
    return '<div class="codebox"><div class="muted">Show this code at the shop</div><div class="code">' + esc(showCode(c.code)) + '</div><div class="muted">One use. Use it by ' + esc(fmt(lastDay(c))) + ' (' + esc(left(c)) + '). <a href="#/mycodes"><b>My saved deals</b></a></div>' + onlineNote(c) + '</div>';
  }
  document.addEventListener('click', function (e) {
    var u = e.target.closest && e.target.closest('[data-usecart]');
    if (u) { try { sessionStorage.setItem('hub_usecode', u.getAttribute('data-usecart')); } catch (x) {} location.hash = '#/cart'; return; }
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-claim]'); if (!b) return;
    var id = b.getAttribute('data-claim'), o = (D().offers || []).filter(function (x) { return x.id === id; })[0], area = b.parentNode;
    if (!o) return; b.disabled = true; b.textContent = 'Getting your code…';
    function attempt(n) {
      var code = newCode();
      return DB.claimOffer(o, code).then(function (res) { return res; }, function (er) { if (n < 4 && /code-taken|already exists|permission/i.test(er.message || '')) return attempt(n + 1); throw er; });
    }
    attempt(0).then(function (res) {
      var rec = { code: res.code, offerId: o.id, title: o.title, vendorId: o.vendorId, vname: (vendorOf(o.vendorId) || {}).name || '', week: o.week, at: Date.now() };
      var l = myCodes(); l.unshift(rec); lsSet('hub_codes', l.slice(0, 60)); area.innerHTML = codeBox(rec);
    }).catch(function () { b.disabled = false; b.textContent = 'Save this deal'; area.insertAdjacentHTML('beforeend', note('Could not get a code right now. Check your connection and try again.')); });
  });
  S.mycodes = function () {
    return { title: 'Saved deals', html: '<div id="mc"></div>', bind: function (view) {
      var box = view.querySelector('#mc'), l = myCodes();
      function st(r, c) { return r && r.status === 'redeemed' ? ['Used', ''] : r && r.status === 'attached' ? ['On an order', ''] : Date.now() >= until(c) ? ['Expired', ''] : ['Ready to use', ' v']; }
      box.innerHTML = '<h1>My saved deals</h1><p class="muted">Kept on this phone only. Each deal can be used once, any day until the Wednesday before the next Thursday offers. Show the code at the shop.</p>' + (l.length ? l.map(function (c) { return '<div class="box" data-c="' + esc(c.code) + '"><div class="otop"><b>' + esc(c.title) + '</b><span class="tag" data-s>…</span></div><div class="muted">' + esc(c.vname) + '</div><div class="code sm">' + esc(showCode(c.code)) + '</div><div class="muted">Use by ' + esc(fmt(lastDay(c))) + ' (' + esc(left(c)) + ')</div>' + onlineNote(c) + (c.vendorId ? '<a href="#/v/' + esc(c.vendorId) + '">Open the shop</a>' : '') + '</div>'; }).join('') : '<div class="box">No saved deals yet. Open <a href="#/offers"><b>this week\'s offers</b></a> and tap Save this deal.</div>');
      l.slice(0, 20).forEach(function (c) {
        var tag = box.querySelector('[data-c="' + c.code + '"] [data-s]');
        function paint(r) { var s = st(r, c); if (tag) { tag.textContent = s[0]; tag.className = 'tag' + s[1]; } }
        DB.getRedemption(c.code).then(paint).catch(function () { paint(null); });
      });
    } };
  };

  /* ---------- visiting a shop ---------- */
  function mapsUrl(v) {
    var m = H().safeUrl(v.map); if (m) return m;
    return v.address ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(v.address + (v.city ? ', ' + v.city : '')) : '';
  }
  function visitRow(v) {
    var wa = digits(v.whatsapp), ph = String(v.phone || '').replace(/[^\d+]/g, ''), mp = mapsUrl(v), out = '';
    if (mp) out += '<a class="btn sm" target="_blank" rel="noopener" href="' + esc(mp) + '">Directions</a>';
    if (wa) out += '<a class="btn ghost sm" target="_blank" rel="noopener" href="https://wa.me/' + esc(wa) + '?text=' + encodeURIComponent('Hi, I saw your offer on ' + D().platform.name + '.') + '">WhatsApp</a>';
    if (ph) out += '<a class="btn ghost sm" href="tel:' + esc(ph) + '">Call</a>';
    return out ? '<div class="mr">' + out + '</div>' : '';
  }
  function offerCard(o) {
    var v = vendorOf(o.vendorId) || {};
    return '<div class="box offer"><div class="otop"><b>' + esc(o.title) + '</b>' + (o.discount ? '<span class="tag v">' + esc(o.discount) + '</span>' : '') + '</div><div>' + chanTag(o) + '</div>' +
      (o.details ? '<div>' + esc(o.details) + '</div>' : '') +
      '<div class="muted">At <a href="#/v/' + esc(o.vendorId) + '"><b>' + esc(v.name || 'Shop') + '</b></a>' + (v.city ? ', ' + esc(v.city) : '') + '</div>' +
      (v.address ? '<div class="muted">Visit: ' + esc(v.address) + '</div>' : '<div class="muted">Online or by WhatsApp. No shop address listed.</div>') + visitRow(v) + claimArea(o) + '</div>';
  }
  function homeBlock() {
    var w = weeks()[0], list = offersFor(w.key);
    var banner = '<a class="nextcard offerbar" href="#/offers"><div class="muted2">Weekly offers · ' + esc(w.range) + '</div><div class="row2"><b>' + (list.length ? list.length + ' offer' + (list.length === 1 ? '' : 's') + ' from local shops' : 'See this week\'s offers') + '</b><span class="big">›</span></div><div class="muted2">Save a deal and use it at the shop before Wednesday ends</div></a>';
    return banner + (list.length ? list.slice(0, 2).map(offerCard).join('') + '<p><a href="#/offers"><b>See all offers</b></a></p>' : '');
  }
  function vendorBlock(vid) {
    var out = weeks().map(function (w) { var l = offersFor(w.key).filter(function (o) { return o.vendorId === vid; }); return l.length ? '<h2>' + esc(w.name) + ' <small class="muted">' + esc(w.range) + '</small></h2>' + l.map(function (o) { return '<div class="box offer"><div class="otop"><b>' + esc(o.title) + '</b>' + (o.discount ? '<span class="tag v">' + esc(o.discount) + '</span>' : '') + '</div>' + (o.details ? '<div>' + esc(o.details) + '</div>' : '') + '</div>'; }).join('') : ''; }).join('');
    return out;
  }

  /* ---------- alerts (OneSignal web push) ---------- */
  function appId() { return (root.HUB_CONFIG || {}).onesignalAppId || ''; }
  var osState = 0, osErr = '';
  function osStatus(O) { try { var u = O.User.PushSubscription; return 'Status: permission=' + (O.Notifications.permission ? 'allowed' : 'not allowed') + ', subscribed=' + (u.optedIn ? 'yes' : 'no') + ', id=' + (u.id ? String(u.id).slice(0, 8) + '…' : 'none') + (osErr ? ', error=' + osErr : ''); } catch (e) { return 'Status unavailable' + (osErr ? ': ' + osErr : ''); } }
  function os(cb) {
    root.OneSignalDeferred = root.OneSignalDeferred || [];
    if (!osState) {
      osState = 1; var sc = document.createElement('script'); sc.src = 'https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js'; sc.defer = true;
      sc.onerror = function () { osState = 0; cb(null); }; document.head.appendChild(sc);
      root.OneSignalDeferred.push(function (O) { return Promise.resolve(O.init({ appId: appId(), notifyButton: { enable: false } })).then(function () { osErr = ''; }, function (e) { osErr = String((e && e.message) || e || 'init failed').slice(0, 160); }); });
    }
    root.OneSignalDeferred.push(function (O) { cb(O); });
  }
  function alertCard() {
    if (!appId()) return '';
    var on = lsGet('hub_push', 0);
    return '<div class="box"><b>Get alerts for offers and Urs</b><div class="muted">One alert when new offers start on Thursday, and one the day before an Urs or event. You can turn it off any time.</div><button class="btn' + (on ? ' ghost' : '') + ' full" type="button" id="pushb">' + (on ? 'Alerts are on. Tap to turn off' : 'Turn on offer alerts') + '</button><div id="pushm"></div></div>';
  }
  function bindAlert(view) {
    var b = view.querySelector('#pushb'); if (!b) return;
    if (lsGet('hub_push', 0)) os(function (O) { if (!O) return; setTimeout(function () { try { if (!O.User.PushSubscription.optedIn) { lsSet('hub_push', 0); b.textContent = 'Turn on offer alerts'; b.className = 'btn full'; var m0 = view.querySelector('#pushm'); if (m0) m0.innerHTML = note('Alerts were not active on this phone. Tap to turn them on.') + '<div class="muted">' + esc(osStatus(O)) + '</div>'; } } catch (e) {} }, 1500); });
    b.addEventListener('click', function () {
      var m = view.querySelector('#pushm'), on = lsGet('hub_push', 0); b.disabled = true; m.innerHTML = '';
      os(function (O) {
        if (!O) { b.disabled = false; m.innerHTML = note('Alerts could not load. Check your connection and try again.'); return; }
        var p = on ? O.User.PushSubscription.optOut() : O.Notifications.requestPermission().then(function () { return O.User.PushSubscription.optIn(); });
        Promise.resolve(p).then(function () {
          var now = !on && O.User.PushSubscription.optedIn; lsSet('hub_push', now ? 1 : 0); b.disabled = false;
          b.textContent = now ? 'Alerts are on. Tap to turn off' : 'Turn on offer alerts'; b.className = 'btn' + (now ? ' ghost' : '') + ' full';
          m.innerHTML = !on && !now ? note('Notifications are blocked in your browser settings for this site.') : note(now ? 'Done. You will get an alert when new offers start.' : 'Alerts are off.', true);
          setTimeout(function () { m.insertAdjacentHTML('beforeend', '<div class="muted">' + esc(osStatus(O)) + '</div>'); }, 1500);
        }).catch(function (er) { b.disabled = false; m.innerHTML = note('Could not change the alert setting. Try again.') + '<div class="muted">' + esc(String((er && er.message) || er || '').slice(0, 160) + ' ' + osStatus(O)) + '</div>'; });
      });
    });
  }

  /* ---------- discount type, and using a code on an order ---------- */
  function withKind(d, kind, val, channel) {
    kind = ['percent', 'flat', 'other'].indexOf(kind) >= 0 ? kind : 'other'; var v = Math.max(0, Math.round(parseFloat(val) || 0));
    if (kind === 'percent' && (v < 1 || v > 90)) d.err = 'For a percent offer, the value must be between 1 and 90.';
    if (kind === 'flat' && v < 1) d.err = 'For an amount offer, add the amount off.';
    if (kind === 'other') v = 0;
    channel = ['shop', 'cart', 'both'].indexOf(channel) >= 0 ? channel : 'both';
    if (kind === 'other') { if (channel === 'cart') d.err = 'Online-only offers need a percent or amount discount. Pick percent or amount, or choose At the shop only.'; channel = 'shop'; }
    d.kind = kind; d.value = v; d.channel = channel;
    if (!d.discount) d.discount = kind === 'percent' ? v + '% off' : kind === 'flat' ? 'Rs ' + v + ' off' : '';
    return d;
  }
  /* Where an offer works: shop, cart or both. Older offers without a setting work at the shop, and in the cart if they have a percent or amount discount. */
  function chan(o) { if (o.channel) return o.channel; return o.kind === 'percent' || o.kind === 'flat' ? 'both' : 'shop'; }
  function chanTag(o) { var c = chan(o); return '<span class="tag">' + (c === 'both' ? 'Shop + online' : c === 'cart' ? 'Online only' : 'At the shop') + '</span>'; }
  function offerOf(id) { return (D().offers || []).filter(function (o) { return o.id === id; })[0]; }
  function onlineNote(c) {
    var o = offerOf(c.offerId), ch = o ? chan(o) : 'shop';
    if (ch === 'shop') return '<div class="muted">Use this deal at the shop.</div>';
    if (ch === 'cart') return '<div class="muted">This deal is for online orders. Use it in your cart and the discount is applied. <button class="btn sm" type="button" data-usecart="' + esc(c.code) + '">Use in cart</button></div>';
    return '<div class="muted">Use it at the shop, or use it on an online order. <button class="btn sm" type="button" data-usecart="' + esc(c.code) + '">Use in cart</button></div>';
  }
  /* Called when a vendor or admin confirms an order that carries an offer code: the code is spent now, once. */
  function useCode(order) {
    if (!order || !order.code) return Promise.resolve();
    return DB.getRedemption(order.code).then(function (r) {
      if (!r) throw new Error('The offer code on this order was not found. Check with the buyer before you confirm.');
      if (r.status === 'redeemed') throw new Error('This offer code was already used on another order, so the discount does not apply here. Cancel this order or tell the buyer before you confirm.');
      if (r.status === 'attached' && r.orderId && order.id && r.orderId !== order.id) throw new Error('This offer code belongs to a different order, so the discount does not apply here. Check with the buyer before you confirm.');
      return DB.redeemCode(order.code);
    });
  }

  /* ---------- public page ---------- */
  S.offers = function () {
    return { title: 'Weekly offers', html: '<div id="ov2"></div>', bind: function (view) {
      var ws = weeks(), cur = 0, box = view.querySelector('#ov2');
      function draw() {
        var w = ws[cur], list = offersFor(w.key);
        box.innerHTML = '<div class="hero"><h1>Offers this week</h1><p>New offers start every Thursday and run until the next Thursday. Visit the shop or message the vendor.</p></div>' + alertCard() +
          '<div class="chips" id="och">' + ws.map(function (x, i) { return '<a class="chip' + (i === cur ? ' on' : '') + '" role="button" data-w="' + i + '">' + esc(x.name) + '</a>'; }).join('') + '</div>' +
          '<div class="muted" style="margin-bottom:8px"><b>' + esc(w.range) + '</b></div>' +
          (list.length ? list.map(offerCard).join('') : '<div class="box">No offers ' + (cur ? 'posted for next week yet' : 'this week yet') + '. Vendors can post theirs from <a href="#/myoffers"><b>Weekly offers</b></a> in their shop page.</div>') +
          '<p class="muted">Offers are set by each vendor. Check the price and conditions with the shop. ' + esc(D().platform.name) + ' does not take payment.</p>';
        bindAlert(box);
      }
      box.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('[data-w]'); if (a) { cur = +a.getAttribute('data-w'); draw(); } });
      draw();
    } };
  };

  /* ---------- vendor screen ---------- */
  S.myoffers = function () {
    return { title: 'My offers', html: '<div id="mo"><div class="box muted">Loading…</div></div>', bind: function (view) {
      var box = view.querySelector('#mo'), vendor, list = null, msg = '', reds = [], rmsg = '', pending = null;
      function draw() {
        var ws = weeks();
        box.innerHTML = '<p><a href="#/sell"><b>‹ Back to my shop</b></a></p><h1>Weekly offers</h1><p class="muted">Offers run Thursday to Thursday. We approve each one before people see it.</p>' +
          '<form class="box" id="rf"><b>Customer has a code?</b><div class="muted">Ask to see their code on their phone, type it here, and mark it used. Each code works once, on any day until Wednesday of the offer week.</div><label class="fld">Code<input id="rc" maxlength="12" autocomplete="off" autocapitalize="characters" placeholder="K7Q2-9MXD" required></label><button class="btn full" type="submit">Check code</button>' + rmsg + '</form>' +
          '<form class="box" id="of"><b>New offer</b><label class="fld">Offer title<input id="ot" maxlength="80" required placeholder="For example: 20% off all attars"></label>' +
          '<label class="fld">Discount tag (optional)<input id="od" maxlength="40" placeholder="Shown on the offer. Filled in for you if left empty"></label>' +
          '<label class="fld">Discount type<select id="ok"><option value="percent">Percent off (also works in the cart)</option><option value="flat">Amount off (also works in the cart)</option><option value="other">Other deal, used at the shop (for example Buy 2 get 1)</option></select></label><label class="fld">Value (percent or amount, leave 0 for other deals)<input id="ov" type="number" min="0" max="100000" step="1" placeholder="For example 20" inputmode="numeric"></label><label class="fld">Where can customers use it?<select id="och"><option value="both">At the shop and in the cart</option><option value="shop">At the shop only</option><option value="cart">In the cart (online orders) only</option></select><small class="muted">Cart offers need a percent or amount discount.</small></label>' +
          '<label class="fld">Details<textarea id="ox" rows="3" maxlength="300" placeholder="What is included, any conditions"></textarea></label>' +
          '<label class="fld">When<select id="ow">' + ws.map(function (w) { return '<option value="' + w.key + '">' + esc(w.name) + ': ' + esc(w.range) + '</option>'; }).join('') + '</select></label>' +
          (vendor.address ? '' : '<div class="muted">Tip: add your shop address in Edit details so people can visit you.</div>') +
          '<button class="btn full" type="submit">Send for approval</button></form>' + msg +
          '<h2>My offers</h2>' + (list.length ? list.map(function (o) { var w = ws.filter(function (x) { return x.key === o.week; })[0]; return '<div class="box"><div class="otop"><b>' + esc(o.title) + '</b><span class="tag' + (o.status === 'approved' ? ' v' : '') + '">' + esc(o.status === 'pending' ? 'Waiting for approval' : o.status === 'approved' ? 'Live' : 'Not approved') + '</span></div><div class="muted">' + esc(w ? w.name + ': ' + w.range : 'Week of ' + o.week) + (o.discount ? ' · ' + esc(o.discount) : '') + '</div>' + (o.status === 'approved' ? '<div class="muted">Codes: ' + reds.filter(function (r) { return r.offerId === o.id; }).length + ' taken, ' + reds.filter(function (r) { return r.offerId === o.id && r.status === 'redeemed'; }).length + ' used</div>' : '') + '<div class="mr"><button class="btn ghost sm" type="button" data-del="' + esc(o.id) + '">Delete</button></div></div>'; }).join('') : '<div class="box muted">No offers yet.</div>');
        msg = '';
      }
      function load() { Promise.all([DB.myOffers(), DB.vendorRedemptions().catch(function () { return []; })]).then(function (r) { list = r[0].sort(function (a, b) { return String(b.week).localeCompare(String(a.week)); }); reds = r[1]; draw(); }).catch(function (e) { box.innerHTML = note('Could not load your offers. ' + e.message); }); }
      box.addEventListener('submit', function (e) {
        e.preventDefault(); var g = function (id) { return (document.getElementById(id) || {}).value || ''; };
        if (e.target.id === 'rf') {
          var code = cleanCode(g('rc')); function say(t, ok) { var f = document.getElementById('rf'); var n = f.querySelector('.note, .rbox'); if (n) n.remove(); f.insertAdjacentHTML('beforeend', typeof t === 'string' && t.charAt(0) === '<' ? t : note(t, ok)); }
          if (code.length !== 8) return say('A code has 8 letters and numbers, like K7Q2-9MXD.');
          DB.getRedemption(code).then(function (r) {
            if (!r) return say('This code was not found. Check it and try again.');
            if (r.vendorId !== vendor.id) return say('This code is for a different shop.');
            var o = list.filter(function (x) { return x.id === r.offerId; })[0], title = o ? o.title : 'Offer';
            if (o && chan(o) === 'cart') return say('This offer is for online orders only. Ask the customer to enter the code in the cart instead.');
            if (r.status === 'attached') return say('This code is on an online order (' + esc(r.orderId || 'order') + '). Handle it from My orders instead of here.');
            if (r.status === 'redeemed') return say('Already used' + (r.redeemedAt ? ' on ' + new Date(r.redeemedAt).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '') + '. Do not give the offer again.');
            if (Date.now() >= weekEnd(r.week).getTime()) return say('This code has expired. Saved deals end on the Wednesday before the next Thursday offers.');
            say('<div class="rbox note ok"><b>Valid code: ' + esc(title) + '</b><div>Give the customer this offer, then mark the code as used.</div><button class="btn full" type="button" data-use="' + esc(code) + '">Mark as used</button></div>');
          }).catch(function (er) { say(er.message || 'Could not check the code.'); });
          return;
        }
        var d = withKind({ title: g('ot').trim(), discount: g('od').trim(), details: g('ox').trim(), week: g('ow') }, g('ok'), g('ov'), g('och'));
        if (d.title.length < 3) { box.insertAdjacentHTML('beforeend', note('Add a short title for the offer.')); return; }
        if (d.err) { box.insertAdjacentHTML('beforeend', note(d.err)); return; }
        DB.saveOffer(d).then(function () { msg = note('Sent. It will go live once approved.', true); load(); }).catch(function (er) { box.insertAdjacentHTML('beforeend', note(er.message)); });
      });
      box.addEventListener('click', function (e) {
        var u = e.target.closest && e.target.closest('[data-use]');
        if (u) { u.disabled = true; DB.redeemCode(u.getAttribute('data-use')).then(function () { rmsg = note('Code marked as used. Thank you.', true); load(); }).catch(function (er) { u.disabled = false; u.insertAdjacentHTML('afterend', note(er.message || 'Could not mark it used.')); }); return; }
        var b = e.target.closest && e.target.closest('[data-del]'); if (b && confirm('Delete this offer?')) DB.deleteOffer(b.getAttribute('data-del')).then(function () { if (root.HubApp) root.HubApp.stale(); load(); }).catch(function (er) { alert(er.message); }); });
      DB.onAuth(function (u) {
        if (!box.isConnected) return;
        if (DB.mode === 'off') { box.innerHTML = note('Accounts are not switched on yet.'); return; }
        if (!u) { box.innerHTML = '<div class="box">Sign in to post offers. <a href="#/sell"><b>Go to vendor sign-in</b></a></div>'; return; }
        DB.myVendor().then(function (v) { if (!v || v.status !== 'approved') { box.innerHTML = '<div class="box">Offers are for approved vendors. <a href="#/sell"><b>Go to my shop</b></a></div>'; return; } vendor = v; load(); });
      });
    } };
  };

  /* ---------- admin screen ---------- */
  S.adminoffers = function () {
    return { title: 'Offers (admin)', html: '<div id="ao"><div class="box muted">Loading…</div></div>', bind: function (view) {
      var box = view.querySelector('#ao'), vs = [], os2 = [], rd = [], msg = '';
      function vname(id) { var v = vs.filter(function (x) { return x.id === id; })[0]; return v ? v.name : id; }
      function row(o, ws) {
        var w = ws.filter(function (x) { return x.key === o.week; })[0];
        return '<div class="box"><div class="otop"><b>' + esc(o.title) + '</b><span class="tag' + (o.status === 'approved' ? ' v' : '') + '">' + esc(o.status) + '</span></div><div class="muted">' + esc(vname(o.vendorId)) + ' · ' + esc(w ? w.name + ': ' + w.range : 'Week of ' + o.week) + (o.discount ? ' · ' + esc(o.discount) : '') + '</div>' + (o.status === 'approved' ? '<div class="muted">Codes: ' + rd.filter(function (r) { return r.offerId === o.id; }).length + ' taken, ' + rd.filter(function (r) { return r.offerId === o.id && r.status === 'redeemed'; }).length + ' used</div>' : '') + (o.details ? '<div>' + esc(o.details) + '</div>' : '') +
          '<div class="mr">' + (o.status !== 'approved' ? '<button class="btn sm" type="button" data-st="approved" data-id="' + esc(o.id) + '">Approve</button>' : '') + (o.status === 'pending' ? '<button class="btn ghost sm" type="button" data-st="rejected" data-id="' + esc(o.id) + '">Reject</button>' : '') + '<button class="btn ghost sm" type="button" data-od="' + esc(o.id) + '">Delete</button></div></div>';
      }
      function draw() {
        var ws = weeks(), pend = os2.filter(function (o) { return o.status === 'pending'; }), live = os2.filter(function (o) { return o.status === 'approved' && o.week === ws[0].key; }), nxt = os2.filter(function (o) { return o.status === 'approved' && o.week === ws[1].key; }), old = os2.filter(function (o) { return o.status !== 'pending' && !(o.status === 'approved' && (o.week === ws[0].key || o.week === ws[1].key)); });
        box.innerHTML = '<p><a href="#/admin"><b>‹ Admin</b></a></p><h1>Weekly offers</h1>' + msg +
          '<h2>Moon sighting</h2><form class="box" id="mn"><div class="muted">Urs dates follow the moon. By default the app works out the month start for India from the moon itself (can the crescent be seen from Hyderabad on the evening of the new moon), so nothing needs doing. It is a prediction: if the moon committee announces a different day, choose a fixed shift here and everything follows it. Switch back to Automatic afterwards.</div><div class="muted">Today by the calendar now in use: <b>' + esc(window.HubTools && HubTools.hijriText ? HubTools.hijriText(new Date()) : '') + '</b></div>' +
          '<label class="fld">Month start<select id="mno"><option value="auto"' + (window.HubMoon && HubMoon.auto ? ' selected' : '') + '>Automatic (predicted from the moon)</option>' + [[-2, 'Fixed: 2 days behind Saudi calendar'], [-1, 'Fixed: 1 day behind Saudi calendar'], [0, 'Fixed: same as Saudi calendar'], [1, 'Fixed: 1 day ahead'], [2, 'Fixed: 2 days ahead']].map(function (x) { return '<option value="' + x[0] + '"' + (window.HubMoon && !HubMoon.auto && x[0] === HubMoon.offset ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></label>' +
          '<div class="mr"><button class="btn" type="submit">Save</button></div><div id="mnm"></div></form>' +
          '<h2>Automatic alerts</h2><form class="box" id="ea"><div class="muted">Every day at 10 am India time the app alerts everyone the day before an Urs or event listed on a dargah page, and on Thursday when offers start. Use this to see what would go out, or to send now.</div>' +
          '<label class="fld">Check which day<select id="ead"><option value="1">Tomorrow (what the daily alert uses)</option><option value="0">Today</option><option value="2">In 2 days</option><option value="3">In 3 days</option><option value="7">In 7 days</option></select></label>' +
          '<div class="mr"><button class="btn ghost" type="submit" data-do="prev">Preview</button><button class="btn" type="submit" data-do="send">Send now</button></div><div id="eam"></div></form>' +
          '<h2>Send an alert to everyone</h2><form class="box" id="af"><div class="muted">Goes to everyone who turned on offer alerts. Send it once a week, on Thursday.</div>' +
          '<label class="fld">Title<input id="at" maxlength="60" value="New offers this week"></label><label class="fld">Message<textarea id="am" rows="2" maxlength="150">' + esc(live.length + ' shop' + (live.length === 1 ? ' has' : 's have') + ' offers from ' + ws[0].range + '. Tap to see them.') + '</textarea></label>' +
          '<button class="btn full" type="submit"' + (live.length ? '' : ' disabled') + '>Send alert</button>' + (live.length ? '' : '<div class="muted">Approve at least one offer for this week first.</div>') + '</form>' +
          '<h2>Waiting for approval' + (pend.length ? ' <span class="cnt">' + pend.length + '</span>' : '') + '</h2>' + (pend.length ? pend.map(function (o) { return row(o, ws); }).join('') : '<div class="box muted">Nothing waiting.</div>') +
          '<h2>Add an offer for a vendor</h2><form class="box" id="nf"><label class="fld">Vendor<select id="nv">' + vs.filter(function (v) { return v.status === 'approved'; }).map(function (v) { return '<option value="' + esc(v.id) + '">' + esc(v.name) + '</option>'; }).join('') + '</select></label>' +
          '<label class="fld">Title<input id="nt" maxlength="80" required></label><label class="fld">Discount tag (optional)<input id="nd" maxlength="40"></label>' +
          '<label class="fld">Discount type<select id="nk"><option value="percent">Percent off (also works in the cart)</option><option value="flat">Amount off (also works in the cart)</option><option value="other">Other deal, used at the shop (for example Buy 2 get 1)</option></select></label><label class="fld">Value (percent or amount, leave 0 for other deals)<input id="nvv" type="number" min="0" max="100000" step="1" placeholder="For example 20" inputmode="numeric"></label><label class="fld">Where can customers use it?<select id="nch"><option value="both">At the shop and in the cart</option><option value="shop">At the shop only</option><option value="cart">In the cart (online orders) only</option></select><small class="muted">Cart offers need a percent or amount discount.</small></label>' +
          '<label class="fld">Details<textarea id="nx" rows="2" maxlength="300"></textarea></label>' +
          '<label class="fld">When<select id="nw">' + ws.map(function (w) { return '<option value="' + w.key + '">' + esc(w.name) + ': ' + esc(w.range) + '</option>'; }).join('') + '</select></label><button class="btn full" type="submit">Add and publish</button></form>' +
          '<h2>Redeem a code for a shop</h2><form class="box" id="arf"><div class="muted">For shops you added by import that have no login of their own. Check the code, then mark it used.</div><label class="fld">Code<input id="arc" maxlength="12" autocomplete="off" autocapitalize="characters" placeholder="K7Q2-9MXD" required></label><button class="btn full" type="submit">Check code</button></form>' +
          '<h2>Test offers</h2><div class="box"><div class="muted">Adds one sample offer, live this week, for every approved vendor whose name starts with "Test-". Remove them when you are done testing.</div><div class="mr"><button class="btn sm" type="button" data-test="add">Add test offers</button><button class="btn ghost sm" type="button" data-test="rm">Remove test offers</button></div></div>' +
          '<h2>Live this week (' + live.length + ')</h2>' + (live.map(function (o) { return row(o, ws); }).join('') || '<div class="box muted">None.</div>') +
          '<h2>Live next week (' + nxt.length + ')</h2>' + (nxt.map(function (o) { return row(o, ws); }).join('') || '<div class="box muted">None.</div>') +
          (old.length ? '<h2>Older or not approved</h2>' + old.map(function (o) { return row(o, ws); }).join('') : '');
        msg = '';
      }
      function load() {
        DB.isAdmin().then(function (ok) {
          if (!ok) { box.innerHTML = '<div class="box">This page is for the Dargah Hub team. <a href="#/sell"><b>Sign in</b></a> with the admin account.</div>'; return; }
          return Promise.all([DB.adminVendors(), DB.adminOffers(), DB.adminRedemptions().catch(function () { return []; })]).then(function (r) { vs = r[0]; os2 = r[1]; rd = r[2]; draw(); });
        }).catch(function (e) { box.innerHTML = '<div class="box">Could not load. ' + esc(e.message) + '</div>'; });
      }
      function done(p) { return p.then(function () { if (root.HubApp) root.HubApp.stale(); }).then(load).catch(function (er) { alert(er.message); }); }
      box.addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('button'); if (!b) return;
        if (b.hasAttribute('data-use')) { b.disabled = true; done(DB.redeemCode(b.getAttribute('data-use'))); return; }
        if (b.getAttribute('data-test') === 'add') {
          var ws0 = weeks(), tv = vs.filter(function (v) { return v.status === 'approved' && /^test[-\s]/i.test(v.name); });
          if (!tv.length) { alert('No approved vendor named "Test-..." was found. Import test-vendors.csv with "Approve" ticked first.'); return; }
          var T = [['20% off all attars', '20% off', 'Valid on all rose and oud attars.', 'percent', 20, 'both'], ['Buy 1 kg almonds, get 100 g free', 'Free 100 g', 'While stock lasts. Used at the shop.', 'other', 0, 'shop'], ['Rs 50 off on honey', 'Rs 50 off', 'On any honey jar. Online orders only.', 'flat', 50, 'cart'], ['10% off Seerah and Islamic history books', '10% off', 'Show your code at the counter or use it in the cart.', 'percent', 10, 'both'], ['Buy 2 caps, get 1 free', 'Buy 2 get 1', 'Used at the shop.', 'other', 0, 'shop']];
          var have = os2.filter(function (o) { return o.week === ws0[0].key && /^TEST OFFER/.test(o.details || ''); }).map(function (o) { return o.vendorId; });
          var todo = tv.filter(function (v) { return have.indexOf(v.id) < 0; }); if (!todo.length) { alert('Test offers already exist for this week.'); return; }
          b.disabled = true; b.textContent = 'Adding…';
          done(todo.reduce(function (p, v, i) { var nm = String(v.name).toLowerCase(), ix = /attar/.test(nm) ? 0 : /dry|fruit/.test(nm) ? 1 : /honey|herb/.test(nm) ? 2 : /book/.test(nm) ? 3 : /topi|cap/.test(nm) ? 4 : i % T.length, t = T[ix]; return p.then(function () { return DB.adminSaveOffer(v.id, { title: t[0], discount: t[1], details: 'TEST OFFER for testing only. ' + t[2], week: ws0[0].key, kind: t[3], value: t[4], channel: t[5] }); }); }, Promise.resolve()));
          return;
        }
        if (b.getAttribute('data-test') === 'rm') {
          var tos = os2.filter(function (o) { return /^TEST OFFER/.test(o.details || ''); }); if (!tos.length) { alert('No test offers to remove.'); return; }
          if (!confirm('Delete ' + tos.length + ' test offer' + (tos.length === 1 ? '' : 's') + '?')) return;
          done(tos.reduce(function (p, o) { return p.then(function () { return DB.deleteOffer(o.id); }); }, Promise.resolve()));
          return;
        }
        if (b.hasAttribute('data-st')) done(DB.adminSetOffer(b.getAttribute('data-id'), b.getAttribute('data-st')));
        else if (b.hasAttribute('data-od') && confirm('Delete this offer?')) done(DB.deleteOffer(b.getAttribute('data-od')));
      });
      box.addEventListener('submit', function (e) {
        e.preventDefault(); var g = function (id) { return (document.getElementById(id) || {}).value || ''; };
        if (e.target.id === 'arf') {
          var f = e.target, code = cleanCode(g('arc')), say = function (h) { var n = f.querySelector('.note'); if (n) n.remove(); f.insertAdjacentHTML('beforeend', h); };
          if (code.length !== 8) return say(note('A code has 8 letters and numbers.'));
          DB.getRedemption(code).then(function (r) {
            if (!r) return say(note('Code not found.'));
            var o = os2.filter(function (x) { return x.id === r.offerId; })[0], t = (o ? o.title : 'Offer') + ' at ' + vname(r.vendorId);
            if (o && chan(o) === 'cart') return say(note('This offer is for online orders only. The customer should enter the code in the cart.'));
            if (r.status === 'attached') return say(note('On an online order: ' + t));
            if (r.status === 'redeemed') return say(note('Already used: ' + t));
            if (Date.now() >= weekEnd(r.week).getTime()) return say(note('Expired: ' + t));
            say('<div class="note ok"><b>Valid: ' + esc(t) + '</b><button class="btn full" type="button" data-use="' + esc(code) + '">Mark as used</button></div>');
          }).catch(function (er) { say(note(er.message)); });
          return;
        }
        if (e.target.id === 'nf') {
          var d = withKind({ title: g('nt').trim(), discount: g('nd').trim(), details: g('nx').trim(), week: g('nw') }, g('nk'), g('nvv'), g('nch'));
          if (d.title.length < 3 || !g('nv')) { alert('Choose a vendor and add a title.'); return; }
          if (d.err) { alert(d.err); return; }
          done(DB.adminSaveOffer(g('nv'), d)); return;
        }
        if (e.target.id === 'mn') {
          var au = g('mno') === 'auto', mo = au ? 0 : parseInt(g('mno'), 10), mm = e.target.querySelector('#mnm'), mb = e.target.querySelector('button[type=submit]');
          if (window.HUB_CONFIG && HUB_CONFIG.mock) { HubMoon.set(mo, au); mm.innerHTML = note('Saved (demo mode, this browser only).', true); return; }
          mb.disabled = true; mm.innerHTML = '<div class="muted">Saving…</div>';
          DB.idToken().then(function (tok) {
            return fetch('https://firestore.googleapis.com/v1/projects/siddiqgulshan-25903/databases/(default)/documents/settings/hijri?updateMask.fieldPaths=offset&updateMask.fieldPaths=auto&updateMask.fieldPaths=updatedAt', { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify({ fields: { auto: { booleanValue: au }, offset: { integerValue: String(mo) }, updatedAt: { timestampValue: new Date().toISOString() } } }) });
          }).then(function (r) { mb.disabled = false; if (!r.ok) { mm.innerHTML = note('Could not save. Check that the latest Firestore rules are published.'); return; } HubMoon.set(mo, au); mm.innerHTML = note('Saved. Urs dates and alerts now follow this.', true); })
            .catch(function () { mb.disabled = false; mm.innerHTML = note('Could not reach the server. Try again.'); });
          return;
        }
        if (e.target.id === 'ea') {
          var sub = e.submitter, doSend = sub && sub.getAttribute('data-do') === 'send', out = e.target.querySelector('#eam');
          if (doSend && !confirm('Send these alerts to everyone who turned on alerts now?')) return;
          if (sub) { sub.disabled = true; } out.innerHTML = '<div class="muted">Working…</div>';
          DB.idToken().then(function (tok) {
            return fetch('/api/events-alert', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify({ dry: !doSend, days: parseInt(g('ead'), 10) }) });
          }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) {
            if (sub) sub.disabled = false;
            if (!r.ok) { out.innerHTML = note(j.error || 'Could not run the alerts.'); return; }
            if (j.dry) out.innerHTML = j.items && j.items.length ? '<div class="muted">For ' + esc(j.target) + ', these would be sent:</div>' + j.items.map(function (it) { return '<div class="box"><b>' + esc(it.title) + '</b><div>' + esc(it.message) + '</div></div>'; }).join('') : '<div class="muted">Nothing to send for ' + esc(j.target) + '.</div>';
            else out.innerHTML = (j.sent && j.sent.length ? j.sent.map(function (x) { return note((x.ok ? 'Sent: ' : 'Not sent: ') + x.title + (x.error ? '. ' + x.error : ''), x.ok); }).join('') : '<div class="muted">Nothing to send for ' + esc(j.target) + '.</div>');
          }); }).catch(function () { if (sub) sub.disabled = false; out.innerHTML = note('Could not reach the server. Try again.'); });
          return;
        }
        if (e.target.id === 'af') {
          var t = g('at').trim(), m = g('am').trim(); if (!t || !m) { alert('Add a title and a message.'); return; }
          if (!confirm('Send this alert to everyone who turned on offer alerts?')) return;
          var btn = e.target.querySelector('button[type=submit]'); btn.disabled = true; btn.textContent = 'Sending…';
          DB.idToken().then(function (tok) {
            return fetch('/api/notify', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify({ title: t, message: m }) });
          }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || 'The alert could not be sent.'); msg = note('Alert sent.', true); draw(); });
          }).catch(function (er) { btn.disabled = false; btn.textContent = 'Send alert'; box.insertAdjacentHTML('beforeend', note(er.message)); });
        }
      });
      load();
    } };
  };

  root.HubOffers = { alertCard: alertCard, bindAlert: bindAlert, showCode: showCode, chan: chan, weekEnd: weekEnd, cleanCode: cleanCode, useCode: useCode, offerOf: offerOf, homeBlock: homeBlock, vendorBlock: vendorBlock, weeks: weeks, mapsUrl: mapsUrl, visitRow: visitRow };
})(typeof self !== 'undefined' ? self : this);
