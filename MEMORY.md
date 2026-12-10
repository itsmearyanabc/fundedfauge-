# FundedFauj — project memory

The one-page brief for anyone (human or AI) picking up this project. Read this first, then
`docs/USER_EXPERIENCE.md` and `docs/ADMIN_EXPERIENCE.md` for the two sides of the product, and
`DEPLOYMENT.md` for setup.

## What the business is

FundedFauj is a **marketing and affiliate site for prop firms** (FundedSquad, FXIFY, Funded Trader
Markets, …). It does not sell accounts itself. Visitors compare firms, copy a FundedFauj promo
code and buy on the firm's own site. The portal exists so FundedFauj can:

1. **Know who bought through them.** Traders sign in with Google and log each funded account they
   bought (firm, type, size, how many, name and email used at checkout, order ID, promo code, price).
2. **Support those traders later.** Traders raise tickets (payouts, account access, discounts,
   refunds, rules) that the FundedFauj team answers from the admin panel.
3. **Run the marketing from one place.** Promo code per platform, best-picks catalog and pop-up
   campaigns are all edited in `/admin`, live instantly, no redeploy.

## Architecture (v2, Firebase — Dec 2026)

Moved off Cloudflare Workers because `*.workers.dev` was routed to Paris from India
(0.9–1.3 s per request, frequent timeouts). Firebase Hosting answers from India in ~0.1 s.

```
Browser ── Firebase Hosting (static: homepage, /signin, /app, /admin)
   │
   ├── Firebase Auth (Google only, traders and admins)
   └── Firestore, asia-south1 (Mumbai) ── security rules ARE the backend (firestore.rules)

GitHub Actions cron (every 15 min) ── scripts/index-payouts.mjs ── publicPayouts/latest
```

- **No server.** Every rule about who can read/write what lives in `firestore.rules` and is
  tested in `test/rules.test.mjs`. Any data change must keep those tests green.
- **Free Spark plan, no card.** Upgrade to Blaze (pay per use, no monthly fee) only when traffic
  outgrows ~360 MB/day hosting transfer or 50k Firestore reads/day, or to enable receipt uploads
  (Cloud Storage).
- The homepage stays light: it reads Firestore with plain REST calls (`web/public/legacy/data.js`),
  no Firebase SDK. Only `/app` and `/admin` load the SDK.

### Source map

| Path | What |
| --- | --- |
| `web/index.html`, `web/public/legacy/*` | Homepage (original design) + `data.js` (Firestore REST) + `popups.js` (pop-up engine) |
| `web/signin/`, `web/src/signin.js` | Google sign-in page |
| `web/src/app/main.jsx` | Trader app: onboarding, accounts, 3-step add form, support threads, profile |
| `web/src/admin/` | Admin app: `main.jsx` (shell, gate, Ctrl+K), `pages.jsx` (dashboard, users, purchases, funded accounts, tickets), `content.jsx` (pop-ups, promo codes, catalog, leads, team), `store.js`, `charts.jsx`, `table.jsx` |
| `web/src/shared/` | Firebase init, session, UI kit, formatters, icons |
| `web/src/styles/` | `base.css` (brand theme) + `app.css` (app components) |
| `firestore.rules`, `firestore.indexes.json`, `firebase.json` | Backend rules, indexes, hosting headers/rewrites |
| `scripts/` | `firestore-admin.mjs` (service-account REST client), `index-payouts.mjs`, `migrate-d1.mjs` |
| `.github/workflows/payouts.yml` | Payouts refresh every 15 min (needs repo secret `FIREBASE_SERVICE_ACCOUNT`) |
| `worker/`, `dist/`, `build.mjs`, `wrangler.jsonc` | **Old Cloudflare version.** Still live until cutover; then reduce to a 301 redirect. `worker/*-chain.mjs` are reused by the payouts job |

## Data model (Firestore)

| Collection | Notes |
| --- | --- |
| `users/{uid}` | Profile; `status` active/blocked (admin only); trader edits name/phone/country |
| `purchases/{id}` | Trader creates as `pending`, edits/deletes only while pending; admin verifies/rejects + note |
| `tickets/{id}/messages/{id}` | Support threads; unread flags both ways |
| `events/{id}` | Append-only history per user — powers the user timeline and live activity feed |
| `config/catalog` | Firms, order, promo code, offer, auto-apply link, expiry |
| `popups/{id}`, `popupStats/{id}`, `leads/{id}` | Pop-up campaigns, +1-only counters, email leads |
| `admins/{email}` | Who can open `/admin`; role owner/editor/support. Only owners manage the team |
| `publicPayouts/latest`, `payoutIndex/*` | Public payouts table; private indexer state |

## The flow end to end

1. Visitor lands on the homepage, compares firms, copies a code; pop-ups invite them to register.
2. **Sign in with Google** → profile + `signed_up` event created automatically → onboarding asks
   which firm they bought from.
3. Trader logs the purchase (3 steps, promo code pre-filled from the catalog). Saved as pending.
4. Admin sees it on the Dashboard and in Purchases, checks the firm's affiliate report,
   verifies or rejects with a note (bulk actions available). Trader sees it **live**.
5. Trader opens a ticket (optionally linked to an account); admin replies from the Tickets inbox
   (canned replies, status, priority, assignee); trader sees it live with an unread badge.
6. Admin watches charts (sign-ups, purchases by status, top firms, account types, funnel, codes)
   and adjusts promo codes, catalog and pop-ups.

## Decisions already made (don't re-ask)

- Hosting: **Firebase** (owner's choice for speed in India + pay-per-use pricing).
- Google is the **only** sign-in method, for traders **and admins**. Admin access = email listed
  in `admins/`. No passwords anywhere.
- Receipt upload stays **off** until the project is on Blaze (Cloud Storage needs it).
- **No email notifications yet.** In-app unread badges instead.
- The owner will connect **their own domain** to Firebase Hosting.
- Work on a branch and ask before merging to `main` / deploying.

## Working on it

Tooling on the owner's Mac: Node at `~/.local/node-v26.15.0-darwin-arm64/bin`, Java 21 (for the
Firestore emulator) at `~/.local/jdk21/Contents/Home`.

```bash
npm run emulators     # local Auth + Firestore + Hosting emulators
npm run dev           # Vite dev server (pages live at /app/ and /admin/ with trailing slash in dev)
npm run test:rules    # security-rules tests on the emulator — must pass before any deploy
npm run build         # production build into build/
npm run deploy        # build + firebase deploy (hosting, rules, indexes)
```

Local config goes in `.env.development.local` (git-ignored). Production config (the public
Firebase web config) goes in `.env.production`.

## Known gaps / ideas

- Email alerts for ticket replies and purchase decisions.
- Redirect sign-in (used only when the Google popup is blocked, e.g. Instagram's in-app browser)
  needs `authDomain` set to the site's own domain once the custom domain is connected.
- Footer copy says "no active referral codes" while promo codes are shown; FAQ still calls the
  site a "design preview". Content for the owner to update.
- `README.md` still describes the early prototype.
