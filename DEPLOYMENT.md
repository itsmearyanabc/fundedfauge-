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
