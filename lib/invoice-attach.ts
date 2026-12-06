// ─────────────────────────────────────────────────────────────
// Attaching a copy of the invoice to the payment that settled it.
//
// A payment in the cost tracker used to be a row with an amount and a
// UUID. You could see that $1,065 arrived and not what it bought. Now
// the invoice itself is attached, as the PDF the client was sent, so the
// evidence sits with the entry rather than two systems away.
//
// It goes to the same private `cost-receipts` bucket as the receipts
// people attach by hand, under the same `<agency>/<cost>/<when>-<name>`
// key, so the existing receipts UI shows it with no change at all.
//
// Server-only: it uses the service client and reads bank details. Never
// import this into a client component.
// ─────────────────────────────────────────────────────────────

import type { SupabaseClient } from "@supabase/supabase-js";
import { buildInvoicePDF } from "./invoice-pdf";
import { invoiceFileName, type LabelInput } from "./payment-label";
import { withLineImages, imageLookup } from "./invoice-images";
import type { SavedInvoice, Client, AgencySettings } from "./data";

const BUCKET = "cost-receipts";

export interface AttachResult {
  ok: boolean;
  /** The storage key written, when it worked. */
  path?: string;
  error?: string;
}

/**
 * Build the invoice as a PDF and attach it to a cost entry.
 *
 * Never throws. A payment that has genuinely arrived must not be rolled
 * back because a PDF would not render or storage was briefly unhappy —
 * the money is the fact, the attachment is the paperwork. Failures are
 * logged so a missing one can be found and backfilled later.
 */
export async function attachInvoiceToCost(
  supabase: SupabaseClient,
  input: {
    agencyId: string;
    costId: string;
    invoiceId: string;
  },
): Promise<AttachResult> {
  try {
    const { data: invRow, error: invErr } = await supabase
      .from("sampling_invoices")
      .select("*")
      .eq("id", input.invoiceId)
      .maybeSingle();
    if (invErr || !invRow) return { ok: false, error: invErr?.message ?? "invoice not found" };

    const invoice = invRow as unknown as SavedInvoice;

    const { data: clientRow } = await supabase
      .from("clients")
      .select("*")
      .eq("id", invoice.client_id)
      .maybeSingle();
    const client = (clientRow ?? { id: invoice.client_id, name: "Client" }) as unknown as Client;

    const { data: settingsRow } = await supabase
      .from("agency_settings")
      .select("*")
      .eq("agency_id", input.agencyId)
      .maybeSingle();
    const agencySettings = (settingsRow ?? {}) as unknown as AgencySettings;

    // Same gap-filling the Quotes tab and the invoices page do, so the
    // attached copy carries the photographs the client's copy carried.
    const lineItems = await fillLineImages(supabase, invoice, client.id);

    const { doc } = await buildInvoicePDF({ ...invoice, line_items: lineItems }, client, agencySettings);
    const bytes = Buffer.from(doc.output("arraybuffer") as ArrayBuffer);

    const label: LabelInput = {
      clientName: client.name,
      invoiceId: invoice.id,
      title: invoice.title,
      round: invoice.round,
      kind: invoice.invoice_kind ?? null,
    };
    const path = `${input.agencyId}/${input.costId}/${Date.now()}-${invoiceFileName(label)}`;

    const { error: upErr } = await supabase.storage
      .from(BUCKET)
      .upload(path, bytes, { contentType: "application/pdf", upsert: false });

    if (upErr) return { ok: false, error: upErr.message };
    return { ok: true, path };
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    console.error("[invoice-attach] could not attach the invoice:", error);
    return { ok: false, error };
  }
}

/** A line with no picture of its own gets the style's current one. */
async function fillLineImages(
  supabase: SupabaseClient,
  invoice: SavedInvoice,
  clientId: string,
) {
  try {
    const { data: projectRows } = await supabase
      .from("projects")
      .select("id")
      .eq("client_id", clientId);
    const projectIds = ((projectRows ?? []) as Array<{ id: string }>).map((r) => r.id);
    if (projectIds.length === 0) return invoice.line_items;

    const { data: productRows } = await supabase
      .from("products")
      .select("name, images")
      .in("project_id", projectIds);

    return withLineImages(
      invoice.line_items,
      imageLookup((productRows ?? []) as Array<{ name: string | null; images?: unknown }>),
    );
  } catch {
    // A missing photograph is not worth losing the attachment over.
    return invoice.line_items;
  }
}
