# Trader experience

What a trader (a visitor who bought a prop-firm account through FundedFauj) sees and can do,
step by step. For the team's side see `ADMIN_EXPERIENCE.md`; for the system see `../MEMORY.md`.

## 1. Finding FundedFauj

On the homepage the visitor compares prop firms, reads the rules and copies a FundedFauj promo
code. Three things invite them to register:

- **Sign in** in the header (changes to **Dashboard** once they are signed in).
- The **"Register your funded accounts"** section at the bottom of the page, with a
  **Continue with Google** button and the benefits: track every purchase, priority support,
  first access to exclusive codes.
- The **pop-up**, if the team has switched it on. When it appears and how often is set by the
  team (see the admin guide). Traders who are already signed in don't see the register pop-up.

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

The dashboard opens with **"Which firm did you buy from?"** and cards for every firm in the
best-picks list. Picking a firm and pressing **Continue** opens the **Add account** form with
that firm and its FundedFauj promo code already filled in. **I'll do this later** goes straight to
the overview.

## 4. Logging a purchased account

**My accounts → Add account** opens a three-step side panel (full screen on a phone) with a
progress bar and a review screen before saving:

| Section | Fields |
| --- | --- |
| The account | Prop firm (from the list, or *Other* with a name), account type (instant / evaluation / other), plan name, account size, **number of accounts** (1–1000, so someone who bought 100 accounts logs one entry with 100) |
| Checkout details | **Name and email used at checkout** (pre-filled from Google, editable), order ID, **promo code** (pre-filled from the firm), price paid in USD or INR, purchase date |
| Optional | Trading account login ID (with a clear warning: *never enter your trading password*), notes. Receipt upload will return when the project moves to Firebase's pay-as-you-go plan |

After saving, the entry shows as a card with status **Pending review**.

- While **pending**, the trader can edit or delete it.
- When the team **verifies** it, it locks and shows **Verified** plus any note from the team.
- If it's **rejected**, the card shows the team's note explaining why (e.g. "order ID not
  found"), so the trader can raise a ticket or add a corrected entry.
- Every card has a **Get help** button that opens a ticket already linked to that account.

## 5. Overview (updates live)

The home tab shows at a glance:

- **Accounts logged**, **Verified**, **Total spend** and **Open tickets**.
- **Recent activity** — "FundedSquad was verified by FundedFauj", "Support replied on …".
- **Current FundedFauj promo codes** for each firm with one-tap **Copy** buttons.
- A first-time card prompting them to add their first account if they have none.

## 6. Support tickets

**Support → New ticket**:

- Category: payout issue, account access, promo code / discount, refund, rules question, other.
- Optional: which logged account it's about.
- Subject and message.

The ticket thread looks like a chat. Statuses the trader sees:

| Status | Meaning |
| --- | --- |
| Open | Waiting for the team |
| In progress | The team is working on it |
| Awaiting reply | The team replied and needs something from the trader |
| Resolved / Closed | Done. Replying again reopens it |

Replies, status changes and verifications appear **instantly**, without refreshing. A purple
badge on **Support** and a dot on the ticket show unread replies. The trader can
close a ticket themselves once they're happy.

## 7. Profile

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
