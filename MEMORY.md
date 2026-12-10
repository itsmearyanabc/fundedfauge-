# FundedFauj — project memory

The one-page brief for anyone (human or AI) picking up this project. Read this first, then
`docs/USER_EXPERIENCE.md` and `docs/ADMIN_EXPERIENCE.md` for the two sides of the product, and
`DEPLOYMENT.md` for setup.

## What the business is

FundedFauj is a **marketing and affiliate site for prop firms** (FundedSquad, FXIFY, Funded Trader
Markets, …). It does not sell accounts itself. Visitors compare firms, copy a FundedFauj promo
code and buy on the firm's own site. The portal exists so FundedFauj can:

1. **Know who bought through them** — traders register and log each funded account they bought
   (firm, plan, size, how many, name and email used at checkout, order ID, promo code, price,
   receipt).
2. **Support those traders later** — traders raise tickets (payout problems, account access,
   discounts, refunds, rules) that the FundedFauj team answers from the admin desk.
3. **Control the marketing from one place** — which promo code goes with which platform, the
   best-picks catalog and the homepage pop-up are all edited in `/admin`, no redeploy.

## Live system

| Thing | Value |
| --- | --- |
| Production URL | https://fundedfauge.armedias007.workers.dev |
| Repo | github.com/itsmearyanabc/fundedfauge- (Cloudflare builds and deploys on every push to `main`) |
| Hosting | One Cloudflare Worker serving pages, assets and the API |
| Database | Cloudflare D1, binding `DB` |
| Receipts | Cloudflare R2 bucket `fundedfauj-receipts`, binding `RECEIPTS` — **off for now**: R2 is not enabled on the account, binding commented out in `wrangler.jsonc`, upload box hidden |
| Rate limits | `ADMIN_LOGIN_LIMIT` (admin sign-in), `USER_WRITE_LIMIT` (30 trader writes / min) |
| Secrets | `ADMIN_USER`, `ADMIN_PASSWORD` (≥ 12 chars), `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |

Secrets are set by the owner in the Cloudflare dashboard. Never commit them and never type real
production passwords on the owner's behalf.

## Architecture

```
Browser ──► Worker  (dist/server/index.js, built from worker/*.js)
            ├─ /                      homepage (rankings, best picks, sign-in CTA, pop-up)
            ├─ /signin                Google sign-in page
            ├─ /dashboard             trader app        (cookie __Host-fauj-user, 30 days)
            ├─ /admin                 editorial desk    (cookie __Host-fauj-admin, 2 hours)
            ├─ /auth/google[/callback], /auth/logout     OAuth 2.0 + PKCE, server side
            ├─ /api/user/*            trader API, every query scoped to the signed-in trader
            ├─ /api/admin/*           admin API, requires the admin session
            └─ /api/catalog, /api/popup, /api/leads, /api/payouts, /api/me
D1 tables: catalog (firms, pop-up, leads, admin sessions, payout cache)
           users, user_sessions, purchases, tickets, ticket_messages
R2:        receipts/{userId}/{purchaseId}/{random}
```

- **No framework, no bundler.** Frontend is plain HTML/CSS/JS in `dist/`. `node build.mjs`
  concatenates `worker/*.js` and embeds every page, script, style and image (base64 + ETag) into
  `dist/server/index.js`. That generated file is committed and is what Cloudflare runs.
- **Schema is self-applied.** `worker/schema.js` runs `CREATE TABLE IF NOT EXISTS` once per
  isolate. `drizzle/0001_traders.sql` documents the same SQL. No manual migration step.
- **Strict CSP** on `/dashboard`, `/signin` and `/admin`: `script-src 'self'`, so no inline
  scripts or `onclick=` handlers. Put behaviour in the `.js` files.

### Source map

| File | Role |
| --- | --- |
| `worker/http.js` | Shared helpers: JSON responses, `RequestError`, body parsing, field validation, cookies, write rate limit |
| `worker/schema.js` | Trader tables and `ensureSchema` |
| `worker/auth-google.js` | Google OAuth start / callback, trader sessions, sign-out |
| `worker/user-api.js` | Trader API: profile, purchases, receipts, tickets |
| `worker/admin-api.js` | Admin API: overview funnel, traders, purchases, tickets, promo usage, CSV exports |
| `worker/api.js` | Router, admin sign-in, catalog, pop-up, leads, static assets, security headers |
| `worker/*-chain.js`, `worker/payout-feed.js` | On-chain payout indexers for the "Verified sales" tab |
| `dist/index.html`, `dist/app.js`, `dist/interactions.js` | Homepage and visitor pop-up |
| `dist/dashboard/`, `dist/dashboard.js` | Trader app |
| `dist/admin/`, `dist/admin.js` | Admin desk |
| `dist/ui.js`, `dist/dashboard.css` | Shared UI kit and design system for both apps |
| `test-api.mjs`, `test/*.mjs` | Test suite (real SQL via Node's built-in SQLite) |

## Data model (short)

- **users** — Google identity (`google_sub`), email, name, avatar, phone/WhatsApp, country,
  `status` active/blocked, `onboarded`, created / last login.
- **purchases** — one entry per purchase: firm, plan, `account_type` instant/evaluation/other,
  size, `quantity` (1–1000), checkout name + email, order ID, optional login ID (never a
  password), promo code, price + currency USD/INR, date, notes, receipt, `status`
  pending/verified/rejected, `admin_note`. Traders can edit/delete only while pending.
- **tickets** + **ticket_messages** — category payout/account-access/promo-code/refund/rules/other,
  status open/in_progress/awaiting_trader/resolved/closed, priority low/normal/high/urgent,
  unread flags for each side.
- **catalog** row `main` — the firm list, including each firm's promo `code`, `offer`,
  `offerUrl` and `expires`. Row `popup` — pop-up content and display rules.

## The flow end to end

1. Visitor lands on `/`, compares firms, copies a code. The pop-up (if live) and the bottom CTA
   invite them to register.
2. **Continue with Google** → `/auth/google` → Google → `/auth/google/callback` → account created
   → `/dashboard#welcome`.
3. Onboarding asks which firm they bought from and opens the **Add account** form with the
   firm's promo code pre-filled.
4. Entry is saved as **pending**. Admin sees it in **Overview** and **Purchases**, opens the
   receipt, checks it against the firm's affiliate report and marks it **verified** or
   **rejected** with a note. The trader sees the new status and the note.
5. When something goes wrong, the trader opens a **ticket** (optionally linked to an account).
   Admin replies from **Tickets**; the trader gets an unread badge and replies in the thread.
6. Admin watches the funnel (sign-ups → buyers → verified accounts, codes and platforms) and
   adjusts **Promo codes**, **Catalog** and **Pop-up** whenever offers change.

## Decisions already made (don't re-ask)

- Google is the **only** trader sign-in method. No trader passwords.
- Receipt upload is **optional**: PNG, JPEG, WebP or PDF, ≤ 5 MB, checked by file content.
- **No email notifications yet.** Unread badges in the apps instead. Adding email later needs a
  provider (e.g. Resend) and its API key as a secret.
- Admin password minimum is 12 characters (lowered from 24 at the owner's request).
- Push to `main` = production deploy. Work on a branch and ask before merging.

## Working on it

```bash
node build.mjs        # rebuild dist/server/index.js after any change in worker/ or dist/
node test-api.mjs     # full test suite; needs Node 22.5+ for node:sqlite
```

Always rebuild before committing: the committed `dist/server/index.js` is what deploys.

## Known gaps / ideas

- Email alerts for ticket replies and purchase decisions.
- On a brand-new database the best-picks list is empty until an admin saves the catalog once.
- Footer copy says "no active referral codes" while promo codes are shown; FAQ still calls the
  site a "design preview". Content for the owner to update.
- `README.md` still describes the early prototype.
