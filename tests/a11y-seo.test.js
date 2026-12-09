'use strict';
/* Static guards for the accessibility and search work, so a later edit cannot quietly undo it.
   How the page actually behaves was checked in a browser (see docs/QA_TEST_PLAN.md); these tests check the source. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
const css = fs.readFileSync(__dirname + '/../css/app.css', 'utf8');
const app = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');

/* WCAG 2.1 relative luminance and contrast ratio. */
const lum = (hex) => {
  let h6 = hex.replace('#', '');
  if (h6.length === 3) h6 = h6.split('').map((c) => c + c).join('');   // #fff and #ffffff are the same colour
  const v = h6.match(/../g).map((h) => {
    const c = parseInt(h, 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
};
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const token = (name, block) => {
  const m = new RegExp('--' + name + ':(#[0-9a-f]{3,6})\\b').exec(block);
  assert.ok(m, 'missing token --' + name);
  return m[1];
};
const lightBlock = css.slice(0, css.indexOf('@media'));
const darkBlock = css.slice(css.indexOf('@media'));

test('contrast helper agrees with the WCAG reference values', () => {
  assert.equal(Math.round(ratio('#000000', '#ffffff')), 21);
  assert.equal(Math.round(ratio('#ffffff', '#ffffff')), 1);
  assert.ok(Math.abs(ratio('#767676', '#ffffff') - 4.54) < 0.05, 'the standard 4.5:1 grey');
});

test('light mode: body text and accent text reach 4.5:1 on both surfaces', () => {
  const bg = token('bg', lightBlock), panel = token('panel', lightBlock);
  for (const name of ['ink', 'muted', 'amber', 'amber-d', 'sage']) {
    const c = token(name, lightBlock);
    for (const [surface, hex] of [['page', bg], ['panel', panel]])
      assert.ok(ratio(c, hex) >= 4.5, `--${name} on the ${surface} is ${ratio(c, hex).toFixed(2)}:1`);
  }
});

test('light mode: white text on the primary button reaches 4.5:1', () => {
  assert.ok(ratio('#ffffff', token('amber', lightBlock)) >= 4.5);
});

test('dark mode: the same text colours reach 4.5:1', () => {
  const bg = token('bg', darkBlock), panel = token('panel', darkBlock);
  for (const name of ['ink', 'muted', 'amber', 'amber-d']) {
    const c = token(name, darkBlock);
    for (const hex of [bg, panel]) assert.ok(ratio(c, hex) >= 4.5, `--${name} is ${ratio(c, hex).toFixed(2)}:1`);
  }
});

test('the decorative amber is used only where it carries no meaning', () => {
  const uses = css.match(/[^;{}]*var\(--glow\)[^;{}]*/g) || [];
  assert.ok(uses.length > 0);
  for (const u of uses) assert.doesNotMatch(u, /^color:|outline/, 'the bright amber must not be used for text or focus rings: ' + u);
});

test('a keyboard user can skip the navigation, and the link is hidden until it is focused', () => {
  assert.match(html, /<a class="skip" href="#app">/);
  assert.ok(html.indexOf('class="skip"') < html.indexOf('<header'), 'the skip link must come first in the page');
  assert.match(css, /\.skip\{[^}]*left:-9999px/);
  assert.match(css, /\.skip:focus\{left:0\}/);
});

test('every control reachable by keyboard shows a focus ring', () => {
  const m = /([^\n{]*):focus-visible[^{]*\{outline:3px solid/.exec(css);
  assert.ok(m, 'no focus-visible rule');
  const rule = css.slice(css.indexOf('a:focus-visible'), css.indexOf('{outline:3px'));
  for (const sel of ['button', 'input', 'select', 'textarea']) assert.ok(rule.includes(sel + ':focus-visible'), sel + ' has no focus ring');
});

test('the page announces one route change rather than every redraw', () => {
  assert.doesNotMatch(html, /<main[^>]*aria-live/, 'a live region over all of main reads out every redraw');
  assert.match(html, /id="ann"[^>]*role="status"[^>]*aria-live="polite"/);
  assert.match(app, /ann.*textContent/);
});

test('the current page is marked in the navigation for screen readers', () => {
  assert.match(app, /setAttribute\('aria-current', 'page'\)/);
  assert.match(app, /removeAttribute\('aria-current'\)/);
});

test('the browser tab title names the page, not only the site', () => {
  assert.match(app, /document\.title = \(home \? '' : title \+ ' · '\) \+ D\.platform\.name/);
});

test('sharing and search metadata is present and points at real files', () => {
  for (const tag of ['og:image', 'og:url', 'og:site_name', 'twitter:card', 'canonical']) assert.ok(html.includes(tag), tag);
  const img = /og:image" content="([^"]+)"/.exec(html)[1];
  assert.ok(fs.existsSync(__dirname + '/../' + img.replace(/^\//, '')), 'og:image must exist: ' + img);
});

test('robots.txt and sitemap.xml exist, agree with each other and list only real files', () => {
  const robots = fs.readFileSync(__dirname + '/../robots.txt', 'utf8');
  const sitemap = fs.readFileSync(__dirname + '/../sitemap.xml', 'utf8');
  const smUrl = /Sitemap: (\S+)/.exec(robots)[1];
  assert.match(robots, /Disallow: \/api\//, 'the API routes should not be crawled');
  for (const loc of sitemap.match(/<loc>([^<]+)<\/loc>/g).map((x) => x.replace(/<\/?loc>/g, ''))) {
    assert.ok(loc.startsWith(new URL(smUrl).origin), loc + ' is on another host than the sitemap');
    const file = new URL(loc).pathname.replace(/^\//, '') || 'index.html';
    assert.ok(fs.existsSync(__dirname + '/../' + file), loc + ' has no file');
  }
});

test('images below the first screen are lazily loaded', () => {
  const imgs = (app + fs.readFileSync(__dirname + '/../js/sell.js', 'utf8')).match(/<img[^>]*/g) || [];
  const unset = imgs.filter((t) => !/loading="(lazy|eager)"|fetchpriority="high"/.test(t));
  assert.deepEqual(unset, [], 'these images make no loading choice: ' + unset.join(' | '));
});

/* The Roman Urdu toggle. Text with no Roman Urdu must fall back to English so a part-translated
   screen reads in English rather than showing blanks. */
test('the language layer falls back to English and keeps the choice on the device', () => {
  const l = fs.readFileSync(__dirname + '/../js/lang.js', 'utf8');
  assert.match(l, /lang === 'ur' && ur \? ur : en/, 'missing Roman Urdu must fall back to English');
  assert.match(l, /localStorage\.setItem\(KEY, l\)/);
  assert.match(l, /HubApp\.route\(\)/, 'switching must redraw the screen');
  assert.match(l, /data-lang/);
});
test('every screen file that translates text defines its own helper, so none calls a missing one', () => {
  for (const f of ['js/app.js', 'js/orders.js', 'js/offers.js', 'js/dargahs.js', 'js/engage.js', 'js/account.js']) {
    const s = fs.readFileSync(__dirname + '/../' + f, 'utf8');
    if (/\bTR\(/.test(s)) assert.match(s, /function TR\(en, ur\)/, f + ' uses TR without defining it');
  }
});
test('the translation helper is never confused with another name already in use', () => {
  /* app.js already had a variable called T for the tools module; the language helper must not shadow it. */
  const a = fs.readFileSync(__dirname + '/../js/app.js', 'utf8');
  assert.match(a, /var T = root_tools\(\)/);
  assert.ok(!/function T\(en, ur\)/.test(a), 'the language helper must not be named T in app.js');
});
test('lang.js is served and cached by the service worker', () => {
  assert.match(fs.readFileSync(__dirname + '/../index.html', 'utf8'), /js\/lang\.js/);
  assert.match(fs.readFileSync(__dirname + '/../sw.js', 'utf8'), /js\/lang\.js/);
});
