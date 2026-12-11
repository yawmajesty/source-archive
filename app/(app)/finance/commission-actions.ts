"use server";

// ─────────────────────────────────────────────────────────────
// Writing the commission book.
//
// Four kinds of write: add or edit a person, agree a rate on a
// collection, take that agreement off, and pay somebody.
//
// Paying is the only one that touches money. It writes an ordinary
// ledger entry — direction out, category commission, against the
// collection — carrying source_ref = 'commission:<arrangement id>'.
// That reference is the whole mechanism: it is what lets the page say
// what has been paid without storing a second copy of the figure, and
// what keeps the payout visible in the Cost Tracker like any other
// cost.
//
// Every export here is async, because this is a "use server" file and
// anything else is silently dropped from the client bundle.
// ─────────────────────────────────────────────────────────────

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { getAgencyContext } from "@/lib/agency-data";
import { getAgencySupabase } from "@/lib/supabase-agency";
import { can } from "@/lib/permissions";
import { COMMISSION_CATEGORY } from "@/lib/cost-categories";
import { commissionSourceRef, normaliseRate } from "@/lib/commission";

type Result = { success: boolean; error?: string };

const SETUP_NEEDED =
  "Commission needs a one-time database step — run migrations/062_commissions.sql in Supabase, then try again.";

function friendly(error: { code?: string; message?: string } | null): string {
  if (!error) return "Something went wrong.";
  if (error.code === "42P01" || /relation .* does not exist/i.test(error.message ?? "")) {
    return SETUP_NEEDED;
  }
  // 23505 is a unique violation: the same person twice on one collection.
  if (error.code === "23505") {
    return "That person already has a rate on this collection — edit the one that is there.";
  }
  return error.message ?? "Something went wrong.";
}

async function authorise() {
  const ctx = await getAgencyContext();
  if (!ctx) return { error: "Not a member of any agency" as const };
  if (!can(ctx.role, ctx.permissions, "cost.view")) {
    return { error: "You don't have permission to change the figures" as const };
  }
  const supabase = await getAgencySupabase();
  return { ctx, supabase };
}

function refresh(projectId?: string | null) {
  revalidatePath("/finance");
  revalidatePath("/costs");
  if (projectId) revalidatePath(`/projects/${projectId}`);
}

// ── People ───────────────────────────────────────────────────

export async function savePartner(input: {
  id?: string | null;
  name: string;
  email?: string | null;
  note?: string | null;
  defaultRate?: string | number | null;
}): Promise<Result & { id?: string }> {
  const auth = await authorise();
  if ("error" in auth) return { success: false, error: auth.error };
  const { ctx, supabase } = auth;

  const name = String(input.name ?? "").trim();
  if (!name) return { success: false, error: "A name is needed." };

  const rateGiven = input.defaultRate != null && String(input.defaultRate).trim() !== "";
  const defaultRate = rateGiven ? normaliseRate(input.defaultRate) : null;
  if (rateGiven && defaultRate == null) {
    return { success: false, error: "A rate has to be a number between 0 and 100." };
  }

  const fields = {
    name,
    email: String(input.email ?? "").trim() || null,
    note: String(input.note ?? "").trim() || null,
    default_rate: defaultRate,
  };

  if (input.id) {
    const { error } = await supabase
      .from("commission_partners")
      .update(fields)
      .eq("id", input.id)
      .eq("agency_id", ctx.agency.id);
    if (error) return { success: false, error: friendly(error) };
    refresh();
    return { success: true, id: input.id };
  }

  const id = `cp-${Date.now().toString(36)}${randomBytes(3).toString("hex")}`;
  const { error } = await supabase
    .from("commission_partners")
    .insert({ id, agency_id: ctx.agency.id, ...fields });
  if (error) return { success: false, error: friendly(error) };
  refresh();
  return { success: true, id };
}

/**
 * Put a partner away, or bring them back.
 *
 * Never a delete. Somebody who has been paid is part of the record,
 * and removing them would cascade the arrangements out from under the
 * payouts, leaving money in the ledger that belongs to nobody.
 */
export async function setPartnerArchived(id: string, archived: boolean): Promise<Result> {
  const auth = await authorise();
  if ("error" in auth) return { success: false, error: auth.error };
  const { ctx, supabase } = auth;

  const { error } = await supabase
    .from("commission_partners")
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .eq("id", id)
    .eq("agency_id", ctx.agency.id);
  if (error) return { success: false, error: friendly(error) };
  refresh();
  return { success: true };
}

// ── The arrangement ──────────────────────────────────────────

/**
 * Agree a rate, or change one already agreed.
 *
 * Upserted on (project, partner), because the same person twice on one
 * collection would quietly pay them twice.
 */
export async function setProjectCommission(input: {
  projectId: string;
  partnerId: string;
  rate: string | number;
  note?: string | null;
}): Promise<Result> {
  const auth = await authorise();
  if ("error" in auth) return { success: false, error: auth.error };
  const { ctx, supabase } = auth;

  if (!input.projectId) return { success: false, error: "Pick a collection." };
  if (!input.partnerId) return { success: false, error: "Pick who it is for." };

  const rate = normaliseRate(input.rate);
  if (rate == null) {
    return { success: false, error: "A rate has to be a number between 0 and 100." };
  }

  const { data: existing, error: readError } = await supabase
    .from("project_commissions")
    .select("id")
    .eq("agency_id", ctx.agency.id)
    .eq("project_id", input.projectId)
    .eq("partner_id", input.partnerId)
    .maybeSingle();
  if (readError) return { success: false, error: friendly(readError) };

  const note = String(input.note ?? "").trim() || null;

  if (existing?.id) {
    const { error } = await supabase
      .from("project_commissions")
      .update({ rate, note })
      .eq("id", (existing as { id: string }).id)
      .eq("agency_id", ctx.agency.id);
    if (error) return { success: false, error: friendly(error) };
  } else {
    const id = `pcm-${Date.now().toString(36)}${randomBytes(3).toString("hex")}`;
    const { error } = await supabase.from("project_commissions").insert({
      id,
      agency_id: ctx.agency.id,
      project_id: input.projectId,
      partner_id: input.partnerId,
      rate,
      note,
    });
    if (error) return { success: false, error: friendly(error) };
  }

  refresh(input.projectId);
  return { success: true };
}

/**
 * Take an arrangement off a collection.
 *
 * Any payout already made stays in the ledger. It has to: the money
 * left the account. The row keeps its reference to an arrangement that
 * no longer exists, which reads in the Cost Tracker as what it was —
 * a commission paid on that collection.
 */
export async function removeProjectCommission(id: string): Promise<Result & { paid?: number }> {
  const auth = await authorise();
  if ("error" in auth) return { success: false, error: auth.error };
  const { ctx, supabase } = auth;

  const { data: row } = await supabase
    .from("project_commissions")
    .select("project_id")
    .eq("id", id)
    .eq("agency_id", ctx.agency.id)
    .maybeSingle();

  const { error } = await supabase
    .from("project_commissions")
    .delete()
    .eq("id", id)
    .eq("agency_id", ctx.agency.id);
  if (error) return { success: false, error: friendly(error) };

  refresh((row as { project_id?: string } | null)?.project_id ?? null);
  return { success: true };
}

// ── Paying it ────────────────────────────────────────────────

/**
 * Record a commission payment.
 *
 * This is a real ledger entry and it moves the agency's net. It is not
 * a tick: there is no "mark as paid" that leaves the books unchanged,
 * because the money has actually gone.
 */
export async function payCommission(input: {
  commissionId: string;
  amount: string | number;
  datePaid?: string | null;
  note?: string | null;
}): Promise<Result> {
  const auth = await authorise();
  if ("error" in auth) return { success: false, error: auth.error };
  const { ctx, supabase } = auth;

  const amount = Number(String(input.amount ?? "").replace(/[$,\s]/g, ""));
  if (!Number.isFinite(amount) || amount <= 0) {
    return { success: false, error: "An amount above zero is needed." };
  }

  const { data: deal, error: readError } = await supabase
    .from("project_commissions")
    .select("id, project_id, partner_id")
    .eq("id", input.commissionId)
    .eq("agency_id", ctx.agency.id)
    .maybeSingle();
  if (readError) return { success: false, error: friendly(readError) };
  if (!deal) return { success: false, error: "That commission is no longer there." };

  const row = deal as { id: string; project_id: string; partner_id: string };

  const [{ data: partner }, { data: project }] = await Promise.all([
    supabase.from("commission_partners").select("name").eq("id", row.partner_id).maybeSingle(),
    supabase.from("projects").select("name, client_id").eq("id", row.project_id).maybeSingle(),
  ]);

  const partnerName = (partner as { name?: string } | null)?.name ?? "a partner";
  const projectName = (project as { name?: string } | null)?.name ?? null;
  const clientId = (project as { client_id?: string | null } | null)?.client_id ?? null;

  const extra = String(input.note ?? "").trim();
  const description = [
    `Commission · ${partnerName}`,
    projectName ? `on ${projectName}` : null,
    extra || null,
  ]
    .filter(Boolean)
    .join(" · ");

  const datePaid = String(input.datePaid ?? "").slice(0, 10) || new Date().toISOString().slice(0, 10);

  // A random suffix, because Date.now() alone collides when two
  // entries are filed in the same millisecond.
  const costId = `cost-${Date.now()}-${randomBytes(4).toString("hex")}`;

  const { error } = await supabase.from("costs").insert({
    id: costId,
    agency_id: ctx.agency.id,
    client_id: clientId,
    project_id: row.project_id,
    product_id: null,
    source_ref: commissionSourceRef(row.id),
    category: COMMISSION_CATEGORY,
    description,
    amount,
    currency: "USD",
    fx_rate: 1,
    amount_gbp: amount,
    direction: "out",
    // A share of profit is a cost of being open, not a cost of the
    // goods. Filing it as COGS would move the gross margin of a
    // collection on the strength of who introduced it.
    cost_type: "operating",
    billable_to_client: false,
    paid_by: "Agency",
    date_paid: datePaid,
  });
  if (error) return { success: false, error: friendly(error) };

  refresh(row.project_id);
  return { success: true };
}
