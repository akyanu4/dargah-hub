# QA test plan

## Automated (run: `npm test`, Node 18+)
| File | Covers | Kind |
|---|---|---|
| `tests/core.test.js` | Qibla bearing and distance, compass heading, prayer times (order, Hanafi vs Shafi, DST city), offer weeks (India time, Wed/Thu boundary, month/year/leap year, any phone time zone, expiry, Thursday check) | Executed, real logic |
| `tests/rules-static.test.js` | Text checks on `firestore.rules` and `vercel.json` | Executed, **static only** |

## Not yet automated (planned)
- Rules emulator tests (`@firebase/rules-unit-testing`): keeper cannot change `ownerUid`/`hidden`/`name`; claim duplicate denied; non-Thursday week denied; redemption double use denied. **Not executed**; needs the emulator.
- Browser tests (Playwright): home, dargahs, offers, qibla, shop, more load without page errors (done by hand: no errors after the branch changes). Claim form and admin screens need a signed-in account and were **not** exercised.
- API tests for `events-alert` planning with a fixed date.

## Manual checks on a real phone (owner)
Qibla compass on Android and iPhone; prayer times in two cities; install as app; push permission and one test alert; offer save and show-code flow across a Wednesday/Thursday change; claim submission and admin approval.
