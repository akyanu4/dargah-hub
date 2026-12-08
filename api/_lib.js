/* Shared helpers for the alert functions. Files that start with an underscore are not public endpoints. */
const PROJECT = 'siddiqgulshan-25903';
const clean = (v) => String(v || '').replace(/[\s"']/g, '');

/* ---------- Firebase ID tokens ----------
   A caller's ID token is verified here before it is used for anything: RS256 signature against Google's published
   certificates, then issuer, audience and expiry. Without this step the token's own contents decide who the caller
   claims to be, which is not the same as who they are. */
const CERT_URL = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
let certCache = { at: 0, ttl: 0, certs: null };

async function googleCerts(fetchImpl) {
  const now = Date.now();
  if (certCache.certs && now - certCache.at < certCache.ttl) return certCache.certs;
  const r = await (fetchImpl || fetch)(CERT_URL);
  if (!r.ok) throw new Error('certs ' + r.status);
  const certs = await r.json();
  const maxAge = /max-age=(\d+)/.exec(r.headers.get('cache-control') || '');
  certCache = { at: now, ttl: maxAge ? Math.max(60, Number(maxAge[1])) * 1000 : 3600000, certs };
  return certs;
}

/* Verifies a Firebase ID token and returns { uid } or { error }. `certs` is the kid-to-certificate map from Google.
   Pure apart from the crypto: no network, so it can be tested with a locally generated key. */
function verifyIdToken(token, certs, nowMs, project) {
  const crypto = require('crypto');
  const parts = String(token || '').split('.');
  if (parts.length !== 3) return { error: 'malformed token' };
  let head, body;
  try {
    head = JSON.parse(Buffer.from(parts[0], 'base64url').toString());
    body = JSON.parse(Buffer.from(parts[1], 'base64url').toString());
  } catch (e) { return { error: 'malformed token' }; }
  if (head.alg !== 'RS256') return { error: 'unexpected algorithm' };
  const pem = certs && certs[head.kid];
  if (!pem) return { error: 'unknown signing key' };
  let okSig = false;
  try {
    const key = new crypto.X509Certificate(pem).publicKey;
    okSig = crypto.createVerify('RSA-SHA256').update(parts[0] + '.' + parts[1]).verify(key, Buffer.from(parts[2], 'base64url'));
  } catch (e) { return { error: 'signature could not be checked' }; }
  if (!okSig) return { error: 'bad signature' };
  const sec = Math.floor(nowMs / 1000), skew = 60;
  if (body.iss !== 'https://securetoken.google.com/' + project) return { error: 'wrong issuer' };
  if (body.aud !== project) return { error: 'wrong audience' };
  if (!(Number(body.exp) > sec - skew)) return { error: 'expired token' };
  if (!(Number(body.iat) <= sec + skew)) return { error: 'token issued in the future' };
  if (Number(body.auth_time) && Number(body.auth_time) > sec + skew) return { error: 'token issued in the future' };
  const uid = String(body.sub || body.user_id || '');
  if (!/^[A-Za-z0-9_-]{6,128}$/.test(uid)) return { error: 'no subject' };
  return { uid };
}

/* Is the caller a signed-in Dargah Hub admin? The token is verified first, then admins/<uid> is read with that same
   token, so the Firestore rule (a user may read only their own admin document) has to agree as well. */
async function adminCheck(req) {
  const m = /^Bearer (.+)$/.exec(req.headers.authorization || '');
  if (!m) return { ok: false, status: 401, error: 'Please sign in again.' };
  let v;
  try { v = verifyIdToken(m[1], await googleCerts(), Date.now(), PROJECT); }
  catch (e) { return { ok: false, status: 502, error: 'Could not check your sign-in. Try again.' }; }
  if (v.error) return { ok: false, status: 401, error: 'Please sign in again.' };
  try {
    const chk = await fetch(`https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/admins/${v.uid}`, { headers: { Authorization: 'Bearer ' + m[1] } });
    if (chk.status !== 200) return { ok: false, status: 403, error: 'Only the Dargah Hub admin can do this.' };
  } catch (e) { return { ok: false, status: 502, error: 'Could not check your admin access. Try again.' }; }
  return { ok: true, uid: v.uid };
}

const siteUrl = () => (process.env.SITE_URL || 'https://dargah-hub.vercel.app').replace(/\/$/, '');

/* Sends one push to everyone subscribed. Returns { id } on success or { error, status }. */
async function sendPush(title, message, path) {
  const appId = clean(process.env.ONESIGNAL_APP_ID), key = clean(process.env.ONESIGNAL_API_KEY);
  if (!appId || !key) return { status: 503, error: 'Alerts are not set up yet. Add ONESIGNAL_APP_ID and ONESIGNAL_API_KEY in Vercel settings, then redeploy.' };
  const send = async (segment) => {
    const r = await fetch('https://api.onesignal.com/notifications', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Key ' + key },
      body: JSON.stringify({ app_id: appId, target_channel: 'push', included_segments: [segment], headings: { en: title }, contents: { en: message }, url: siteUrl() + (path || '/#/offers') })
    });
    const j = await r.json().catch(() => ({}));
    return { r, j };
  };
  try {
    let { r, j } = await send('Subscribed Users');
    if (r.ok && !j.id) { const again = await send('Total Subscriptions'); if (again.r.ok && again.j.id) { r = again.r; j = again.j; } }
    if (!r.ok) return { status: 502, error: (j.errors && JSON.stringify(j.errors).slice(0, 200)) || 'OneSignal refused the alert.' };
    if (!j.id) return { status: 409, error: 'OneSignal accepted the request but nobody received it. ' + (j.errors ? 'OneSignal says: ' + JSON.stringify(j.errors).slice(0, 200) : 'No active subscription was found.') };
    return { id: j.id };
  } catch (e) { return { status: 502, error: 'Could not reach OneSignal. Try again.' }; }
}

/* Firestore REST values to plain JS. */
function decode(v) {
  if (!v || typeof v !== 'object') return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(decode);
  if ('mapValue' in v) { const o = {}; Object.entries(v.mapValue.fields || {}).forEach(([k, x]) => { o[k] = decode(x); }); return o; }
  return null;
}
async function runQuery(collection, filters, limit) {
  const where = filters.length === 1 ? filters[0] : { compositeFilter: { op: 'AND', filters } };
  const r = await fetch(`https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents:runQuery`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ structuredQuery: { from: [{ collectionId: collection }], where, limit: limit || 300 } })
  });
  if (!r.ok) throw new Error('Firestore ' + r.status);
  const rows = await r.json();
  return (Array.isArray(rows) ? rows : []).filter((x) => x.document).map((x) => { const o = decode({ mapValue: { fields: x.document.fields || {} } }); o.id = String(x.document.name || '').split('/').pop(); return o; });
}
const eq = (field, value) => ({ fieldFilter: { field: { fieldPath: field }, op: 'EQUAL', value: typeof value === 'boolean' ? { booleanValue: value } : { stringValue: String(value) } } });

module.exports = { PROJECT, clean, adminCheck, sendPush, runQuery, eq, siteUrl, verifyIdToken, googleCerts };
