// ─────────────────────────────────────────────────────────────
// Recording and unwinding a payment against an invoice.
//
// Writing a payment is four things that have to happen together: the
// payment row, the line in the cost ledger, the invoice's status if
// this one settles it, and the receipt. Doing three of the four is
// exactly how the books end up disagreeing with themselves, so they
// live in one function and every path calls it — the Invoices page,
// the project page, and "Mark paid", which is now simply a payment for
// whatever is left.
//
// Taking one back out matters just as much. A deposit typed as 4,500
// when it was 450 is a normal mistake, and if the only way to fix it
// is to leave the wrong figure in the ledger then nobody will trust
// the ledger. Removing a payment removes its ledger row with it.
//
// Server-only, but not a "use server" file — only async functions may
// be exported from one of those, and this exports types.
// ─────────────────────────────────────────────────────────────

import type { SupabaseClient } from "@supabase/supabase-js";
import { invoiceDueUsd, recordInvoiceRevenue, type InvoiceRow } from "./invoice-revenue";
import {
  fetchPaymentsFor,
  paymentSourceRef,
  settle,
  sumPayments,
  type InvoicePayment,
} from "./invoice-payments";

export interface PaymentResult {
  ok: boolean;
  error?: string;
  /** The payment as written. */
  payment?: InvoicePayment;
  /** True when this payment closed the invoice out. */
  settled?: boolean;
  /** What is still owed after it. */
  remaining?: number;
  /** Where the money was filed, for the line that says so on screen. */
  projectId?: string | null;
}

/**
 * What to call this payment in the books.
 *
 * Three identical descriptions with three different amounts is the
 * kind of row somebody deletes as a duplicate, so each one says what
 * it is. A single payment that settles the invoice gets no note at
 * all, so it reads the way every payment recorded before today reads.
 */
function describePart(index: number, settles: boolean, priorCount: number): string | null {
  if (settles && priorCount === 0) return null;
  if (settles) return "balance";
  if (index === 1) return "deposit";
  return `part payment ${index}`;
}

/**
 * Record money received against an invoice.
 *
 * `amountUsd` is what actually landed. Nothing here caps it at the
 * balance: a client who overpays has overpaid, and a figure quietly
 * trimmed to fit is a figure that will not reconcile against the bank.
 */
export async function recordInvoicePayment(
  supabase: SupabaseClient,
  input: {
    agencyId: string;
    invoiceId: string;
    amountUsd: number;
    /** YYYY-MM-DD. The day the money landed, not the day it was typed. */
    paidOn: string;
    method: string;
    note?: string | null;
    recordedBy?: string | null;
    /** The project page knows which collection it is looking at. */
    projectIdHint?: string | null;
  },
): Promise<PaymentResult> {
  const amount = Math.round(Number(input.amountUsd) * 100) / 100;
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, error: "Enter an amount above zero." };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.paidOn)) {
    return { ok: false, error: "Give the date the money landed." };
  }

  const { data: invRow } = await supabase
    .from("sampling_invoices")
    .select("*")
    .eq("id", input.invoiceId)
    .maybeSingle();
  const invoice = (invRow as InvoiceRow | null) ?? null;
  if (!invoice) return { ok: false, error: "That invoice no longer exists." };

  const prior = await fetchPaymentsFor(supabase, input.invoiceId);
  const due = invoiceDueUsd(invoice);
  const after = settle(due, sumPayments(prior) + amount);

  const { data: inserted, error: insertError } = await supabase
    .from("invoice_payments")
    .insert({
      agency_id: input.agencyId,
      invoice_id: input.invoiceId,
      amount_usd: amount,
      paid_on: input.paidOn,
      method: input.method || "transfer",
      note: input.note?.trim() || null,
      recorded_by: input.recordedBy ?? null,
    })
    .select("id, invoice_id, amount_usd, paid_on, method, note, recorded_by, created_at")
    .maybeSingle();

  if (insertError || !inserted) {
    const message = insertError?.message ?? "Could not save the payment.";
    // The one failure worth translating: everything else here is a real
    // database error and reads better raw than guessed at.
    if (/invoice_payments/.test(message) && /does not exist|schema cache/i.test(message)) {
      return {
        ok: false,
        error: "Part payments need one database step first — run migration 064.",
      };
    }
    return { ok: false, error: message };
  }

  const payment: InvoicePayment = {
    id: String((inserted as Record<string, unknown>).id),
    invoice_id: String((inserted as Record<string, unknown>).invoice_id),
    amount_usd: Number((inserted as Record<string, unknown>).amount_usd) || amount,
    paid_on: String((inserted as Record<string, unknown>).paid_on ?? input.paidOn).slice(0, 10),
    method: String((inserted as Record<string, unknown>).method ?? input.method),
    note: ((inserted as Record<string, unknown>).note as string) ?? null,
    recorded_by: ((inserted as Record<string, unknown>).recorded_by as string) ?? null,
    created_at: String((inserted as Record<string, unknown>).created_at ?? ""),
  };

  // ── The ledger ──
  //
  // allowSecondRow, because several rows carrying one invoice's
  // reference is the correct answer here and the usual duplicate net
  // would stop the balance ever being booked after the deposit.
  let projectId: string | null = null;
  try {
    const booked = await recordInvoiceRevenue(supabase, {
      agencyId: input.agencyId,
      invoiceId: input.invoiceId,
      invoice,
      sourceRef: paymentSourceRef(payment.id),
      amountUsd: amount,
      paidAt: `${input.paidOn}T12:00:00.000Z`,
      paidBy: "Client",
      projectIdHint: input.projectIdHint,
      note: describePart(prior.length + 1, after.settled, prior.length),
      allowSecondRow: true,
    });
    if (!booked.ok) {
      console.error("[payments] recorded but not booked:", booked.error);
    } else if (booked.costId) {
      await supabase
        .from("invoice_payments")
        .update({ cost_id: booked.costId })
        .eq("id", payment.id);
    }
    projectId = booked.projectId ?? null;
  } catch (err) {
    console.error("[payments] recorded but not booked:", err);
  }

  // ── The invoice itself ──
  //
  // 'paid' only once the payments cover what was asked for. Until then
  // it stays 'sent' and keeps showing as outstanding, which it is —
  // nothing downstream had to learn a word for half-paid. A payment
  // against something still marked draft makes it sent, because money
  // arriving is proof it went out.
  const patch: Record<string, unknown> = after.settled
    ? { status: "paid", paid_at: `${input.paidOn}T12:00:00.000Z` }
    : invoice.status === "draft"
      ? { status: "sent" }
      : {};
  if (Object.keys(patch).length > 0) {
    await supabase.from("sampling_invoices").update(patch).eq("id", input.invoiceId);
  }

  // ── The receipt ──
  //
  // Sent for every payment, not only the one that closes the invoice.
  // A deposit landing is the thing you most want to know about, since
  // it is what releases the production run.
  try {
    const { data: client } = await supabase
      .from("clients")
      .select("name")
      .eq("id", invoice.client_id ?? "")
      .maybeSingle();

    const { notifyPaymentReceived } = await import("./email/payment-notify");
    await notifyPaymentReceived(input.agencyId, {
      invoiceId: input.invoiceId,
      clientName: (client as { name: string | null } | null)?.name ?? "A client",
      invoiceTitle: invoice.title ?? null,
      invoiceKind: invoice.invoice_kind ?? null,
      amountUsd: amount,
      paidAt: `${input.paidOn}T12:00:00.000Z`,
      method: "manual",
      recordedBy: input.recordedBy ?? null,
    });
  } catch (err) {
    console.error("[payments] could not send the payment receipt:", err);
  }

  return {
    ok: true,
    payment,
    settled: after.settled,
    remaining: after.remaining,
    projectId,
  };
}

/**
 * Take a payment back out.
 *
 * Its ledger row goes with it. Leaving the money in the books while
 * the payment disappears from the invoice is the worst of the three
 * possible outcomes — the figure is wrong and there is nothing left on
 * screen to explain why.
 */
export async function removeInvoicePayment(
  supabase: SupabaseClient,
  agencyId: string,
  paymentId: string,
): Promise<{ ok: boolean; error?: string; invoiceId?: string }> {
  const { data: row } = await supabase
    .from("invoice_payments")
    .select("id, invoice_id, cost_id")
    .eq("id", paymentId)
    .maybeSingle();
  const payment = row as { id: string; invoice_id: string; cost_id: string | null } | null;
  if (!payment) return { ok: false, error: "That payment is already gone." };

  // The ledger row first. If this fails the payment stays put, which
  // leaves the two agreeing with each other — the wrong figure, but a
  // consistent one, and a second attempt still fixes it.
  const { error: ledgerError } = await supabase
    .from("costs")
    .delete()
    .eq("source_ref", paymentSourceRef(paymentId));
  if (ledgerError) return { ok: false, error: ledgerError.message };

  const { error } = await supabase.from("invoice_payments").delete().eq("id", paymentId);
  if (error) return { ok: false, error: error.message };

  // Whatever is left may no longer cover the invoice, so the status has
  // to be worked out again rather than left on 'paid'.
  const { data: invRow } = await supabase
    .from("sampling_invoices")
    .select("*")
    .eq("id", payment.invoice_id)
    .maybeSingle();
  const invoice = (invRow as InvoiceRow | null) ?? null;
  if (invoice) {
    const left = await fetchPaymentsFor(supabase, payment.invoice_id);
    const state = settle(invoiceDueUsd(invoice), sumPayments(left));
    if (!state.settled && invoice.status === "paid") {
      await supabase
        .from("sampling_invoices")
        .update({ status: "sent", paid_at: null })
        .eq("id", payment.invoice_id);
    }
  }

  return { ok: true, invoiceId: payment.invoice_id };
}

/**
 * Whoever clicked it, by name.
 *
 * A transfer marked received is an assertion rather than evidence, and
 * an assertion with nobody's name on it is the one that gets argued
 * about three months later. Worth recording a payment without a name
 * rather than not recording it, so every failure here is swallowed.
 */
export async function signedInName(): Promise<string | null> {
  try {
    const { auth, clerkClient } = await import("@clerk/nextjs/server");
    const { userId } = await auth();
    if (!userId) return null;
    const clerk = await clerkClient();
    const user = await clerk.users.getUser(userId);
    return (
      [user.firstName, user.lastName].filter(Boolean).join(" ").trim() ||
      user.emailAddresses[0]?.emailAddress ||
      null
    );
  } catch {
    return null;
  }
}
