# Production roadmap

Phases follow the project brief. Status is honest: see IMPLEMENTATION_STATUS.md for A/B/C/D.

| Phase | Work | State |
|---|---|---|
| 1 Audit | The five docs in this folder | Done (partial reading noted in the audit) |
| 2 Critical fixes | Keeper confirm constraint, claims evidence and uniqueness, India-time weeks, security headers, test harness, audit log, single-use codes, order line checks, verified API tokens | Done, except App Check (owner) |
| 3 Hardening | Directory verification workflow, claim evidence on the admin card, single-use codes, Thursday-only offer weeks, one shared week function for app and cron | Done |
| 4 Commercial readiness | Admin-set listing plans and sponsored slots; payments and Android as designs only | Done |
| 5 UI, accessibility, performance, SEO | Contrast fixed, skip link, focus rings, aria-current, per-page titles, robots and sitemap, image loading | Done |
| 6 Android | TWA recommended in `ANDROID.md`. Nothing built or published | Decided, not built |
| 7 Release | `RELEASE.md`: cleanup report, legal checklist, what is still unverified | Done |

Everything in phases 2 to 7 that needed no approval is implemented on a branch and covered by 83 passing tests.
What is left needs the owner: publishing rules, merging, App Check, legal review, and the remaining test data.

## Needs the owner's approval before it happens
Merging to `main` (deploys production); publishing Firestore rules; deleting any production data; any real payment; any store publication; real notifications at scale; external cost.
