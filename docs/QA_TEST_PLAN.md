# QA test plan

## Automated (run: `npm test`, Node 18+). 83 tests, all passing.
| File | Covers | Kind |
|---|---|---|
| `tests/core.test.js` | Qibla bearing and distance, compass heading, prayer times (order, Hanafi vs Shafi, a DST city), offer weeks (India time, the Wed/Thu boundary, month, year and leap-year ends, any phone time zone, expiry, the Thursday check), order line and total checks, verification ages and India date stamps, ad date windows, plan cleaning | Executed, real logic |
| `tests/orders-codes.test.js` | One offer code cannot reach two orders; a refused order writes nothing; missing, spent and multi-vendor cases | Executed against the mock back end, which mirrors the live transaction |
| `tests/api-auth.test.js` | Firebase ID token verification with locally signed tokens: good token, forged signature, wrong key, **claimed admin uid**, expiry, wrong project, unknown key id, `alg` swaps, malformed input, path traversal in the subject. Also that the alert job and the app agree on every Thursday for two years | Executed, real crypto |
| `tests/a11y-seo.test.js` | WCAG contrast for every text colour on both surfaces in light and dark mode, white on the primary button, skip link, focus rings, the live region, `aria-current`, page titles, sharing metadata, robots and sitemap agreement, image loading | Executed; the contrast helper is itself checked against known WCAG values |
| `tests/rules-static.test.js` | Text checks on `firestore.rules`, `vercel.json`, the audit-log wiring and the demo-data flags | Executed, **static only** |

## Not yet automated (planned)
- Rules emulator tests (`@firebase/rules-unit-testing`): keeper cannot change `ownerUid`/`hidden`/`name`; claim duplicate denied; non-Thursday week denied; redemption double use denied. **Not executed**; needs the emulator.
- Browser checks done by hand with Playwright, not yet automated: every main route loads with no page errors; the admin audit log, the verification due-list and "record a check"; adding a listing plan and seeing it on the Join page; adding a sponsored slot and seeing it labelled Sponsored on the home page; skip link, focus ring and announcement behaviour. These ran against the mock back end because this environment cannot reach Firebase.
- API tests for `events-alert` planning with a fixed date.

## Manual checks on a real phone (owner)
Qibla compass on Android and iPhone; prayer times in two cities; install as app; push permission and one test alert; offer save and show-code flow across a Wednesday/Thursday change; claim submission and admin approval.


## End-to-end run on the live site, 2026-12-07 (after the rules were published)

Done through the app in a browser, signed in as the full admin. No production record was created, changed or
deleted: the cart item and followed page used for testing were device-local and have been cleared.

| Check | Result |
|---|---|
| 20 routes load (public pages, tools, account pages, admin) | All render, no page errors |
| All 6 Tools links and all 13 More links followed | Every one resolves; no broken link |
| `privacy.html`, `terms.html`, manifest, both icons | All 200 |
| Roles are live and backwards compatible | My admin record has **no** `roles` field, and reads of dargahs, vendors, orders, claims, the audit log and ads all succeed — so the default to the whole job works in the published rules |
| All 8 admin tabs | Each loads real data: 6 vendors, 6 orders, 34 dargahs, 1 claim, empty states elsewhere |
| Upload dargahs: a vendor file | Refused, with no upload button offered |
| Upload dargahs: a row with latitude 99 | Listed as a numbered row to fix, no upload offered |
| Upload dargahs: a valid file | Preview shown; **nothing uploaded** |
| Shop: browse, open a product, add to cart | Works |
| Checkout with an empty form, then a 3-digit phone | Both refused before any write |
| Checkout with a code that does not exist | "This code was not found" — the lookup reads the live collection |
| Order count before and after all of the above | 6 before, 6 after: nothing was written |
| Security headers | HSTS, nosniff, X-Frame-Options DENY, Referrer-Policy and the report-only CSP all present |
| CSP violations across 15 route loads, including the Google map iframe | **None.** The CSP looks safe to switch from report-only to enforcing |
| Service worker | Active, 53 files cached, `hub-v44` |
| WhatsApp number | Live on the Contact page as `wa.me/919347524980` |

### Found by this run, now fixed on the `upload-fixes` branch
- The upload preview showed the generated id instead of the dargah's name (the import puts it at `row.data.name`).
- A page already listed under a slightly different name was reported as new. Because the id is built from the name
  and city, uploading it would have added a second page rather than correcting the first. The preview now warns.

### Also corrected
This plan and the audit previously described `privacy.html` and `terms.html` as five and seven lines. That came
from a line count; both are in fact detailed drafts of about 3,000 words. See `RELEASE.md`.

### Still not proven
Write paths through the published rules were not exercised: a batch of deliberately invalid writes against
production was blocked before it ran, and no valid write was made so as not to put test data into live data.
So `can('dargahs')`, `can('shop')`, `can('ads')`, the Thursday-week check and the single-use code transaction are
still unverified **against the live rules**, although every read path is now proven and the logic is unit-tested.


## Write paths verified against the live published rules, 2026-12-08

Verified with the real Firebase SDK on the live project, signed in as the full admin. Positive tests write a value
back identical to the one already stored, so a rule is exercised without inventing data.

| Check | Expected | Result |
|---|---|---|
| `can('dargahs')`: write a real dargah's own city back unchanged | allowed | **allowed** |
| `can('shop')`: write a vendor's own status back unchanged | allowed | **allowed** |
| Audit log create, through the app's own `adminSetStatus` | allowed, entry written | **allowed**, first real entry appeared |
| An admin setting their own `roles` (setDoc, then updateDoc) | refused | **refused** both ways; the record still has no `roles` field |
| Redemption code for a week that has passed | refused by `weekIsNow` | **refused** |
| Redemption code for this week against an offer from another week | refused | **refused** |
| Redemption code for a Friday week | refused by the Thursday rule | **refused** |
| Redemption code using confusable characters (I, O, 0, 1) | refused | **refused** |
| Ad in a slot that does not exist | refused | **refused** |
| Ad with a one-letter headline | refused | **refused** |
| Ad linking over plain http | refused | **refused** |
| Ad switched on with a string instead of a boolean | refused | **refused** |
| Ad with an extra field smuggled in | refused | **refused** |
| An invented settings document | refused | **refused** |
| `settings/plans` with a stray extra field | refused | **refused** |

Record counts were unchanged by every refused write (redemptions stayed at 5, ads at 0).

The most important result: the admin record used for all of this has **no** `roles` field, and the two positive
writes succeeded. That proves `adminRoles()` defaults to the whole job in the published rules, so the accounts that
existed before roles were added are unaffected.

### Not attempted, deliberately
Tampering with a live audit entry. The rule is `allow update, delete: if false`, which is unconditional and needs no
runtime proof, and an agent trying to edit an audit log is exactly what oversight should stop.

### Still unproven
The single-use offer-code transaction against the live rules. It needs an approved offer in the current week, which
would mean putting a fake offer in front of visitors. The logic is covered by behaviour tests against the mock back
end, which mirrors the live transaction. Verify it with the first real offer a vendor posts.

## Test data cleanup, 2026-12-08

Backed up to `backups/test-data-backup-2026-12-08.json` (sent to the owner) and deleted with the owner's approval
after they reviewed the list. Deletions were made through the app's own functions where they exist, so each is in
the audit log.

| Collection | Deleted | Left |
|---|---|---|
| vendors | 5 test shops | 1: the owner's own record, kept at their request (status pending, so not public) |
| products | 14 | 0 |
| offers | 3 (all expired, week 2026-10-15) | 0 |
| redemptions | 5 codes | 0 |
| orders | 6 test orders | 0 |
| claims | 1 test claim | 0 |
| dargahs | none | **34 real pages untouched** |

Checked afterwards on the live site: the Shop shows "Nothing found. Vendors can apply to list here.", the Offers
page shows its empty state with the correct week, the Dargahs directory is intact, and no CSP violations. The audit
log holds all six entries from the cleanup.

Two orphans found in the backup and worth noting: two of the five codes pointed at offer ids that no longer existed,
and the one order carrying a code (`T2D5KUG9`, Rs 240 discount) had left that code `issued` rather than used. That is
exactly the reuse the single-use fix now prevents.

## Moon sighting verified live, 2026-12-08

Rules republished by the owner, then checked on the live site signed in as the full admin.

| Check | Result |
|---|---|
| `#/adminmoon` loads with the date picker and the back-to-automatic button | yes |
| It reads the same Hijri date as the Calendar and Upcoming screens | yes, all three show 27 Jumada al-Akhirah 1448 |
| India anchoring | the browser's own date was 7 December and the app showed the India date, which had already rolled to the 8th |
| `settings/hijri` write under `can('dargahs')` | **allowed** |
| The write is recorded | audit entry `hijri-set · automatic` |
| Effect on behaviour | none: the value written (offset 0, automatic) is the state the app was already in |

The document did not exist before this; it now records "automatic" explicitly. Setting a real month start was not
done, because it changes the Urs dates everyone sees and there is no announcement to follow yet.
