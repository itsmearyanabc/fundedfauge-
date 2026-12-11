# What we need from the client

Everything below is wired into the site already. Nothing invented is shown in its place: the
section stays hidden, or the firm stays off the list, until the real value arrives. Most items are
entered in `/admin` by the team, no developer needed.

## Before launch (15 Dec)

| # | What | Where it goes | Status |
|---|------|---------------|--------|
| 1 | **Domain** `fundedfauj.com`: confirm ownership and give DNS access | Firebase Hosting → Add custom domain; then set `VITE_SITE_URL` and `VITE_SITE_REDIRECT=1` in `.env.production` and redeploy | Waiting |
| 2 | **WhatsApp channel link** | Admin → Site settings | Waiting |
| 3 | **Discord invite link** | Admin → Site settings | Waiting |
| 4 | **Instagram + YouTube links**, follower count | Admin → Site settings | Waiting |
| 5 | **Contact email** (is `partners@fundedfauj.com` real?) | Admin → Site settings | Waiting |
| 6 | **First giveaway draw date** and the **sponsor firm** for the first 4 weeks | Admin → Site settings (first draw) | Waiting |
| 7 | **Approve the legal drafts**: Privacy, Terms, Disclosure, Risk, Giveaway terms (lawyer review recommended) | `/privacy` `/terms` `/disclosure` `/risk` `/giveaway-terms` | Drafts ready |
| 8 | Turn on the **giveaway pop-up** | Admin → Pop-ups → Giveaway pop-up → Live | After 2, 3, 6, 7 |

## Firm data (any time; the more we have, the better filters, quiz and pages work)

For each partner: account types (Instant / 1-step / 2-step / Futures), cheapest price in ₹ and $,
payment methods accepted from India (UPI / card / USDT / crypto), the discount the code gives, and
a one-line "why we pick it". Enter in Admin → Firms & listings.

Missing links or decisions:

- **Equity Edge**: affiliate link (code FAUJ is known). Hidden until then.
- **The5ers**, **DayTraders**: affiliate links. Hidden until then.
- **FundedNext**: link and code. Hidden. Marked RBI Alert List.
- **FXIFY**: keep or drop? Hidden for now (no partnership link).
- **FTMO** is on the RBI Alert List: confirm you want it listed with the warning note.

## Firm Watch (please confirm)

- **Trust Score weights** (draft): start at 100; payout speed −0 / −10 / −20 / −35 (1–2 days /
  3–5 / 6–10 / 10+ days); −8 per verified payout denial in 90 days (max −40); −5 per rule change
  in 90 days (max −20); India payments: UPI and card 0, only one of them −5, neither −15.
  80+ shows as good, 60–79 fair, below 60 poor.
- **Policy wording**: when a firm goes Under review and when it is Delisted (e.g. "3 verified
  payout denials in 30 days"). This text is shown publicly.
- **First 4 sponsor firms** for the weekly giveaway.

## About page and social proof

- Vaibhav's photo (square) and a short story (3–5 short paragraphs) → Admin → Site settings.
- 2–3 payout proofs (image or reel links) for the giveaway section before the first winner.

## Later (needs the Firebase Blaze plan, pay per use)

Screenshot uploads, admin 2-factor login, AI support chatbot, daily rule watcher, automatic
WhatsApp/email messages, Discord "Verified buyer" role.
