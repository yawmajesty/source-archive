"use server";

// ─────────────────────────────────────────────────────────────
// Live rates for the Cost Tracker, and repairing what the old ones
// got wrong.
//
// Until now the form converted foreign currency with three numbers
// written into the code: GBP 1.27, CNY 0.14, EUR 1.09. Sterling and
// the euro drifted a percent. The yuan is out by nearly seven, and
// for an agency buying from China that is most of a margin.
//
// Worse, the edit form read a blank rate box as 1, so editing a yuan
// entry and not retyping the rate turned ¥10,000 into $10,000.
//
// Two jobs here. `lookupRate` fills the box when a new entry is
// filed. `findBadConversions` and `fixConversions` go back over what
// has already been filed — as a preview first, because this moves
// real figures and nobody should find that out afterwards.
//
// Every export is async, because this is a "use server" file and
// anything else is silently dropped from the client bundle.
// ─────────────────────────────────────────────────────────────

import { revalidatePath } from "next/cache";
import { getAgencyContext } from "@/lib/agency-data";
import { getAgencySupabase } from "@/lib/supabase-agency";
import { can } from "@/lib/permissions";
import { BASE_CURRENCY, looksAutoFilled, toBase, type FxQuote } from "@/lib/fx";
import { getRatesOn, quoteOn } from "@/lib/fx-rates";

export interface BadConversion {
  id: string;
  date: string;
  description: string;
  currency: string;
  /** As paid, in its own money. */
  amount: number;
  direction: string;
  projectName: string | null;
  /** What the row says it is worth in dollars now. */
  wasUsd: number;
  oldRate: number;
  /** What it is worth at the published rate for its own date. */
  nowUsd: number;
  newRate: number;
  rateAsOf: string;
}

/** The rate for one currency on one day, for the form. */
export async function lookupRate(currency: string, date: string): Promise<FxQuote> {
  return quoteOn(currency, date);
}

/** Today's rates for everything, for the strip under the toolbar. */
export async function todaysRates(): Promise<{
  rates: Record<string, number>;
  asOf: string;
  source: FxQuote["source"];
}> {
  return getRatesOn(null);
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

const n = (v: unknown): number => {
  const x = typeof v === "number" ? v : Number(v);
  return Number.isFinite(x) ? x : 0;
};

/**
 * Rates for a set of dates, a few at a time.
 *
 * Sequentially this would be one round trip per date and a preview of
 * forty entries would take most of a minute. All at once would open
 * forty sockets to a free service that has been nothing but good to
 * us. Eight is a reasonable middle.
 */
async function ratesForDates(dates: string[]) {
  const out = new Map<string, { rates: Record<string, number>; asOf: string }>();
  const queue = [...new Set(dates)];
  const SIZE = 8;

  for (let i = 0; i < queue.length; i += SIZE) {
    const batch = queue.slice(i, i + SIZE);
    const answers = await Promise.all(batch.map((d) => getRatesOn(d)));
    batch.forEach((d, j) => out.set(d, { rates: answers[j].rates, asOf: answers[j].asOf }));
  }
  return out;
}

/**
 * Every entry converted with a rate the old code filled in, and what
 * it should have been.
 *
 * A rate somebody typed themselves is left alone — it came off a bank
 * statement and beats any reference rate. Only the tells in
 * looksAutoFilled are touched.
 */
export async function findBadConversions(): Promise<{
  allowed: boolean;
  ready: boolean;
  rows: BadConversion[];
  netChange: number;
}> {
  const auth = await authorise();
  if ("error" in auth) return { allowed: false, ready: true, rows: [], netChange: 0 };
  const { ctx, supabase } = auth;

  const { data, error } = await supabase
    .from("costs")
    .select("id, date_paid, description, currency, amount, amount_gbp, fx_rate, direction, project_id")
    .eq("agency_id", ctx.agency.id)
    .is("deleted_at", null)
    .neq("currency", BASE_CURRENCY)
    .order("date_paid", { ascending: false });

  if (error) return { allowed: true, ready: true, rows: [], netChange: 0 };

  const candidates = ((data ?? []) as Array<{
    id: string; date_paid: string; description: string | null; currency: string;
    amount: number | null; amount_gbp: number | null; fx_rate: number | null;
    direction: string | null; project_id: string | null;
  }>).filter((r) => looksAutoFilled(r.currency, r.fx_rate));

  if (candidates.length === 0) {
    return { allowed: true, ready: true, rows: [], netChange: 0 };
  }

  const { data: projects } = await supabase
    .from("projects")
    .select("id, name")
    .eq("agency_id", ctx.agency.id);
  const projectName = new Map(
    ((projects ?? []) as Array<{ id: string; name: string }>).map((p) => [p.id, p.name]),
  );

  const byDate = await ratesForDates(candidates.map((r) => String(r.date_paid).slice(0, 10)));

  const rows: BadConversion[] = [];
  for (const r of candidates) {
    const date = String(r.date_paid).slice(0, 10);
    const table = byDate.get(date);
    const newRate = table?.rates[String(r.currency).toUpperCase()];
    // No published rate for that currency on that day, so there is
    // nothing better to offer and the row is left as it is.
    if (!Number.isFinite(newRate) || !newRate || newRate <= 0) continue;

    const amount = n(r.amount);
    const wasUsd = n(r.amount_gbp);
    const nowUsd = toBase(amount, newRate);
    if (Math.abs(nowUsd - wasUsd) < 0.01) continue;

    rows.push({
      id: r.id,
      date,
      description: r.description ?? "",
      currency: String(r.currency).toUpperCase(),
      amount,
      direction: r.direction ?? "out",
      projectName: r.project_id ? projectName.get(r.project_id) ?? null : null,
      wasUsd,
      oldRate: n(r.fx_rate),
      nowUsd,
      newRate,
      rateAsOf: table?.asOf ?? date,
    });
  }

  // What the books move by overall: income up is a gain, spend up is
  // a loss, so the two directions pull against each other.
  const netChange = rows.reduce((t, r) => {
    const delta = r.nowUsd - r.wasUsd;
    return t + (r.direction === "in" ? delta : -delta);
  }, 0);

  return { allowed: true, ready: true, rows, netChange };
}

/**
 * Apply the corrections.
 *
 * Takes the ids rather than recomputing from scratch, so what is
 * written is what was on screen when the button was pressed. The rate
 * is looked up again server-side though — the browser does not get to
 * say what a yuan was worth.
 */
export async function fixConversions(
  ids: string[],
): Promise<{ success: boolean; fixed?: number; error?: string }> {
  const auth = await authorise();
  if ("error" in auth) return { success: false, error: auth.error };
  const { ctx, supabase } = auth;

  if (!Array.isArray(ids) || ids.length === 0) {
    return { success: false, error: "Nothing selected." };
  }

  const { data, error } = await supabase
    .from("costs")
    .select("id, date_paid, currency, amount, fx_rate")
    .eq("agency_id", ctx.agency.id)
    .in("id", ids);

  if (error) return { success: false, error: error.message };

  const rows = (data ?? []) as Array<{
    id: string; date_paid: string; currency: string;
    amount: number | null; fx_rate: number | null;
  }>;

  // Re-check the tells. If somebody edited a row by hand between the
  // preview and the button, their rate wins and we leave it.
  const safe = rows.filter((r) => looksAutoFilled(r.currency, r.fx_rate));
  const byDate = await ratesForDates(safe.map((r) => String(r.date_paid).slice(0, 10)));

  let fixed = 0;
  for (const r of safe) {
    const date = String(r.date_paid).slice(0, 10);
    const rate = byDate.get(date)?.rates[String(r.currency).toUpperCase()];
    if (!Number.isFinite(rate) || !rate || rate <= 0) continue;

    const { error: writeError } = await supabase
      .from("costs")
      .update({ fx_rate: rate, amount_gbp: toBase(n(r.amount), rate) })
      .eq("id", r.id)
      .eq("agency_id", ctx.agency.id);
    if (!writeError) fixed += 1;
  }

  revalidatePath("/costs");
  revalidatePath("/finance");
  revalidatePath("/finance/commissions");
  return { success: true, fixed };
}
