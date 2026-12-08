"use server";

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
}

export interface ProjectMoneyReport {
  allowed: boolean;
  rows: ProjectMoneyRow[];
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
    supabase.from("projects").select("id, name, client_id, season, status").eq("agency_id", agencyId),
    supabase.from("clients").select("id, name").eq("agency_id", agencyId),
    supabase.from("products").select("*").eq("agency_id", agencyId),
    supabase
      .from("costs")
      .select("project_id, client_id, direction, amount_gbp, date_paid, category, description, cost_type")
      .eq("agency_id", agencyId),
    supabase
      .from("sampling_invoices")
      .select("id, client_id, title, round, invoice_kind, status, line_items, deposit_percent, created_at, paid_at")
      .eq("agency_id", agencyId),
  ]);

  const projects = (projectsRes.data ?? []) as Array<{
    id: string; name: string; client_id: string; season: string | null; status: string | null;
  }>;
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
    };
  });

  // Everything that has nothing on it at all is noise on a ranking.
  const live = rows.filter(
    (r) =>
      r.pnl.expectedRevenue > 0 ||
      r.pnl.expectedCost > 0 ||
      r.pnl.received > 0 ||
      r.pnl.spent > 0 ||
      r.pnl.invoicedTotal > 0,
  );

  // Biggest earner first. Expected margin rather than cash, because
  // cash ranks a project that has not invoiced yet below one that is
  // finished and that is the question being asked backwards.
  live.sort((a, b) => b.pnl.expectedMargin - a.pnl.expectedMargin);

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

  return { allowed: true, rows: live, unallocatedRevenue, unallocatedCost, totals };
}
