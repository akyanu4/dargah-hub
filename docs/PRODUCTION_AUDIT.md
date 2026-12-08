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
| 6 | Medium | Orders | `get` is public by id. Create is open with no rate limit or App Check. Items and totals are not checked against prices. | Order spam; wrong totals recorded. | Every line is now checked against the vendor's current prices and the order's own total, and the vendor is shown what does not add up before they confirm. Rules cannot loop over an array, so prevention needs App Check (owner) or an API endpoint. | Config and Code | Checks fixed on branch; App Check open |
| 7 | Medium | Leads and reports | Open create with no rate limit. | Spam in the admin inbox. | App Check; length limits already exist. | Config | Open: owner only |
| 8 | Medium | Roles | Only `admins` exists, every admin could do everything. No audit log. | No trace of who approved or deleted what, and no way to let somebody upload dargahs without giving them the whole site. | Append-only `auditLog` with a viewer, plus roles (`dargahs`, `shop`, `offers`, `ads`, `all`) enforced in the rules. Deleting anything and approving a claim need the whole job. | Code | Fixed on branch |
| 9 | Medium | Demo data | `data/products.json` (14), `vendors.json` (6), `ads.json` (2) are all `sample: true`. | Visitors see fake shops and ads. | Hide samples in production, then remove after owner approval. | Code and Manual | Hidden in app on branch; files remain; live `Test-` vendors await owner approval |
| 10 | Low | Headers | No HSTS, no CSP. | Weaker browser protection. | HSTS added. CSP added as **Report-Only**; enforce after a preview-deploy check. | Config | Partly fixed |
| 11 | Low | API auth | `adminCheck` decoded the token without verifying the signature, and relied on Firestore's own verified read of `admins/<uid>`. Safe but fragile. | Latent. | Now verifies RS256 against Google's certificates plus issuer, audience and expiry, and still does the Firestore read. | Code | Fixed on branch, tested |
| 12 | Low | Legal (WhatsApp number now set) | `privacy.html` and `terms.html` are detailed drafts, each about 3,000 words, both marked as awaiting a lawyer. An earlier line count made them look like 5 and 7 lines, which was wrong. Push notifications are not mentioned in the privacy page. WhatsApp number in `platform.json` is empty. | Not ready for listing fees, ads or a store listing. | Legal review. Owner supplies contact details. | Manual | Open |
| 13 | Info | XSS | Rendering goes through an `esc()` helper and a `safeUrl()` check for links. No unescaped user value found in the files read. | None found. | Kept. New admin-entered content (ads, plans) is escaped on render and bounded in the rules. | Code | Partial review |
| 14 | Info | Privacy | Prayer, tasbeeh, location and Qibla data stay on the phone. Location is used only in the browser. | None. | Keep. Never send these to the backend. | n/a | Verified in files read |

## Not verified
Real Firestore rules behaviour (needs the Firebase emulator, which this environment cannot download), real push delivery, real phones, the Android build, load behaviour, and any production data. The test-data cleanup needs an admin sign-in and has not been run.


## Added after the first audit
| # | Sev | Module | Finding | Fix | Status |
|---|---|---|---|---|---|
| 15 | High | Accessibility | The light-mode amber failed WCAG contrast as text (2.71:1) and as the primary button background with white text (2.95:1), against 4.5:1 needed. | An accessible amber for text and buttons, with a separate decorative token where colour carries no meaning. | Fixed on branch, tested |
| 16 | Medium | Accessibility | `aria-live="polite"` sat on the whole of `main`, so a screen reader read out every redraw of every list. | One short announcement per route in a dedicated live region, plus per-page titles and `aria-current` in the nav. | Fixed on branch, tested |
| 17 | Medium | Offers | A code could be minted for any week, including past and future ones. | Codes can only be created during their own India-time week. | Fixed on branch, rules not run |
| 18 | Low | Verification | An impossible stored date (`2026-13-45`) rolled over into a valid one and read as a current check. | Dates must round-trip; anything else counts as never checked. | Fixed on branch, tested |
