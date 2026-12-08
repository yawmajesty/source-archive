# Finance — design handoff

Everything in Source Archive that deals with money, in one list, for a
reskin. Eleven surfaces across five routes plus two documents that leave
the building.

The money side grew one screen at a time and shows it: three different
card shapes, two different ways of saying "paid", one screen still
painting a status orange when the rest of the system has no orange in
it. Nothing here needs new features. It needs to look like one
application.

---

## 0 — The system it has to match

These are the live tokens in `app/globals.css`. The reskin should use
them, not new ones. Both themes are real and both are used daily.

### Colour

| Token | Light | Dark | Used for |
|---|---|---|---|
| `--sa-bg` | `#ECEEF2` | `#1C1C1E` | Page behind everything |
| `--sa-window` | `#FFFFFF` | `#2A2A2D` | Cards, panels, rows |
| `--sa-border` | `#E1E1E6` | `#3A3A3E` | Hairlines, table rules |
| `--sa-text-primary` | `#1D1D1F` | `#F2F2F3` | Figures, names |
| `--sa-text-secondary` | `#3A3A3F` | `#C9CBD0` | Labels |
| `--sa-text-tertiary` | `#62646B` | `#A0A3AA` | Captions, units |
| `--sa-accent` | `#2460CF` | `#4C8DF6` | Links, primary action, the "paid" fill |
| `--sa-success` | `#1B7F45` | `#6FCF97` | Money in, margin, profit |
| `--sa-warning` / `--sa-danger` | `#DC2F12` | `#FF7A5C` | The one red |
| `--sa-chip` | `#E9E9ED` | `#3D3D42` | Neutral pills, empty track |

**There is no orange and no amber anywhere in this system.** One red
does every job red does: a loss, an overdue invoice, a quote above
target, a payment that failed. If something needs to read as "waiting
rather than wrong", it is grey, not yellow.

The cost-build ramp, for stacked bars only — five slices of one number,
never five categories:

```
--sa-s1 #0A3D91   --sa-s2 #2460CF   --sa-s3 #5B9BF5
--sa-s4 #A6C8FA   --sa-s5 #D6E5FD
```

### Shape

```
--sa-r-card    18px   a panel on the page
--sa-r-panel   14px   a panel inside a panel
--sa-r-dialog  24px   anything over the page
--sa-r-field   10px   inputs
capsule        999px  buttons, chips, segmented controls, nav items
--sa-control-h 34px   every control, 44px on touch
```

Cards are glass: `--sa-glass` over the page background with a hairline
edge and a soft shadow, `backdrop-filter: blur(18px) saturate(1.6)`.

### Type

13px body. 24px page titles. 12px uppercase section titles at 0.08em
tracking. 10–11px uppercase captions at 0.07em. **Every figure is
tabular** — `font-variant-numeric: tabular-nums`, no exceptions, because
these screens are read as columns.

### Money, written down

- All figures are **US dollars**. The ledger column is still named
  `amount_gbp` for historical reasons and has stored dollars since the
  base currency changed. Never print a pound sign.
- Negative is `-$1,234`, not `($1,234)`.
- Totals are whole dollars. Per-unit prices carry cents.
- A figure that is not set reads `—`, never `$0`. The difference between
  "nothing" and "zero" is most of the information on these screens.

---

## 1 — Finance (`/finance`)

The main screen. Four sections, in the order the questions get asked.

### 1a. Receivables

Four stat tiles — Outstanding, Over 30 days, Oldest, Dormant clients —
then a four-bucket ageing bar (under 30 / 31–60 / 61–90 / over 90), then
a table of clients against those buckets.

**Not visible in a screenshot:** invoices in this system carry no due
date, so ageing runs from the day an invoice was *raised*. "60 days old"
is not the same claim as "30 days overdue" and the copy has to keep
saying which it means. Don't let the reskin tidy that caveat away.

### 1b. Profit & loss

Four tiles — Revenue, Gross profit, Overheads, Net — then a month table:
revenue, cost of sales, gross, margin %, overheads, net. Six months with
a "show all 12".

**Not visible:** this is **cash basis**. Revenue is money that arrived,
not invoices raised. Say so on the screen.

### 1c. Which projects are making money ← *the one that matters*

The screen the whole finance side was rebuilt around. Each project is a
card carrying **two columns that are never added together**:

```
ARCHIVE SHOWCASE                              Awaiting payment
Source [Archive] · AW27 · last paid 9 Dec

  EXPECTED                    ACTUAL SO FAR
  Revenue      $57,100        Received      $14,355
  Cost         $49,100        Spent         $11,680
  ─────────────────────       ──────────────────────
  Margin        $8,000  14%   Net            $2,675  19%

  ████████░░░░░░░░░░░░░░░░░░░░░░░░
  25% of the expected revenue has arrived · $360 invoiced and
  unpaid · $42,385 not billed yet · 1 style with no price
```

- **Left is what the styles say it will make.** Client price × quantity
  less factory cost × quantity.
- **Right is what has cleared the bank.** From the cost ledger.
- They disagree by design. Halfway through a collection they are nowhere
  near each other and both are true. The design must keep them visibly
  apart — a divider, two panels, anything but one row of six figures.
- **The bar is two readings of one track**: `--sa-s4` is how much has
  been invoiced, `--sa-accent` is how much of that has arrived, and the
  remaining `--sa-chip` is work not billed yet.
- **The verdict chip** top-right is one of: *In profit*, *Awaiting
  payment*, *Work not billed*, *Nothing in yet*, *Priced at a loss*,
  *Nothing costed*, *On track*. Only *Priced at a loss* is red.
- Above the list: four totals and a "Rank by" segmented control —
  **Recently paid** (default), Expected margin, Cash so far, Owed to us,
  Not billed yet.
- Below the list: a collapsed line, *"N projects left out of the
  figures"*, for in-house work that is not the company's money.

### 1d. Reconcile panel

A two-press panel: *Check what's missing* lists every paid invoice and
what will happen to it; *Update N payments* writes. Currently the
plainest thing on the page and could carry more weight — it is the
control that makes the numbers above correct.

---

## 2 — Project P&L dialog

Opens over the finance page when a project card is pressed, so the
projects you were comparing stay behind it. 760px wide.

- Header: project, client, season, style count, verdict chip.
- The same two columns as the card, at dialog size.
- Then **one row per style** — name, stage, units, revenue, margin —
  each expanding in place to two blocks:
  - **Production**: in collection, stage, target cost a unit, factory
    quoted a unit, against target (red when over), client price a unit,
    margin.
  - **Sampling**: fee charged, what it cost us, sample P&L.
- Footer: a checkbox to leave the project out of the figures, and
  *Open the collection*.

**This is the newest surface and the one closest to right.** Treat it as
the reference for how the rest should feel.

---

## 3 — Project Money tab (`/projects/[id]?tab=money`)

Five stacked sections. Currently correct and plain.

1. **Is this making money** — the same two columns and bar, full width.
2. **Billed** — every invoice on the collection: name, paid/raised date,
   deposit note, amount, Paid/Unpaid.
3. **Money in and out** — only this collection's ledger lines, newest
   first: date, description, category chip, `+$x` green or `−$x`.
4. **Where the margin comes from** — styles ranked by contribution.
   Units, revenue, cost, margin, %. An unpriced style says *No client
   price set* in red rather than showing a zero.
5. **Sampling and supplier quotes** — sampling P&L, and how the
   factory's quotes landed against target.

---

## 4 — Cost Tracker (`/costs`)

The ledger. 1,100 lines of code and the screen the owner described as
"one long ledger" — it is the thing the project views exist to replace,
but it is still where a cost gets filed, corrected and receipted.

Holds: entry rows with direction in/out, category chip, client and
project, amount, paid date, receipt attach/view, edit, soft delete with
a reason, and a deleted-entries view.

**The reskin's job here** is to make it feel like a ledger on purpose
rather than a table that grew: dense, scannable, monospaced figures,
clear in/out, and filters that are obvious. It should not try to become
a dashboard — the other screens are the dashboard.

---

## 5 — Invoices (`/invoices`)

List with filters (Outstanding / Paid / All / Set aside), each row
carrying client, title, age, total, status, and actions: Mark paid,
chase draft, open PDF, set aside, archive client.

**Known inconsistency to fix in the reskin:** the "Sent" status is
currently painted `rgba(255,149,0,.14)` — hard-coded orange, from before
the one-red rule. There is no orange in this system. Sent should be
neutral; only *overdue* earns red.

**Not visible:** marking an invoice paid now writes it into the P&L and
files it against a project. The row should say that happened, rather
than only turning a badge green.

---

## 6 — Quote builder (`/projects/[id]/quotes`)

1,300 lines. Builds the invoice a client receives: pick styles, set
quantities and prices, deposit percentage, terms, then send.

Currently the least designed surface on the money side and the one a
client's impression depends on most.

---

## 7 — Product Price section (`/products/[id]#price`)

Per style. One price / Line by line toggle, four figures (target cost,
factory cost, client price, our margin), a stacked bar splitting the
client price into what each part buys, the breakdown list underneath,
and a price-by-quantity table with both sides of every volume break.

This was reskinned recently and is **in line** — use it as a second
reference alongside the dialog in section 2.

---

## 8 — Cost sheet dialog

Opens over the product page. Per-garment breakdown by section (shell
fabric, lining, trims, other) plus CMT, freight, duty and overhead, with
the four figures pinned at the bottom so the margin moves as lines are
typed. Also carries *Send to factory to fill in*, which shares a link a
factory fills in themselves.

The editor body inside it is the oldest code on the money side and looks
it — rows of bare inputs. Worth the most attention of anything in this
document after section 1c.

---

## 9 — Invoice document (PDF + HTML)

What the client actually receives, in two renderers that must agree:
`buildSavedInvoiceHTML` and `buildInvoicePDF` in `lib/invoice-pdf.ts`.

Header with title and total due, line items with optional photos, totals
(with a deposit split for production invoices), then **bank accounts** —
one block per account, headed by label and currency, under *"Pay into
whichever suits you"* when there is more than one — and terms.

**Constraint:** the PDF is drawn with jsPDF's built-in Helvetica, which
is WinAnsi. No macrons, no curly quotes, no em dashes that are not in
that set. The HTML version can have them; the PDF cannot, and this has
already produced "KMru" on a client invoice once.

---

## 10 — Client portal Invoices (`/portal/[clientId]`)

The client's own view, already rebuilt to the portal handoff. Three stat
tiles (To pay / Paid / Coming), list and detail, *Pay by card* /
*Bank transfer details* / *Download PDF*.

**Rule:** the client sees their price, the order total, sample fees and
price by quantity. **They never see factory cost, the cost breakdown,
margin or price history** — and those must not be in the data sent to
the portal, not merely hidden in the markup.

Nothing here needs reskinning. It is listed so the reskin of 1–9 does
not drift away from it.

---

## 11 — Settings → Invoice settings (`/settings`)

Bank accounts as a repeatable list — add, reorder, remove — each with
label, currency, account name, bank, account number, sort code, routing
number, SWIFT/BIC, IBAN, location, address, date opened and a note to
the client. Then payment terms.

Recently rebuilt and fine. Listed for completeness.

---

## What to fix while reskinning

1. **Three card shapes.** Finance uses `rounded-lg` with a plain border;
   the project tab uses `sa-glass` at `--sa-r-card`; the cost tracker
   uses something else again. Pick one.
2. **Two vocabularies for the same thing.** "Received", "Paid", "Cash
   so far" and "Money in" all mean one thing. So do "Costs", "Spent" and
   "Money out". Choose a pair and use it everywhere.
3. **The orange on Invoices**, section 5.
4. **Empty states.** Most of these screens have none, so a new agency
   sees a correct and completely blank page.
5. **Mobile.** The money screens were built desktop-first and the tables
   scroll sideways. The portal solved this by collapsing to rows; the
   same answer should work here.

## Order worth doing it in

1c and 2 first — they are what gets looked at daily. Then 8 and 6, which
are where the work actually happens. Then 4 and 5. Then the document in
9, which is the only one a client ever sees.
