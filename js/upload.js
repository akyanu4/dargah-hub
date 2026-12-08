/* Upload dargahs: a screen for the team member whose job is only adding and correcting dargah pages.
   It does one thing. There are no vendors, orders, offers or claims here, and nothing can be deleted.
   The limit is not this screen: firestore.rules allows a member with the 'dargahs' role to write dargah
   documents and nothing else, so the same person is refused elsewhere even if they reach another page. */
(function (root) {
  'use strict';
  var S = root.HubScreens = root.HubScreens || {}, DB = root.HubDB;
  function esc(s) { return root.HubApp ? root.HubApp.esc(s) : String(s == null ? '' : s); }
  function note(t, ok) { return '<div class="note ' + (ok ? 'ok' : 'err') + '" role="status">' + esc(t) + '</div>'; }

  S.adminupload = function () {
    return { title: 'Upload dargahs', html: '<div id="uv"><div class="box muted">Loading…</div></div>', bind: function (view) {
      var box = view.querySelector('#uv'), I = root.HubImport, pack = null, msg = '', mine = [];

      function tpl() {
        var blob = new Blob([I.DARGAH_TPL], { type: 'text/csv' });
        return URL.createObjectURL(blob);
      }
      function previewHtml() {
        if (!pack) return '';
        if (pack.errs && pack.errs.length) {
          return '<div class="box"><b>' + pack.errs.length + ' row' + (pack.errs.length === 1 ? '' : 's') + ' need fixing</b>' +
            '<p class="muted">Nothing has been uploaded. Correct these rows in your file and choose it again.</p>' +
            '<ul>' + pack.errs.slice(0, 25).map(function (e) { return '<li>' + esc(e) + '</li>'; }).join('') +
            '</ul>' + (pack.errs.length > 25 ? '<p class="muted">and ' + (pack.errs.length - 25) + ' more.</p>' : '') + '</div>';
        }
        var ds = pack.dargahs || [];
        if (!ds.length) return '<div class="box muted">That file has no dargah rows.</div>';
        var rows = root.NoorCore.findLookalikes(ds, mine);
        var fresh = rows.filter(function (r) { return !r.updates; }).length;
        var again = rows.length - fresh;
        var dup = rows.filter(function (r) { return r.lookalikes.length; });
        return '<div class="box"><b>Ready to upload: ' + rows.length + ' page' + (rows.length === 1 ? '' : 's') + '</b>' +
          '<div class="muted">' + fresh + ' new, ' + again + ' already listed (those will be updated).</div>' +
          (again ? '<div class="muted">A page whose keeper has taken it over is left alone, and told to you afterwards.</div>' : '') +
          (dup.length ? '<div class="note err"><b>Check these first: ' + dup.length + ' may already be listed under a different spelling</b>' +
            '<p>A page is matched by its name and city, so a different spelling adds a second page instead of correcting the first.</p>' +
            dup.map(function (r) {
              return '<div>“' + esc(r.name) + '”' + (r.city ? ', ' + esc(r.city) : '') + ' looks like ' +
                r.lookalikes.map(function (e) { return '“' + esc(e.name) + '”' + (e.city ? ', ' + esc(e.city) : ''); }).join(' or ') + '</div>';
            }).join('') +
            '<p>If it is the same place, copy the name and city exactly as they are listed. If it really is a different dargah, carry on.</p></div>' : '') +
          '<ul>' + rows.slice(0, 40).map(function (r) {
            return '<li>' + esc(r.name || r.id) + (r.city ? ' · ' + esc(r.city) : '') +
              (r.updates ? ' <span class="tag">update</span>' : ' <span class="tag v">new</span>') +
              (r.lookalikes.length ? ' <span class="tag">check</span>' : '') + '</li>';
          }).join('') + '</ul>' + (rows.length > 40 ? '<p class="muted">and ' + (rows.length - 40) + ' more.</p>' : '') +
          '<button class="btn full" type="button" id="ugo">Upload these ' + rows.length + ' page' + (rows.length === 1 ? '' : 's') + '</button>' +
          '<button class="btn ghost full" type="button" id="ucan">Choose a different file</button></div>';
      }
      function paint() {
        box.innerHTML = '<p><a href="#/admin"><b>‹ Back to admin</b></a></p><h1>Upload dargahs</h1>' +
          '<p class="muted">Add new dargah pages, or correct ones already listed, from a spreadsheet. This screen only adds and updates pages: it cannot remove one, and it cannot touch shops, orders or offers.</p>' + msg +
          '<div class="box"><b>How to do it</b><ol>' +
          '<li>Download the template below and open it in Excel or Google Sheets.</li>' +
          '<li>Fill one row per dargah. Only <b>dargah_name</b> is required; leave anything you do not know empty rather than guessing.</li>' +
          '<li>Save as CSV, then choose the file here. You will see what will change before anything is uploaded.</li>' +
          '</ol><a class="btn ghost full" download="dargah-template.csv" href="' + tpl() + '">Download the template</a></div>' +
          '<div class="box"><b>Please do not invent anything</b><p class="muted">Leave a phone number, address or detail empty if it is not confirmed. An empty field is better than a wrong one, and a visitor may travel a long way on what this page says. Put where the information came from in the <b>source</b> column.</p></div>' +
          '<label class="fld">Your CSV file<input id="uf" type="file" accept=".csv,text/csv"></label>' +
          previewHtml() +
          (mine.length ? '<p class="muted">' + mine.length + ' dargah pages are listed at the moment.</p>' : '');
        msg = '';
      }
      function load() {
        DB.adminRoles().then(function (roles) {
          var may = roles.indexOf('all') >= 0 || roles.indexOf('dargahs') >= 0;
          if (!may) {
            box.innerHTML = '<div class="box">This screen is for the team members who look after dargah pages. ' +
              (roles.length ? 'Your account does not have that job.' : '<a href="#/sell"><b>Sign in</b></a> with your team account.') + '</div>';
            return;
          }
          return DB.adminDargahs().catch(function () { return []; }).then(function (ds) { mine = ds; paint(); });
        }).catch(function (e) { box.innerHTML = '<div class="box">Could not load. ' + esc(e.message) + '</div>'; });
      }

      box.addEventListener('change', function (e) {
        if (e.target.id !== 'uf' || !e.target.files[0]) return;
        var fr = new FileReader();
        fr.onload = function () {
          var rows = I.csvParse(String(fr.result || ''));
          if (rows.length < 2) { pack = { errs: ['That file has no rows under the heading row.'] }; return paint(); }
          var head = rows[0].map(function (h) { h = h.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''); return I.ALIAS[h] || h; });
          if (head.indexOf('dargah_name') < 0) {
            pack = { errs: ['The heading row has no dargah_name column. This screen uploads dargah pages only, so a vendor or item file will not work here. Download the template to see the layout.'] };
            return paint();
          }
          pack = I.buildDargahPack(rows, head);
          paint();
        };
        fr.onerror = function () { pack = { errs: ['That file could not be read.'] }; paint(); };
        fr.readAsText(e.target.files[0]);
      });
      box.addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('button'); if (!b) return;
        if (b.id === 'ucan') { pack = null; return paint(); }
        if (b.id === 'ugo') {
          var ds = (pack && pack.dargahs) || []; if (!ds.length) return;
          if (!confirm('Upload ' + ds.length + ' dargah page' + (ds.length === 1 ? '' : 's') + '? Pages already listed will be updated with what is in your file.')) return;
          b.disabled = true; b.textContent = 'Uploading…';
          DB.adminImport({ vendors: [], products: [], dargahs: ds }).then(function (res) {
            var sk = (res && res.skipped) || [];
            pack = null;
            msg = note(ds.length - sk.length + ' page' + (ds.length - sk.length === 1 ? '' : 's') + ' uploaded.' +
              (sk.length ? ' ' + sk.length + ' left alone because a keeper has taken them over: ' + sk.join(', ') + '.' : ''), true);
            if (root.HubApp) root.HubApp.stale();
          }).catch(function (er) {
            msg = note(/permission/i.test(er.message || '') ? 'Your account is not allowed to upload dargah pages. Ask the Hub team to give your account the dargahs job.' : 'Could not upload. ' + (er.message || 'Check your connection and try again.'));
          }).then(load);
        }
      });
      load();
    } };
  };
})(typeof self !== 'undefined' ? self : this);
