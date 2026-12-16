// ─────────────────────────────────────────────────────────────
// Marking an invoice paid, in one place.
//
// There are four ways to do it in this app — the Invoices page, the
// project page, a Command Centre card, and the Stripe webhook — and
// each one had grown its own copy of the same two lines. That was
// survivable while they only wrote a timestamp. It stopped being
// survivable the moment paying had to send a receipt, because three
// of the four would have quietly not sent one.
//
// So the status change and the receipt happen together, here, and the
// call sites keep only what is genuinely theirs: which paths to
// revalidate, and whether to tell the client.
//
// The webhook stays separate on purpose. It has the real amount from
// Stripe, runs with the service client because there is no session to
// bind RLS to, and needs its own idempotency against Stripe's retries.
//
// Server-only, but not a "use server" file — only async functions may
// be exported from one of those, and this exports a type.
// ─────────────────────────────────────────────────────────────

import type { SupabaseClient } from "@supabase/supabase-js";
import { sumInvoice } from "./invoice-total";
import { recordInvoiceRevenue, type InvoiceRow } from "./invoice-revenue";

export interface MarkPaidResult {
  ok: boolean;
  error?: string;
  /** True when it was already paid, so nothing changed and nobody was told. */
  alreadyPaid?: boolean;
  /** The project the payment was booked against, if one could be found. */
  projectId?: string | null;
}

/**
 * Mark an invoice paid and tell the team.
 *
 * The receipt fires only on the transition into paid. Toggling an
 * invoice paid → unpaid → paid while correcting a mistake is a normal
 * thing to do, and it should not email everyone twice about one
 * payment.
 *
 * A failure to send never fails the status change: the money has
 * arrived either way, and the log line is there for a receipt that
 * goes missing.
 */
export async function recordInvoicePaid(
  supabase: SupabaseClient,
  agencyId: string,
  invoiceId: string,
  /**
   * The project the caller is already looking at.
   *
   * Marking an invoice paid from a project page is the one case where
   * the answer is certain rather than reconstructed, so it is worth
   * passing rather than having the recorder work it out from line-item
   * names.
   */
  projectIdHint?: string | null,
): Promise<MarkPaidResult> {
  // ── Already paid in parts? ──
  //
  // "Mark paid" on an invoice with a deposit against it means the rest
  // of it has arrived, not that the whole thing has arrived twice.
  // Booking the full figure here would double-count the deposit, so
  // the balance is recorded as what it is: another payment.
  //
  // Nothing in this branch runs on an invoice with no part payments,
  // which is every invoice settled before today, so the ordinary path
  // below behaves exactly as it always has.
  {
    const { invoiceDueUsd } = await import("./invoice-revenue");
    const { fetchPaymentsFor, settle, sumPayments } = await import("./invoice-payments");
    const { data: invRow } = await supabase
      .from("sampling_invoices")
      .select("*")
      .eq("id", invoiceId)
      .maybeSingle();
    const invoice = invRow as Record<string, unknown> | null;

    if (invoice) {
      const payments = await fetchPaymentsFor(supabase, invoiceId);
      if (payments.length > 0) {
        const state = settle(
          invoiceDueUsd(invoice as never),
          sumPayments(payments),
        );
        if (state.remaining > 0) {
          const { recordInvoicePayment, signedInName } = await import("./invoice-payment-write");
          const res = await recordInvoicePayment(supabase, {
            agencyId,
            invoiceId,
            amountUsd: state.remaining,
            paidOn: new Date().toISOString().slice(0, 10),
            method: "transfer",
            recordedBy: await signedInName(),
            projectIdHint,
          });
          return {
            ok: res.ok,
            error: res.error,
            alreadyPaid: false,
            projectId: res.projectId ?? null,
          };
        }
        // Covered already. Only the badge is out of date.
        await supabase
          .from("sampling_invoices")
          .update({ status: "paid", paid_at: new Date().toISOString() })
          .eq("id", invoiceId);
        return { ok: true, alreadyPaid: invoice.status === "paid" };
      }
    }
  }

  // select("*") rather than a column list: the row is handed straight
  // to recordInvoiceRevenue, which needs the deposit percentage and the
  // project column where the schema has one.
  const { data: before } = await supabase
    .from("sampling_invoices")
    .select("*")
    .eq("id", invoiceId)
    .maybeSingle();

  const prior = before as {
    status: string | null;
    client_id: string | null;
    title: string | null;
    round: number | null;
    invoice_kind: string | null;
    line_items: unknown;
    deposit_percent: number | null;
    project_id?: string | null;
  } | null;

  const wasPaid = prior?.status === "paid";
  const paidAt = new Date().toISOString();

  const { error } = await supabase
    .from("sampling_invoices")
    .update({ status: "paid", paid_at: paidAt })
    .eq("id", invoiceId);

  if (error) return { ok: false, error: error.message };
  if (wasPaid || !prior) return { ok: true, alreadyPaid: true };

  /**
   * Book the money.
   *
   * This is the half that was missing. A bank transfer marked paid here
   * sent a receipt, moved a badge and left the profit and loss exactly
   * as it was — so every invoice settled by transfer was invisible to
   * the finance page, and every project it belonged to looked like it
   * had earned nothing.
   *
   * Idempotent on the invoice, so marking paid → unpaid → paid while
   * correcting a mistake cannot book the same money twice. A failure
   * is reported but does not undo the status: the money did arrive,
   * and the backfill can pick up a row that failed to write.
   */
  let projectId: string | null = null;
  try {
    const booked = await recordInvoiceRevenue(supabase, {
      agencyId,
      invoiceId,
      invoice: { ...prior, id: invoiceId } as InvoiceRow,
      projectIdHint,
      paidAt,
      paidBy: "Client (marked paid)",
    });
    if (!booked.ok) {
      console.error("[invoices] marked paid but not booked:", booked.error);
    }
    projectId = booked.projectId ?? null;
  } catch (err) {
    console.error("[invoices] marked paid but not booked:", err);
  }

  try {
    const { data: client } = await supabase
      .from("clients")
      .select("name")
      .eq("id", prior.client_id ?? "")
      .maybeSingle();

    const items = Array.isArray(prior.line_items)
      ? (prior.line_items as Array<Record<string, unknown>>)
      : [];

    const { notifyPaymentReceived } = await import("./email/payment-notify");
    await notifyPaymentReceived(agencyId, {
      invoiceId,
      clientName: (client as { name: string | null } | null)?.name ?? "A client",
      invoiceTitle: prior.title,
      invoiceKind: prior.invoice_kind,
      amountUsd: sumInvoice(items),
      paidAt,
      method: "manual",
      recordedBy: await whoIsSignedIn(),
    });
  } catch (err) {
    console.error("[invoices] could not send the payment receipt:", err);
  }

  return { ok: true, alreadyPaid: false, projectId };
}

/**
 * Whoever clicked it, by name.
 *
 * A bank transfer marked paid is an assertion rather than evidence, and
 * an assertion with nobody's name on it is the one that gets argued
 * about three months later. Worth sending the receipt without a name
 * rather than not sending it, so every failure here is swallowed.
 */
async function whoIsSignedIn(): Promise<string | null> {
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
