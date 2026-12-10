# Admin experience (editorial desk)

How the FundedFauj team runs the site from `/admin`. For what traders see, read
`USER_EXPERIENCE.md`; for the system, `../MEMORY.md`.

## Signing in

- Go to `/admin` and enter the admin ID and password (Cloudflare secrets `ADMIN_USER` and
  `ADMIN_PASSWORD`; the password must be at least 12 characters).
- Sessions last 2 hours. Too many wrong attempts are rate-limited.
- Changing either secret in Cloudflare signs out every admin session immediately.
- **Sign out** and **View website** are at the bottom of the sidebar.

The sidebar (a scrollable bottom bar on a phone) has seven sections.

## 1. Overview — the funnel at a glance

| Card | What it counts |
| --- | --- |
| **Signed up** | Everyone who registered with Google, and how many in the last 7 days |
| **Bought an account** | Traders with at least one non-rejected purchase, and the % of sign-ups that is |
| **Awaiting review** | Purchase entries still pending, and how many accounts they cover |
| **Open tickets** | Tickets not resolved/closed, and how many have a new trader reply |
| **Verified accounts** | Accounts you have verified |
| **Accounts logged** | Pending + verified accounts, and the number of rejected entries |
| **Trader spend** | Total price traders entered, per currency (rejected entries excluded) |
| **Email signups** | Name + email leads collected by the signup pop-up |

Below the cards: a **sign-ups per day** chart for the last 14 days, the **latest purchases**,
**accounts by platform** (accounts and number of traders per firm) and the **top promo codes**.
**Traders CSV** downloads every trader with their totals.

## 2. Purchases — verifying what traders bought

- Opens on **Pending** by default. Switch to Verified, Rejected or All; filter by firm; search by
  trader name/email, checkout email, order ID or promo code.
- Click a row to open it: every field the trader entered, their receipt (**Open receipt**), and
  three actions: **Verify**, **Reject**, or back to **Pending**, each with an optional note the
  trader will see.
- Typical check: match the order ID, checkout email and promo code against the prop firm's
  affiliate dashboard, then verify.
- Verified entries are locked for the trader.
- **Export CSV** downloads the current filter for spreadsheets or for sending to a firm.

## 3. Traders — everyone who signed up

- List with contact (phone, country), accounts bought, open tickets, joined date, last seen and
  status. Search by name, email or phone. **Export CSV** for the whole list.
- **Click a trader** for their full profile: contact details, whether they finished onboarding,
  active sessions, every purchase with status, code and price, and every ticket (click one to
  jump to it).
- **Suspend trader** signs them out everywhere and blocks sign-in. **Restore access** undoes it.
- **Email** opens your mail app addressed to them.

## 4. Tickets — the complaint portal

- The queue puts tickets with a new trader reply (purple dot) first. Filter by Active, Open,
  In progress, Awaiting reply, Resolved, Closed or All.
- Open a ticket to see the conversation, the trader's details and the linked account.
- Write a reply and choose the status it should move to (default **Awaiting reply**). The
  trader gets an unread badge.
- Change **status** and **priority** (low / normal / high / urgent) from the details panel.
- If the trader replies to a resolved or closed ticket, it reopens automatically.

## 5. Promo codes — which code for which platform

One table, one row per prop firm:

| Column | What it controls |
| --- | --- |
| **Promo code** | The code shown on the homepage, in the trader dashboard, and pre-filled when a trader logs a purchase for that firm (saved in capitals) |
| **Offer shown to traders** | e.g. "20% off all challenges" |
| **Auto-apply / package URL** | The firm's affiliate link that applies the code automatically, if they give you one |
| **Expires** | After this date the offer is hidden automatically |
| **Accounts logged** | How many accounts traders logged for that firm, and how many used the current code |

Press **Save codes**. Changes are live immediately. Add or remove firms on the Catalog page.

## 6. Catalog — best picks

Add, edit, reorder and remove the firms in the best-picks list: name, logo mark, description,
website, ranking order, featured flag, plus the same code/offer fields. **Save catalog**
publishes it.

## 7. Pop-up — content and display rules

**Content**

- **Type**: *Register with Google* (sends visitors to sign-in), *Name + email signup form*
  (collects leads shown on the right), or *Community invite* (a Telegram/WhatsApp/Discord link).
- Title, message, optional button text, community URL (HTTPS only).

**When it appears**

| Rule | Options |
| --- | --- |
| After (seconds on page) | 0–120 |
| And after scrolling (% of page) | 0–100; 0 means no scrolling needed |
| Devices | Desktop and mobile, desktop only, mobile only |
| How often per visitor | Once, once every N days (1–90), once per visit, every page load |
| Hide for signed-in traders | On by default; the register type is always hidden for them |

The live **preview** and a plain-English summary ("Shows once per visitor, after 6s and 25%
scroll, on all devices…") update as you type. Every save counts as a new pop-up, so visitors who
dismissed the old one can see the new one once. Untick **Pop-up is live** to switch it off.

The **Email signups** list on the same page shows every lead from the signup form.

## Daily routine (suggested)

1. **Overview** → anything in *Awaiting review* or *need a reply*?
2. **Tickets** → answer purple-dot tickets first, set urgent priority where needed.
3. **Purchases** → verify the pending ones against the firms' affiliate reports.
4. Weekly: check **accounts by platform** and **top promo codes**, update **Promo codes** and the
   **Pop-up** when offers change, export the CSVs for records.
