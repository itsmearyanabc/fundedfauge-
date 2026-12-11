# Trader experience

What a trader (a visitor who bought a prop-firm account through FundedFauj) sees and can do,
step by step. For the team's side see `ADMIN_EXPERIENCE.md`; for the system see `../MEMORY.md`.

## 1. Finding FundedFauj

The homepage leads with **"Don't just get funded. Get paid."** The visitor:

- Compares partner firms in **Fauj picks**, filters by **Instant / 1-step / 2-step / Futures**,
  searches by name, and copies a code with one tap (each row has a **Copy** button on the code).
  **Explore** opens the firm's details, code, link and any **RBI Alert List** warning.
- Takes the 3-question **Find my account** quiz (market incl. Futures, instant vs challenge,
  budget) and gets 3 matching firms with their codes.
- Checks **Payout data**: independent on-chain payout figures, labelled as not a recommendation.
- Sees a **Trust** chip (good / fair / poor) on firms the team has scored, and an **Under review**
  warning on firms with problems. **Firm Watch** (`/firm-watch`, in the menu) lists firms under
  review, delisted firms with the reason, and every score with its breakdown.
- Scrolls the **Payout Wall**: real payouts members agreed to share (first name, firm, amount,
  date), with Vaibhav's own payouts pinned first.

**Weekly $50K giveaway pop-up** (when the team has switched it on): opens after 8 seconds or when
the visitor is about to leave, whichever comes first. They enter **full name, email, WhatsApp
number** (country picker, India first, length checked per country) and tick **consent**.
Result screens: **"You're in! ✅"** or **"You're already in this week's giveaway ✅"** (one entry
per email and per WhatsApp number each week), then buttons to join the **WhatsApp channel** and
**Discord**. Closing the pop-up hides it for 3 days; a thin bar at the top keeps the giveaway one
click away. Signed-in members skip the email field.

Other ways in: **Sign in** in the header (becomes **Dashboard** once signed in) and the register
section at the bottom of the page.

## 2. Signing up / signing in

- Page: `/signin`. One button: **Continue with Google**.
- Google asks them to choose an account and share their name, email and profile picture.
- The first sign-in creates their FundedFauj account automatically. There is no separate
  sign-up form and no password to remember.
- If the browser blocks the Google popup (some in-app browsers do), sign-in switches to a
  full-page Google redirect automatically.
- They stay signed in on that device until they sign out. **Sign out** is at the bottom of the
  sidebar (or in the ☰ menu on a phone).
- If the team suspends an account, the dashboard is replaced by a message asking them to
  contact support, and nothing can be added until access is restored.

## 3. First visit: onboarding

1. **"Where should we reach you?"** WhatsApp number (country picker) and the consent box. This is
   how giveaway winners are contacted. **Skip for now** is allowed.
2. **"Which firm did you buy from?"** Cards for every listed partner with its code. Picking one
   opens **Add account** with that firm and code filled in. **I haven't bought one yet** goes to
   the overview.

## 4. Logging a purchased account

**Accounts → Add account** opens a three-step side panel (full screen on a phone), in the order
the client spec asks for:

| Step | Fields |
| --- | --- |
| Firm, model and size | Prop firm (only firms on the site, or *Other*), **model** (only the models that firm sells: Instant / 1-step / 2-step / Futures eval), **size** (only that model's sizes, or *Another size*), optional plan name, **number of accounts** (1–1000) |
| Order and checkout | **Order ID** (required: it is what we match), checkout email, purchase date, **promo code** (pre-filled from the firm), checkout name, price paid in USD or INR |
| Review | Optional trading login ID (with *never enter your trading password*), notes, and a summary |

The card then shows one of three statuses:

- **Verifying…**: we're matching the order ID and email against the firm's report. The trader can
  still edit or delete it.
- **Verified ✅**: locked. A **Payout rulebook** button appears (see below).
- **Not matched**: shows the reason the team picked (e.g. "Different code used") and a
  *buy with our code next time* link to that firm.

Every card has **Get help**, which opens a ticket already linked to that account.

### Payout rulebook

A verified account unlocks the rulebook for its firm + model + size (and the general rules for
that model). It lists profit target, daily and max drawdown and how they're measured, consistency
rule, minimum days, news and weekend rules, banned strategies, how and when to request a payout,
and common denial reasons, with a **Last checked** date and the mandatory warning to always confirm
on the firm's own site. Rulebooks can't be read without a verified purchase; the database enforces
this, not just the page.

## 4b. Payouts

**Payouts → Add payout**: firm, amount (USD or INR), date paid, an optional screenshot **link**
(Google Drive / Imgur; uploads arrive with the paid plan) and a tick for *show this on the Payout
Wall*. Entries show **In review → Approved / Not approved**. The trader can remove an entry at any
time.

## 5. Overview (updates live)

The home tab shows at a glance:

- **Accounts logged**, **Verified**, **Total spend** and **Open tickets**.
- **Recent activity** — "FundedSquad was verified by FundedFauj", "Support replied on …".
- **Current FundedFauj promo codes** for each firm with one-tap **Copy** buttons.
- A first-time card prompting them to add their first account if they have none.

## 6. Support tickets

**Support → New ticket**:

- Topic: **Payout problem** (delayed or denied), **Account purchase problem** (payment failing,
  UPI/card, account not received) or **Code problem** (code not working, wrong discount). Anything
  else points to the Discord #general channel.
- Optional: which logged account it's about.
- **Report a firm** (button on the Support page): choose the firm and describe what happened.
  Verified reports count toward the firm's Firm Watch record.
- Subject and message.

The ticket thread looks like a chat. Statuses the trader sees:

| Status | Meaning |
| --- | --- |
| Open | Waiting for the team |
| In progress | The team is working on it |
| Awaiting reply | The team replied and needs something from the trader |
| Resolved / Closed | Done. Replying again reopens it |

Replies, status changes and verifications appear **instantly**, without refreshing. A
badge on **Support** and a dot on the ticket show unread replies. The trader can
close a ticket themselves once they're happy.

## 7. Profile

Below the contact details is the **trading profile** card, *"Get firm picks that fit how you
trade"*: the client's 12 one-tap questions (buying soon, biggest problem, funded now, payouts so
far, firms bought from, account type, usual size, markets, style, platform, how you pay,
experience) plus state/city and Discord username.

Name, phone / WhatsApp and country (helps the team reach them quickly), plus their Google
email (read-only) and **Sign out**.

## Privacy and safety promises to traders

- Sign-in is through Google; FundedFauj never sees or stores a Google password.
- Traders only ever see their own accounts and tickets (enforced by the database rules, not
  just the screens).
- The form tells traders never to enter a trading-account password, and there is no field for
  one.

## Works on phones

On screens under 900 px the sidebar becomes a bottom tab bar (Overview, My accounts, Support,
Profile) and forms open full screen. Animations are reduced for people who turn on
"reduce motion".
