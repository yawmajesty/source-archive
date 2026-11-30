"use server";

import { revalidatePath } from "next/cache";
import { getAgencyContext } from "@/lib/agency-data";
import { getAgencySupabase } from "@/lib/supabase-agency";
import { can } from "@/lib/permissions";
import { parseBilling, billingForSave, type ClientBilling } from "@/lib/client-billing";

/**
 * The bill-to details printed on a client's invoices.
 *
 * Needs migration 055. Until that is run the column is not there, and
 * saving says so plainly rather than passing on Postgres's own wording —
 * the same shape as every other optional column in this codebase.
 */

const SETUP = "Billing details need a one-time database step — run migrations/055_client_billing.sql in Supabase.";

function columnMissing(message: string): boolean {
  return /billing_details/.test(message) && /column|schema cache/i.test(message);
}

export async function getClientBilling(clientId: string): Promise<{
  billing: ClientBilling;
  setupNeeded: boolean;
}> {
  const ctx = await getAgencyContext();
  if (!ctx) return { billing: parseBilling(null), setupNeeded: false };

  const supabase = await getAgencySupabase();
  const { data, error } = await supabase
    .from("clients")
    .select("billing_details")
    .eq("id", clientId)
    .maybeSingle();

  if (error) return { billing: parseBilling(null), setupNeeded: columnMissing(error.message) };
  return {
    billing: parseBilling((data as { billing_details?: unknown } | null)?.billing_details),
    setupNeeded: false,
  };
}

export async function saveClientBilling(
  clientId: string,
  billing: ClientBilling,
): Promise<{ success: true } | { success: false; error: string }> {
  const ctx = await getAgencyContext();
  if (!ctx) return { success: false, error: "Not a member of any agency" };
  if (!can(ctx.role, ctx.permissions, "client.edit")) {
    return { success: false, error: "You don't have permission to change this client" };
  }

  const supabase = await getAgencySupabase();
  // Cleared back to nothing stores null, so an empty form leaves the
  // column empty rather than a row of empty strings.
  const value = billingForSave(parseBilling(billing));
  const { error } = await supabase
    .from("clients")
    .update({ billing_details: value })
    .eq("id", clientId);

  if (error) return { success: false, error: columnMissing(error.message) ? SETUP : error.message };

  revalidatePath(`/clients/${clientId}`);
  revalidatePath("/invoices");
  return { success: true };
}
