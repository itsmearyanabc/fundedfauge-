# Admin experience

How the FundedFauj team runs the business from `/admin`. For what traders see, read
`USER_EXPERIENCE.md`; for the system, `../MEMORY.md`.

## Signing in

- Open `/admin` and click **Continue with Google**.
- Only Google accounts listed under **Team** get in. Anyone else sees "No admin access" with a
  link to the trader dashboard. There is no admin password to leak or guess.
- Press **Ctrl K** (⌘K on Mac) anywhere to search users, order IDs, tickets or pages.
- On a phone the sidebar opens from the ☰ button.

The left sidebar is grouped into **Analytics**, **People**, **Marketing** and **Settings**.
Badges show purchases waiting for review and tickets with new trader replies. Everything updates
live: no refresh needed.

## Dashboard

- **Date range:** 7 days, 30 days, 90 days, 12 months or all time. Cards show the change versus the
  previous period of the same length.
- **Cards:** total users, buyers (and % of users who bought), accounts logged, verified accounts,
  trader spend, open tickets, email leads, average accounts per buyer. Click a card to jump to the
  matching page.
- **Charts:** new users over time, accounts purchased over time (verified / pending / rejected),
  account type split, top funded accounts by firm, top promo codes.
- **Conversion funnel:** signed up → finished onboarding → logged a purchase → verified buyer.
- **Marketing:** sign-ups by source (from `?utm_source=` on the links you share, or the referring
  site), code copies and link clicks per firm, and verified sales per firm.
- **Live activity:** the latest sign-ups, purchases and tickets, each linking to its detail.

## Funded accounts

What traders are buying, grouped **by firm, size, type or promo code**: accounts, verified share,
unique buyers, entries and spend, with a chart of verified vs pending.

## Users

- Every registered user with join date, contact, accounts bought, firms, open tickets, last seen
  and status. Sort any column; filter by bought / not bought, firm, join date and status; search
  by name, email, phone or country; **Export CSV**.
- Click a user for their **profile page**:
  - Stats: accounts bought, verified, spend, tickets.
  - **History** timeline of everything they did (signed up, logged or edited purchases, tickets)
    and everything the team did for them (verified, rejected, replied, suspended).
  - Their purchases and tickets, with links.
  - Details (joined, last seen, firms, codes used) and a **private note** only admins see.
  - **WhatsApp** and **Email** buttons, and **Suspend / Restore access**. A suspended trader can
    still sign in but can't add accounts or tickets.

## Purchases

- Starts on **Pending** (the review queue). Also Verified, Rejected, All, a firm filter and search
  by trader, email, order ID or code.
- Tick rows to **verify or reject in bulk**.
- Click a row for the full entry: checkout name and email, order ID, code, price, purchase date,
  trading login ID and the trader's notes. It warns about **duplicate order IDs**. Pick a
  ready-made reason (Different code used, Order ID not found, Checkout email doesn't match,
  Duplicate, Bought before joining) or write a note, then **Verify**, **Reject** or **Back to pending**.
- **Verify unlocks the member's rulebook** for that firm, model and size. Rejecting or moving
  back to pending removes the unlock unless another verified purchase still needs it.
- **Match affiliate report:** pick the firm, choose the CSV you downloaded from its affiliate
  dashboard. The file is read in your browser (never uploaded). The order-ID, email and coupon
  columns are guessed for you (change them if needed). Pending purchases are matched by order ID
  first, then checkout email; rows whose coupon isn't our code are held back. Check the preview,
  then **Verify N matched**: each gets the note "Matched in <firm> affiliate report".
- **Export CSV** for reconciling with each firm's affiliate report.

## Tickets

- Inbox sorted so new trader replies and urgent tickets come first. Filter by status, search.
- Open a ticket to see the conversation, then set **status**, **priority** and **assignee**.
- Reply with one click using **canned replies** (Acknowledge, Ask for order ID, Escalated,
  Resolved) or write your own; Ctrl+Enter sends. Choose the status to set after sending.
- The trader sees the reply instantly with an unread badge.
- Topics are Payout problem, Account purchase problem, Code problem and **Firm report**. On a
  firm report or payout ticket you've checked, press **Verified: count for Firm Watch**; it is
  stored on the ticket for the Trust Score (Phase 3).

## Members

One list of everyone the Fauj can reach, merged by email: **Google accounts**, **giveaway
entrants** and earlier **email leads**. Columns: name and email, WhatsApp (tap to open a chat),
country, source badges, giveaway entries (and "in this week"), accounts bought, consent, join
date. Filters: this week's giveaway, has WhatsApp, Google account, bought an account. **Export
CSV** downloads exactly what the filters show, ready for WhatsApp broadcasts or email tools
(only message people marked **Opted in**).

## Pop-ups

- Create as many pop-up campaigns as you like. Each row shows views, clicks and conversion rate,
  with an on/off switch.
- The builder has a **live phone preview** and a plain-English summary of when it will show.
  - **Type:** **Giveaway** (the weekly $50K form: name, email, WhatsApp, consent; only one allowed,
    created with the **Giveaway pop-up** button with the spec's copy filled in), Register with
    Google, Email signup form, Community invite (link), Announcement.
  - **Content:** small heading, title, message, button text, optional image.
  - **When:** after N seconds and/or N% scroll, **exit intent** (desktop: mouse heads for the tab
    bar; phone: a fast scroll back up), or **time or exit, whichever comes first** (giveaway default: 8 s).
  - **Where and who:** homepage, sign-in page or all pages; desktop, mobile or both; visitors who
    aren't signed in, signed-in traders, or everyone.
  - **How often:** once per visitor, every N days, once per visit, or every page view.
  - **Schedule:** optional start and end dates. **Priority** decides which shows when several match.
- Editing a pop-up counts as a new version, so people who closed the old one can see it once more.

## Promo codes

One row per platform: **code** (kept exactly as typed, since some codes are case-sensitive),
**discount** (short, e.g. "Up to 57% off"), **offer text**, **auto-apply link** and **expiry
date**, plus how many accounts were logged with that firm and code. **Save codes** makes them live
on the homepage, in trader dashboards and in the purchase form immediately.

## Firms & listings

The firms on the homepage, in rank order. Add a firm or edit: name, description, affiliate link,
code, discount, offer, **why we pick it** (one line on the firm's card), **cheapest account in $
and ₹**, **India note**, **account types** (drive the homepage filters and quiz), **payment methods**
(tick only what the firm really accepts from India), **Top pick**, **RBI Alert List** warning, and
**Hidden** (keeps a firm off the site, e.g. while its link is pending). Move up/down or remove.

- For each ticked model, type its **sizes** (`5K, 10K, 25K, 50K, 100K`). Traders then pick
  firm → model → size from exactly this list, and each combination gets a rulebook slot.
- Each row shows anonymous **code copies, link clicks and detail views** from the homepage.

## Rulebooks

Pick a firm to see one slot per model (*all sizes*) and per model + size. **Write / Edit** opens
the structured fields from the client spec, the firm's rules-page link and **Last checked**.
**Publish** saves it and records what changed in a change log, shown under the form with the old
and new value side by side (last 180 days); **Checked today, no change** just refreshes the date.
**Notify affected** downloads a CSV of members with a verified account on that rulebook (name,
email, WhatsApp, whether they opted in, and what changed) for a WhatsApp/email broadcast.
Automatic sending comes with the paid plan. Slots not checked for 30 days show **Check again**. Members only see a
rulebook after one of their purchases for it is verified.

## Member payouts

Payouts members logged, with proof link and whether they agreed to show it publicly. **Approve**
real ones or **Reject**. Approved payouts with consent go on the public **Payout Wall** (homepage
and About) straight away, showing only first name, firm, amount and date.
**Founder payout** pins one of Vaibhav's payouts at the top of the wall, with an optional proof
link (Instagram reel, YouTube video, screenshot link).

## Giveaway

- Pick the week (Monday to Sunday, India time). See its entries and how many members will be
  auto-entered (everyone who gave WhatsApp and consent).
- **Run duplicate check:** counts eligible people after removing repeat emails and WhatsApp numbers.
- Choose the **sponsor firm** and prize, then **Draw winner**. The draw is random
  (browser cryptography) and saved permanently: who was in the pool, a fingerprint of the pool,
  the random number used, the time and who drew it. **Verify draw** re-checks it any time.
- Track the winner: **Contacted**, **Claimed ✅** or **No response in 48 h** (the reply deadline
  is shown). **Re-draw** picks someone else and keeps the earlier winner and your reason on record.
- Once claimed, **Publish winner** adds first name + city to Recent winners on the homepage.

## Firm Watch

Every firm with its status (Active, Under review, Delisted) and Trust Score. **Edit** sets the
payout speed, verified payout denials (suggested from tickets marked "count for Firm Watch" in
the last 90 days) and the public reason. Rule changes are counted from the Rulebooks change log;
Indian payments come from the firm's payment methods. A live preview shows the score.
**Under review** shows a warning on the firm; **Delisted** removes it from the rankings and lists
it on `/firm-watch` with the reason. The scoring weights are a draft for the client to confirm.

## User page: trading profile

Each Google account's page now shows their trading profile answers and **how they found us**
(UTM source / campaign or referring site, captured on their first visit).

## Site settings

- **Community:** WhatsApp channel, Discord, Instagram and YouTube links (they appear in the footer,
  the giveaway success screen and the About page), follower count, contact email.
- **About page:** founder photo link and story. Hidden until filled in.
- **Weekly giveaway:** first draw date (the homepage counts down to it) and **Recent winners**
  (first name, city, firm, date). Adding a winner shows it on the homepage straight away.

## Team

Owners create admin IDs with a password and a role (Owner, Editor, Support) and remove them.
Use IDs that aren't easy to guess.
Owners can't remove themselves, so the panel can never be locked out by accident.

## Daily routine (suggested)

1. **Dashboard:** glance at new users, purchases and open tickets.
2. **Tickets:** answer anything with a new reply (badge in the sidebar).
3. **Purchases → Pending:** use **Match affiliate report** with each firm's export; check the rest by hand.
4. **Member payouts:** approve real ones so the Payout Wall stays fresh.
5. Sunday/Monday: **Giveaway** → draw, contact the winner, publish once claimed.
6. Weekly: check **Funded accounts** and **Top promo codes**, update **Promo codes** and
   **Pop-ups** for new offers, export CSVs if needed.
