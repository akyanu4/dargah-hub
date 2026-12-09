/* Reading language for Dargah Hub: English or Roman Urdu.
   HubLang.lang()        -> 'en' or 'ur'
   HubLang.set(l)        -> saves it and redraws the screen
   HubLang.T(en, ur)     -> the text in the chosen language. With no Roman Urdu given it returns the English, so a
                            screen that has not been translated yet reads in English rather than breaking.
   HubLang.switchHtml()  -> the English | Roman Urdu switch (buttons carry data-lang)
   A click on any [data-lang] button anywhere switches the language.

   Roman Urdu here is the Hyderabadi spelling people actually read: dargah, ziyarat, urs, mehfil, sajjada nasheen.
   Names of people and places are never translated, and nor is anything a vendor or a dargah typed in themselves. */
(function (root) {
  'use strict';
  var doc = root.document; if (!doc) return;
  var KEY = 'hub_lang', lang = 'en';
  try { lang = localStorage.getItem(KEY) === 'ur' ? 'ur' : 'en'; } catch (e) {}

  var H = root.HubLang = {
    lang: function () { return lang; },
    is: function (l) { return lang === l; },
    T: function (en, ur) { return lang === 'ur' && ur ? ur : en; },
    set: function (l) {
      l = l === 'ur' ? 'ur' : 'en'; if (l === lang) return; lang = l;
      try { localStorage.setItem(KEY, l); } catch (e) {}
      doc.documentElement.setAttribute('data-lang', l);
      try { root.dispatchEvent(new CustomEvent('hublang', { detail: l })); } catch (e) {}
      if (root.HubApp && root.HubApp.route) root.HubApp.route();
    },
    switchHtml: function (style) {
      return '<div class="lsw" role="group" aria-label="' + H.T('Language', 'Zabaan') + '"' + (style ? ' style="' + style + '"' : '') +
        '><button type="button" data-lang="en"' + (lang === 'en' ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"') + '>English</button>' +
        '<button type="button" data-lang="ur"' + (lang === 'ur' ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"') + '>Roman Urdu</button></div>';
    }
  };
  doc.documentElement.setAttribute('data-lang', lang);

  var css = doc.createElement('style');
  css.textContent = '.lsw{display:inline-flex;border:1px solid var(--line);border-radius:999px;padding:2px;background:var(--panel)}' +
    '.lsw button{border:0;background:none;color:var(--ink);font:inherit;font-size:12.5px;font-weight:600;padding:5px 12px;border-radius:999px;cursor:pointer}' +
    '.lsw button.on{background:var(--amber);color:#fff}' +
    '.lswbar{display:flex;justify-content:flex-end;align-items:center;gap:8px;margin:0 0 10px}' +
    '.lswbar span{font-size:12px;color:var(--muted)}';
  doc.head.appendChild(css);

  /* The bottom navigation is written into index.html, so its labels are swapped here rather than redrawn.
     "Home" and "Dargah" are the words people use in both languages and stay as they are. */
  var NAV = { home: ['Home', 'Home'], dargahs: ['Dargahs', 'Dargahein'], shop: ['Shop', 'Dukan'], tools: ['Tools', 'Ibadat'], more: ['More', 'Mazeed'] };
  function paintNav() {
    var links = doc.querySelectorAll('.nav a[data-n]');
    for (var i = 0; i < links.length; i++) {
      var k = links[i].getAttribute('data-n'), sp = links[i].querySelector('span');
      if (sp && NAV[k]) sp.textContent = H.T(NAV[k][0], NAV[k][1]);
    }
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', paintNav); else paintNav();
  root.addEventListener('hublang', paintNav);

  doc.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-lang]'); if (!b) return;
    e.preventDefault();
    H.set(b.getAttribute('data-lang'));
  });
})(typeof self !== 'undefined' ? self : this);
