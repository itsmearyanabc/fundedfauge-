# FundedFauj — project memory

The one-page brief for anyone (human or AI) picking up this project. Read this first, then
`docs/USER_EXPERIENCE.md` and `docs/ADMIN_EXPERIENCE.md` for the two sides of the product, and
`DEPLOYMENT.md` for setup.

## What the business is

FundedFauj is a **community for Indian prop-firm traders** run by Vaibhav (70,000+ followers).
It is not a prop firm and does not sell accounts. Tagline: **"Don't just get funded. Get paid."**
Goal 1 is collecting member data (name, email, WhatsApp, with consent) through a **weekly free
$50K funded account giveaway**; goal 2 is account sales through our codes (FAUJ, VAIBHAV, …) and
affiliate links. The client brief of 11–12 Dec 2026 (build spec, brand guide, homepage mock,
review sheet) drives the roadmap: see "Roadmap" below and `docs/CLIENT_INPUTS.md`.

The portal exists so FundedFauj can:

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
| `web/index.html`, `web/partials/*.html` | Homepage (brand reskin to the client mock) + shared head/header/footer, injected at build by the plugin in `vite.config.js` |
| `web/{privacy,terms,disclosure,risk,giveaway-terms,about}/`, `web/404.html` | Static pages. Legal text is a **draft** for the client/lawyer to approve |
| `web/public/site/` | Homepage scripts (plain ES modules, no bundler): `site.css` (brand), `render.mjs` (firm rows, shared with the build), `home.js` (rankings, filters, quiz, modal), `giveaway.js` (giveaway pop-up + other pop-up types), `chrome.js`, `countries.js`, `page.js` |
| `web/public/legacy/data.js`, `payouts.js` | Firestore REST client (`window.FF`, incl. `enterGiveaway`) and the on-chain payouts tab |
| `content/firms.json`, `content/faq.json` | Seed of the 18 partner listings from the client's sheet; FAQ (also FAQPage JSON-LD) |
| `web/signin/`, `web/src/signin.js` | Google sign-in page |
| `web/src/app/main.jsx` | Trader app: onboarding, accounts, 3-step add form, support threads, profile |
| `web/src/admin/` | Admin app: `main.jsx` (shell, gate, Ctrl+K), `pages.jsx` (dashboard, users, purchases, funded accounts, tickets), `content.jsx` (pop-ups incl. giveaway, promo codes, firms & listings, members, site settings, team), `store.js`, `charts.jsx`, `table.jsx` |
| `web/src/shared/` | Firebase init, session, UI kit, formatters, icons |
| `web/src/styles/` | `base.css` (brand theme) + `app.css` (app components) |
| `firestore.rules`, `firestore.indexes.json`, `firebase.json` | Backend rules, indexes, hosting headers/rewrites |
| `scripts/` | `firestore-admin.mjs` (REST client), `index-payouts.mjs`, `create-admin.mjs`, `seed-listings.mjs` (loads `content/firms.json` into `config/catalog`, `--dry` first), `migrate-d1.mjs` |
| `.github/workflows/payouts.yml` | Payouts refresh every 15 min (needs repo secret `FIREBASE_SERVICE_ACCOUNT`) |
| `worker/`, `dist/`, `build.mjs`, `wrangler.jsonc` | **Old Cloudflare version.** Still live until cutover; then reduce to a 301 redirect. `worker/*-chain.mjs` are reused by the payouts job |

## Data model (Firestore)

| Collection | Notes |
| --- | --- |
| `users/{uid}` | Profile; `status` active/blocked (admin only); trader edits name/phone/country and `trading` (profile card); `source` = first-touch UTM/referrer at sign-up |
| `purchases/{id}` | Trader creates as `pending`, edits/deletes only while pending; admin verifies/rejects + note |
| `tickets/{id}/messages/{id}` | Support threads; unread flags both ways |
| `events/{id}` | Append-only history per user — powers the user timeline and live activity feed |
| `config/catalog` | Firms: order, hidden, featured (Top pick), code (case kept), discount, url (affiliate link), offerUrl, types[instant/1-step/2-step/futures], sizes{model: [usd...]}, payments[upi/card/usdt/crypto], rbiAlert, description, why, priceUsd, priceInr, indiaNote, `watch` {status active/review/delisted, reason, since, payoutSpeed, denials, ruleChanges} (Firm Watch; Trust Score computed by `web/src/shared/trust.js`, served to the homepage at `/site/trust.js`) |
| `rulebooks/{firm}_{model}_{size\|all}` + `rulebookLog/*` | Structured payout rules + lastChecked; readable only by admins or a trader with `users/{uid}/unlocks/{same id}` (written by admin on verify). Every save logs a field diff |
| `payouts/{id}` | Member payout log (firm, amount, currency, paidAt, https proof link, wallConsent); pending → approved/rejected by admin |
| `firmStats/{firmId}` | Anonymous +1-only copies / clicks / views from the homepage; admin read |
| `config/site`, `config/giveaway` | Community links, contact email, About story/photo; first draw date + recent winners |
| `config/payoutWall` | Public Payout Wall: `founder[]` (pinned, may carry an https proof link) + `items[]` (approved member payouts with consent: first name, firm, amount, date only). Rebuilt by the admin app on every approve/reject |
| `giveawayDraws/{weekStartMs}` | Admin-only audit record of each weekly draw: sorted pool of sha256(email), poolHash, 256-bit seed, index = seed mod eligible, winner, sponsor firm, prize, contact status, 48 h deadline, `history[]` of re-draws. Never deleted; rules keep the pool fixed and history append-only |
| `popups/{id}`, `popupStats/{id}` | Pop-up campaigns (types giveaway/register/signup/community/announcement), +1-only counters |
| `giveawayEntries/{weekStartMs}_{sha256(email)}` + `giveawayPhones/{weekStartMs}_{sha256(phone)}` | One entry per email **and** per WhatsApp number per week, enforced by create-only rules written in one batch. Week = Mon 00:00 to Sun 23:59 IST |
| `members/{sha256(email)}` | Everyone who gave name + email + WhatsApp + consent (giveaway or Google onboarding). Admin-only read. Admin "Members" merges this with `users` and old `leads` |
| `admins/{email}` | Who can open `/admin`; role owner/editor/support. Only owners manage the team |
| `publicPayouts/latest`, `payoutIndex/*` | Public payouts table; private indexer state |

## The flow end to end

1. Visitor lands on the homepage, compares firms (filters, quiz), copies a code. After 8 s or on
   exit intent the **giveaway pop-up** asks for name, email, WhatsApp (country picker) + consent →
   entry + member record. Closed → hidden 3 days, a sticky top bar stays.
2. **Sign in with Google** → profile + `signed_up` event → onboarding step 1 asks WhatsApp +
   consent (creates the member record), step 2 asks which firm they bought from.
3. Trader logs the purchase (3 steps, promo code pre-filled from the catalog). Saved as pending.
4. Admin sees it on the Dashboard and in Purchases, checks the firm's affiliate report,
   verifies or rejects with a note (bulk actions available). Trader sees it **live**.
5. Trader opens a ticket (optionally linked to an account); admin replies from the Tickets inbox
   (canned replies, status, priority, assignee); trader sees it live with an unread badge.
6. Admin watches charts (sign-ups, purchases by status, top firms, account types, funnel, codes)
   and adjusts promo codes, catalog and pop-ups.

## Decisions already made (don't re-ask)

- Hosting: **Firebase** (owner's choice for speed in India + pay-per-use pricing).
- Traders sign in with **Google only**. Admins sign in with **admin ID + password** (Firebase
  email/password on `<id>@admin.fundedfauj.invalid`, lockout after 5 tries); never Google.
- **Free Spark plan for now** (owner, 12 Dec 2026): no uploads, no 2FA, no AI chatbot, no automatic
  WhatsApp/email until Blaze.
- Never invent prices, rules or payment methods for a firm. Missing data stays empty/hidden.
- Brand guide is binding: dark olive / green / gold / cream, Barlow Condensed + Inter, **no purple,
  no gradients or glows**, no national flag/emblem/army insignia.
- Receipt upload stays **off** until the project is on Blaze (Cloud Storage needs it).
- Seeding live data (`seed-listings.mjs`) and deploying need the owner's OK each time.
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

## Roadmap (client brief, Dec 2026)

- **Phase 1 (launch blockers, target 15 Dec)** — done on branch `feat/client-brief-phase1`:
  brand reskin, SEO basics (indexable, title/description, canonical, OG image, JSON-LD, robots,
  sitemap, 404), 18 partner listings with codes/links, filters + Futures quiz, legal/About pages,
  giveaway pop-up + members, admin Members / Site settings / giveaway pop-up builder, WhatsApp
  onboarding. Waiting on the client for items in `docs/CLIENT_INPUTS.md`.
- **Phase 2 (members area)** — built on branch `feat/phase2-members-area`: firm → model → size
  catalog, rulebooks unlocked by a verified purchase (admin editor + change log), trading profile,
  payout log + admin approval, ticket topics from the spec, report a firm + Firm Watch flag,
  anonymous firm counters, first-touch source on sign-up. Countries list moved to
  `web/src/shared/countries.js` (served at `/site/countries.js` by a Vite plugin).
- **Phase 3 (admin modules)** — built on branch `feat/phase3-admin-modules`: member segments +
  segment CSV, affiliate CSV auto-match in Purchases (`admin/affiliate.jsx`, parsed in the browser),
  Giveaway page with audited random draw / re-draw / publish (`admin/giveaway.jsx`), rulebook
  change log side by side + "Notify affected" CSV, Firm Watch admin + public `/firm-watch` +
  Trust chips, Payout Wall (homepage + About) with pinned founder posts, firm price / India note /
  why-we-pick, dashboard stats (sign-ups by source, code copies & clicks, verified sales per firm).
  Trust Score weights are a draft for the client to confirm.
- **Phase 4:** pre-rendered firm / code / compare pages, guides, Hinglish, scheduled rebuilds.
- **Later (Blaze):** uploads, admin 2FA, AI chatbot, rule watcher, WhatsApp/email sending, Discord bot.

## Known gaps / ideas

- Admin ID `cloudadmin` is guessable: create a non-obvious owner ID in Team, then remove it.
- Browser API key is not yet restricted to the site's domains (Google Cloud → APIs & Services →
  Credentials). Rules already block abuse; restriction is defence in depth.
- Email alerts for ticket replies and purchase decisions.
- Redirect sign-in (used only when the Google popup is blocked, e.g. Instagram's in-app browser)
  needs `authDomain` set to the site's own domain once the custom domain is connected.
- `README.md` still describes the early prototype.
