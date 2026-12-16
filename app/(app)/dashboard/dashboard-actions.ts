"use server";

import { getAgencyContext } from "@/lib/agency-data";
import { getAgencySupabase } from "@/lib/supabase-agency";
import { can } from "@/lib/permissions";
import {
  buildMoneyTiles,
  type CostRow,
  type InvoiceRow,
  type MoneyTile,
} from "@/lib/dashboard-money";
import { fetchInvoicePayments, sumPayments } from "@/lib/invoice-payments";
import {
  buildClientBoards,
  buildWorkSummary,
  type ClientBoard,
  type ProductRow,
  type StageEventRow,
  type WorkSummary,
} from "@/lib/dashboard-work";

/**
 * Everything the rebuilt dashboard shows, minus the queues.
 *
 * The queues still come from buildCommandCentre — they were the one part
 * of the old screen that was right, and they are only regrouped for
 * display. What is new is the money and the work, which the old
 * dashboard could not answer at all.
 *
 * Only async functions may be exported from a "use server" file: a const
 * or a type exported here is dropped from the client bundle and arrives
 * as undefined. The types live in lib/.
 */

export interface AgencyDashboard {
  money: MoneyTile[];
  /** False for a maker, who has no business seeing what a client owes. */
  seesMoney: boolean;
  work: WorkSummary;
  boards: ClientBoard[];
}

const EMPTY: AgencyDashboard = {
  money: [],
  seesMoney: false,
  work: { total: 0, segments: [], movedThisWeek: 0, notMovedIn: 0 },
  boards: [],
};

export async function getAgencyDashboard(): Promise<AgencyDashboard> {
  const ctx = await getAgencyContext();
  if (!ctx) return EMPTY;

  const seesMoney = can(ctx.role, ctx.permissions, "cost.view");
  const supabase = await getAgencySupabase();

  // One round of queries rather than a waterfall — this is the first
  // screen after sign-in and it must not feel like a report compiling.
  const [costsRes, invoicesRes, productsRes, eventsRes, projectsRes, clientsRes] =
    await Promise.all([
      seesMoney
        ? supabase.from("costs").select("direction, amount, date_paid").is("deleted_at", null)
        : Promise.resolve({ data: [] }),
      seesMoney
        ? supabase.from("sampling_invoices").select("id, status, created_at, line_items, deposit_percent")
        : Promise.resolve({ data: [] }),
      supabase.from("products").select("id, name, stage, images, project_id, style_no"),
      supabase.from("product_stage_events").select("product_id, to_stage, created_at"),
      supabase.from("projects").select("id, client_id"),
      supabase.from("clients").select("id, name, status"),
    ]);

  const costs = (costsRes.data ?? []) as CostRow[];
  const invoiceRows = (invoicesRes.data ?? []) as Array<InvoiceRow & { id?: string }>;

  // What has already been received against each one, so "Owed to you"
  // is what is still owed rather than what was first asked for.
  const paidByInvoice = seesMoney
    ? await fetchInvoicePayments(supabase, invoiceRows.map((i) => String(i.id ?? "")).filter(Boolean))
    : new Map();
  const invoices: InvoiceRow[] = invoiceRows.map((i) => ({
    ...i,
    paid_so_far: sumPayments(paidByInvoice.get(String(i.id ?? "")) ?? []),
  }));
  const products = (productsRes.data ?? []) as ProductRow[];
  const events = (eventsRes.data ?? []) as StageEventRow[];

  // Inactive clients still own styles, and those styles should not be
  // on a board asking somebody to act on them.
  const clients = (clientsRes.data ?? []) as Array<{ id: string; name: string; status: string | null }>;
  const liveClients = new Map(
    clients.filter((c) => c.status !== "inactive").map((c) => [c.id, { id: c.id, name: c.name }]),
  );

  const projects = (projectsRes.data ?? []) as Array<{ id: string; client_id: string | null }>;
  const projectToClient = new Map<string, { id: string; name: string }>();
  for (const p of projects) {
    const client = p.client_id ? liveClients.get(p.client_id) : undefined;
    if (client) projectToClient.set(p.id, client);
  }

  return {
    money: seesMoney ? buildMoneyTiles(costs, invoices) : [],
    seesMoney,
    work: buildWorkSummary(products, events),
    boards: buildClientBoards(products, events, projectToClient),
  };
}
