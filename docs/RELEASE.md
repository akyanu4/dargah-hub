# Release checklist

What has to be true before Dargah Hub is offered to real dargahs, vendors and visitors. Items marked **owner** are
not things code can finish.

## 1. Data cleanup

### Done
- Three test dargah pages deleted from live Firestore on 2026-12-07, after a backup
  (`backup-test-dargahs-2026-12-07.json`). Each said "Test data only" in its own `source` field, had no keeper and
  no claims. The 34 real imported pages were not touched.
- Demo shops, items and ads in `data/*.json` no longer load. They stay in the repository as a template and appear
  only if `platform.json` sets `showSamples: true`.

### Still in live Firestore (needs the owner's approval, and a backup first)
| What | Count | How it was identified | Visible to visitors? |
|---|---|---|---|
| Vendors named `Test-…` | 5 | Name begins "Test-", imported together, no contact email | Yes, in the Shop |
| A vendor named `Test` | 1 | The owner's own trial account | Yes, if approved |
| Items belonging to those vendors | 14 | Their `vendorId` | Yes |
| Offers for those vendors | 3 | Week `2026-10-15`, long expired | No, the week has passed |
| Orders from `Sohail` / `Aaaa` | 6 | Test buyers against test vendors | Only to those vendors |
| The "Dargah Aghapura test" claim | 1 | Raised by the owner while testing | Only in admin |

Nothing ambiguous is on this list. If anything is unclear when the time comes, leave it and ask.

## 2. Legal — **owner**, needs a lawyer

Both pages already exist and are substantial drafts (about 3,000 words of text each, last updated 17 October 2026).
Each says on its face that it is a draft awaiting a lawyer. An earlier version of this audit called them "5 lines"
on the strength of a line count; that was wrong, and the content is in fact detailed.

What `privacy.html` already covers: what stays on the phone (city, calculation settings, tasbeeh counts, prayer
marks, cart, past orders, saved contact details); that a tapped location is used on the phone and not sent; what
leaves the device (Vercel server logs, Google Fonts seeing an IP, Firebase for orders); who can see an order; and
that payment and delivery are the vendor's.

What `terms.html` already covers: the Hub is a listing platform and not the seller; an order request is not a sale
until the vendor confirms; price, availability and delivery are the vendor's; vendors handle returns, refunds and
tax including GST; the two-day reply expectation; what may not be listed; a yearly listing fee and that paid
placement is labelled Sponsored.

What is still needed:
- A lawyer's review, as both pages themselves ask for.
- Check the privacy page against Google Play's data-safety questions if the Android app goes ahead, and add
  OneSignal push notifications, which the page does not currently mention.
- Add refund and cancellation terms if listing fees start being collected. See `PAYMENTS.md`.
- A grievance contact and a response time are already shown on the Contact page and must match what the terms say.
- If listing fees start, add refund and cancellation terms. See `PAYMENTS.md`.

## 3. Owner settings, outside the code
- Firebase App Check for Firestore, which is the main defence left against order and lead spam.
- `ONESIGNAL_APP_ID`, `ONESIGNAL_API_KEY`, `CRON_SECRET` in Vercel settings only.
- A second admin account, so access does not rest on one person.
- Check the report-only Content-Security-Policy on a preview deploy, then switch it to enforcing.

## 4. Content
- Verify the real dargah pages. The admin Dargahs tab lists pages never checked or last checked over a year ago
  first, and records each check in the Log.
- Replace the demo shop with real approved vendors before telling anyone the Shop is open.
- Enter real sponsored slots, or leave the ad space empty. Never invent one.

## 5. Before each deploy
Follow `DEPLOYMENT_RUNBOOK.md`. `npm test` must pass, and the service worker cache name in `sw.js` must be bumped
when static files change.

## 6. Still unverified
Honest list of what has not been proven, and cannot be from here:
- Firestore rules have never been executed. The tests check the rules text, not its behaviour. This needs the
  Firebase emulator, which this environment cannot install.
- The Qibla compass on a real Android phone and a real iPhone.
- Push notification delivery end to end.
- The daily cron firing in production.
- Anything about the Android package, which is not built.
