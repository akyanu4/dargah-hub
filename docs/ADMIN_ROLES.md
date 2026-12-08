# Team members and what each can do

Different people do different jobs on Dargah Hub. A member who only uploads dargah pages should not be able to
approve a shop, change an offer or delete anything — so each member's job is recorded on their own admin record
and enforced by the Firestore rules.

## The jobs

| Role | What it allows | Where |
|---|---|---|
| `dargahs` | Add and correct dargah pages: the **Upload dargahs** screen and the Dargahs tab, including recording a check. Cannot delete a page. | `#/adminupload`, `#/admin` |
| `shop` | Vendors, their items, orders, enquiries and reports: approve, edit, hide, and the Import tab. | `#/admin` |
| `offers` | Approve or reject weekly offers, and send the alerts. | `#/adminoffers` |
| `ads` | Listing plans and sponsored slots. | `#/adminplans` |
| `all` | Everything, including deleting records and deciding who controls a dargah page. | all screens |

Two things always need `all`, whoever asks: **deleting** any record, and **approving a claim** (which hands control
of a page to a keeper). Every member, whatever their role, can open the admin area, read it, and see the Log.

## Adding a team member

The `admins` collection cannot be written from the app by anyone, including an admin. That is deliberate: it means
nobody can give themselves a bigger job. Members are added in the Firebase console.

1. The person creates an ordinary account in the app first, at `#/sell`, and tells you the email they used.
2. In the Firebase console, open **Authentication** and copy that account's **User UID**.
3. Open **Firestore Database** → the `admins` collection → **Add document**.
4. Use the UID as the **Document ID**.
5. Add one field:
   - Field name: `roles`
   - Type: **array**
   - Items: one string per job, for example a single item `dargahs` for someone who only uploads dargah pages.
6. Save. They see their screens the next time they load the app.

To change someone's job later, edit that `roles` array. To remove them from the team, delete their document in
`admins`.

## Someone who only uploads dargah pages

Give them `roles: ["dargahs"]`. They then see:

- **Upload dargahs** — a spreadsheet of dargah pages, with a preview of what will change before anything is saved.
  A vendor or item file is refused here. Pages a keeper has taken over are left alone and named back to them.
- **Dargahs** — the list, with pages never checked or last checked over a year ago first, and "Record a check today".
- **Log** — what the team has done.

They do not see vendors, orders, enquiries, reports, claims, offers, plans or ads, and the rules refuse those writes
even if they reach a screen by typing its address.

## Existing admins are unaffected

An `admins` document with **no** `roles` field means the whole job. The accounts that existed before roles were
added keep working exactly as they did, so nothing has to be migrated.

## A note on where the limit really is

Hiding a tab is for clarity, not security. The control is `firestore.rules`: `can('dargahs')`, `can('shop')`,
`can('offers')`, `can('ads')` and `isFullAdmin()`. A member who types another screen's address sees it load and
then fail on the write, with a message saying they do not have that job. If you change the roles, change them in
the rules — the tests in `tests/rules-static.test.js` fail if a write is left open to any team member.

## Moon sighting

Urs and other dates on a dargah page are Hijri dates, so the day the month starts decides them. The app works the
month out from the moon, but the committee in Hyderabad may announce a different day. Setting that is part of the
**`dargahs`** job, at `#/adminmoon`, because it is dargah dates it affects.

The screen asks for the day the month began, not an abstract offset: enter the date that was announced as the 1st,
and the app works out the shift and shows what today will read as before you save. A date more than two days from
where the calendar puts the month start is refused, because that usually means the date was mistyped.

"Back to automatic" returns to working the month out from the moon. Every change is recorded in the Log.

The Hijri date is read from the **India** civil date for everyone. Someone opening the app in the United States sees
the same Urs date as someone in Hyderabad, and the same date the daily alert uses.
