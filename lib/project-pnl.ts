// ─────────────────────────────────────────────────────────────
// What a project is worth, and what it has actually done.
//
// The app answered this twice, differently, in two places. The
// project page worked a margin out from the styles — client price
// times quantity, less factory cost times quantity — and called it
// the P&L. The finance page added up the cost ledger and called that
// the P&L. They disagree by design: one is what the work is worth,
// the other is what has cleared the bank, and halfway through a
// collection those are nowhere near each other.
//
// Reading either alone is misleading. A project in sampling shows a
// loss on cash and a healthy margin on styles, and both are true. So
// this computes all three sides once and hands them over together:
//
//   expected   what the styles say the project will make
//   invoiced   what has actually been billed, and paid
//   actual     what has moved through the ledger, in and out
//
// Pure: no database, no React. The project page, the finance page and
// anything else that asks "is this making money" go through here, so
// a figure cannot mean one thing on one screen and another on the
// next.
// ─────────────────────────────────────────────────────────────

import type { PriceTier, Product } from "./mock-data";
import { receivedOn } from "./invoice-payments";
import { sumInvoice } from "./invoice-total";
import { COMMISSION_CATEGORY } from "./cost-categories";

export interface LedgerRow {
  project_id: string | null;
  client_id: string | null;
  direction: string | null;
  amount_gbp: number | null;
  date_paid: string | null;
  category: string | null;
  description: string | null;
  cost_type: string | null;
}

export interface InvoiceLike {
  id: string;
  client_id: string | null;
  title?: string | null;
  round?: number | null;
  invoice_kind?: string | null;
  status?: string | null;
  line_items?: unknown;
  deposit_percent?: number | null;
  created_at?: string | null;
  paid_at?: string | null;
  /** Paid so far, where the loader fetched it. See lib/invoice-payments.ts. */
  paid_so_far?: number | null;
}

export interface StyleLine {
  id: string;
  name: string;
  stage: string;
  qty: number;
  /** Per unit, what the client pays. Null when nothing is set. */
  clientUnit: number | null;
  /**
   * Per unit, what it costs us — the factory's quote, or the target
   * standing in for it until one arrives, so the margin has a cost
   * side to work from.
   */
  costUnit: number | null;
  /**
   * Per unit, strictly what the factory has quoted. Null when it has
   * not quoted at all.
   *
   * Separate from costUnit on purpose: costUnit falls back to the
   * target, which made an unquoted style read as having landed
   * exactly on target rather than as still waiting.
   */
  quotedUnit: number | null;
  revenue: number;
  cost: number;
  margin: number;
  marginPct: number | null;
  /** Nothing to price it with, so it counts toward neither side. */
  unpriced: boolean;
  excluded: boolean;

  /** What we aimed to pay per unit. */
  targetUnit: number | null;
  /** Quote against target, per unit. Negative is under, which is good. */
  targetSpreadUnit: number | null;
  sampleFee: number | null;
  sampleCost: number | null;
  /** Fee less cost. What a round of sampling earns, or loses. */
  sampleMargin: number | null;
}

export interface ProjectPnl {
  /** ── What the styles say it will make ── */
  expectedRevenue: number;
  expectedCost: number;
  expectedMargin: number;
  expectedMarginPct: number | null;
  /** Styles carrying enough to be costed, and those that are not. */
  pricedStyles: number;
  unpricedStyles: number;
  excludedStyles: number;
  units: number;

  /** ── What has been billed ── */
  invoicedTotal: number;
  invoicedPaid: number;
  invoicedOutstanding: number;
  invoiceCount: number;

  /** ── What has moved ── */
  received: number;
  spent: number;
  net: number;
  netPct: number | null;
  /**
   * Commission already paid out, which is part of `spent` above.
   *
   * Held separately because commission is a percentage of profit, and
   * if paying it counted against that profit the two would chase each
   * other down: pay 10%, profit falls, the 10% owed falls with it.
   */
  commissionSpent: number;
  /**
   * The figure a commission is struck on: everything received less
   * everything spent EXCEPT commission. Never the same as `net` once a
   * payout has been made.
   */
  profitBeforeCommission: number;
  lastMovement: string | null;
  /**
   * The date money last came IN, which is not the same as the last
   * movement: a collection where only costs are landing is not active
   * in the sense that matters for ranking.
   */
  lastPayment: string | null;

  /** ── The gap ── */
  /** Expected revenue not yet billed to anyone. */
  toInvoice: number;
  /** How much of the expected revenue has actually arrived, 0–1. */
  collected: number | null;

  styles: StyleLine[];
}

const n = (v: unknown): number => {
  const x = typeof v === "number" ? v : Number(v);
  return Number.isFinite(x) ? x : 0;
};

/**
 * The price to use when a style is quoted in volume bands.
 *
 * The planned quantity decides it: a style with a 300-unit order
 * should be costed at the 300 band, not the middle one. The old code
 * took the median tier regardless of what was actually being ordered,
 * which quietly priced a 1,000-unit run at the 300 rate.
 */
export function tierPrice(
  tiers: PriceTier[] | null | undefined,
  qty: number,
  fallback: number | null | undefined,
): number | null {
  if (tiers && tiers.length > 0) {
    const sorted = [...tiers].sort((a, b) => a.moq - b.moq);
    // The best band this quantity qualifies for, or the smallest if it
    // does not reach the first one.
    let chosen = sorted[0];
    for (const t of sorted) if (qty >= t.moq) chosen = t;
    return chosen.unit_price_usd;
  }
  return fallback ?? null;
}

/**
 * One style's contribution.
 *
 * Revenue is client_unit_price_usd and nothing else. It used to fall
 * back to quoted_cost_usd, which is the FACTORY's price to us — so a
 * style with no client price was booked as earning exactly what it
 * cost, and showed a margin of zero rather than announcing it was
 * unpriced. Two different numbers were being added into one column.
 */
export function styleLine(p: Product): StyleLine {
  const qty = p.order_qty ?? p.moq ?? 0;
  const excluded = Boolean(p.production_excluded_at);
  const clientUnit = tierPrice(p.price_tiers, qty, p.client_unit_price_usd ?? null);
  const quotedUnit = tierPrice(p.internal_price_tiers, qty, p.quoted_cost_usd ?? null);
  const costUnit = quotedUnit ?? p.target_cost_usd ?? null;

  const revenue = clientUnit != null && qty > 0 ? clientUnit * qty : 0;
  const cost = costUnit != null && qty > 0 ? costUnit * qty : 0;
  const margin = revenue - cost;

  const targetUnit = p.target_cost_usd ?? null;
  const fee = p.sample_fee_usd ?? null;
  const sampleCost = p.sample_cost_usd ?? null;

  return {
    id: p.id,
    name: p.name,
    stage: String(p.stage ?? ""),
    qty,
    clientUnit,
    costUnit,
    quotedUnit,
    revenue,
    cost,
    margin,
    marginPct: revenue > 0 ? (margin / revenue) * 100 : null,
    unpriced: clientUnit == null || qty <= 0,
    excluded,

    targetUnit,
    // Against the real quote, not the target standing in for one.
    targetSpreadUnit: targetUnit != null && quotedUnit != null ? quotedUnit - targetUnit : null,
    sampleFee: fee,
    sampleCost,
    sampleMargin: fee != null || sampleCost != null ? (fee ?? 0) - (sampleCost ?? 0) : null,
  };
}

export function computeProjectPnl(input: {
  products: Product[];
  /** Invoices for this project's client, filtered to the project where known. */
  invoices: InvoiceLike[];
  ledger: LedgerRow[];
}): ProjectPnl {
  const styles = input.products.map(styleLine);
  const counted = styles.filter((s) => !s.excluded);

  let expectedRevenue = 0;
  let expectedCost = 0;
  let units = 0;
  let pricedStyles = 0;
  let unpricedStyles = 0;
  for (const s of counted) {
    if (s.unpriced) {
      unpricedStyles += 1;
      // Its cost still counts if we know it: work being done on a style
      // nobody has priced is a real cost, and hiding it flatters the
      // margin of everything around it.
      expectedCost += s.cost;
      continue;
    }
    pricedStyles += 1;
    units += s.qty;
    expectedRevenue += s.revenue;
    expectedCost += s.cost;
  }
  const expectedMargin = expectedRevenue - expectedCost;

  // ── Invoiced ──
  let invoicedTotal = 0;
  let invoicedPaid = 0;
  for (const inv of input.invoices) {
    if (inv.status === "draft") continue;
    const total = sumInvoice(inv.line_items);
    const pct = n(inv.deposit_percent);
    const due = pct > 0 && pct <= 100 ? total * (pct / 100) : total;
    invoicedTotal += due;
    // An invoice half settled is half paid. Reading only the status
    // here had a production deposit show as nothing received against
    // the collection it was a deposit for.
    invoicedPaid += Math.min(due, receivedOn(inv, due));
  }
  const invoiceCount = input.invoices.filter((i) => i.status !== "draft").length;

  // ── Ledger ──
  let received = 0;
  let spent = 0;
  let commissionSpent = 0;
  let lastMovement: string | null = null;
  let lastPayment: string | null = null;
  for (const row of input.ledger) {
    const amount = n(row.amount_gbp);
    const d = row.date_paid;
    if (row.direction === "in") {
      received += amount;
      if (d && (!lastPayment || d > lastPayment)) lastPayment = d;
    } else {
      spent += amount;
      if (row.category === COMMISSION_CATEGORY) commissionSpent += amount;
    }
    if (d && (!lastMovement || d > lastMovement)) lastMovement = d;
  }
  const net = received - spent;

  const toInvoice = Math.max(0, expectedRevenue - invoicedTotal);

  return {
    expectedRevenue,
    expectedCost,
    expectedMargin,
    expectedMarginPct: expectedRevenue > 0 ? (expectedMargin / expectedRevenue) * 100 : null,
    pricedStyles,
    unpricedStyles,
    excludedStyles: styles.length - counted.length,
    units,

    invoicedTotal,
    invoicedPaid,
    invoicedOutstanding: Math.max(0, invoicedTotal - invoicedPaid),
    invoiceCount,

    received,
    spent,
    net,
    netPct: received > 0 ? (net / received) * 100 : null,
    commissionSpent,
    profitBeforeCommission: received - (spent - commissionSpent),
    lastMovement,
    lastPayment,

    toInvoice,
    collected: expectedRevenue > 0 ? Math.min(1, received / expectedRevenue) : null,

    styles,
  };
}

/**
 * Where a project is, in one phrase.
 *
 * Ranking by margin alone puts a finished job and one that has not
 * started next to each other with no way to tell them apart, and the
 * difference is most of what you want to know.
 */
export function pnlVerdict(p: ProjectPnl): {
  label: string;
  tone: "good" | "warn" | "bad" | "mute";
  detail: string;
} {
  if (p.expectedRevenue === 0 && p.received === 0 && p.spent === 0) {
    return { label: "Nothing costed", tone: "mute", detail: "No prices on the styles and no money either way." };
  }
  if (p.expectedRevenue > 0 && p.expectedMargin < 0) {
    return {
      label: "Priced at a loss",
      tone: "bad",
      detail: "The styles cost more than they are being sold for.",
    };
  }
  if (p.spent > 0 && p.received === 0) {
    return {
      label: "Nothing in yet",
      tone: "warn",
      detail: "Money has gone out on this and none has come back.",
    };
  }
  if (p.invoicedOutstanding > 0) {
    return {
      label: "Awaiting payment",
      tone: "warn",
      detail: "Invoiced and not yet paid.",
    };
  }
  if (p.toInvoice > 0) {
    return {
      label: "Work not billed",
      tone: "warn",
      detail: "The styles are worth more than has been invoiced.",
    };
  }
  if (p.net > 0) return { label: "In profit", tone: "good", detail: "More in than out." };
  return { label: "On track", tone: "mute", detail: "Nothing outstanding." };
}
