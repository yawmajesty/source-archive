"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { notifyAgency } from "@/lib/email/portal-notify";
import { buildPublicUrl } from "@/lib/url";
import { randomUUID } from "crypto";
import { getStripe } from "@/lib/stripe";
import { getPublicOrigin } from "@/lib/url";
import { getAgencyServiceSupabase } from "@/lib/supabase-agency";
import type { InvoiceLineItem } from "@/lib/data";
import type { NewMediaItem, ProductMediaItem } from "@/lib/product-media";

// The client portal is a public URL — visitors are not Clerk-authed.
// We use the service-role client (bypasses RLS) and resolve the owning
// agency from the client_id / invoice on every write. Never trust
// caller-provided agency ids here.

async function agencyForClient(supabase: ReturnType<typeof getAgencyServiceSupabase>, clientId: string): Promise<string> {
  const { data } = await supabase.from("clients").select("agency_id").eq("id", clientId).maybeSingle();
  const agencyId = (data as any)?.agency_id;
  if (!agencyId) throw new Error(`Client ${clientId} has no agency`);
  return agencyId as string;
}

export async function logPortalVisit(data: {
  client_id: string;
  session_id: string;
  path: string;
}): Promise<string | null> {
  const supabase = getAgencyServiceSupabase();
  const id = "pv-" + Date.now() + "-" + randomUUID().slice(0, 8);
  const agencyId = await agencyForClient(supabase, data.client_id).catch(() => null);
  if (!agencyId) return null;
  const { error } = await supabase.from("portal_visits").insert({
    id,
    agency_id: agencyId,
    client_id: data.client_id,
    session_id: data.session_id,
    path: data.path,
  });
  if (error) return null;
  return id;
}

export async function updateVisitDuration(visitId: string, durationMs: number): Promise<void> {
  if (!visitId || durationMs <= 0) return;
  const supabase = getAgencyServiceSupabase();
  await supabase.from("portal_visits").update({ duration_ms: durationMs }).eq("id", visitId);
}

export async function createSamplingInvoice(data: {
  client_id: string;
  round: number;
  title: string | null;
  line_items: InvoiceLineItem[];
  notes: string | null;
}): Promise<void> {
  const supabase = getAgencyServiceSupabase();
  const agencyId = await agencyForClient(supabase, data.client_id);
  await supabase.from("sampling_invoices").insert({ agency_id: agencyId, ...data, status: "draft" });
  revalidatePath(`/portal/${data.client_id}`);
}

export async function updateInvoiceStatus(id: string, clientId: string, status: string): Promise<void> {
  const supabase = getAgencyServiceSupabase();
  await supabase.from("sampling_invoices").update({ status }).eq("id", id);

  // Booking the money goes through the shared recorder rather than the
  // copy of the insert that used to live here. That copy wrote
  // project_id: null and worked out its own total, so a payment taken
  // from this control landed in the ledger unallocated and, on a
  // deposit invoice, for the wrong amount.
  if (status === "paid") {
    const agencyId = await agencyForClient(supabase, clientId);
    const { recordInvoiceRevenue } = await import("@/lib/invoice-revenue");
    const booked = await recordInvoiceRevenue(supabase, {
      agencyId,
      invoiceId: id,
      paidAt: new Date().toISOString(),
      paidBy: "Client (marked paid)",
    });
    if (!booked.ok) {
      console.error("[portal] invoice marked paid but not booked:", booked.error);
    }
    await supabase
      .from("sampling_invoices")
      .update({ paid_at: new Date().toISOString() })
      .eq("id", id);
  }

  revalidatePath(`/portal/${clientId}`);
  revalidatePath("/costs");
  revalidatePath("/finance");
}

export async function deleteInvoice(id: string, clientId: string): Promise<void> {
  const supabase = getAgencyServiceSupabase();
  await supabase.from("sampling_invoices").delete().eq("id", id);
  revalidatePath(`/portal/${clientId}`);
}

// ── Portal-side write actions ─────────────────────────────────────
// These are called from PortalClient.tsx. Both agency-side and
// client-side visitors may hit them; service-role bypasses RLS for
// both. Every write is scoped by the row id or product id, and we
// stamp agency_id from the resolved client_id where the schema needs
// it.

export async function approveSampleFromPortal(input: {
  product_id: string;
  client_id: string;
  client_name: string;
  client_initial: string;
}): Promise<{ success: true; created_at: string } | { success: false; error: string }> {
  const supabase = getAgencyServiceSupabase();
  const { error: stageErr } = await supabase
    .from("products")
    .update({ stage: "approved" })
    .eq("id", input.product_id);
  if (stageErr) return { success: false, error: stageErr.message };

  const agencyId = await agencyForClient(supabase, input.client_id).catch(() => null);
  if (!agencyId) return { success: false, error: "Client has no agency" };

  const createdAt = new Date().toISOString();
  await supabase.from("updates").insert({
    id: "upd-" + Date.now(),
    agency_id: agencyId,
    product_id: input.product_id,
    author: input.client_name,
    author_initials: input.client_initial,
    text: `Sample approved by ${input.client_name}.`,
    visible_to_client: true,
    created_at: createdAt,
  });

  // The portal tells the client "your agency will be notified" the moment
  // they press this. Until now that sentence was not true.
  await notifyAgency({
    agencyId,
    headline: `Sample approved — ${input.client_name}`,
    who: input.client_name,
    quote: "They've approved the sample. It's clear to move on.",
    url: buildPublicUrl(`/products/${input.product_id}`),
    linkLabel: "Open the product",
    relatedType: "product",
    relatedId: input.product_id,
  });

  revalidatePath(`/portal/${input.client_id}`);
  return { success: true, created_at: createdAt };
}

export async function submitPortalFeedback(input: {
  product_id: string;
  client_id: string;
  client_name: string;
  client_initial: string;
  text: string;
}): Promise<{ success: true; id: string; created_at: string } | { success: false; error: string }> {
  const trimmed = input.text.trim();
  if (!trimmed) return { success: false, error: "Feedback can't be empty" };
  const supabase = getAgencyServiceSupabase();
  const agencyId = await agencyForClient(supabase, input.client_id).catch(() => null);
  if (!agencyId) return { success: false, error: "Client has no agency" };

  const id = "upd-" + Date.now();
  const createdAt = new Date().toISOString();
  const { error } = await supabase.from("updates").insert({
    id,
    agency_id: agencyId,
    product_id: input.product_id,
    author: input.client_name,
    author_initials: input.client_initial,
    text: trimmed,
    author_role: "client",
    visible_to_client: true,
    created_at: createdAt,
  });
  if (error) return { success: false, error: error.message };

  // The portal has no "reject" button — leaving a note is how a client says
  // this is not right yet, so it is worth exactly as much of your attention
  // as an approval and gets the same treatment.
  await notifyAgency({
    agencyId,
    headline: `Feedback from ${input.client_name}`,
    who: input.client_name,
    quote: trimmed,
    url: buildPublicUrl(`/products/${input.product_id}`),
    linkLabel: "Open the product",
    relatedType: "product",
    relatedId: input.product_id,
  });

  revalidatePath(`/portal/${input.client_id}`);
  return { success: true, id, created_at: createdAt };
}

export async function setProductImages(productId: string, images: string[], clientId: string): Promise<{ success: boolean; error?: string }> {
  const supabase = getAgencyServiceSupabase();
  const { error } = await supabase.from("products").update({ images }).eq("id", productId);
  if (error) return { success: false, error: error.message };
  revalidatePath(`/portal/${clientId}`);
  return { success: true };
}

export async function listReferenceSamplesForPortal(clientId: string): Promise<any[]> {
  const supabase = getAgencyServiceSupabase();
  const { data } = await supabase
    .from("reference_samples")
    .select("*")
    .eq("client_id", clientId)
    .order("created_at", { ascending: false });
  return data ?? [];
}

export async function submitReferenceSampleFromPortal(payload: {
  id: string;
  client_id: string;
  product_id: string | null;
  item_description: string;
  brand: string | null;
  size: string | null;
  reference_for: string[];
  reference_for_other: string | null;
  courier: string | null;
  tracking_number: string | null;
  expected_arrival_date: string | null;
  client_notes: string | null;
  client_images: string[];
  status: string;
  submitted_at: string;
}): Promise<{ success: true; sample: any } | { success: false; error: string }> {
  const supabase = getAgencyServiceSupabase();
  const agencyId = await agencyForClient(supabase, payload.client_id).catch(() => null);
  if (!agencyId) return { success: false, error: "Client has no agency" };

  const { data, error } = await supabase
    .from("reference_samples")
    .insert({ agency_id: agencyId, ...payload })
    .select()
    .single();
  if (error) return { success: false, error: error.message };

  revalidatePath(`/portal/${payload.client_id}`);
  return { success: true, sample: data };
}

// ── Stripe Checkout ────────────────────────────────────────────────

export async function createInvoiceCheckout(invoiceId: string): Promise<
  { url: string } | { error: string }
> {
  const supabase = getAgencyServiceSupabase();
  const { data: invoice, error: loadErr } = await supabase
    .from("sampling_invoices")
    .select("*")
    .eq("id", invoiceId)
    .single();

  if (loadErr || !invoice) {
    const parts = [
      `invoiceId="${invoiceId}"`,
      loadErr?.code ? `code=${loadErr.code}` : null,
      loadErr?.message ? `msg=${loadErr.message}` : null,
    ].filter(Boolean).join(" · ");
    return { error: `Invoice not found (${parts || "no error message returned"})` };
  }
  if (invoice.status === "paid") return { error: "This invoice is already paid" };
  if (invoice.status === "draft") return { error: "Invoice is still in draft — send it before taking payment" };

  // Two reads rather than one join: there is no foreign key between
  // sampling_invoices and clients, so PostgREST cannot embed the client.
  // Adding that constraint would collapse this into a single round trip.
  const { data: clientRow } = await supabase
    .from("clients")
    .select("name, contact_email")
    .eq("id", invoice.client_id)
    .maybeSingle();

  const lineItems = (invoice.line_items ?? []) as InvoiceLineItem[];
  const projectTotal = lineItems.reduce((s, li) => s + (li.amount_usd ?? 0), 0);
  const deposit = invoice.deposit_percent ?? 100;
  const asked = projectTotal * (deposit / 100);

  // Charge what is still owed, not what was first asked for.
  //
  // A client who wired the deposit and then pays the rest by card must
  // not be charged the whole figure again. Reading this from the
  // payment rows is the only honest source: the invoice's own status
  // stays 'sent' while any balance remains, precisely so it keeps
  // showing as outstanding.
  const { fetchPaymentsFor, sumPayments } = await import("@/lib/invoice-payments");
  const alreadyPaid = sumPayments(await fetchPaymentsFor(supabase, invoiceId));
  const amountDueUsd = Math.round(Math.max(0, asked - alreadyPaid) * 100) / 100;
  if (amountDueUsd <= 0) {
    return alreadyPaid > 0
      ? { error: "This invoice has already been paid in full" }
      : { error: "Invoice total is zero — nothing to charge" };
  }

  const isProduction = invoice.invoice_kind === "production";
  const invoiceLabel = invoice.title
    ?? (isProduction ? `Production invoice — Round ${invoice.round}` : `Sampling invoice — Round ${invoice.round}`);
  const description = alreadyPaid > 0
    ? `${invoiceLabel} · balance`
    : deposit < 100
      ? `${invoiceLabel} · ${deposit}% deposit`
      : invoiceLabel;

  const origin = getPublicOrigin();
  const successUrl = `${origin}/portal/${invoice.client_id}?paid=${invoice.id}#invoices`;
  const cancelUrl = `${origin}/portal/${invoice.client_id}#invoices`;

  const stripe = getStripe();

  let session;
  try {
    session = await stripe.checkout.sessions.create({
      mode: "payment",
      // Pinned back to card after live payments stopped completing.
      //
      // The timing is hard to argue with: the only live payment that ever
      // succeeded landed at 11:44 UTC on 28 September, and the commit that
      // removed this line went in at 12:00 the same day. Every attempt since
      // has created a session and produced no payment intent.
      //
      // Removing it was meant to surface Apple Pay, which it does by handing
      // the method list to the Dashboard's dynamic payment methods. On hosted
      // Checkout, Apple Pay and Google Pay are wallets *within* the card
      // method anyway, so pinning card keeps them — what it gives up is Link
      // and the alternative methods, which is a trade worth making against
      // not being paid.
      //
      // Correlation rather than proof: the decline reason in the Stripe
      // Dashboard is what will confirm it. This restores the last
      // configuration known to have taken money.
      payment_method_types: ["card"],
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "usd",
            unit_amount: Math.round(amountDueUsd * 100),
            product_data: {
              name: description,
              description: `${clientRow?.name ?? "Client"} · ${lineItems.length} line item${lineItems.length !== 1 ? "s" : ""}`,
            },
          },
        },
      ],
      customer_email: clientRow?.contact_email ?? undefined,
      // Asked for, not optional. A cross-border card payment with no
      // address gives the issuer nothing to check against, and an AVS
      // mismatch it cannot resolve is one of the commonest reasons a
      // perfectly good card is refused.
      billing_address_collection: "required",
      success_url: successUrl,
      cancel_url: cancelUrl,
      metadata: {
        invoice_id: invoice.id,
        client_id: invoice.client_id,
        invoice_kind: invoice.invoice_kind ?? "sampling",
        deposit_percent: String(deposit),
      },
      // The same metadata on the payment intent, which is what a failure
      // event carries. Without this the webhook sees a decline and has no
      // way to tell which invoice it belonged to — the session's metadata
      // does not travel to payment_intent.payment_failed.
      payment_intent_data: {
        metadata: {
          invoice_id: invoice.id,
          client_id: invoice.client_id,
        },
      },
    });
  } catch (e: any) {
    return { error: `Stripe error: ${e?.message ?? String(e)}` };
  }

  // Bookkeeping only — the webhook matches on metadata.invoice_id, not on
  // this. Running it after the response means the customer reaches Stripe a
  // full round trip sooner.
  const sessionId = session.id;
  after(async () => {
    await getAgencyServiceSupabase()
      .from("sampling_invoices")
      .update({ stripe_session_id: sessionId })
      .eq("id", invoiceId);
  });

  return { url: session.url ?? "" };
}

// ── Product media (client side) ──────────────────────────────────

// The portal is public, so never take the caller's word that a product
// belongs to them: walk product -> project -> client and check.
async function assertProductBelongsToClient(
  supabase: ReturnType<typeof getAgencyServiceSupabase>,
  productId: string,
  clientId: string,
): Promise<string> {
  const { data: product } = await supabase
    .from("products")
    .select("id, project_id, agency_id")
    .eq("id", productId)
    .maybeSingle();
  if (!product) throw new Error("Product not found");

  const { data: project } = await supabase
    .from("projects")
    .select("id, client_id")
    .eq("id", (product as any).project_id)
    .maybeSingle();
  if (!project || (project as any).client_id !== clientId) {
    throw new Error("Product does not belong to this client");
  }
  return (product as any).agency_id as string;
}

/** Keep products.images in step with the image rows in product_media. */
async function syncProductImages(
  supabase: ReturnType<typeof getAgencyServiceSupabase>,
  productId: string,
): Promise<void> {
  const { data } = await supabase
    .from("product_media")
    .select("url, kind, created_at")
    .eq("product_id", productId)
    .order("created_at", { ascending: true });
  const urls = (data ?? []).filter((m: any) => m.kind === "image").map((m: any) => m.url);
  await supabase.from("products").update({ images: urls }).eq("id", productId);
}

export async function addPortalProductMedia(input: {
  product_id: string;
  client_id: string;
  uploaded_by_name: string;
  items: NewMediaItem[];
}): Promise<{ success: true; media: ProductMediaItem[] } | { success: false; error: string }> {
  if (!input.items.length) return { success: false, error: "Nothing to upload" };
  const supabase = getAgencyServiceSupabase();
  try {
    const agencyId = await assertProductBelongsToClient(supabase, input.product_id, input.client_id);
    const rows = input.items.map((item) => ({
      agency_id: agencyId,
      product_id: input.product_id,
      url: item.url,
      kind: item.kind,
      uploaded_by_role: "client" as const,
      uploaded_by_name: input.uploaded_by_name || null,
      caption: item.caption ?? null,
    }));
    const { data, error } = await supabase
      .from("product_media")
      .upsert(rows, { onConflict: "product_id,url" })
      .select();
    if (error) return { success: false, error: error.message };
    await syncProductImages(supabase, input.product_id);
    revalidatePath(`/portal/${input.client_id}`);
    return { success: true, media: (data ?? []) as ProductMediaItem[] };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "Upload failed" };
  }
}

// Clients may remove their own contributions, never ours.
export async function deletePortalProductMedia(input: {
  id: string;
  product_id: string;
  client_id: string;
}): Promise<{ success: boolean; error?: string }> {
  const supabase = getAgencyServiceSupabase();
  try {
    await assertProductBelongsToClient(supabase, input.product_id, input.client_id);
    const { error } = await supabase
      .from("product_media")
      .delete()
      .eq("id", input.id)
      .eq("product_id", input.product_id)
      .eq("uploaded_by_role", "client");
    if (error) return { success: false, error: error.message };
    await syncProductImages(supabase, input.product_id);
    revalidatePath(`/portal/${input.client_id}`);
    return { success: true };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "Delete failed" };
  }
}
