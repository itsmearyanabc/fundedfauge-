# Repository and deployment status

Canonical repository: https://github.com/itsmearyanabc/fundedfauge-
Default development branch: main.
Commit author: Aryan Yadav <195598104+itsmearyanabc@users.noreply.github.com>.

This repository contains the FundedFauj website and database-backed catalog admin. The existing published preview uses Sites hosting and ChatGPT authentication.

## Before deploying to your own Cloudflare account

The backend currently trusts identity headers supplied by the Sites platform. Those headers MUST NOT be trusted on a directly accessible standalone Worker. Replace this with verified Cloudflare Access JWT authentication, validating signature, issuer, audience and the authorized administrator identity. Protect both /admin and mutating /api/catalog requests.

Create a Cloudflare D1 database, bind it as DB, and apply drizzle/0000_catalog.sql. Add a Wrangler configuration with the real database ID and the Worker entrypoint dist/server/index.js. Run node build.mjs from the repository root before deployment. The build embeds the static assets into the Worker.

Do not connect automatic production deployment until authentication has been adapted and tested. The domain can be connected later; a workers.dev URL is sufficient for initial testing.

## Checks

node --check dist/app.js
node test-api.mjs
node build.mjs

Sales APIs are not connected. Promo auto-application depends on a supported partner-provided URL; storing a code alone cannot apply it to an external checkout.

## Current authentication (December 6 update)

The backend no longer trusts Sites identity headers. It uses HTTPS HTTP Basic authentication, checked server-side, for /admin and all management writes. Set ADMIN_USER and a unique random ADMIN_PASSWORD (minimum 24 ASCII characters) as Cloudflare Worker secrets. Without both secrets, access fails closed. Never place credentials in source or frontend code. The browser will present its native credentials dialog; close the browser/private session to clear cached Basic credentials. Cloudflare Access remains the preferred future option for multi-user access and MFA.

The D1 binding must be DB and the catalog migration must be applied. Pop-up settings and consented signup records use the existing catalog table. Add Cloudflare rate limiting/Turnstile before a public lead-generation campaign. Leads are accessible only through authenticated /api/leads. Pop-ups default to disabled until the admin supplies content and enables them.

Pop-up frequency is once per browser storage profile, not a verified unique person. It requires six seconds plus 25% scroll (minimum 180px). Community links must be HTTPS. Signup has name/email validation and explicit consent. Data export and unsubscribe handling should be established before marketing broadcasts.

Payout sample table: dated December 5, 2026 snapshot from https://payoutjunction.com/30d. It measures tracked on-chain payouts only. It is not live or account-sales data. No public Payout Junction API was verified. A production integration needs permission/licensed access or independently verified firm payout wallets and a blockchain indexer; real account sales need partner APIs or affiliate transaction exports.
