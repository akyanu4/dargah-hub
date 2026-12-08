# Implementation status

A = implemented in code. B = tested and verified. C = configured by the owner. D = awaiting approval.

| Item | A | B | C | D | Notes |
|---|---|---|---|---|---|
| India-time offer weeks (`NoorCore`, offers, db mock/live) | yes | yes (unit tests) | n/a | merge to main | Cron uses its own date logic; not yet switched |
| Keeper `confirmed`/`lastVerified` constraint | yes | static only | no | publish rules | Not run in the emulator |
| Claims: role, evidence link, one per person per page | yes | static only; form not exercised in a browser | no | publish rules | Existing claim documents with auto ids stay valid for admins |
| HSTS header | yes | no (needs preview deploy) | no | merge | |
| CSP | yes, Report-Only | no | no | enforce later | |
| Test harness (`npm test`) | yes | 24 of 24 pass | n/a | n/a | |
| Offers and redemptions must use a Thursday week (rules) | yes | arithmetic unit-tested; rule syntax **not run** (`timestamp.date`, `int()` need the emulator) | no | publish rules | Revisit first when the emulator is available |
| Admin audit log (`auditLog`, written on vendor, offer, claim and owner changes) | yes | static only; no viewer screen yet | no | publish rules | Best effort: a failed log write does not block the admin |
| Single-use codes across orders, order item/total validation, App Check | no | no | no | no | Codes are issued without an account by design, so rules cannot cap them per person; needs a server check or App Check |
| Demo data removal, test-data cleanup | no | no | no | yes | Needs admin sign-in, backup, approval |
| Demo shops, products and ads hidden in the app unless `showSamples` is true | yes | unit-checked data flags; local browser check shows 0/0/0 | no | merge | The files stay in the repo as a template. `Test-` vendors in live Firestore are separate and still visible until the owner approves removal |
| Platform WhatsApp number set (919347524980) | yes (branch `whatsapp-number`, merged into this branch) | no: button appears only on order pages, not opened | owner supplied | merge | Public number |
