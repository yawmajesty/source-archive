// ─────────────────────────────────────────────────────────────
// Reading the commission book.
//
// Three reads, no matter how many partners or collections: the people,
// the arrangements, and every commission payout in the ledger. The
// profit each rate is struck on comes from the project money report
// the finance page has already loaded, so this adds nothing per
// project.
//
// Deliberately NOT a "use server" file. Nothing here is an action — it
// is called from the page on the server, and a const exported from a
// server-action file is dropped from the bundle (see lib/stages.ts).
// The writes live in commission-actions.ts.
// ─────────────────────────────────────────────────────────────

import { getAgencyContext } from "@/lib/agency-data";
import { getAgencySupabase } from "@/lib/supabase-agency";
import { can } from "@/lib/permissions";
import { COMMISSION_CATEGORY } from "@/lib/cost-categories";
import {
  commissionEarned,
  commissionSourceRef,
  type CommissionLine,
  type CommissionPartner,
  type CommissionReport,
  type PartnerRollup,
} from "@/lib/commission";
import type { ProjectMoneyReport } from "./project-money";

const EMPTY: CommissionReport = {
  allowed: false,
  ready: false,
  partners: [],
  rollups: [],
  totals: { earned: 0, paid: 0, owed: 0, overpaid: 0, outstanding: 0 },
};

/** 42P01 is "relation does not exist": migration 062 has not been run. */
function isMissingTable(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === "42P01" || /does not exist/i.test(error.message ?? "");
}

const n = (v: unknown): number => {
  const x = typeof v === "number" ? v : Number(v);
  return Number.isFinite(x) ? x : 0;
};

export async function getCommissionReport(
  projects: ProjectMoneyReport,
): Promise<CommissionReport> {
  const ctx = await getAgencyContext();
  if (!ctx) return EMPTY;
  if (!can(ctx.role, ctx.permissions, "cost.view")) return EMPTY;

  const supabase = await getAgencySupabase();
  const agencyId = ctx.agency.id;

  const [partnersRes, dealsRes, payoutsRes] = await Promise.all([
    supabase
      .from("commission_partners")
      .select("id, name, email, note, default_rate, archived_at")
      .eq("agency_id", agencyId)
      .order("name"),
    supabase
      .from("project_commissions")
      .select("id, project_id, partner_id, rate, note")
      .eq("agency_id", agencyId),
    // Every payout, matched back to its arrangement by source_ref. A
    // commission row filed by hand in the Cost Tracker carries no
    // source_ref and so counts against nobody — which is right, since
    // there is nothing to say who it was for.
    supabase
      .from("costs")
      .select("source_ref, amount_gbp")
      .eq("agency_id", agencyId)
      .eq("direction", "out")
      .eq("category", COMMISSION_CATEGORY)
      // A payout deleted in the Cost Tracker has been un-paid, and
      // counting it would understate what is still owed.
      .is("deleted_at", null),
  ]);

  if (isMissingTable(partnersRes.error) || isMissingTable(dealsRes.error)) {
    return { ...EMPTY, allowed: true, ready: false };
  }

  const partners: CommissionPartner[] = (
    (partnersRes.data ?? []) as Array<{
      id: string; name: string; email: string | null; note: string | null;
      default_rate: number | string | null; archived_at: string | null;
    }>
  ).map((p) => ({
    id: p.id,
    name: p.name,
    email: p.email,
    note: p.note,
    defaultRate: p.default_rate == null ? null : n(p.default_rate),
    archivedAt: p.archived_at,
  }));

  const deals = (dealsRes.data ?? []) as Array<{
    id: string; project_id: string; partner_id: string;
    rate: number | string | null; note: string | null;
  }>;

  const paidByRef = new Map<string, number>();
  for (const row of (payoutsRes.data ?? []) as Array<{
    source_ref: string | null; amount_gbp: number | null;
  }>) {
    if (!row.source_ref) continue;
    paidByRef.set(row.source_ref, (paidByRef.get(row.source_ref) ?? 0) + n(row.amount_gbp));
  }

  const projectById = new Map(projects.all.map((r) => [r.projectId, r]));
  const partnerById = new Map(partners.map((p) => [p.id, p]));

  const lines: CommissionLine[] = [];
  for (const d of deals) {
    const project = projectById.get(d.project_id);
    const partner = partnerById.get(d.partner_id);
    // A deal whose collection or partner has been deleted. The
    // cascade should have taken it, so this is belt and braces rather
    // than a case to render.
    if (!project || !partner) continue;

    const rate = n(d.rate);
    const base = project.pnl.profitBeforeCommission;
    const earned = commissionEarned(base, rate);
    const paid = paidByRef.get(commissionSourceRef(d.id)) ?? 0;

    lines.push({
      id: d.id,
      partnerId: partner.id,
      partnerName: partner.name,
      projectId: project.projectId,
      projectName: project.projectName,
      clientName: project.clientName,
      rate,
      note: d.note,
      base,
      earned,
      paid,
      owed: earned - paid,
      projectOutstanding: project.pnl.invoicedOutstanding,
      projectCounted: project.countsInPnl,
    });
  }

  // Biggest bill first within each person, and the person who is owed
  // the most at the top. What you owe is the reason to open this page.
  const byPartner = new Map<string, CommissionLine[]>();
  for (const line of lines) {
    const list = byPartner.get(line.partnerId);
    if (list) list.push(line);
    else byPartner.set(line.partnerId, [line]);
  }

  const rollups: PartnerRollup[] = partners
    .filter((p) => !p.archivedAt || byPartner.has(p.id))
    .map((partner) => {
      const own = (byPartner.get(partner.id) ?? []).sort((a, b) => b.owed - a.owed);
      return {
        partner,
        lines: own,
        earned: own.reduce((t, l) => t + l.earned, 0),
        paid: own.reduce((t, l) => t + l.paid, 0),
        owed: own.reduce((t, l) => t + Math.max(0, l.owed), 0),
        overpaid: own.reduce((t, l) => t + Math.max(0, -l.owed), 0),
        outstanding: own.reduce((t, l) => t + l.projectOutstanding, 0),
      };
    })
    .sort((a, b) => b.owed - a.owed || a.partner.name.localeCompare(b.partner.name));

  // Outstanding is per collection, and two partners on one collection
  // are waiting on the same money. Counting it twice would overstate
  // how much the figures are still going to move.
  const seenProjects = new Set<string>();
  let outstanding = 0;
  for (const line of lines) {
    if (seenProjects.has(line.projectId)) continue;
    seenProjects.add(line.projectId);
    outstanding += line.projectOutstanding;
  }

  return {
    allowed: true,
    ready: true,
    partners,
    rollups,
    totals: {
      earned: rollups.reduce((t, r) => t + r.earned, 0),
      paid: rollups.reduce((t, r) => t + r.paid, 0),
      owed: rollups.reduce((t, r) => t + r.owed, 0),
      overpaid: rollups.reduce((t, r) => t + r.overpaid, 0),
      outstanding,
    },
  };
}
