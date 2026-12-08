"use server";

import { revalidatePath } from "next/cache";
import { getAgencyContext } from "@/lib/agency-data";
import { getAgencySupabase } from "@/lib/supabase-agency";
import { can } from "@/lib/permissions";
import { invoiceRef } from "@/lib/payment-label";
import {
  invoiceDueUsd,
  recordInvoiceRevenue,
  resolveInvoiceProject,
  type InvoiceRow,
} from "@/lib/invoice-revenue";

// ─────────────────────────────────────────────────────────────
// Putting the past payments into the books.
//
// Every invoice settled by bank transfer was marked paid and never
// booked, because the manual path wrote no ledger row at all. Every
// invoice settled by card was booked without a project, because the
// webhook hard-coded project_id: null. So the finance page has been
// showing projects with all of their costs and none of their income,
// and saying so in a banner it could not do anything about.
//
// This walks every paid invoice once and hands each to the same
// recorder the live paths now use. It is safe to run repeatedly: a
// payment already in the ledger is left alone, and one that is there
// without a project gains one.
//
// Read-then-write, invoice by invoice, rather than one bulk statement.
// A few hundred invoices is nothing, and doing it a row at a time
// means a single malformed line item cannot take the whole run down
// with it — the report says which one and the rest still go in.
// ─────────────────────────────────────────────────────────────

export interface BackfillLine {
  invoiceId: string;
  reference: string;
  client: string;
  what: string;
  amountUsd: number;
  /**
   * The month the payment lands in, as a word.
   *
   * The reconcile panel says "will be added to December revenue",
   * which is a claim about where the money goes — and a claim needs
   * the real date on the invoice, not the month the button was
   * pressed in.
   */
  month: string | null;
  outcome: "booked" | "linked" | "already" | "no-project" | "skipped" | "failed";
  projectName: string | null;
  detail?: string;
}

export interface BackfillReport {
  allowed: boolean;
  /** Nothing is written when this is a dry run. */
  dryRun: boolean;
  paidInvoices: number;
  booked: number;
  bookedTotal: number;
  linked: number;
  already: number;
  noProject: number;
  failed: number;
  lines: BackfillLine[];
}

const EMPTY: BackfillReport = {
  allowed: false, dryRun: true, paidInvoices: 0,
  booked: 0, bookedTotal: 0, linked: 0, already: 0, noProject: 0, failed: 0, lines: [],
};

/**
 * @param dryRun true counts what would happen and writes nothing.
 */
export async function backfillPaidInvoices(dryRun = true): Promise<BackfillReport> {
  const ctx = await getAgencyContext();
  if (!ctx) return EMPTY;
  // Same gate as the rest of finance: whoever can see the money can
  // reconcile it.
  if (!can(ctx.role, ctx.permissions, "cost.view")) return EMPTY;

  const supabase = await getAgencySupabase();

  const { data: invoiceRows, error: invoiceError } = await supabase
    .from("sampling_invoices")
    .select("*")
    .eq("agency_id", ctx.agency.id)
    .eq("status", "paid");

  if (invoiceError) {
    return { ...EMPTY, allowed: true, dryRun, failed: 1, lines: [] };
  }

  const invoices = (invoiceRows ?? []) as InvoiceRow[];

  // One read for the names, rather than one per invoice.
  const [{ data: clientRows }, { data: projectRows }] = await Promise.all([
    supabase.from("clients").select("id, name").eq("agency_id", ctx.agency.id),
    supabase.from("projects").select("id, name").eq("agency_id", ctx.agency.id),
  ]);
  const clientName = new Map(
    ((clientRows ?? []) as Array<{ id: string; name: string }>).map((c) => [c.id, c.name]),
  );
  const projectName = new Map(
    ((projectRows ?? []) as Array<{ id: string; name: string }>).map((p) => [p.id, p.name]),
  );

  // Every income row already in the ledger, so an invoice that was
  // booked under a Stripe session — or under a session id the invoice
  // no longer carries — is recognised rather than booked a second time.
  const { data: costRows } = await supabase
    .from("costs")
    .select("id, source_ref, description, project_id")
    .eq("agency_id", ctx.agency.id)
    .eq("direction", "in");
  const ledger = (costRows ?? []) as Array<{
    id: string; source_ref: string | null; description: string | null; project_id: string | null;
  }>;
  const bySourceRef = new Map(ledger.filter((c) => c.source_ref).map((c) => [c.source_ref!, c]));
  // The reference every description this app writes ends with.
  const byReference = new Map<string, (typeof ledger)[number]>();
  for (const c of ledger) {
    const match = String(c.description ?? "").match(/INV-[0-9a-f]{8}/i);
    if (match && !byReference.has(match[0].toUpperCase())) byReference.set(match[0].toUpperCase(), c);
  }

  const report: BackfillReport = {
    allowed: true, dryRun, paidInvoices: invoices.length,
    booked: 0, bookedTotal: 0, linked: 0, already: 0, noProject: 0, failed: 0, lines: [],
  };

  for (const invoice of invoices) {
    const reference = invoiceRef(invoice.id);
    const amountUsd = invoiceDueUsd(invoice);
    const paidAt = invoice.paid_at ? new Date(invoice.paid_at) : null;
    const base = {
      invoiceId: invoice.id,
      month:
        paidAt && !Number.isNaN(paidAt.getTime())
          ? paidAt.toLocaleDateString("en-GB", { month: "long" })
          : null,
      reference,
      client: clientName.get(invoice.client_id ?? "") ?? "Unknown client",
      what: invoice.title ?? (invoice.invoice_kind === "production" ? "Production" : `Round ${invoice.round ?? 1} sampling`),
      amountUsd,
    };

    if (!(amountUsd > 0)) {
      report.lines.push({ ...base, outcome: "skipped", projectName: null, detail: "Nothing to book — the invoice totals zero." });
      continue;
    }

    let projectId: string | null = null;
    try {
      projectId = await resolveInvoiceProject(supabase, invoice);
    } catch {
      projectId = null;
    }

    const existing =
      bySourceRef.get(`invoice:${invoice.id}`) ??
      (invoice.stripe_session_id ? bySourceRef.get(`stripe_session:${invoice.stripe_session_id}`) : undefined) ??
      byReference.get(reference);

    if (existing) {
      if (existing.project_id) {
        report.already += 1;
        report.lines.push({ ...base, outcome: "already", projectName: projectName.get(existing.project_id) ?? null });
        continue;
      }
      if (!projectId) {
        report.noProject += 1;
        report.lines.push({
          ...base, outcome: "no-project", projectName: null,
          detail: "In the ledger, but nothing on the invoice says which project it belongs to.",
        });
        continue;
      }
      if (!dryRun) {
        const { error } = await supabase
          .from("costs")
          .update({ project_id: projectId })
          .eq("id", existing.id);
        if (error) {
          report.failed += 1;
          report.lines.push({ ...base, outcome: "failed", projectName: null, detail: error.message });
          continue;
        }
      }
      report.linked += 1;
      report.lines.push({ ...base, outcome: "linked", projectName: projectName.get(projectId) ?? null });
      continue;
    }

    // Not in the ledger at all — a bank transfer, almost certainly.
    if (dryRun) {
      report.booked += 1;
      report.bookedTotal += amountUsd;
      report.lines.push({
        ...base, outcome: "booked",
        projectName: projectId ? projectName.get(projectId) ?? null : null,
        detail: projectId ? undefined : "Will go in as income, but unallocated — no project could be worked out.",
      });
      if (!projectId) report.noProject += 1;
      continue;
    }

    const booked = await recordInvoiceRevenue(supabase, {
      agencyId: ctx.agency.id,
      invoiceId: invoice.id,
      invoice,
      projectIdHint: projectId,
      paidAt: invoice.paid_at ?? null,
      paidBy: "Client (backfilled)",
    });

    if (!booked.ok) {
      report.failed += 1;
      report.lines.push({ ...base, outcome: "failed", projectName: null, detail: booked.error });
      continue;
    }
    report.booked += 1;
    report.bookedTotal += amountUsd;
    if (!projectId) report.noProject += 1;
    report.lines.push({
      ...base, outcome: "booked",
      projectName: projectId ? projectName.get(projectId) ?? null : null,
      detail: projectId ? undefined : "Income recorded, but unallocated — no project could be worked out.",
    });
  }

  // Biggest first: if anything here needs a human, it is the large
  // payment that could not be filed.
  report.lines.sort((a, b) => b.amountUsd - a.amountUsd);

  if (!dryRun) {
    revalidatePath("/finance");
    revalidatePath("/costs");
    revalidatePath("/dashboard");
  }

  return report;
}
