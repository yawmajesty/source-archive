"use server";

import { revalidatePath } from "next/cache";
import { getAgencyContext } from "@/lib/agency-data";
import { getAgencySupabase } from "@/lib/supabase-agency";
import { can } from "@/lib/permissions";
import {
  computeProjectPnl,
  pnlVerdict,
  type LedgerRow,
  type ProjectPnl,
} from "@/lib/project-pnl";
import type { Product } from "@/lib/mock-data";

// ─────────────────────────────────────────────────────────────
// Every project, by what it is making.
//
// The finance page had a four-column table fed straight from the cost
// ledger, so a collection halfway through sampling showed its spend,
// none of its income and a margin of minus everything. Technically
// true and useless: it ranked the work in progress below the work
// that had finished, every time.
//
// This loads all three sides at once — the styles, the invoices and
// the ledger — and hands them to the shared computation, so the
// ranking can be read against what the work is actually worth.
//
// Four reads for the whole agency rather than four per project. A
// hundred projects would otherwise be four hundred round trips.
// ─────────────────────────────────────────────────────────────

export interface ProjectMoneyRow {
  projectId: string;
  projectName: string;
  season: string | null;
  status: string | null;
  clientId: string;
  clientName: string;
  pnl: ProjectPnl;
  verdict: ReturnType<typeof pnlVerdict>;
  /** False for in-house work left out of the totals. */
  countsInPnl: boolean;
  /** One line per style, for the popup. */
  styles: ProjectPnl["styles"];
}

export interface ProjectMoneyReport {
  allowed: boolean;
  rows: ProjectMoneyRow[];
  /** Projects switched out of the figures, listed but not counted. */
  notCounted: ProjectMoneyRow[];
  /**
   * Every project, in name order, including the ones with nothing on
   * them yet. `rows` and `notCounted` both drop those as noise on a
   * ranking, but a commission can be agreed on a collection before a
   * penny has moved and it still has to be pickable.
   */
  all: ProjectMoneyRow[];
  /** False until migration 060 has been run. */
  canExclude: boolean;
  /** Income in the ledger with no project on it, so missing from every row. */
  unallocatedRevenue: number;
  unallocatedCost: number;
  totals: {
    expectedRevenue: number;
    expectedMargin: number;
    received: number;
    spent: number;
    net: number;
    outstanding: number;
    toInvoice: number;
  };
}

const EMPTY: ProjectMoneyReport = {
  allowed: false,
  rows: [],
  notCounted: [],
  all: [],
  canExclude: false,
  unallocatedRevenue: 0,
  unallocatedCost: 0,
  totals: {
    expectedRevenue: 0, expectedMargin: 0, received: 0,
    spent: 0, net: 0, outstanding: 0, toInvoice: 0,
  },
};

export async function getProjectMoney(): Promise<ProjectMoneyReport> {
  const ctx = await getAgencyContext();
  if (!ctx) return EMPTY;
  if (!can(ctx.role, ctx.permissions, "cost.view")) return EMPTY;

  const supabase = await getAgencySupabase();
  const agencyId = ctx.agency.id;

  const [projectsRes, clientsRes, productsRes, costsRes, invoicesRes] = await Promise.all([
    // select("*") so the counts_in_pnl flag is picked up where the
    // column exists and simply absent where migration 060 has not run,
    // rather than the whole read failing on an unknown column.
    supabase.from("projects").select("*").eq("agency_id", agencyId),
    supabase.from("clients").select("id, name").eq("agency_id", agencyId),
    supabase.from("products").select("*").eq("agency_id", agencyId),
    // deleted_at IS NULL, like every other reader of this table. A
    // row deleted in the Cost Tracker was still being counted here, so
    // a collection's net on this page and on its own money tab did not
    // match the Cost Tracker by exactly the deleted amount.
    supabase
      .from("costs")
      .select("project_id, client_id, direction, amount_gbp, date_paid, category, description, cost_type")
      .eq("agency_id", agencyId)
      .is("deleted_at", null),
    supabase
      .from("sampling_invoices")
      .select("id, client_id, title, round, invoice_kind, status, line_items, deposit_percent, created_at, paid_at")
      .eq("agency_id", agencyId),
  ]);

  const projects = (projectsRes.data ?? []) as Array<{
    id: string; name: string; client_id: string; season: string | null; status: string | null;
    counts_in_pnl?: boolean | null;
  }>;
  // Absent means the migration has not run, and the toggle stays hidden
  // rather than offering a switch that cannot be saved.
  const canExclude = projects.some((p) => p.counts_in_pnl !== undefined);
  const clientName = new Map(
    ((clientsRes.data ?? []) as Array<{ id: string; name: string }>).map((c) => [c.id, c.name]),
  );
  const products = (productsRes.data ?? []) as Product[];
  const ledger = (costsRes.data ?? []) as LedgerRow[];
  const invoices = (invoicesRes.data ?? []) as Array<{
    id: string; client_id: string | null; status: string | null;
    line_items: unknown; deposit_percent: number | null;
  }>;

  const productsByProject = new Map<string, Product[]>();
  for (const p of products) {
    const key = (p as { project_id?: string | null }).project_id;
    if (!key) continue;
    const list = productsByProject.get(key);
    if (list) list.push(p);
    else productsByProject.set(key, [p]);
  }

  const ledgerByProject = new Map<string, LedgerRow[]>();
  let unallocatedRevenue = 0;
  let unallocatedCost = 0;
  for (const row of ledger) {
    if (!row.project_id) {
      const amount = Number(row.amount_gbp) || 0;
      if (row.direction === "in") unallocatedRevenue += amount;
      else unallocatedCost += amount;
      continue;
    }
    const list = ledgerByProject.get(row.project_id);
    if (list) list.push(row);
    else ledgerByProject.set(row.project_id, [row]);
  }

  /**
   * Invoices carry a client but not a project, so a client with two
   * collections has no way to say which one an invoice belongs to. The
   * honest split is: give a client's invoices to its only project, and
   * to none of them when there is more than one — the same refusal
   * lib/invoice-revenue.ts makes, for the same reason.
   */
  const projectsPerClient = new Map<string, string[]>();
  for (const p of projects) {
    const list = projectsPerClient.get(p.client_id);
    if (list) list.push(p.id);
    else projectsPerClient.set(p.client_id, [p.id]);
  }
  const invoicesByProject = new Map<string, typeof invoices>();
  for (const inv of invoices) {
    const siblings = inv.client_id ? projectsPerClient.get(inv.client_id) : undefined;
    if (!siblings || siblings.length !== 1) continue;
    const key = siblings[0];
    const list = invoicesByProject.get(key);
    if (list) list.push(inv);
    else invoicesByProject.set(key, [inv]);
  }

  const rows: ProjectMoneyRow[] = projects.map((p) => {
    const pnl = computeProjectPnl({
      products: productsByProject.get(p.id) ?? [],
      invoices: invoicesByProject.get(p.id) ?? [],
      ledger: ledgerByProject.get(p.id) ?? [],
    });
    return {
      projectId: p.id,
      projectName: p.name,
      season: p.season,
      status: p.status,
      clientId: p.client_id,
      clientName: clientName.get(p.client_id) ?? "Unknown client",
      pnl,
      verdict: pnlVerdict(pnl),
      countsInPnl: p.counts_in_pnl !== false,
      styles: pnl.styles.filter((st) => !st.excluded),
    };
  });

  // Everything that has nothing on it at all is noise on a ranking.
  const hasSomething = (r: ProjectMoneyRow) =>
    r.pnl.expectedRevenue > 0 ||
    r.pnl.expectedCost > 0 ||
    r.pnl.received > 0 ||
    r.pnl.spent > 0 ||
    r.pnl.invoicedTotal > 0;

  const live = rows.filter((r) => r.countsInPnl && hasSomething(r));
  const notCounted = rows.filter((r) => !r.countsInPnl && hasSomething(r));

  // Most recently paid first. A collection where money arrived
  // yesterday is the one being worked on, and ranking by margin alone
  // buried it under finished jobs with bigger numbers. Anything that
  // has never been paid sorts after everything that has, by margin.
  const activity = (r: ProjectMoneyRow) => r.pnl.lastPayment ?? "";
  const byActivity = (a: ProjectMoneyRow, b: ProjectMoneyRow) => {
    const d = activity(b).localeCompare(activity(a));
    if (d !== 0) return d;
    return b.pnl.expectedMargin - a.pnl.expectedMargin;
  };
  live.sort(byActivity);
  notCounted.sort(byActivity);

  const totals = live.reduce(
    (acc, r) => ({
      expectedRevenue: acc.expectedRevenue + r.pnl.expectedRevenue,
      expectedMargin: acc.expectedMargin + r.pnl.expectedMargin,
      received: acc.received + r.pnl.received,
      spent: acc.spent + r.pnl.spent,
      net: acc.net + r.pnl.net,
      outstanding: acc.outstanding + r.pnl.invoicedOutstanding,
      toInvoice: acc.toInvoice + r.pnl.toInvoice,
    }),
    { expectedRevenue: 0, expectedMargin: 0, received: 0, spent: 0, net: 0, outstanding: 0, toInvoice: 0 },
  );

  const all = [...rows].sort((a, b) => a.projectName.localeCompare(b.projectName));

  return {
    allowed: true,
    rows: live,
    notCounted,
    all,
    canExclude,
    unallocatedRevenue,
    unallocatedCost,
    totals,
  };
}

/**
 * Switch a project in or out of the figures.
 *
 * Nothing is deleted and nothing moves: the ledger rows stay where
 * they are and the project keeps working. It is only left out of the
 * totals and the ranking, and the finance page keeps listing it under
 * what it is not counting, so a figure can never quietly go missing.
 */
export async function setProjectCountsInPnl(
  projectId: string,
  counts: boolean,
): Promise<{ success: boolean; error?: string }> {
  const ctx = await getAgencyContext();
  if (!ctx) return { success: false, error: "Not a member of any agency" };
  if (!can(ctx.role, ctx.permissions, "cost.view")) {
    return { success: false, error: "You don't have permission to change the figures" };
  }

  const supabase = await getAgencySupabase();
  const { error } = await supabase
    .from("projects")
    .update({ counts_in_pnl: counts })
    .eq("id", projectId)
    .eq("agency_id", ctx.agency.id);

  if (error) {
    // 42703 is "column does not exist": migration 060 has not run.
    if (error.code === "42703" || /counts_in_pnl/.test(error.message)) {
      return {
        success: false,
        error:
          "Leaving a project out needs a one-time database step — run migrations/060_project_counts_in_pnl.sql in Supabase, then try again.",
      };
    }
    return { success: false, error: error.message };
  }

  revalidatePath("/finance");
  revalidatePath(`/projects/${projectId}`);
  return { success: true };
}
