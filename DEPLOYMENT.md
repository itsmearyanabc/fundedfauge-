# Deployment (Firebase)

Repository: https://github.com/itsmearyanabc/fundedfauge-

The site is static files on **Firebase Hosting**, with **Firebase Auth** (Google) and **Firestore**
(region `asia-south1`, Mumbai). The security rules in `firestore.rules` are the whole backend.
The old Cloudflare Worker (`worker/`, `wrangler.jsonc`) stays live until the cutover below.

## One-time setup (owner)

1. **Firebase login:** run `npx firebase login` once and approve in the browser.
2. **Project:** create a Firebase project (Spark plan, no card needed) and add a **Web app**.
   Put its config in `.env.production`:
   ```
   VITE_FIREBASE_API_KEY=...
   VITE_FIREBASE_AUTH_DOMAIN=<project>.firebaseapp.com
   VITE_FIREBASE_PROJECT_ID=<project>
   VITE_FIREBASE_APP_ID=...
   ```
   These values are public by design (they identify the project; the rules protect the data).
3. **Google sign-in:** Firebase console → Authentication → Sign-in method → enable **Google**.
4. **Firestore:** create the database in **asia-south1 (Mumbai)**, production mode.
5. **First admin and content:** import the old Cloudflare content and make the owner the first admin:
   ```bash
   npx wrangler d1 execute fundedfauj-production --remote --json \
     --command "SELECT id, payload, updated_at FROM catalog WHERE id IN ('main','popup') OR id LIKE 'lead-%'" > d1-content.json
   GOOGLE_APPLICATION_CREDENTIALS=service-account.json node scripts/migrate-d1.mjs d1-content.json --owner <owner's Google email>
   ```
   The service-account key comes from Project settings → Service accounts → Generate new private key.
   **Never commit it.** Delete the local file when done.
6. **Payouts job:** add the same key's JSON as the GitHub repository secret `FIREBASE_SERVICE_ACCOUNT`
   (Settings → Secrets and variables → Actions). The workflow `.github/workflows/payouts.yml` then
   refreshes `publicPayouts/latest` every 15 minutes. Until the secret exists it skips quietly.

## Deploy

```bash
npm run test:rules   # must pass
npm run deploy       # vite build + firebase deploy --only hosting,firestore
```

Rules and indexes deploy together with the site. A bad rules change is the one thing that can
expose data, so never skip the rules tests.

## Custom domain

Firebase console → Hosting → **Add custom domain**, then add the DNS records it shows at your
domain registrar. SSL is issued automatically. Afterwards:

- Authentication → Settings → **Authorized domains**: make sure the domain is listed.
- Optional, for in-app browsers that block popups: set `VITE_FIREBASE_AUTH_DOMAIN` to the custom
  domain and add `https://<domain>/__/auth/handler` as an authorized redirect URI on the Google
  OAuth client (Google Cloud console → APIs & Services → Credentials).

## Cutover from Cloudflare

Once the Firebase site is verified on the custom domain, replace the Worker with a 301 redirect to
the new domain so old links keep working. Keep the D1 database (read-only) until the migration is
confirmed, then it can be deleted.

## Costs

Spark (free): Google sign-in, 50k Firestore reads / 20k writes per day, 10 GB hosting storage and
360 MB/day hosting transfer. When traffic outgrows that, switch to **Blaze**: pay only for what is
used, no monthly fee. Blaze is also needed to turn on receipt uploads (Cloud Storage).

## Data scope

The emerald background is decorative WebGL, not data. The payouts table measures tracked on-chain
payouts only (Ethereum Propr payouts, Arbitrum Rise settlements), not total payouts or sales.
Auto-applying a promo needs a partner-supported checkout URL; a stored code alone cannot force a
discount on another website.
