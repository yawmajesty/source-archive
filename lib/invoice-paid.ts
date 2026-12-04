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

export interface MarkPaidResult {
  ok: boolean;
  error?: string;
  /** True when it was already paid, so nothing changed and nobody was told. */
  alreadyPaid?: boolean;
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
): Promise<MarkPaidResult> {
  const { data: before } = await supabase
    .from("sampling_invoices")
    .select("status, client_id, title, invoice_kind, line_items")
    .eq("id", invoiceId)
    .maybeSingle();

  const prior = before as {
    status: string | null;
    client_id: string | null;
    title: string | null;
    invoice_kind: string | null;
    line_items: unknown;
  } | null;

  const wasPaid = prior?.status === "paid";
  const paidAt = new Date().toISOString();

  const { error } = await supabase
    .from("sampling_invoices")
    .update({ status: "paid", paid_at: paidAt })
    .eq("id", invoiceId);

  if (error) return { ok: false, error: error.message };
  if (wasPaid || !prior) return { ok: true, alreadyPaid: true };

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

  return { ok: true, alreadyPaid: false };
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
