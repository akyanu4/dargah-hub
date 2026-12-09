# Implementation status

A = implemented in code. B = tested and verified. C = configured by the owner. D = awaiting approval.

Last updated 2026-12-08. `npm test` runs 119 tests; all pass. **No Firestore rule has ever been executed**: the rules
tests read the rules text, so everything marked "static only" below is unproven behaviour until the Firebase
emulator can be run (it cannot be installed in this environment).

## Live on `main`
| Item | A | B | C | D | Notes |
|---|---|---|---|---|---|
| India-time offer weeks | yes | yes, unit tests | n/a | deployed | |
| Keeper cannot self-confirm a dargah | yes | static only | rules published | deployed | |
| Claims: role, evidence link, one per person per page | yes | submitted and read back on the live site | rules published | deployed | A claim with an evidence link has not been tried |
| Admin claims card shows role and evidence | yes | yes, seen on the live site | n/a | deployed | |
| HSTS | yes | yes, header seen live | n/a | deployed | |
| Content-Security-Policy | yes, report-only | no | no | enforce later | Violations have not been looked at |
| Audit log collection | yes | no entry seen yet | rules published | deployed | Appears when the owner approves something |

## On the branch, not deployed
| Item | A | B | C | D | Notes |
|---|---|---|---|---|---|
| Offer codes single-use across orders | yes | yes, behaviour tests against the mock | no | merge + publish rules | The live path also needs a transaction and rules, neither executed here |
| Codes can only be minted during their own week | yes | static only | no | publish rules | |
| Order lines checked against the vendor's prices | yes | yes, unit tests; shown in the vendor's order list | n/a | merge | Detection, not prevention: see the note below |
| Offers and redemptions must use a Thursday week | yes | arithmetic tested; rule syntax **not run** | no | publish rules | Uses `timestamp.date` and `int()`, unverified |
| API verifies Firebase ID token signatures | yes | yes, tokens signed with a local key, including the forged-admin case | n/a | merge | |
| Alert job shares the app's week function | yes | yes, every Thursday across two years | n/a | merge | |
| Admin audit log viewer and logging of every admin action | yes | yes, in mock mode | no | merge | |
| Directory verification: due list, record a check | yes | yes, in mock mode | n/a | merge | |
| Accessibility: contrast, skip link, focus rings, aria-current, per-page titles | yes | yes, in a browser and by unit test | n/a | merge | Light-mode amber failed WCAG and was changed |
| SEO: robots.txt, sitemap.xml, sharing metadata | yes | yes, unit tests | n/a | merge | |
| Demo shops, items and ads hidden | yes | yes, 0 of each load | n/a | merge | Files kept as a template |
| Listing plans set by the admin | yes | yes, in mock mode: added a plan, saw it on Join | no | merge | |
| Sponsored slots set by the admin | yes | yes, in mock mode: added an ad, saw it labelled Sponsored on Home | no | merge | No ad exists in production |
| Platform WhatsApp number | yes | no, the button appears only on order pages | owner supplied | merge | |
| Team roles: dargahs, shop, offers, ads, all | yes | yes, all three roles checked in a browser; rules **not run** | owner sets `roles` on each admin record | merge + publish rules | An admin record with no `roles` keeps the whole job, so nothing has to be migrated. See `ADMIN_ROLES.md` |
| Separate "Upload dargahs" screen for the dargahs role | yes | yes: a vendor file is refused, a preview is shown, an existing page updates in place, a keeper's page is left alone, and the upload is logged | n/a | merge | Cannot delete a page and cannot reach another job |

## Designed, deliberately not built
| Item | Notes |
|---|---|
| Taking payment in the app | `PAYMENTS.md`. No gateway, no keys, no pay button. Needs a business decision and legal review |
| Android package | `ANDROID.md`. TWA recommended. Nothing built, nothing published |

## Not done
| Item | Why |
|---|---|
| Firebase App Check | An owner setting. It is the main remaining defence against order and lead spam |
| Server-side order totals | Firestore rules cannot loop over an array, so a total cannot be recomputed in a rule. The vendor is shown any mismatch instead, which fits a model where the Hub takes no payment. Full prevention needs an API endpoint to create orders |
| Capping codes minted per person | Codes are issued without an account by design. App Check is the realistic mitigation |
| Rules emulator tests | Cannot install the emulator here |
| Legal pages | Needs a lawyer |
| Live test-data cleanup beyond the three dargahs | Needs the owner's approval; the list is in `RELEASE.md` |
| Moon sighting screen for the dargahs job (`#/adminmoon`) | yes | yes, in a browser: set a month start, saw the calendar follow it, logged | no | merge + publish rules | Asks for the day the month began and works out the shift; refuses a date more than two days out |
| Hijri dates anchored to India for every reader | yes | yes, unit tested across four time zones | n/a | merge | Fixes a pre-existing split: the server's alerts used India time, the app used the reader's own time zone |
| Roman Urdu toggle (`js/lang.js`, `HubLang.T`) | yes | yes, in a browser: switches, persists, every screen still renders | n/a | merge | First pass. Navigation, home, the dargah page, More, the shop and offers headers are translated; the rest falls back to English by design, so untranslated screens read in English rather than breaking |
