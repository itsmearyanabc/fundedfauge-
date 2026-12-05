# Cloudflare deployment

Production: https://fundedfauge.armedias007.workers.dev/
Repository: https://github.com/itsmearyanabc/fundedfauge-
Main branch author: Aryan Yadav <195598104+itsmearyanabc@users.noreply.github.com>.

`wrangler.jsonc` deploys `dist/server/index.js` and binds the production D1 database as `DB`. Wrangler runs `node build.mjs` first. Do not deploy the dist directory as static-only assets: that bypasses backend routes. The dashboard Git build uses `npx wrangler deploy` from the repo root.

The `catalog` table is initialized using `drizzle/0000_catalog.sql`. Catalog, popup settings, and consented leads persist here. Seeds must use INSERT ... ON CONFLICT DO NOTHING to preserve edits.

## Administrator setup

Set `ADMIN_USER` and a unique random `ADMIN_PASSWORD` (at least 24 ASCII characters) as encrypted Worker runtime secrets. Never commit credentials, put them in frontend code, or use build variables for these values. The owner enters and saves credentials directly in Cloudflare. The native browser Basic authentication dialog protects /admin. Missing secrets fail closed. Use a private browser session and close it to clear cached credentials. Cloudflare Access with MFA is a future improvement for multiple administrators.

## Verification

Run `node --check dist/app.js`, `node --check dist/energy.js`, `node test-api.mjs`, and `node build.mjs`.
Verify live /api/catalog returns JSON, unauthenticated /admin returns 401, authenticated catalog edits persist, and popup settings survive reload. Test visitor popup after at least six seconds plus 25% page scroll (minimum 180px), submit a consented test lead, then inspect it from admin. Popup frequency is once per browser storage profile.

## Data and visual scope

The emerald background is decorative WebGL caustics, not financial or sales data. It pauses offscreen and in background tabs, with a static frame for reduced motion. No competitor video is copied.

Payout table is a dated December 5, 2026 snapshot from https://payoutjunction.com/30d. It measures tracked on-chain payouts only, not total payouts or account sales. There is no live feed or verified public API. The visible outbound source button was removed; the source/date and coverage labels remain.

Sales APIs can be integrated later through partner-approved APIs or affiliate transaction exports. Auto-applying a promo requires a partner-supported package/checkout URL; a stored code alone cannot force a discount on another website.
