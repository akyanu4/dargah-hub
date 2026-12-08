/* Listing plans and sponsored slots, both set by the Hub team rather than written into the code.
   - #/adminplans   the team edits what a listing costs and which ads are running.
   - The Join and Advertise pages read the plans, so prices are changed in one place.
   Nothing here takes a payment. The team agrees the fee with the vendor and collects it themselves; see
   docs/PAYMENTS.md for how taking payment in the app would work, which is a design only. */
(function (root) {
  'use strict';
  var S = root.HubScreens = root.HubScreens || {}, DB = root.HubDB;
  function H() { return root.HubApp; }
  function esc(s) { return H() ? H().esc(s) : String(s == null ? '' : s); }
  function C() { return root.NoorCore; }
  function note(t, ok) { return '<div class="note ' + (ok ? 'ok' : 'err') + '" role="status">' + esc(t) + '</div>'; }
  var PERIOD = { year: 'a year', month: 'a month', once: 'one time' };

  function currency() { var p = H() ? H().D().platform : {}; return (p && p.currency) || '₹'; }
  function price(p) { return p.price === 0 ? 'Free' : currency() + String(p.price) + ' ' + (PERIOD[p.period] || ''); }

  /* The plans card shown on the public Join and Advertise pages. Empty until the team has entered plans. */
  function plansCard(plans, heading) {
    if (!plans || !plans.length) return '';
    return '<h2>' + esc(heading || 'What it costs') + '</h2>' + plans.map(function (p) {
      return '<div class="box"><div class="otop"><b>' + esc(p.name) + '</b><span class="tag v">' + esc(price(p)) + '</span></div>' +
        (p.features.length ? '<ul>' + p.features.map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('') + '</ul>' : '') +
        (p.note ? '<div class="muted">' + esc(p.note) + '</div>' : '') + '</div>';
    }).join('');
  }
  /* Called by the Join and Advertise screens after they render: fills #plansbox if the team has set plans. */
  function fillPlans(view, heading) {
    var box = view.querySelector('#plansbox'); if (!box || !DB || DB.mode === 'off') return;
    DB.getPlans().then(function (raw) {
      var plans = C().cleanPlans(raw || {});
      box.innerHTML = plansCard(plans, heading) + (raw && raw.note ? '<p class="muted">' + esc(raw.note) + '</p>' : '');
    }).catch(function () { /* the page is useful without prices */ });
  }
  root.HubPlans = { fillPlans: fillPlans, plansCard: plansCard };

  /* ---------- the team's screen ---------- */
  var SLOTS = [['home', 'Home banner'], ['shop', 'Shop banner'], ['dargah', 'Dargah page line']];
  function f(id, label, val, attrs, hint) {
    return '<label class="fld">' + esc(label) + '<input id="' + id + '" value="' + esc(val == null ? '' : val) + '" ' + (attrs || '') + '>' + (hint ? '<small class="muted">' + esc(hint) + '</small>' : '') + '</label>';
  }
  S.adminplans = function () {
    return { title: 'Plans and ads', html: '<div id="pv"><div class="box muted">Loading…</div></div>', bind: function (view) {
      var box = view.querySelector('#pv'), cache = { plans: null, ads: null }, msg = '';

      function adRow(a) {
        var run = C().adRunning(a, Date.now());
        return '<div class="box"><div class="otop"><b>' + esc(a.title) + '</b><span class="tag' + (run ? ' v' : '') + '">' + (run ? 'Showing now' : a.active ? 'Switched on, outside its dates' : 'Off') + '</span></div>' +
          '<div class="muted">' + esc((SLOTS.filter(function (s) { return s[0] === a.slot; })[0] || ['', a.slot])[1]) + (a.sponsor ? ' · ' + esc(a.sponsor) : '') + '</div>' +
          '<div class="muted">' + esc(a.text || '') + '</div>' +
          '<div class="muted">' + esc(a.startsOn || 'from now') + ' to ' + esc(a.endsOn || 'no end date') + '</div>' +
          '<div class="mr"><button class="btn ghost sm" type="button" data-aed="' + esc(a.id) + '">Edit</button>' +
          '<button class="btn ghost sm" type="button" data-atg="' + esc(a.id) + '">' + (a.active ? 'Switch off' : 'Switch on') + '</button>' +
          '<button class="btn ghost sm" type="button" data-adel="' + esc(a.id) + '">Delete</button></div></div>';
      }
      function adForm(a) {
        a = a || { slot: 'home', active: false };
        return '<form class="box" id="adf"><b>' + (a.id ? 'Edit this ad' : 'Add an ad') + '</b>' +
          '<p class="muted">Write the words the sponsor agreed. Every ad is labelled Sponsored on the page, and ads never appear on Qur\'an or prayer screens.</p>' +
          '<label class="fld">Where it appears<select id="asl">' + SLOTS.map(function (s) { return '<option value="' + s[0] + '"' + (a.slot === s[0] ? ' selected' : '') + '>' + s[1] + '</option>'; }).join('') + '</select></label>' +
          f('atl', 'Headline', a.title, 'maxlength="60" required') +
          f('atx', 'One line about it', a.text, 'maxlength="160"') +
          f('acta', 'Button words', a.cta, 'maxlength="30"', 'For example: See the shop. Leave empty for no button.') +
          f('alnk', 'Where the button goes', a.link, 'maxlength="300" inputmode="url" placeholder="https://"', 'An https:// address, or a page in the app such as #/shop.') +
          f('asp', 'Who is paying for it', a.sponsor, 'maxlength="60"', 'Shown next to the ad so readers know whose it is.') +
          f('asd', 'First day (optional)', a.startsOn, 'maxlength="10" placeholder="YYYY-MM-DD"') +
          f('aed2', 'Last day (optional)', a.endsOn, 'maxlength="10" placeholder="YYYY-MM-DD"') +
          '<label class="rd"><input type="checkbox" id="aac"' + (a.active ? ' checked' : '') + '><span>Switched on</span></label>' +
          '<input type="hidden" id="aid" value="' + esc(a.id || '') + '">' +
          '<button class="btn full" type="submit">Save this ad</button>' +
          (a.id ? '<button class="btn ghost full" type="button" data-acan="1">Cancel</button>' : '') + '</form>';
      }
      function planRow(p, i) {
        return '<div class="box"><div class="otop"><b>' + esc(p.name) + '</b><span class="tag v">' + esc(price(p)) + '</span></div>' +
          (p.features.length ? '<ul>' + p.features.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') +
          '<div class="mr"><button class="btn ghost sm" type="button" data-pdel="' + i + '">Remove</button></div></div>';
      }
      function paint() {
        var plans = C().cleanPlans(cache.plans || {});
        box.innerHTML = '<p><a href="#/admin"><b>‹ Back to admin</b></a></p><h1>Plans and ads</h1>' +
          '<p class="muted">What a listing costs, and which sponsored slots are running. Both are read by the public pages, so this is the only place to change them. The Hub does not take payment in the app: you agree the fee and collect it yourself.</p>' + msg +
          '<h2>Listing plans</h2>' + (plans.length ? plans.map(planRow).join('') : '<div class="box muted">No plans yet. The Join page shows no prices until you add one.</div>') +
          '<form class="box" id="plf"><b>Add a plan</b>' +
          f('pn', 'Name', '', 'maxlength="60" required', 'For example: Basic listing, Shop listing') +
          f('pp', 'Price', '', 'inputmode="decimal" required', 'Use 0 for free.') +
          '<label class="fld">How often<select id="ppd"><option value="year">A year</option><option value="month">A month</option><option value="once">One time</option></select></label>' +
          f('pf', 'What it includes', '', 'maxlength="300"', 'Separate each point with a comma.') +
          '<button class="btn full" type="submit">Add this plan</button></form>' +
          '<h2>Sponsored slots</h2>' +
          ((cache.ads || []).length ? cache.ads.map(adRow).join('') : '<div class="box muted">No ads. Nothing sponsored is shown until you add one here.</div>') +
          (box._edit ? adForm((cache.ads || []).filter(function (a) { return a.id === box._edit; })[0]) : adForm(null));
        msg = '';
      }
      function load() {
        DB.isAdmin().then(function (ok) {
          if (!ok) { box.innerHTML = '<div class="box">This page is for the Dargah Hub team. <a href="#/sell"><b>Sign in</b></a> with the admin account.</div>'; return; }
          return Promise.all([DB.getPlans().catch(function () { return null; }), DB.adminAds().catch(function () { return []; })]).then(function (r) { cache.plans = r[0] || { plans: [] }; cache.ads = r[1]; paint(); });
        }).catch(function (e) { box.innerHTML = '<div class="box">Could not load. ' + esc(e.message) + '</div>'; });
      }
      function after(p, text) { return p.then(function () { msg = note(text, true); if (root.HubApp) root.HubApp.stale(); }).catch(function (e) { msg = note(e.message || 'Could not save.'); }).then(load); }

      box.addEventListener('submit', function (e) {
        e.preventDefault();
        var g = function (id) { return ((document.getElementById(id) || {}).value || '').trim(); };
        if (e.target.id === 'plf') {
          var pr = parseFloat(g('pp'));
          if (g('pn').length < 2) { msg = note('Give the plan a name.'); return paint(); }
          if (!(pr >= 0)) { msg = note('Give a price. Use 0 for free.'); return paint(); }
          var list = (cache.plans && cache.plans.plans ? cache.plans.plans.slice() : []);
          if (list.length >= 6) { msg = note('Six plans is the most the page can show.'); return paint(); }
          list.push({ id: g('pn').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40), name: g('pn'), price: pr, period: g('ppd'), features: g('pf').split(',').map(function (x) { return x.trim(); }).filter(Boolean) });
          return after(DB.savePlans({ plans: list, currency: currency(), note: (cache.plans || {}).note || '' }), 'Plan added.');
        }
        if (e.target.id === 'adf') {
          var ad = { id: g('aid') || '', slot: g('asl'), title: g('atl'), text: g('atx'), cta: g('acta'), link: g('alnk'), sponsor: g('asp'), startsOn: g('asd'), endsOn: g('aed2'), active: !!document.getElementById('aac').checked };
          if (ad.title.length < 2) { msg = note('Give the ad a headline.'); return paint(); }
          if (ad.link && !/^(https:\/\/|#\/)/.test(ad.link)) { msg = note('The link must start with https:// or #/.'); return paint(); }
          for (var i = 0; i < 2; i++) { var v = i ? ad.endsOn : ad.startsOn; if (v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) { msg = note('Dates look like 2027-03-01.'); return paint(); } }
          if (ad.startsOn && ad.endsOn && ad.endsOn < ad.startsOn) { msg = note('The last day cannot be before the first day.'); return paint(); }
          box._edit = null;
          return after(DB.saveAd(ad), ad.id ? 'Ad saved.' : 'Ad added.');
        }
      });
      box.addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('button'); if (!b) return;
        if (b.hasAttribute('data-pdel')) {
          var i = +b.getAttribute('data-pdel'), list = (cache.plans.plans || []).slice();
          if (!confirm('Remove the "' + (list[i] || {}).name + '" plan? The Join page stops showing it.')) return;
          list.splice(i, 1); return after(DB.savePlans({ plans: list, currency: currency(), note: cache.plans.note || '' }), 'Plan removed.');
        }
        if (b.hasAttribute('data-aed')) { box._edit = b.getAttribute('data-aed'); return paint(); }
        if (b.hasAttribute('data-acan')) { box._edit = null; return paint(); }
        if (b.hasAttribute('data-atg')) {
          var a0 = cache.ads.filter(function (x) { return x.id === b.getAttribute('data-atg'); })[0]; if (!a0) return;
          return after(DB.saveAd(Object.assign({}, a0, { active: !a0.active })), a0.active ? 'Ad switched off.' : 'Ad switched on.');
        }
        if (b.hasAttribute('data-adel')) {
          var a1 = cache.ads.filter(function (x) { return x.id === b.getAttribute('data-adel'); })[0]; if (!a1) return;
          if (!confirm('Delete the ad "' + a1.title + '"? This cannot be undone.')) return;
          return after(DB.deleteAd(a1.id), 'Ad deleted.');
        }
      });
      load();
    } };
  };
})(typeof self !== 'undefined' ? self : this);
