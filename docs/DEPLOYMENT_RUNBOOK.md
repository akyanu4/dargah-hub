# Deployment runbook (draft)

Production deploys automatically when `main` changes on Vercel. Therefore:
1. Work only on a branch. Open a pull request. Vercel builds a **preview** for the branch.
2. On the preview: load every route, check the browser console for CSP report-only messages, run `npm test`.
3. **Firestore rules** are not deployed by Vercel. Publish `firestore.rules` from the Firebase console (or `firebase deploy --only firestore:rules`) only after owner approval and after a copy of the current rules is saved.
4. Merge to `main` only after owner approval. Bump the `CACHE` name in `sw.js` when static files change.
5. After deploy: open the site in a private window, check `#/`, `#/offers`, `#/qibla`, the admin screen, and one test push.
6. Rollback: revert the merge commit on `main` (Vercel redeploys); restore the saved rules in the Firebase console.

## Destructive operations
Back up first (export Firestore from the console), list exactly what will be removed, get explicit approval. Never delete ambiguous records. Imported Dargah records are not deleted.
