// ─────────────────────────────────────────────────────────────
// An invoice paid in parts.
//
// A production run is not paid in one go. A deposit lands, the goods
// are made, the balance lands weeks later — and before this there was
// nowhere to put the deposit. The only two options were to mark the
// whole invoice paid, which booked money that had not arrived, or to
// leave it unpaid, which left a real payment out of the books
// entirely. Both of them make the accounts wrong.
//
// So: payments are their own rows, and what an invoice "is" follows
// from them. Status keeps its old vocabulary — 'sent' while anything
// is still owed, 'paid' once the payments cover what was due — so the
// portal, the dashboard and the project pages did not have to learn a
// new word, and a half-paid invoice correctly still reads as
// outstanding, because it is.
//
// Pure, and deliberately free of any node or supabase import that
// would stop it being used in the browser: the invoices screen does
// the same arithmetic as the server so the figures cannot disagree.
// ─────────────────────────────────────────────────────────────

import type { SupabaseClient } from "@supabase/supabase-js";

/** How the money arrived. Free text in the column, these in the UI. */
export const PAYMENT_METHODS = [
  { value: "transfer", label: "Bank transfer" },
  { value: "card", label: "Card" },
  { value: "cash", label: "Cash" },
  { value: "other", label: "Something else" },
] as const;

export type PaymentMethod = (typeof PAYMENT_METHODS)[number]["value"];

export function methodLabel(method: string | null | undefined): string {
  const hit = PAYMENT_METHODS.find((m) => m.value === method);
  return hit ? hit.label : "Payment";
}

export interface InvoicePayment {
  id: string;
  invoice_id: string;
  amount_usd: number;
  paid_on: string;
  method: string;
  note: string | null;
  recorded_by: string | null;
  created_at: string;
}

/**
 * A cent, as a tolerance.
 *
 * Deposit percentages produce thirds. 1/3 of $10,000 paid three times
 * is $9,999.99 and an invoice that will not close, which is how you
 * end up with a ledger full of invoices owing one cent forever.
 */
const CENT = 0.005;

export interface Settlement {
  /** What the invoice asked for, after any deposit percentage. */
  due: number;
  /** Added up from the payment rows. */
  paid: number;
  /** Never negative: an overpayment is shown as a credit, not a debt. */
  remaining: number;
  /** 0–100, for the bar. Capped, because 140% of a bar means nothing. */
  percent: number;
  /** The payments cover it. */
  settled: boolean;
  /** Something has been paid and something is still owed. */
  partial: boolean;
  /** Paid more than was asked for. Worth saying out loud. */
  overpaid: number;
}

export function settle(due: number, paid: number): Settlement {
  const d = Number.isFinite(due) ? Math.max(0, due) : 0;
  const p = Number.isFinite(paid) ? Math.max(0, paid) : 0;
  const settled = d <= 0 ? p > 0 : p >= d - CENT;
  return {
    due: round2(d),
    paid: round2(p),
    remaining: round2(Math.max(0, d - p)),
    percent: d > 0 ? Math.min(100, Math.round((p / d) * 100)) : p > 0 ? 100 : 0,
    settled,
    partial: p > CENT && !settled,
    overpaid: round2(Math.max(0, p - d)),
  };
}

export function sumPayments(payments: Array<{ amount_usd: number | string | null }>): number {
  return round2(
    payments.reduce((sum, p) => {
      const n = typeof p.amount_usd === "number" ? p.amount_usd : Number(p.amount_usd);
      return sum + (Number.isFinite(n) ? n : 0);
    }, 0),
  );
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * How a part-paid invoice reads in a sentence.
 *
 * "Half paid" is what somebody actually says, so where the maths
 * agrees that is what it says. Everything else gets the figures, which
 * are never wrong and never patronising.
 */
export function settlementLine(s: Settlement, usd: (n: number) => string): string {
  if (s.settled && s.overpaid > 0) return `Paid in full · ${usd(s.overpaid)} overpaid`;
  if (s.settled) return "Paid in full";
  if (!s.partial) return `${usd(s.due)} due`;
  const half = Math.abs(s.percent - 50) <= 1;
  return `${half ? "Half paid" : `${s.percent}% paid`} · ${usd(s.paid)} of ${usd(s.due)} · ${usd(s.remaining)} still owed`;
}

/**
 * What has actually been received against one invoice.
 *
 * Two sources, and both are needed. Part payments carry their own rows
 * and the invoice stays 'sent' while a balance remains. Everything
 * settled before part payments existed — and everything Stripe pays in
 * one go — has no payment rows at all and only its status to go on.
 * The larger of the two is the honest answer: it reads an old paid
 * invoice as fully paid and a new half-paid one as half paid, without
 * either having to know about the other.
 */
export function receivedOn(
  invoice: { status?: string | null; paid_so_far?: number | null },
  billed: number,
): number {
  const parts = Number(invoice.paid_so_far);
  const fromParts = Number.isFinite(parts) && parts > 0 ? parts : 0;
  const fromStatus = invoice.status === "paid" ? billed : 0;
  return round2(Math.max(fromParts, fromStatus));
}

/** The ledger key for one payment. Unique per payment, not per invoice. */
export function paymentSourceRef(paymentId: string): string {
  return `payment:${paymentId}`;
}

/**
 * Every payment against these invoices, by invoice id.
 *
 * One query for the whole page rather than one per row. Takes the
 * client as an argument so the agency-scoped session path and the
 * portal's service path can both use it.
 */
export async function fetchInvoicePayments(
  supabase: SupabaseClient,
  invoiceIds: string[],
): Promise<Map<string, InvoicePayment[]>> {
  const out = new Map<string, InvoicePayment[]>();
  if (invoiceIds.length === 0) return out;

  // A missing table is not an error worth breaking the page over: the
  // invoices screen has to keep working on a database where migration
  // 064 has not been run yet, showing exactly what it showed before.
  let rows: Array<Record<string, unknown>> = [];
  try {
    const { data, error } = await supabase
      .from("invoice_payments")
      .select("id, invoice_id, amount_usd, paid_on, method, note, recorded_by, created_at")
      .in("invoice_id", invoiceIds)
      .order("paid_on", { ascending: true });
    if (error) return out;
    rows = (data ?? []) as Array<Record<string, unknown>>;
  } catch {
    return out;
  }

  for (const r of rows) {
    const id = String(r.invoice_id);
    const list = out.get(id) ?? [];
    list.push({
      id: String(r.id),
      invoice_id: id,
      amount_usd: Number(r.amount_usd) || 0,
      paid_on: String(r.paid_on ?? "").slice(0, 10),
      method: String(r.method ?? "transfer"),
      note: (r.note as string) ?? null,
      recorded_by: (r.recorded_by as string) ?? null,
      created_at: String(r.created_at ?? ""),
    });
    out.set(id, list);
  }

  return out;
}

/** The same thing for one invoice, which is what the dialogs want. */
export async function fetchPaymentsFor(
  supabase: SupabaseClient,
  invoiceId: string,
): Promise<InvoicePayment[]> {
  const map = await fetchInvoicePayments(supabase, [invoiceId]);
  return map.get(invoiceId) ?? [];
}
