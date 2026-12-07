# Launch checklist (Dargah Hub)

State on 7 Dec 2026. Code is feature-complete for the plan agreed so far; what is left needs the owner.

## Already in place
Firebase (project shared with Noor), OneSignal App ID, vendor portal, orders, bulk CSV import, claim flow, weekly offers with redeem codes, automatic alerts, visitor accounts, moon sighting. Live data: India and Hyderabad dargah lists imported from the starter CSVs (unverified).

## Needs the owner
1. **Remove test data** (Admin): the "Test-" dargahs (Barkatpura, Confirmed Sample, Siddique Gulshan), the "Test-" vendors and their items, and test offers (`#/adminoffers` > Remove test offers).
2. **Verify dargahs.** Imported entries are "Listed from public sources". Confirm each with its keeper, then mark verified in Admin. Start with the Hyderabad ones.
3. **Demo shop and ads.** `data/vendors.json`, `data/products.json` and `data/ads.json` still hold demo vendors, products and "Demo ad" slots. Replace them once real vendors and sponsors are signed; they are labelled Sample, and sample products cannot be ordered.
4. **Contact details.** Set `whatsapp` in `data/platform.json` (the `contact` email is already set).
5. **Legal.** Have `privacy.html` and `terms.html` reviewed by a lawyer.
6. **Vendor and dargah onboarding fees.** Agree the amounts and how they are collected. Payment for listing fees is not built; the plan is to collect it outside the app at first.
7. **Alerts.** In Vercel set `ONESIGNAL_APP_ID` and `ONESIGNAL_API_KEY`, redeploy, then press Send alert once in `#/adminoffers` to check it reaches your phone.

## Android app (APK from the site)
The web manifest now has an id, description and a maskable icon, so it passes the PWA checks.
1. Open https://www.pwabuilder.com, enter `https://dargah-hub.vercel.app`, and choose Android > Other Android (APK).
2. Keep the generated signing key file and its passwords safe (store them offline; never commit them).
3. Download the APK and the `assetlinks.json` it provides. Put `assetlinks.json` at `.well-known/assetlinks.json` in this repo so the app opens without the browser bar.
4. Offer the APK as a download on the site, as with Noor-ul-Hasrat.
