'use strict';
/* Tests api/_lib.js verifyIdToken against tokens signed with a locally generated key and a self-signed certificate.
   Nothing here talks to Google: the certificate map is passed in, which is how the function is written. */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { verifyIdToken } = require('../api/_lib.js');

const PROJECT = 'siddiqgulshan-25903';
const KID = 'testkid';

/* One RSA key with a self-signed certificate, which is the shape Google publishes. */
function makeKey() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dh-key-'));
  const keyPath = path.join(dir, 'k.pem');
  const certPath = path.join(dir, 'c.pem');
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', keyPath, '-out', certPath, '-days', '2', '-subj', '/CN=test'], { stdio: 'ignore' });
  return { privateKey: fs.readFileSync(keyPath, 'utf8'), cert: fs.readFileSync(certPath, 'utf8') };
}
const KEY = makeKey();
const CERTS = { [KID]: KEY.cert };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

function sign(claims, over) {
  const o = over || {};
  const sec = Math.floor(Date.now() / 1000);
  const head = b64(Object.assign({ alg: 'RS256', kid: KID }, o.head || {}));
  const body = b64(Object.assign({ iss: 'https://securetoken.google.com/' + PROJECT, aud: PROJECT, sub: 'admin1234567', iat: sec, exp: sec + 3600 }, claims || {}));
  if (o.unsigned) return head + '.' + body + '.' + Buffer.from('nope').toString('base64url');
  const sig = crypto.createSign('RSA-SHA256').update(head + '.' + body).sign(o.key || KEY.privateKey).toString('base64url');
  return head + '.' + body + '.' + sig;
}
const check = (token) => verifyIdToken(token, CERTS, Date.now(), PROJECT);

test('a properly signed, current token returns its subject as the uid', () => {
  assert.deepEqual(check(sign()), { uid: 'admin1234567' });
});

test('a token with a valid shape but a forged signature is refused', () => {
  const r = check(sign({}, { unsigned: true }));
  assert.ok(r.error, 'must not return a uid');
  assert.equal(r.uid, undefined);
});

test('a token signed with the wrong key is refused', () => {
  const other = makeKey();
  assert.ok(check(sign({}, { key: other.privateKey })).error);
});

test('the main attack this guards against: claiming an admin uid in the payload', () => {
  /* Before the signature was checked, the uid came straight out of the unverified payload. */
  const forged = b64({ alg: 'RS256', kid: KID }) + '.' + b64({ iss: 'https://securetoken.google.com/' + PROJECT, aud: PROJECT, sub: 'realadmin99', exp: Math.floor(Date.now() / 1000) + 3600 }) + '.' + Buffer.from('x').toString('base64url');
  const r = check(forged);
  assert.ok(r.error); assert.equal(r.uid, undefined);
});

test('an expired token is refused', () => {
  const sec = Math.floor(Date.now() / 1000);
  assert.match(check(sign({ iat: sec - 7200, exp: sec - 3600 })).error, /expired/);
});

test('a token for another Firebase project is refused', () => {
  assert.match(check(sign({ aud: 'someone-else' })).error, /audience/);
  assert.match(check(sign({ iss: 'https://securetoken.google.com/someone-else' })).error, /issuer/);
});

test('a token signed with an unknown key id is refused', () => {
  const t = sign({}, { head: { kid: 'notmine' } });
  assert.match(check(t).error, /unknown signing key/);
});

test('alg none and other algorithm swaps are refused', () => {
  for (const alg of ['none', 'HS256', 'RS512']) assert.match(check(sign({}, { head: { alg } })).error, /algorithm/, alg);
});

test('malformed input is refused rather than throwing', () => {
  for (const t of ['', null, undefined, 'abc', 'a.b', 'a.b.c.d', '....', '{}.{}.{}']) {
    const r = check(t);
    assert.ok(r.error, JSON.stringify(t));
  }
});

test('a token with no usable subject is refused', () => {
  assert.ok(check(sign({ sub: '' })).error);
  assert.ok(check(sign({ sub: 'ab' })).error, 'too short to be a Firebase uid');
  assert.ok(check(sign({ sub: 'has spaces and/slashes' })).error, 'must not be usable as a path segment');
});

test('a uid cannot carry a path traversal into the admins collection', () => {
  assert.ok(check(sign({ sub: '../../admins/someone' })).error);
});

/* The daily alert and the app must agree on which Thursday the offer week is. */
const { ymd, istDay } = require('../api/_hijri.js');
const Core = require('../js/core.js');
test('the alert job and the app name the same offer week on every Thursday for two years', () => {
  let thursdays = 0;
  for (let ms = Date.UTC(2026, 0, 1); ms < Date.UTC(2028, 0, 1); ms += 3600000) {
    const day = istDay(ms);
    if (day.getUTCDay() !== 4) continue;
    if (Core.offerWeekKey(ms) !== ymd(day)) assert.fail('mismatch at ' + new Date(ms).toISOString() + ': ' + Core.offerWeekKey(ms) + ' vs ' + ymd(day));
    thursdays++;
  }
  assert.ok(thursdays > 2000, 'should have checked many Thursday hours, got ' + thursdays);
});
test('on days that are not Thursday in India the app week never equals the India day, so no offers alert fires', () => {
  for (let ms = Date.UTC(2026, 10, 1); ms < Date.UTC(2027, 1, 1); ms += 3600000) {
    const day = istDay(ms);
    if (day.getUTCDay() === 4) continue;
    assert.notEqual(Core.offerWeekKey(ms), ymd(day));
  }
});
