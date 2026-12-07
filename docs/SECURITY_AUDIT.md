# Security audit

Method: read the rules, the four API functions, the headers and the client code paths named in PRODUCTION_AUDIT.md. No penetration test was run. Rules were **not** executed (no emulator available); `tests/rules-static.test.js` only checks the rules text.

## Controls found working (by reading)
- Every collection is matched explicitly; there is no catch-all rule and no unconditional write.
- `admins/*` cannot be written from a client.
- Per-collection validators limit keys, types and lengths for vendors, products, orders, leads, reports, claims, offers and redemptions.
- Keepers can edit only descriptive fields of their own dargah.
- API routes `notify` and `events-alert` require a verified admin, or the cron secret compared in constant time.
- Links rendered from data pass through `safeUrl()`; text through `esc()`.
- No secrets in the repo files read. OneSignal App ID is public by design; the REST key is an environment variable.

## Risks
See the table in PRODUCTION_AUDIT.md (items 1 to 11). Highest: keeper self-confirmation (1) and unevidenced claims (2), both fixed on the branch and waiting for the owner to publish rules.

## Owner actions that reduce risk
1. Enable Firebase App Check for Firestore (Config).
2. Keep `CRON_SECRET`, `ONESIGNAL_API_KEY` only in Vercel settings.
3. Review the CSP report-only output on a preview deploy, then switch to enforcing.
4. Add a second admin account so access is not a single person.
