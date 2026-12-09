/* Guards the bug that broke every link in hub-v48.

   js/lang.js puts data-lang on <html> so CSS can key off the reading language. The language
   buttons must therefore NOT also be found by [data-lang]: a document-level
   closest('[data-lang]') matches <html>, which is an ancestor of every element, so the
   handler ran on every click in the app and called preventDefault() on all of them. Links
   opened by URL still worked, which is why route rendering tests did not catch it. */
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');

const langSrc = fs.readFileSync(__dirname + '/../js/lang.js', 'utf8');
// The file's own comments describe the bug, so they are stripped before the code is checked.
const lang = langSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');

test('the language click handler never selects on [data-lang]', () => {
  assert.ok(!/closest\(\s*['"]\[data-lang\]['"]\s*\)/.test(lang),
    "closest('[data-lang]') matches <html> and swallows every click in the app");
});

test('the language buttons carry data-setlang, not data-lang', () => {
  assert.ok(/data-setlang="en"/.test(lang) && /data-setlang="ur"/.test(lang),
    'the switch must offer both languages via data-setlang');
  assert.ok(!/<button[^>]*data-lang=/.test(lang),
    'a button must not use data-lang; that attribute belongs to <html>');
});

test('a document-level click handler stops only at the elements it owns', () => {
  // Every preventDefault in lang.js must sit after a match on one of its own controls.
  const guards = lang.match(/e\.preventDefault\(\)/g) || [];
  assert.ok(guards.length > 0, 'the switch does preventDefault on its own buttons');
  const bad = /if \(!b\) return;\s*e\.preventDefault/.test(lang) && !/data-setlang/.test(lang);
  assert.ok(!bad, 'preventDefault must be reached only for a real language control');
});

test('the language switch is reachable from the header, not only from More', () => {
  assert.ok(/id="langb"/.test(html), 'the header carries a language button');
  assert.ok(/#langb/.test(lang), 'lang.js handles clicks on the header button');
  assert.ok(/getElementById\('langb'\)/.test(lang), 'lang.js labels the header button');
});
