# Implementation status

A = implemented in code. B = tested and verified. C = configured by the owner. D = awaiting approval.

| Item | A | B | C | D | Notes |
|---|---|---|---|---|---|
| India-time offer weeks (`NoorCore`, offers, db mock/live) | yes | yes (unit tests) | n/a | merge to main | Cron uses its own date logic; not yet switched |
| Keeper `confirmed`/`lastVerified` constraint | yes | static only | no | publish rules | Not run in the emulator |
| Claims: role, evidence link, one per person per page | yes | static only; form not exercised in a browser | no | publish rules | Existing claim documents with auto ids stay valid for admins |
| HSTS header | yes | no (needs preview deploy) | no | merge | |
| CSP | yes, Report-Only | no | no | enforce later | |
| Test harness (`npm test`) | yes | 22 of 22 pass | n/a | n/a | |
| Audit log, single-use codes, order validation, App Check | no | no | no | no | Phase 2/3 |
| Demo data removal, test-data cleanup | no | no | no | yes | Needs admin sign-in, backup, approval |
