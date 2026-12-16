"use server";

import { revalidatePath } from "next/cache";
import { getAgencySupabase, getAgencyServiceSupabase } from "@/lib/supabase-agency";
import { getAgencyContext } from "@/lib/agency-data";

/**
 * Every screen a cost row feeds.
 *
 * The ledger is not the only place these numbers appear: Finance adds
 * them up, each collection's money tab subtracts them, commission is
 * worked out from what is left, and the dashboard shows the total.
 * Revalidating only /costs left every one of those showing yesterday's
 * figure until something else happened to refresh it — which is exactly
 * the kind of disagreement between screens that makes the books
 * untrustworthy.
 */
export async function revalidateMoney() {
  revalidatePath("/costs");
  revalidatePath("/finance");
  revalidatePath("/finance/commissions");
  revalidatePath("/invoices");
  revalidatePath("/dashboard");
  // Every collection page, since a cost row can belong to any of them.
  revalidatePath("/projects/[id]", "page");
  revalidatePath("/projects");
}

async function ctxOrThrow() {
  const ctx = await getAgencyContext();
  if (!ctx) throw new Error("Not a member of any agency");
  return ctx;
}

export async function createCost(input: {
  id: string;
  project_id: string | null;
  client_id: string | null;
  product_id: string | null;
  category: string;
  description: string;
  amount: number;
  currency: string;
  fx_rate: number;
  amount_gbp: number;
  direction: string;
  cost_type: string;
  billable_to_client: boolean;
  paid_by: string;
  date_paid: string;
}): Promise<{ success: true } | { success: false; error: string }> {
  const ctx = await ctxOrThrow();
  const supabase = await getAgencySupabase();
  const { error } = await supabase.from("costs").insert({ agency_id: ctx.agency.id, ...input });
  if (error) return { success: false, error: error.message };
  await revalidateMoney();
  return { success: true };
}

export async function updateCost(id: string, patch: {
  category: string;
  description: string;
  amount: number;
  currency: string;
  fx_rate: number;
  amount_gbp: number;
  cost_type: string;
  billable_to_client: boolean;
  paid_by: string;
  date_paid: string;
}): Promise<{ success: true } | { success: false; error: string }> {
  await ctxOrThrow();
  const supabase = await getAgencySupabase();
  const { error } = await supabase.from("costs").update(patch).eq("id", id);
  if (error) return { success: false, error: error.message };
  await revalidateMoney();
  return { success: true };
}

export async function softDeleteCost(id: string, reason: string | null): Promise<{ success: boolean; error?: string }> {
  await ctxOrThrow();
  const supabase = await getAgencySupabase();
  const { error } = await supabase
    .from("costs")
    .update({
      deleted_at: new Date().toISOString(),
      deleted_reason: reason && reason.trim() ? reason.trim() : null,
    })
    .eq("id", id);
  if (error) return { success: false, error: error.message };
  await revalidateMoney();
  return { success: true };
}

export async function restoreCost(id: string): Promise<{ success: boolean; error?: string }> {
  await ctxOrThrow();
  const supabase = await getAgencySupabase();
  const { error } = await supabase
    .from("costs")
    .update({ deleted_at: null, deleted_reason: null })
    .eq("id", id);
  if (error) return { success: false, error: error.message };
  await revalidateMoney();
  return { success: true };
}

export async function purgeCost(id: string): Promise<{ success: boolean; error?: string }> {
  const ctx = await ctxOrThrow();
  const supabase = await getAgencySupabase();
  // Permanent hard-delete. Only callable from the trash view, on already
  // soft-deleted rows.
  const { error } = await supabase.from("costs").delete().eq("id", id).not("deleted_at", "is", null);
  if (error) return { success: false, error: error.message };

  // The row is gone, so take its receipts with it. Attached files are the
  // only record that they exist (see lib/cost-receipts.ts), and nothing
  // would ever list them again — they would just sit in the storage bill.
  //
  // Deliberately after the delete and deliberately not fatal: a receipt
  // left behind is untidy, but reporting a failed purge of a row that is
  // already gone would be a lie.
  try {
    const svc = getAgencyServiceSupabase();
    const folder = `${ctx.agency.id}/${id}`;
    const { data } = await svc.storage.from("cost-receipts").list(folder, { limit: 100 });
    const paths = (data ?? []).filter((f) => f.id).map((f) => `${folder}/${f.name}`);
    if (paths.length > 0) await svc.storage.from("cost-receipts").remove(paths);
  } catch {
    // Nothing to tell the user: the entry is deleted either way.
  }

  await revalidateMoney();
  return { success: true };
}
