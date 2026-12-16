"use server";

import { revalidatePath } from "next/cache";
import { getAgencyContext } from "@/lib/agency-data";
import { getAgencySupabase } from "@/lib/supabase-agency";
import { can } from "@/lib/permissions";
import { sendAll, clientRecipients, looksLikeEmail } from "@/lib/email/send";
import { esc, invoiceChaseDraft, leadReply, type Draft } from "@/lib/email/templates";
import { buildPublicUrl } from "@/lib/url";
import { sumInvoice, money } from "@/lib/invoice-total";
import { invoiceRef } from "@/lib/payment-label";
import { recordInvoicePaid } from "@/lib/invoice-paid";
import { invoiceDueUsd } from "@/lib/invoice-revenue";
import {
  fetchInvoicePayments,
  fetchPaymentsFor,
  sumPayments,
  type InvoicePayment,
} from "@/lib/invoice-payments";
import { withLineImages, imageLookup } from "@/lib/invoice-images";
import { ageOf } from "@/lib/command-centre";
import { getClient, getAgencySettings, type SavedInvoice, type Client, type AgencySettings } from "@/lib/data";

// ─────────────────────────────────────────────────────────────
// Everything needed to draw one invoice as a PDF.
//
// The export dialog could be handed the invoice it already has on screen,
// but then the quote builder and the invoices list would be feeding it two
// differently-shaped objects assembled at two different times. One loader,
// read fresh, means a PDF always shows what is in the database now.
// ─────────────────────────────────────────────────────────────

export interface InvoiceExportBundle {
  invoice: SavedInvoice | null;
  client: Client | null;
  agencySettings: AgencySettings | null;
  error: string | null;
}

export async function getInvoiceForExport(invoiceId: string): Promise<InvoiceExportBundle> {
  const empty = { invoice: null, client: null, agencySettings: null };

  const ctx = await getAgencyContext();
  if (!ctx) return { ...empty, error: "You are not signed in." };
  // The same gate the invoices page itself uses: money is admin territory.
  if (!can(ctx.role, ctx.permissions, "cost.view")) {
    return { ...empty, error: "You do not have access to invoices." };
  }

  const supabase = await getAgencySupabase();
  const { data, error } = await supabase
    .from("sampling_invoices")
    .select("*")
    .eq("id", invoiceId)
    .maybeSingle();

  if (error) return { ...empty, error: error.message };
  if (!data) return { ...empty, error: "That invoice no longer exists." };

  const invoice = { ...data, line_items: data.line_items ?? [] } as SavedInvoice;

  const [client, agencySettings] = await Promise.all([
    getClient(invoice.client_id),
    getAgencySettings(),
  ]);

  if (!client) return { ...empty, error: "The client on this invoice is missing." };

  // Any line with no picture of its own gets the style's current one.
  // A stored image always wins — see lib/invoice-images.ts.
  const { data: projectRows } = await supabase
    .from("projects").select("id").eq("client_id", invoice.client_id);
  const projectIds = ((projectRows ?? []) as Array<{ id: string }>).map((r) => r.id);
  if (projectIds.length > 0) {
    const { data: productRows } = await supabase
      .from("products").select("name, images").in("project_id", projectIds);
    const filled = withLineImages(
      invoice.line_items,
      imageLookup((productRows ?? []) as Array<{ name: string | null; images?: unknown }>),
    );
    return { invoice: { ...invoice, line_items: filled }, client, agencySettings, error: null };
  }

  return { invoice, client, agencySettings, error: null };
}

export interface InvoiceRow {
  id: string;
  client_id: string;
  client_name: string;
  round: number | null;
  title: string | null;
  status: string;
  created_at: string;
  paid_at: string | null;
  invoice_kind: string | null;
  line_items: Array<Record<string, unknown>>;
  total: number;
  /**
   * What this invoice actually asks for, which is not always its total:
   * a production invoice is routinely raised for the whole run with a
   * deposit percentage against it.
   */
  due: number;
  /** Added up from the payment rows against it. */
  paidSoFar: number;
  /** Each payment received, oldest first. Empty on a wholly unpaid one. */
  payments: InvoicePayment[];
  ageDays: number;
  client_inactive: boolean;
  /**
   * Declines the webhook recorded, newest first.
   *
   * Written onto the invoice's notes by the Stripe webhook because the
   * reason a card was refused is the one thing you need and the one thing
   * that used to live only in the Stripe dashboard.
   */
  failures: string[];
  /**
   * Where the money landed, once it has.
   *
   * Marking an invoice paid writes it into the ledger and files it
   * against a project. That used to be invisible — the badge turned
   * green and nothing said the books had moved — so somebody would
   * go and file the same payment again by hand. The row says it now.
   */
  booked: { month: string; projectId: string | null; projectName: string | null } | null;
}

/**
 * Every invoice, newest first, with its total worked out.
 *
 * Totals aren't stored — they're the sum of the line items — so anything
 * that shows an amount has to compute it the same way. That sum lives in
 * one place precisely so the dashboard and this page can't disagree
 * about how much a client owes.
 */
export async function listInvoices(): Promise<InvoiceRow[]> {
  const ctx = await getAgencyContext();
  if (!ctx) return [];
  // Money is admin territory. A workshop maker has no business seeing
  // what a client has or hasn't paid.
  if (!can(ctx.role, ctx.permissions, "cost.view")) return [];

  const supabase = await getAgencySupabase();
  const [{ data: invoices }, { data: clients }] = await Promise.all([
    supabase.from("sampling_invoices").select("*").order("created_at", { ascending: false }),
    supabase.from("clients").select("id, name, status"),
  ]);

  const clientRows = (clients ?? []) as Array<{ id: string; name: string; status: string | null }>;
  const names = new Map(clientRows.map((c) => [c.id, c.name]));
  const inactive = new Set(clientRows.filter((c) => c.status === "inactive").map((c) => c.id));
  const now = Date.now();

  const ids = ((invoices ?? []) as Array<Record<string, unknown>>).map((i) => String(i.id));
  const [booked, payments] = await Promise.all([
    bookedRevenue(supabase, ids),
    fetchInvoicePayments(supabase, ids),
  ]);

  return ((invoices ?? []) as Array<Record<string, unknown>>).map((inv) => {
    const items = Array.isArray(inv.line_items) ? (inv.line_items as Array<Record<string, unknown>>) : [];
    const paid = payments.get(String(inv.id)) ?? [];
    return {
      id: String(inv.id),
      client_id: String(inv.client_id),
      client_name: names.get(String(inv.client_id)) ?? "Unknown client",
      round: (inv.round as number) ?? null,
      title: (inv.title as string) ?? null,
      status: String(inv.status ?? "draft"),
      created_at: String(inv.created_at),
      paid_at: (inv.paid_at as string) ?? null,
      invoice_kind: (inv.invoice_kind as string) ?? null,
      line_items: items,
      total: sumInvoice(items),
      due: invoiceDueUsd({ line_items: items, deposit_percent: (inv.deposit_percent as number) ?? null }),
      paidSoFar: sumPayments(paid),
      payments: paid,
      ageDays: Math.floor((now - new Date(String(inv.created_at)).getTime()) / 86_400_000),
      client_inactive: inactive.has(String(inv.client_id)),
      failures: String(inv.notes ?? "")
        .split("\n")
        .filter((l) => l.startsWith("[payment failed]"))
        .map((l) => l.replace("[payment failed] ", "")),
      booked: booked.get(String(inv.id)) ?? null,
    };
  });
}

/**
 * The ledger row each paid invoice became, by invoice id.
 *
 * Two keys have to be tried. Stripe files its row under the checkout
 * session and everything else files under the invoice, so a card
 * payment is only findable by the reference written into its
 * description. Both are read in one pass rather than per row, because
 * a query inside the map would be one round trip per invoice.
 */
async function bookedRevenue(
  supabase: Awaited<ReturnType<typeof getAgencySupabase>>,
  invoiceIds: string[],
): Promise<Map<string, { month: string; projectId: string | null; projectName: string | null }>> {
  const out = new Map<string, { month: string; projectId: string | null; projectName: string | null }>();
  if (invoiceIds.length === 0) return out;

  const { data: rows } = await supabase
    .from("costs")
    .select("source_ref, description, project_id, date_paid")
    .eq("direction", "in");

  const ledger = (rows ?? []) as Array<{
    source_ref: string | null;
    description: string | null;
    project_id: string | null;
    date_paid: string | null;
  }>;
  if (ledger.length === 0) return out;

  const bySourceRef = new Map(ledger.filter((r) => r.source_ref).map((r) => [String(r.source_ref), r]));

  const projectIds = new Set<string>();
  const matched = new Map<string, (typeof ledger)[number]>();

  for (const id of invoiceIds) {
    const ref = invoiceRef(id);
    const row =
      bySourceRef.get(`invoice:${id}`) ??
      ledger.find((r) => (r.description ?? "").includes(ref));
    if (!row) continue;
    matched.set(id, row);
    if (row.project_id) projectIds.add(row.project_id);
  }

  let projectNames = new Map<string, string>();
  if (projectIds.size > 0) {
    const { data: projects } = await supabase
      .from("projects")
      .select("id, name")
      .in("id", [...projectIds]);
    projectNames = new Map(
      ((projects ?? []) as Array<{ id: string; name: string | null }>).map((p) => [p.id, p.name ?? ""]),
    );
  }

  for (const [id, row] of matched) {
    out.set(id, {
      // The month the money landed in, not the month the button was
      // pressed in: a correction made in January to a December payment
      // still belongs to December.
      month: row.date_paid
        ? new Date(`${row.date_paid}T12:00:00Z`).toLocaleDateString("en-GB", { month: "long" })
        : "",
      projectId: row.project_id,
      projectName: row.project_id ? projectNames.get(row.project_id) || null : null,
    });
  }

  return out;
}

export async function setInvoiceStatus(
  invoiceId: string,
  status: "draft" | "sent" | "paid",
): Promise<{ success: boolean; error?: string }> {
  const ctx = await getAgencyContext();
  if (!ctx) return { success: false, error: "Not a member of any agency" };
  if (!can(ctx.role, ctx.permissions, "cost.view")) {
    return { success: false, error: "You don't have permission to change invoices" };
  }

  const supabase = await getAgencySupabase();

  // Paid goes through the shared helper so the receipt cannot be
  // forgotten here; the other statuses are a plain write.
  if (status === "paid") {
    const res = await recordInvoicePaid(supabase, ctx.agency.id, invoiceId);
    if (!res.ok) return { success: false, error: res.error };
  } else {
    const { error } = await supabase
      .from("sampling_invoices")
      .update({
        status,
        // Clearing paid_at on un-paying matters: a stale timestamp on an
        // unpaid invoice is worse than none, because it reads as evidence.
        paid_at: null,
      })
      .eq("id", invoiceId);
    if (error) return { success: false, error: error.message };
  }

  revalidatePath("/invoices");
  revalidatePath("/dashboard");
  // The money is in the ledger now, so the pages that read it are stale.
  revalidatePath("/finance");
  revalidatePath("/costs");
  return { success: true };
}

/** Nudge the client about an unpaid invoice. */
export async function archiveClient(clientId: string): Promise<{ success: boolean; error?: string }> {
  const ctx = await getAgencyContext();
  if (!ctx) return { success: false, error: "Not a member of any agency" };
  if (!can(ctx.role, ctx.permissions, "client.edit")) {
    return { success: false, error: "You don't have permission to change clients" };
  }

  const supabase = await getAgencySupabase();
  const { error } = await supabase.from("clients").update({ status: "inactive" }).eq("id", clientId);
  if (error) return { success: false, error: error.message };

  revalidatePath("/invoices");
  revalidatePath("/dashboard");
  revalidatePath("/clients");
  return { success: true };
}

/**
 * Build the chase for an unpaid invoice.
 *
 * Chasing is a judgement call, which is why nothing here sends on its own:
 * a client who said they would pay on Friday should not be reminded on
 * Wednesday, and no schedule can know that. The digest gives you the list
 * and a link; a person decides.
 */
export async function draftInvoiceChase(
  invoiceId: string,
): Promise<{ success: true; to: string; draft: Draft } | { success: false; error: string }> {
  const ctx = await getAgencyContext();
  if (!ctx) return { success: false, error: "Not a member of any agency" };

  const supabase = await getAgencySupabase();
  const { data } = await supabase
    .from("sampling_invoices")
    .select("id, client_id, title, round, invoice_kind, line_items, deposit_percent, status, created_at")
    .eq("id", invoiceId)
    .maybeSingle();

  const inv = data as {
    client_id: string; title: string | null; round: number | null; invoice_kind: string | null;
    line_items: unknown; deposit_percent: number | null; status: string; created_at: string;
  } | null;
  if (!inv) return { success: false, error: "Invoice not found" };
  if (inv.status === "paid") return { success: false, error: "This invoice is already paid" };

  const { data: clientRow } = await supabase
    .from("clients")
    .select("name, contact_name, contact_email")
    .eq("id", inv.client_id)
    .maybeSingle();
  const client = clientRow as { name: string; contact_name: string | null; contact_email: string | null } | null;
  if (!looksLikeEmail(client?.contact_email)) {
    return { success: false, error: "No usable email address on this client" };
  }

  // Chase what is still owed, not what was first asked for. Asking a
  // client for the full figure a month after they wired the deposit is
  // the single fastest way to look like you are not reading your own
  // books.
  const total = sumInvoice(inv.line_items);
  const asked = total * ((inv.deposit_percent ?? 100) / 100);
  const paidAlready = sumPayments(await fetchPaymentsFor(supabase, invoiceId));
  const due = Math.max(0, Math.round((asked - paidAlready) * 100) / 100);
  const title =
    inv.title ??
    (inv.invoice_kind === "production"
      ? `Production invoice${inv.round ? ` — Round ${inv.round}` : ""}`
      : `Round ${inv.round ?? 1} sampling`);

  return {
    success: true,
    to: client!.contact_email as string,
    draft: invoiceChaseDraft({
      contactName: client?.contact_name ?? "",
      clientName: client?.name ?? "",
      invoiceTitle: title,
      amount: money(due),
      age: ageOf(inv.created_at),
      portalUrl: buildPublicUrl(`/portal/${inv.client_id}`),
    }),
  };
}

/** Send the chase as edited. */
export async function sendInvoiceChase(input: {
  invoiceId: string;
  subject: string;
  body: string;
}): Promise<{ success: true; to: string } | { success: false; error: string }> {
  const ctx = await getAgencyContext();
  if (!ctx) return { success: false, error: "Not a member of any agency" };

  const subject = input.subject.trim();
  const body = input.body.trim();
  if (!subject) return { success: false, error: "The subject is empty" };
  if (!body) return { success: false, error: "The message is empty" };

  const supabase = await getAgencySupabase();
  const { data } = await supabase
    .from("sampling_invoices")
    .select("client_id, status")
    .eq("id", input.invoiceId)
    .maybeSingle();
  const inv = data as { client_id: string; status: string } | null;
  if (!inv) return { success: false, error: "Invoice not found" };
  if (inv.status === "paid") return { success: false, error: "This invoice is already paid" };

  const { emails, enabled } = await clientRecipients(inv.client_id);
  if (!enabled || emails.length === 0) {
    return { success: false, error: "No usable email address on this client" };
  }

  const built = leadReply({ subject, body });
  const [result] = await sendAll(
    emails.map((to) => ({
      agencyId: ctx.agency.id,
      to,
      subject: built.subject,
      html: built.html,
      text: built.text,
      template: "invoice_chase" as const,
      relatedType: "client" as const,
      relatedId: inv.client_id,
    })),
  );

  if (result.status === "failed") return { success: false, error: result.error ?? "Could not send" };
  return { success: true, to: emails[0] };
}
