"use server";

// ─────────────────────────────────────────────────────────────
// Recording part of an invoice, from the Invoices page.
//
// The work is in lib/invoice-payment-write.ts so the project page and
// "Mark paid" share it. What belongs here is the gate — money is admin
// territory — and knowing which screens go stale once a payment lands,
// which is all of the money ones.
// ─────────────────────────────────────────────────────────────

import { revalidatePath } from "next/cache";
import { getAgencyContext } from "@/lib/agency-data";
import { getAgencySupabase } from "@/lib/supabase-agency";
import { can } from "@/lib/permissions";
import {
  recordInvoicePayment as writePayment,
  removeInvoicePayment as dropPayment,
  signedInName,
} from "@/lib/invoice-payment-write";
import type { InvoicePayment } from "@/lib/invoice-payments";

/**
 * Every screen an invoice payment shows up on.
 *
 * The same list the cost ledger revalidates, for the same reason: a
 * payment is a line in the books, and a books figure that is right on
 * one page and stale on another is how the whole thing stops being
 * believed.
 */
async function revalidateMoney(clientId?: string | null) {
  revalidatePath("/invoices");
  revalidatePath("/finance");
  revalidatePath("/finance/commissions");
  revalidatePath("/costs");
  revalidatePath("/dashboard");
  revalidatePath("/projects");
  revalidatePath("/projects/[id]", "page");
  if (clientId) revalidatePath(`/portal/${clientId}`);
}

export interface RecordPaymentResult {
  success: boolean;
  error?: string;
  payment?: InvoicePayment;
  settled?: boolean;
  remaining?: number;
}

export async function recordPayment(input: {
  invoiceId: string;
  amountUsd: number;
  paidOn: string;
  method: string;
  note?: string | null;
}): Promise<RecordPaymentResult> {
  const ctx = await getAgencyContext();
  if (!ctx) return { success: false, error: "Not a member of any agency" };
  if (!can(ctx.role, ctx.permissions, "cost.view")) {
    return { success: false, error: "You don't have permission to record payments" };
  }

  const supabase = await getAgencySupabase();
  const res = await writePayment(supabase, {
    agencyId: ctx.agency.id,
    invoiceId: input.invoiceId,
    amountUsd: input.amountUsd,
    paidOn: input.paidOn,
    method: input.method,
    note: input.note ?? null,
    recordedBy: await signedInName(),
  });

  if (!res.ok) return { success: false, error: res.error };

  const { data } = await supabase
    .from("sampling_invoices")
    .select("client_id")
    .eq("id", input.invoiceId)
    .maybeSingle();
  await revalidateMoney((data as { client_id: string | null } | null)?.client_id);

  return {
    success: true,
    payment: res.payment,
    settled: res.settled,
    remaining: res.remaining,
  };
}

export async function removePayment(
  paymentId: string,
): Promise<{ success: boolean; error?: string }> {
  const ctx = await getAgencyContext();
  if (!ctx) return { success: false, error: "Not a member of any agency" };
  if (!can(ctx.role, ctx.permissions, "cost.view")) {
    return { success: false, error: "You don't have permission to change payments" };
  }

  const supabase = await getAgencySupabase();
  const res = await dropPayment(supabase, ctx.agency.id, paymentId);
  if (!res.ok) return { success: false, error: res.error };

  let clientId: string | null = null;
  if (res.invoiceId) {
    const { data } = await supabase
      .from("sampling_invoices")
      .select("client_id")
      .eq("id", res.invoiceId)
      .maybeSingle();
    clientId = (data as { client_id: string | null } | null)?.client_id ?? null;
  }
  await revalidateMoney(clientId);

  return { success: true };
}
