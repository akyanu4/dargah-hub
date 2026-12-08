# Dargah Hub: production audit

Date: 2026-12-07. Branch: `production-hardening` (not merged, not deployed).
Scope read in full: `firestore.rules`, `api/*.js`, `vercel.json`, `index.html`, `js/core.js`, `js/offers.js`, `js/db.js` (claims, offers, weeks), `js/dargahs.js`, `js/sell.js` (admin and claims sections), `js/app.js` (rendering, URL handling), `data/*.json`, `LAUNCH.md`. Read only in part: `js/orders.js`, `js/engage.js`, `js/account.js`, `js/moonsight.js`, `SETUP-VENDORS.md`, `privacy.html`, `terms.html`. Findings about those are marked "partial".

## Architecture (verified)
- Static site, no build step, no `package.json` before this branch. Hash routing.
- Firebase Auth and Firestore (project `siddiqgulshan-25903`, shared with Noor, which uses the Realtime Database).
- Four Vercel functions: `notify` (admin push), `events-alert` (daily cron, 04:30 UTC), `_lib`, `_hijri`. Push is OneSignal.
- Admins are documents `admins/<uid>` created by hand in the Firebase console.
- **Pushing to `main` deploys production.** All work here stays on a branch.
- Before this branch there were no automated tests and no CI.

## Findings
Type: **Code**, **Config** (owner changes a setting), **Manual** (owner does it outside the repo).

| # | Sev | Module | Finding | Business impact | Fix | Type | Status |
|---|---|---|---|---|---|---|---|
| 1 | High | Dargah keeper edits | A keeper could write any value to `confirmed` and `lastVerified`. | A page can show "Confirmed by the dargah" with a fake date. | Constrain: `confirmed` must be `true`, `lastVerified` at most 10 chars. | Code | Fixed on branch, rules not yet published |
| 2 | High | Claims | No evidence, no role, and unlimited claims per person per page. | Admin approves on thin information; claim spam. | Required role from a list, optional https evidence link, fixed document id per person and page. | Code | Fixed on branch, rules not yet published |
| 3 | Medium | Weekly offers | Weeks used the phone's local time zone. A week is meant to be Thursday to Thursday India time. | Offers open or expire at the wrong moment for people abroad. | One India-time function (`NoorCore.offerWeekKey`) used by client and cron. | Code | Fixed and tested |
| 4 | Medium | Offers (rules) | `week` is not validated as a Thursday. A vendor could post to an odd date. | Offers that never show or never expire. | Validate in rules and admin approval. | Code | Fixed on branch (rules not run or published) |
| 5 | Medium | Redemptions | Codes are consumed only when the vendor updates the redemption. One code can be attached to more than one order. A buyer can create many codes per offer. | Duplicate discounts. | Server-side single-use check; one code per person per offer. | Code | Open (Phase 2/3) |
| 6 | Medium | Orders | `get` is public by id. Create is open with no rate limit or App Check. Items and totals are not checked against prices. | Order spam; wrong totals recorded. | Turn on App Check (Config), validate items against products in rules where feasible. | Config and Code | Open |
| 7 | Medium | Leads and reports | Open create with no rate limit. | Spam in the admin inbox. | App Check; length limits already exist. | Config | Open |
| 8 | Medium | Roles | Only `admins` exists. No audit log of admin actions. | No trace of who approved or deleted what. | `auditLog` collection written by admin actions. | Code | Fixed on branch (no viewer screen yet) |
| 9 | Medium | Demo data | `data/products.json` (14), `vendors.json` (6), `ads.json` (2) are all `sample: true`. | Visitors see fake shops and ads. | Hide samples in production, then remove after owner approval. | Code and Manual | Hidden in app on branch; files remain; live `Test-` vendors await owner approval |
| 10 | Low | Headers | No HSTS, no CSP. | Weaker browser protection. | HSTS added. CSP added as **Report-Only**; enforce after a preview-deploy check. | Config | Partly fixed |
| 11 | Low | API auth | `adminCheck` decodes the token without verifying the signature, and relies on Firestore's own verified read of `admins/<uid>`. Safe today, fragile if the code changes. | Latent. | Verify with Google's public keys, or call `accounts:lookup`. | Code | Open |
| 12 | Low | Legal | `privacy.html` (5 lines) and `terms.html` (7 lines) are short. WhatsApp number in `platform.json` is empty. | Not ready for listing fees, ads or a store listing. | Legal review. Owner supplies contact details. | Manual | Open |
| 13 | Info | XSS | Rendering goes through an `esc()` helper and a `safeUrl()` check for links. No unescaped user value found in the files read. | None found. | Keep; add a test that fails on new unescaped sinks. | Code | Partial review |
| 14 | Info | Privacy | Prayer, tasbeeh, location and Qibla data stay on the phone. Location is used only in the browser. | None. | Keep. Never send these to the backend. | n/a | Verified in files read |

## Not verified
Real Firestore rules behaviour (needs the Firebase emulator, which this environment cannot download), real push delivery, real phones, the Android build, load behaviour, and any production data. The test-data cleanup needs an admin sign-in and has not been run.
