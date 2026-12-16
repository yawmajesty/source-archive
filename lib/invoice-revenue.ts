// ─────────────────────────────────────────────────────────────
// A paid invoice, as a line in the books.
//
// Money arriving had three different fates depending on how it
// arrived. Stripe wrote a cost row with direction=in. The portal's
// agency-only status control wrote its own, slightly different one.
// And "Mark paid" — the button on the Invoices page, the project page
// and the Command Centre, which is how every bank transfer gets
// recorded — wrote nothing at all. Marking a transfer paid sent a
// receipt and moved a badge, and the P&L never heard about it.
//
// The rows that did get written all carried project_id: null, which
// finance/actions.ts already named as the problem it could see from
// the other end:
//
//     "Income with no project attached. The big one: payments get
//      recorded against a client without a project, which makes every
//      project look less profitable than it is."
//
// So: one function, called from every path, that writes the row and
// works out which project the money belongs to. It is idempotent on
// source_ref, and it will attach a project to a row that is already
// there — which is what lets the same function backfill the past
// without writing anything twice.
//
// Server-only, but not a "use server" file: those may export only
// async functions, and this exports types and a pure helper.
// ─────────────────────────────────────────────────────────────

import type { SupabaseClient } from "@supabase/supabase-js";
import { randomBytes } from "crypto";
import { sumInvoice } from "./invoice-total";
import { invoiceRef, paymentDescription } from "./payment-label";
import { revenueCategoryForInvoice } from "./cost-categories";

export interface InvoiceRow {
  id: string;
  client_id: string | null;
  title?: string | null;
  round?: number | null;
  invoice_kind?: string | null;
  line_items?: unknown;
  deposit_percent?: number | null;
  paid_at?: string | null;
  status?: string | null;
  /** Only on rows from a schema that has it; absent is normal. */
  project_id?: string | null;
  /** Set when a Stripe checkout was opened against this invoice. */
  stripe_session_id?: string | null;
}

export interface RevenueResult {
  ok: boolean;
  error?: string;
  /** False when the row was already there and only needed a project. */
  created?: boolean;
  /** True when an existing row gained a project_id it had been missing. */
  linked?: boolean;
  projectId?: string | null;
  amountUsd?: number;
  /** The ledger row's id, so a payment can be unwound again later. */
  costId?: string | null;
}

/**
 * What was actually due, which is not always the invoice total.
 *
 * A production invoice is routinely raised for the whole run with a
 * deposit percentage against it; paying it pays the deposit. Recording
 * the full total as revenue there would book money that has not
 * arrived — the same mistake in the opposite direction from recording
 * nothing.
 */
export function invoiceDueUsd(invoice: Pick<InvoiceRow, "line_items" | "deposit_percent">): number {
  const total = sumInvoice(invoice.line_items);
  const pct = Number(invoice.deposit_percent);
  const share = Number.isFinite(pct) && pct > 0 && pct <= 100 ? pct : 100;
  return Math.round(total * (share / 100) * 100) / 100;
}

/**
 * Which project this invoice's money belongs to.
 *
 * There is no foreign key to follow: an invoice carries line items with
 * a project NAME on them and nothing else, because that is what gets
 * printed. So the answer is reconstructed, most reliable source first,
 * and the function returns null rather than guessing when the sources
 * disagree — an unallocated payment is a visible gap on the finance
 * page, where a payment filed against the wrong job is not.
 */
export async function resolveInvoiceProject(
  supabase: SupabaseClient,
  invoice: InvoiceRow,
): Promise<string | null> {
  // 1. The column, where the schema has one.
  if (invoice.project_id) return invoice.project_id;
  if (!invoice.client_id) return null;

  const { data: projectRows } = await supabase
    .from("projects")
    .select("id, name")
    .eq("client_id", invoice.client_id);
  const projects = (projectRows ?? []) as Array<{ id: string; name: string }>;
  if (projects.length === 0) return null;

  const lines = Array.isArray(invoice.line_items)
    ? (invoice.line_items as Array<Record<string, unknown>>)
    : [];

  // 2. The project name printed on a line. Trimmed and case-folded,
  //    because these are typed by hand as often as they are copied.
  const byName = new Map(projects.map((p) => [p.name.trim().toLowerCase(), p.id]));
  const named = new Set<string>();
  for (const l of lines) {
    const n = typeof l.project_name === "string" ? l.project_name.trim().toLowerCase() : "";
    const id = n ? byName.get(n) : undefined;
    if (id) named.add(id);
  }
  // One project named on the invoice is an answer. Several is a
  // cross-collection invoice, and splitting it is guesswork.
  if (named.size === 1) return [...named][0];
  if (named.size > 1) return null;

  // 3. The styles on it. A line item's name is the product's name.
  const productNames = lines
    .map((l) => (typeof l.name === "string" ? l.name.trim() : ""))
    .filter(Boolean);
  if (productNames.length > 0) {
    const { data: productRows } = await supabase
      .from("products")
      .select("name, project_id")
      .in("project_id", projects.map((p) => p.id));
    const byProduct = new Map<string, string>();
    for (const p of (productRows ?? []) as Array<{ name: string; project_id: string }>) {
      if (p.name) byProduct.set(p.name.trim().toLowerCase(), p.project_id);
    }
    const hit = new Set<string>();
    for (const n of productNames) {
      const id = byProduct.get(n.toLowerCase());
      if (id) hit.add(id);
    }
    if (hit.size === 1) return [...hit][0];
    if (hit.size > 1) return null;
  }

  // 4. One collection, so there is nowhere else it could belong.
  if (projects.length === 1) return projects[0].id;

  return null;
}

/**
 * Write the payment into the cost ledger, once.
 *
 * `sourceRef` is the idempotency key. The Stripe path passes its
 * session so a webhook retry cannot double-count; everything else uses
 * the invoice, so marking an invoice paid twice — or running the
 * backfill after a payment has already been recorded — changes
 * nothing.
 */
export async function recordInvoiceRevenue(
  supabase: SupabaseClient,
  input: {
    agencyId: string;
    invoiceId: string;
    /** Defaults to `invoice:<id>`. Stripe passes its session instead. */
    sourceRef?: string;
    /** Stripe knows the real figure; otherwise it is derived. */
    amountUsd?: number;
    paidAt?: string | null;
    paidBy?: string;
    /** Saves a read when the caller already has the row. */
    invoice?: InvoiceRow | null;
    /** The project page knows which project it is looking at. */
    projectIdHint?: string | null;
    /**
     * What this payment is — "deposit", "balance", "part payment 2 of 3".
     * Goes into the ledger description so several payments against one
     * invoice do not read as three copies of the same row.
     */
    note?: string | null;
    /**
     * Skip the match-by-description net below.
     *
     * That net exists because one invoice can be booked under two
     * different keys — Stripe files under its checkout session and
     * everything else files under the invoice — so it looks for any row
     * carrying the invoice's reference before writing a second one.
     *
     * An invoice paid in parts is the one case where several rows
     * carrying the same reference is the correct answer, so the net has
     * to be lifted or the deposit would block the balance from ever
     * being booked.
     */
    allowSecondRow?: boolean;
  },
): Promise<RevenueResult> {
  const sourceRef = input.sourceRef ?? `invoice:${input.invoiceId}`;

  let invoice = input.invoice ?? null;
  if (!invoice) {
    const { data } = await supabase
      .from("sampling_invoices")
      .select("*")
      .eq("id", input.invoiceId)
      .maybeSingle();
    invoice = (data as InvoiceRow | null) ?? null;
  }
  if (!invoice) return { ok: false, error: "Invoice not found" };

  const projectId =
    input.projectIdHint ?? (await resolveInvoiceProject(supabase, invoice));

  const { data: existingRow } = await supabase
    .from("costs")
    .select("id, project_id")
    .eq("source_ref", sourceRef)
    .maybeSingle();
  let existing = existingRow as { id: string; project_id: string | null } | null;

  /**
   * A second net, because one invoice can be booked under two different
   * keys.
   *
   * Stripe files its row under the checkout session; everything else
   * files under the invoice. Un-marking a card-paid invoice and marking
   * it paid again — a normal thing to do while fixing a mistake — would
   * otherwise book the same money a second time under the other key.
   *
   * Every description this app writes ends with the invoice's own
   * reference, so that is what is matched on.
   */
  if (!existing && !input.allowSecondRow) {
    const ref = invoiceRef(invoice.id);
    const { data: sameRef } = await supabase
      .from("costs")
      .select("id, project_id")
      .eq("agency_id", input.agencyId)
      .eq("direction", "in")
      .ilike("description", `%${ref}%`)
      .limit(1);
    existing = ((sameRef ?? [])[0] as { id: string; project_id: string | null } | undefined) ?? null;
  }

  if (existing) {
    // Already in the books. The only thing left worth doing is giving
    // it the project it never had — which is the entire point of the
    // backfill, and harmless on a row that already has one.
    if (!existing.project_id && projectId) {
      const { error } = await supabase
        .from("costs")
        .update({ project_id: projectId })
        .eq("id", existing.id);
      if (error) return { ok: false, error: error.message };
      return { ok: true, created: false, linked: true, projectId };
    }
    return { ok: true, created: false, linked: false, projectId: existing.project_id };
  }

  const amountUsd = input.amountUsd ?? invoiceDueUsd(invoice);
  if (!(amountUsd > 0)) {
    // A zero invoice is not a payment. Writing a nil row would put an
    // empty line in the ledger for every draft somebody ticked.
    return { ok: true, created: false, projectId, amountUsd: 0 };
  }

  const paidAt = input.paidAt ?? invoice.paid_at ?? new Date().toISOString();

  const { data: clientRow } = await supabase
    .from("clients")
    .select("name")
    .eq("id", invoice.client_id ?? "")
    .maybeSingle();

  // A random suffix, because Date.now() alone collides when two
  // payments land in the same millisecond — and a collision here loses
  // the record of money that has actually arrived.
  const costId = `cost-${Date.now()}-${randomBytes(4).toString("hex")}`;

  const { error } = await supabase.from("costs").insert({
    agency_id: input.agencyId,
    id: costId,
    client_id: invoice.client_id,
    project_id: projectId,
    product_id: null,
    source_ref: sourceRef,
    category: revenueCategoryForInvoice(invoice.invoice_kind),
    description: paymentDescription({
      clientName: (clientRow as { name: string | null } | null)?.name,
      invoiceId: invoice.id,
      title: invoice.title ?? null,
      round: invoice.round ?? null,
      kind: invoice.invoice_kind ?? null,
      note: input.note ?? null,
    }),
    amount: amountUsd,
    currency: "USD",
    // Base currency is USD, so an incoming USD amount stores 1:1.
    fx_rate: 1,
    amount_gbp: amountUsd,
    direction: "in",
    cost_type: "operating",
    billable_to_client: false,
    paid_by: input.paidBy ?? "Client",
    date_paid: String(paidAt).slice(0, 10),
  });

  if (error) return { ok: false, error: error.message };
  return { ok: true, created: true, linked: Boolean(projectId), projectId, amountUsd, costId };
}
