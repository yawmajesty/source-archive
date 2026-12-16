// ─────────────────────────────────────────────────────────────
// The five numbers along the top of the dashboard.
//
// The old Command Centre showed one money figure — invoiced and unpaid —
// and nothing else, while the books held every payment in and out with a
// date on it. You could not answer "how are we doing" from the screen, so
// you went to Finance instead, which is what a dashboard that has not
// earned its place makes you do.
//
// Five tiles, never six: in, out, net, owed, quoted. Each against last
// month, because a number without a direction is trivia.
//
// Pure. Takes rows, returns numbers. The fetching is in the action.
// ─────────────────────────────────────────────────────────────

export interface CostRow {
  direction: string | null;
  amount: number | string | null;
  date_paid: string | null;
}

export interface InvoiceRow {
  status: string | null;
  created_at: string | null;
  line_items: unknown;
  /** A deposit invoice asks for a share of its total, not all of it. */
  deposit_percent?: number | null;
  /** Paid so far, added up from the payment rows. */
  paid_so_far?: number | null;
}

export interface MoneyTile {
  key: "in" | "out" | "net" | "owed" | "quoted";
  label: string;
  value: number;
  /** The previous month's figure, for the arrow. Null where it means nothing. */
  previous: number | null;
  /** A second line under the number: "oldest 10 days", "3 invoices". */
  note: string | null;
  /** Up is good for in and net, bad for out. Drives the colour, not the arrow. */
  upIsGood: boolean;
}

/** First instant of the month `offset` months back from `now`. */
export function monthStart(now: Date, offset = 0): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
}

function inMonth(iso: string | null, from: Date, to: Date): boolean {
  if (!iso) return false;
  const t = new Date(iso).getTime();
  return Number.isFinite(t) && t >= from.getTime() && t < to.getTime();
}

function num(v: unknown): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
}

/** What an invoice still asks for: its share of the total, less anything paid. */
export function invoiceOwed(invoice: InvoiceRow): number {
  const total = invoiceTotal(invoice.line_items);
  const pct = num(invoice.deposit_percent);
  const asked = pct > 0 && pct <= 100 ? total * (pct / 100) : total;
  const paid = num(invoice.paid_so_far);
  return Math.max(0, Math.round((asked - paid) * 100) / 100);
}

/** Line items are the only record of an invoice's total — it is not stored. */
export function invoiceTotal(lineItems: unknown): number {
  if (!Array.isArray(lineItems)) return 0;
  return lineItems.reduce<number>((sum, li) => {
    const row = li as Record<string, unknown> | null;
    return sum + num(row?.amount_usd);
  }, 0);
}

/** How long ago, in whole days. */
export function daysSince(iso: string | null, now: Date): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return null;
  return Math.max(0, Math.floor((now.getTime() - t) / 86_400_000));
}

export function buildMoneyTiles(
  costs: CostRow[],
  invoices: InvoiceRow[],
  now = new Date(),
): MoneyTile[] {
  const thisFrom = monthStart(now, 0);
  const nextFrom = monthStart(now, -1);
  const lastFrom = monthStart(now, 1);

  const sum = (dir: string, from: Date, to: Date) =>
    costs
      .filter((c) => c.direction === dir && inMonth(c.date_paid, from, to))
      .reduce((s, c) => s + num(c.amount), 0);

  const inNow = sum("in", thisFrom, nextFrom);
  const inPrev = sum("in", lastFrom, thisFrom);
  const outNow = sum("out", thisFrom, nextFrom);
  const outPrev = sum("out", lastFrom, thisFrom);

  // Unpaid means sent and not settled. A draft is scratch space and is
  // counted under "quoted" instead, where being speculative is the point.
  //
  // Owed is what is still owed, which is two corrections to the figure
  // this tile used to show. A production invoice raised for the whole
  // run with a 30% deposit against it asks for 30%, not 100% — the
  // finance page has always read it that way and the dashboard did
  // not, so the two disagreed about the same invoice. And a deposit
  // already received is not owed by anybody.
  const unpaid = invoices.filter((i) => i.status === "sent");
  const owed = unpaid.reduce((s, i) => s + invoiceOwed(i), 0);
  const ages = unpaid
    .map((i) => daysSince(i.created_at, now))
    .filter((d): d is number => d !== null);
  const oldest = ages.length > 0 ? Math.max(...ages) : null;

  const drafts = invoices.filter((i) => i.status === "draft");
  const quoted = drafts.reduce((s, i) => s + invoiceTotal(i.line_items), 0);

  const plural = (n: number, one: string, many = `${one}s`) =>
    `${n} ${n === 1 ? one : many}`;

  return [
    { key: "in", label: "In this month", value: inNow, previous: inPrev, note: null, upIsGood: true },
    { key: "out", label: "Out this month", value: outNow, previous: outPrev, note: null, upIsGood: false },
    {
      key: "net",
      label: "Net this month",
      value: inNow - outNow,
      previous: inPrev - outPrev,
      note: null,
      upIsGood: true,
    },
    {
      key: "owed",
      label: "Owed to you",
      value: owed,
      previous: null,
      note:
        unpaid.length === 0
          ? "Nothing outstanding"
          : `${plural(unpaid.length, "invoice")}${oldest !== null ? `, oldest ${plural(oldest, "day")}` : ""}`,
      upIsGood: false,
    },
    {
      key: "quoted",
      label: "Quoted, not accepted",
      value: quoted,
      previous: null,
      note: drafts.length === 0 ? "No open quotes" : plural(drafts.length, "quote"),
      upIsGood: true,
    },
  ];
}

/** "+12%", "−40%", or null when there is nothing honest to compare against. */
export function percentChange(value: number, previous: number | null): number | null {
  if (previous === null || previous === 0) return null;
  return Math.round(((value - previous) / Math.abs(previous)) * 100);
}

/** Whole dollars. The dashboard is for scanning, not for reconciling. */
export function money(value: number): string {
  const sign = value < 0 ? "−" : "";
  return `${sign}$${Math.abs(Math.round(value)).toLocaleString("en-US")}`;
}
