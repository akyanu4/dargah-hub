# Production roadmap

Phases follow the project brief. Status is honest: see IMPLEMENTATION_STATUS.md for A/B/C/D.

| Phase | Work | State |
|---|---|---|
| 1 Audit | The five docs in this folder | Done (partial reading noted in the audit) |
| 2 Critical fixes | Keeper confirm constraint, claims evidence and uniqueness, India-time weeks, security headers, test harness. Still open: audit log, single-use codes, order item/total validation, App Check | In progress |
| 3 Hardening | Directory verification workflow, claim review screen, marketplace and order reliability, offer approval checks, notification review, Islamic tools audit | Not started |
| 4 Commercial readiness | Admin-configurable listing plans, ad management (no fake ads), payment architecture **as a design document only** | Not started |
| 5 UI, accessibility, performance, SEO | Not started |
| 6 Android | Choose PWA, TWA or Capacitor. No publishing | Not started |
| 7 Release | Cleanup report, legal checklist, QA run, runbook sign-off | Not started |

## Needs the owner's approval before it happens
Merging to `main` (deploys production); publishing Firestore rules; deleting any production data; any real payment; any store publication; real notifications at scale; external cost.
