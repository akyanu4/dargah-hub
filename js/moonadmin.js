/* Moon sighting, for the team members who look after dargah pages.
   Urs and other dates on a dargah page are Hijri dates. The app works them out from the built-in Umm al-Qura
   calendar, which can fall a day or two away from what the moon committee announces in Hyderabad. Rather than ask
   for an abstract "shift", this screen asks for the thing the admin actually knows: the day the new month began.
   The shift is worked out from that (NoorCore.shiftForMonthStart) and saved for everyone. */
(function (root) {
  'use strict';
  var S = root.HubScreens = root.HubScreens || {}, DB = root.HubDB;
  function esc(s) { return root.HubApp ? root.HubApp.esc(s) : String(s == null ? '' : s); }
  function C() { return root.NoorCore; }
  function note(t, ok) { return '<div class="note ' + (ok ? 'ok' : 'err') + '" role="status">' + esc(t) + '</div>'; }
  var MONTHS = ['Muharram', 'Safar', 'Rabi al-Awwal', 'Rabi al-Thani', 'Jumada al-Ula', 'Jumada al-Akhirah', 'Rajab', 'Shaban', 'Ramadan', 'Shawwal', 'Dhul Qadah', 'Dhul Hijjah'];
  function hname(h) { return h ? h.d + ' ' + (MONTHS[h.m - 1] || h.m) + ' ' + h.y : '—'; }
  /* Noon India time on a given "YYYY-MM-DD", which is the instant the calendar is read at. */
  function noonIST(ymd) { var p = String(ymd).split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2], 6, 30, 0); }

  S.adminmoon = function () {
    return { title: 'Moon sighting', html: '<div id="mv"><div class="box muted">Loading…</div></div>', bind: function (view) {
      var box = view.querySelector('#mv'), msg = '', cur = null, chosen = '';

      function todayReads(shift, auto) {
        if (auto && root.HubMoonSight) { try { var a = root.HubMoon.parts(new Date()); if (a) return hname(a) + ' (predicted from the moon)'; } catch (e) {} }
        return hname(C().hijriUnderShift(Date.now(), shift || 0));
      }
      function paint() {
        var auto = cur ? cur.auto !== false : true, off = cur && typeof cur.offset === 'number' ? cur.offset : 0;
        var startNow = C().istToday(Date.now());
        box.innerHTML = '<p><a href="#/admin"><b>‹ Back to admin</b></a></p><h1>Moon sighting</h1>' +
          '<p class="muted">Urs and other dates on a dargah page follow the Hijri calendar. The app works the month out from the moon, but the committee in Hyderabad may announce a different day. When they do, set it here and every dargah page, every Urs date and every alert follows it.</p>' + msg +
          '<div class="box"><b>Right now</b><div>Today reads as <b>' + esc(todayReads(off, auto)) + '</b></div>' +
          '<div class="muted">' + (auto ? 'Working the month out from the moon automatically.' : 'Using a fixed shift of ' + off + ' day' + (Math.abs(off) === 1 ? '' : 's') + '.') + '</div></div>' +

          '<form class="box" id="mstart"><b>The month began on</b>' +
          '<p class="muted">Enter the day the new Hijri month was announced in Hyderabad. The first day of the month, not the evening the moon was seen.</p>' +
          '<label class="fld">Day the month began<input type="date" id="msd" value="' + esc(chosen || '') + '" max="' + esc(C().istToday(Date.now() + 40 * 86400000)) + '"></label>' +
          '<div id="mspv" class="muted"></div>' +
          '<button class="btn full" type="submit">Use this day</button></form>' +

          '<form class="box" id="mauto"><b>Back to automatic</b>' +
          '<p class="muted">Let the app work the month out from the moon again. Use this at the start of a month when no announcement has been made yet.</p>' +
          '<button class="btn ghost full" type="submit"' + (auto ? ' disabled' : '') + '>' + (auto ? 'Already automatic' : 'Switch back to automatic') + '</button></form>' +
          '<p class="muted">Today in Hyderabad is ' + esc(startNow) + '. This setting is shared: it changes what everyone sees.</p>';
        preview();
      }
      function preview() {
        var el = box.querySelector('#mspv'), v = (box.querySelector('#msd') || {}).value || '';
        if (!el) return;
        if (!v) { el.textContent = ''; return; }
        var sh = C().shiftForMonthStart(noonIST(v));
        if (sh === null) {
          el.innerHTML = '<span class="tag">Check this</span> That day is more than two days from where the calendar puts the start of a month. Check the date before saving.';
          return;
        }
        el.innerHTML = 'Today would read as <b>' + esc(hname(C().hijriUnderShift(Date.now(), sh))) + '</b>' + (sh === 0 ? ', which is what the calendar already says.' : '.');
      }
      function after(p, text) { return p.then(function () { msg = note(text, true); }).catch(function (e) { msg = note(/permission/i.test(e.message || '') ? 'Your account is not allowed to change this. Ask the Hub team to add the dargahs job to your account.' : 'Could not save. ' + (e.message || 'Try again.')); }).then(load); }

      box.addEventListener('input', function (e) { if (e.target.id === 'msd') { chosen = e.target.value; preview(); } });
      box.addEventListener('submit', function (e) {
        e.preventDefault();
        if (e.target.id === 'mstart') {
          var v = (box.querySelector('#msd') || {}).value || '';
          if (!v) { msg = note('Choose the day the month began.'); return paint(); }
          var sh = C().shiftForMonthStart(noonIST(v));
          if (sh === null) { msg = note('That day is more than two days from where the calendar puts the start of a month. Check the date.'); return paint(); }
          if (!confirm('Set the month to have begun on ' + v + '? Every dargah page, Urs date and alert follows this, for everyone.')) return;
          if (root.HubMoon) root.HubMoon.set(sh, false);
          return after(DB.saveHijri(sh, false), 'Saved. Urs dates and alerts now follow this.');
        }
        if (e.target.id === 'mauto') {
          if (!confirm('Go back to working the month out from the moon automatically?')) return;
          if (root.HubMoon) root.HubMoon.set(0, true);
          return after(DB.saveHijri(0, true), 'Back to automatic.');
        }
      });
      function load() {
        DB.adminRoles().then(function (roles) {
          if (!(roles.indexOf('all') >= 0 || roles.indexOf('dargahs') >= 0)) {
            box.innerHTML = '<div class="box">This screen is for the team members who look after dargah pages. ' +
              (roles.length ? 'Your account does not have that job.' : '<a href="#/sell"><b>Sign in</b></a> with your team account.') + '</div>';
            return;
          }
          return DB.getHijri().catch(function () { return null; }).then(function (h) { cur = h || (root.HubMoon ? { offset: root.HubMoon.offset, auto: root.HubMoon.auto } : null); paint(); });
        }).catch(function (e) { box.innerHTML = '<div class="box">Could not load. ' + esc(e.message) + '</div>'; });
      }
      load();
    } };
  };
})(typeof self !== 'undefined' ? self : this);
