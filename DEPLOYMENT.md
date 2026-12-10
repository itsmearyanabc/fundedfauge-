# Cloudflare deployment

Production: https://fundedfauge.armedias007.workers.dev/
Repository: https://github.com/itsmearyanabc/fundedfauge-
Main branch author: Aryan Yadav <195598104+itsmearyanabc@users.noreply.github.com>.

`wrangler.jsonc` deploys `dist/server/index.js` and binds the production D1 database as `DB`. Wrangler runs `node build.mjs` first. Do not deploy the dist directory as static-only assets: that bypasses backend routes. The dashboard Git build uses `npx wrangler deploy` from the repo root.

The `catalog` table is initialized using `drizzle/0000_catalog.sql`. Catalog, popup settings, and consented leads persist here. Seeds must use INSERT ... ON CONFLICT DO NOTHING to preserve edits.

## Administrator setup

Set `ADMIN_USER` and a unique `ADMIN_PASSWORD` (at least 12 characters; longer and random is safer) as encrypted Worker runtime secrets. Existing values work with the new /admin form. Sessions last two hours, use HTTPS-only cookies, and are revoked on sign-out. Changing either secret invalidates existing sessions. The Worker sign-in limiter follows the Wrangler binding and counts five attempts per IP per 60 seconds at each Cloudflare location. Sign-in requires the limiter binding.

For an additional WAF rule once you connect a custom domain, match `http.request.uri.path eq "/admin/login" and http.request.method eq "POST"`, count by IP and choose Block with a threshold and timeout supported by your Cloudflare plan. The Worker binding also covers the workers.dev URL. [Cloudflare dashboard instructions](https://developers.cloudflare.com/waf/rate-limiting-rules/create-zone-dashboard/)

For Turnstile, create a Managed widget in Cloudflare and allow `fundedfauge.armedias007.workers.dev` and any custom hostname where admin sign-in will run. Add its site key and secret as Worker runtime secrets named `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET`. Save both together. The form displays the widget when both are set, and the Worker verifies its token, hostname and action before accepting credentials. [Turnstile setup](https://developers.cloudflare.com/turnstile/get-started/)

## Verification

Run `node build.mjs` and `node test-api.mjs` (Node 22.5 or newer, for the built-in SQLite used by the trader tests).
Verify live /api/catalog returns JSON, /admin shows the sign-in form before login, authenticated catalog edits persist, and popup settings survive reload. Test visitor popup after at least six seconds plus 25% page scroll (minimum 180px), submit a consented test lead, then inspect it from admin. Popup frequency is once per browser storage profile.

## Data and visual scope

The emerald background is decorative WebGL caustics, not financial or sales data. It pauses offscreen and in background tabs, with a static frame for reduced motion. No competitor video is copied.

Payout table is a dated December 5, 2026 snapshot from https://payoutjunction.com/30d. It measures tracked on-chain payouts only, not total payouts or account sales. There is no live feed or verified public API. The visible outbound source button was removed; the source/date and coverage labels remain.

Sales APIs can be integrated later through partner-approved APIs or affiliate transaction exports. Auto-applying a promo requires a partner-supported package/checkout URL; a stored code alone cannot force a discount on another website.
## Payout feed

Without a custom provider, the Worker indexes Propr's finalized Ethereum Payout Distributor events from block 25043281. Only reason 1 and canonical Ethereum USDC qualify. The bootstrap file contains contract-history totals and recent per-event timestamps and amounts. The scheduled Worker advances from the last finalized block every 15 minutes and keeps the previous snapshot on failure.

Internal references: Propr's transparency dashboard, [verified proxy deployment](https://sourcify.dev/server/v2/contract/1/0x6e810d5c33a4355ce1b4107f5722787bfd7acf24?fields=deployment,proxyResolution) and [verified event ABI](https://sourcify.dev/server/v2/contract/1/0x838422BAF6D5975960EbC4A4F32ed98A68feDf7c?fields=abi). The public table reports coverage and freshness without linking to an upstream website. Coverage excludes payouts outside the tracked contract and token.

The default feed also reads executed RiseUSD settlements on finalized Arbitrum One for the Tradeify and FundedNext company accounts. Their tracked history starts on November 1, 2026. A closed 15-minute bucket is the boundary for each rolling window. The account events identify executed settlements but do not identify recipient purpose, so the table labels them separately from Propr's trader-only events. Breakout is excluded because outbound USDC from its wallet does not distinguish trader payments from other disbursements.

Set `PAYOUT_FEED_URL` as a Worker runtime secret pointing to an HTTPS endpoint that you are authorized to display without a public source link. If the endpoint needs bearer authentication, set `PAYOUT_FEED_TOKEN` as a runtime secret. A provider adapter can normalize its response to this format:

```json
{
  "asOf": "2026-12-06T10:00:00Z",
  "windows": {
    "24h": [],
    "7d": [],
    "30d": [],
    "all": []
  }
}
```

Each row contains `id`, `name`, `markets` (futures, forex, crypto), `onChainProgram`, `total` (USD), `count`, `largest` (USD), and `latest` with ISO timestamp `at` and USD `amount`. An empty window means the provider actually observed no rows. Supply only confirmed payouts covered by the provider and calculate each window against `asOf`. The Worker refreshes every 15 minutes, retains the last valid response on failure, and exposes normalized data only through `/api/payouts`. The Worker validates the shape and time bounds. The authorized provider or independent indexer is responsible for verifying the underlying transactions and firm attribution.

## Trader accounts (Google sign-in, purchases, support tickets)

Traders sign in at `/signin` with Google, log the funded accounts they bought at `/dashboard`, upload receipts and raise support tickets. Admins review purchases, reply to tickets and manage traders from the `/admin` desk.

Before deploying this feature:

1. **Google OAuth client.** In Google Cloud Console, configure the OAuth consent screen (External, app name FundedFauj), then create Credentials → OAuth client ID → Web application. Add the authorized redirect URI `https://fundedfauge.armedias007.workers.dev/auth/google/callback` (and the same path on any custom domain). Save the client ID and secret as Worker secrets `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. Without them `/auth/google` shows a "not ready yet" page.
2. **Receipts (optional, currently off).** R2 is not enabled on the account yet, so the `RECEIPTS` binding is commented out in `wrangler.jsonc` and the upload box is hidden. To turn receipts on: enable R2 in the Cloudflare dashboard (needs a payment method; there is a free tier), create a bucket named `fundedfauj-receipts`, then uncomment the binding and deploy. Adding the binding before the bucket exists makes every deploy fail.
3. **Database.** No manual migration is needed: the Worker creates the trader tables (`users`, `user_sessions`, `purchases`, `tickets`, `ticket_messages`) on first use. `drizzle/0001_traders.sql` documents the same schema.

Sessions last 30 days and only a SHA-256 hash of each session token is stored. Writes require a same-origin `Origin` header and are limited to 30 per minute per trader (`USER_WRITE_LIMIT`). Receipts are limited to 5 MB, accepted only as PNG, JPEG, WebP or PDF (checked by file content), and served only to their owner or an admin. Suspending a trader from the admin desk signs them out everywhere and blocks sign-in. The purchases CSV export guards against spreadsheet formula injection.

Tests: `node test-api.mjs` runs the original suite plus `test/traders.mjs`, which uses Node's built-in SQLite (`test/d1-shim.mjs`) to run the real SQL.
