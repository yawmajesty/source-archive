import type { SavedInvoice } from "@/lib/data";
import type { PortalProject } from "../page";
import type { ClientTechPack } from "../techpack-actions";

// ─────────────────────────────────────────────────────────────
// What needs the client.
//
// A brand owner opens the portal to answer one question, and the
// handoff puts the answer on three screens: the line under the
// overview title, the "Needs you" panel below it, and the
// Approvals screen. All three read this file, so they cannot
// disagree about how many things there are.
//
// Only decisions belong here — something we are blocked on until
// they act. Progress we are making on our own is an update, and
// a date in the future is in Coming up.
// ─────────────────────────────────────────────────────────────

export type AttentionKind = "sample" | "techpack" | "invoice";

export interface AttentionItem {
  id: string;
  kind: AttentionKind;
  /**
   * The decision as an instruction — "Sign the tech pack".
   *
   * Needs you is a to-do list and reads better in the imperative;
   * Approvals gives each item a card and wants the noun. Both
   * come from here rather than from two derivations that drift.
   */
  ask: string;
  /** What it is, as a heading: "Tech pack v1". */
  title: string;
  /** The style and when we sent it, above the heading. */
  meta: string;
  /** One line on what they are being asked to decide. */
  blurb: string;
  /** The word on the button that gets on with it. */
  action: string;
  productId?: string;
  invoiceId?: string;
  thumb?: string | null;
  /** Oldest first, so what has waited longest sits on top. */
  sentAt?: string | null;
}

export function shortDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function invoiceTotal(invoice: SavedInvoice): number {
  return invoice.line_items.reduce((sum, li) => sum + li.amount_usd, 0);
}

/** What is payable now — a deposit invoice asks for part of the total. */
export function invoiceDue(invoice: SavedInvoice): number {
  return invoiceTotal(invoice) * ((invoice.deposit_percent ?? 100) / 100);
}

/**
 * What is still owed on it, after anything already received.
 *
 * An invoice can be settled in parts — a deposit wired, the balance
 * later — and it keeps showing as outstanding until the parts cover
 * it. Asking the client for the full figure when they have already
 * sent half of it is the quickest way to make them doubt everything
 * else on the page.
 */
export function invoiceOutstanding(invoice: SavedInvoice): number {
  const paid = Number(invoice.paid_so_far);
  const already = Number.isFinite(paid) && paid > 0 ? paid : 0;
  return Math.max(0, Math.round((invoiceDue(invoice) - already) * 100) / 100);
}

/** Received against it, whichever way it came in. */
export function invoiceReceived(invoice: SavedInvoice): number {
  const paid = Number(invoice.paid_so_far);
  const parts = Number.isFinite(paid) && paid > 0 ? paid : 0;
  return Math.max(parts, invoice.status === "paid" ? invoiceDue(invoice) : 0);
}

/** Something has come in and something is still owed. */
export function invoicePartPaid(invoice: SavedInvoice): boolean {
  return invoice.status !== "paid" && invoiceReceived(invoice) > 0.005;
}

export function invoiceLabel(invoice: SavedInvoice): string {
  if (invoice.title) return invoice.title;
  if (invoice.invoice_kind === "techpack") return "Tech pack invoice";
  if (invoice.invoice_kind === "production") return `Production invoice ${invoice.round}`;
  return `Sampling quote ${invoice.round}`;
}

const usd = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD" });

/**
 * "Sampling quote SQ-02" into "Pay sampling quote SQ-02".
 *
 * toLowerCase() on the whole title also flattened the reference the
 * client quotes back at us in email, which is the one part of the
 * sentence that has to stay as printed.
 */
const lowerFirst = (s: string) => (s ? s[0].toLowerCase() + s.slice(1) : s);

/**
 * A sample is only a decision once there is something to look at.
 *
 * The stage alone will not tell you. Our approve action moves a
 * product straight from sampling to approved, so sampling is both
 * "being made" and "waiting on you" depending on whether the
 * photos are up — which is exactly the distinction the handoff
 * draws between Waiting for you and Coming next.
 */
const AWAITING_SAMPLE = new Set(["sampling", "review", "revision"]);

function hasSamplePhotos(product: PortalProject["products"][number]): boolean {
  return (product.media?.length ?? 0) > 0 || (product.images?.length ?? 0) > 0;
}

export function attentionItems(
  projects: PortalProject[],
  invoices: SavedInvoice[],
  techpacks: ClientTechPack[] = [],
): AttentionItem[] {
  const items: AttentionItem[] = [];

  for (const project of projects) {
    for (const product of project.products) {
      if (!AWAITING_SAMPLE.has(product.stage)) continue;
      if (!hasSamplePhotos(product)) continue;
      items.push({
        id: `sample-${product.id}`,
        kind: "sample",
        ask: "Approve the sample",
        title: `Round ${product.sample_round} sample`,
        meta: [product.name, product.expected_sample_date ? `due ${shortDate(product.expected_sample_date)}` : null]
          .filter(Boolean)
          .join(" · "),
        blurb: "Photos of this round are up. Approve it, or tell us what to change.",
        action: "Review",
        productId: product.id,
        thumb: product.images?.[0] ?? null,
        sentAt: product.expected_sample_date ?? null,
      });
    }
  }

  // A tech pack belongs to a style, and the client recognises the style
  // by its drawing long before they recognise its name.
  const thumbOf = new Map<string, string | null>();
  for (const project of projects) {
    for (const product of project.products) {
      thumbOf.set(product.id, product.images?.[0] ?? null);
    }
  }

  // A pack we have signed and they have not is the one case where a whole
  // style is blocked on a signature: techpackBlocks() in lib/stages
  // refuses to move it past pattern until both names are on it.
  // Superseded versions are nobody's problem.
  for (const pack of techpacks) {
    if (pack.superseded_at || !pack.agency_signed_at || pack.client_signed_at) continue;
    items.push({
      id: `techpack-${pack.id}`,
      kind: "techpack",
      ask: "Sign the tech pack",
      title: pack.title || `Tech pack v${pack.version}`,
      meta: [pack.product_name, pack.created_at ? `sent ${shortDate(pack.created_at)}` : null]
        .filter(Boolean)
        .join(" · "),
      blurb: "Measurements, construction and trims. Signing it lets us start the first sample.",
      action: "Review and sign",
      productId: pack.product_id,
      thumb: thumbOf.get(pack.product_id) ?? null,
      sentAt: pack.created_at,
    });
  }

  for (const invoice of invoices) {
    if (invoice.status !== "sent") continue;
    items.push({
      id: `invoice-${invoice.id}`,
      kind: "invoice",
      ask: `Pay ${lowerFirst(invoiceLabel(invoice))}`,
      title: invoiceLabel(invoice),
      meta: [
        usd(invoiceOutstanding(invoice)),
        invoicePartPaid(invoice)
          ? `${usd(invoiceReceived(invoice))} already received`
          : invoice.created_at
            ? `sent ${shortDate(invoice.created_at)}`
            : null,
      ]
        .filter(Boolean)
        .join(" · "),
      blurb: invoicePartPaid(invoice)
        ? `${usd(invoiceReceived(invoice))} of ${usd(invoiceDue(invoice))} is in. This is the balance.`
        : (invoice.deposit_percent ?? 100) < 100
          ? `A ${invoice.deposit_percent}% deposit against ${usd(invoiceTotal(invoice))}. Paying it starts the work.`
          : "Paying this lets the next stage start.",
      action: "Pay now",
      invoiceId: invoice.id,
      sentAt: invoice.created_at,
    });
  }

  // Decisions first, then money, and inside each the thing that has
  // waited longest. A list that opens with an invoice reads as a demand
  // for payment rather than as the work we are blocked on.
  const RANK: Record<AttentionKind, number> = { techpack: 0, sample: 1, invoice: 2 };
  return items.sort((a, b) => {
    if (RANK[a.kind] !== RANK[b.kind]) return RANK[a.kind] - RANK[b.kind];
    const at = a.sentAt ? new Date(a.sentAt).getTime() : Number.MAX_SAFE_INTEGER;
    const bt = b.sentAt ? new Date(b.sentAt).getTime() : Number.MAX_SAFE_INTEGER;
    return at - bt;
  });
}

/** Approvals is decisions only; a payment is not an approval. */
export function approvalItems(items: AttentionItem[]): AttentionItem[] {
  return items.filter((i) => i.kind !== "invoice");
}

// ── Coming next ──────────────────────────────────────────────

export interface PendingItem {
  id: string;
  title: string;
  meta: string;
  blurb: string;
  thumb?: string | null;
  productId: string;
}

/** Things that will need approving, but not yet. */
export function pendingApprovals(projects: PortalProject[]): PendingItem[] {
  const out: PendingItem[] = [];
  for (const project of projects) {
    for (const product of project.products) {
      if (!AWAITING_SAMPLE.has(product.stage)) continue;
      if (hasSamplePhotos(product)) continue;
      out.push({
        id: `pending-${product.id}`,
        productId: product.id,
        title: `Round ${product.sample_round} sample`,
        meta: [product.name, product.expected_sample_date ? `due ${shortDate(product.expected_sample_date)}` : null]
          .filter(Boolean)
          .join(" · "),
        blurb: "You will be asked to approve it when photos are uploaded.",
        thumb: product.images?.[0] ?? null,
      });
    }
  }
  return out;
}

// ── Already decided ──────────────────────────────────────────

export interface DecidedItem {
  id: string;
  title: string;
  meta: string;
  chip: "Approved" | "Signed";
}

const APPROVED_STAGES = new Set(["approved", "production", "qc", "shipped"]);

export function decidedItems(
  projects: PortalProject[],
  techpacks: ClientTechPack[] = [],
): DecidedItem[] {
  const out: DecidedItem[] = [];

  for (const project of projects) {
    for (const product of project.products) {
      if (!APPROVED_STAGES.has(product.stage)) continue;
      // When the sample was signed off, from the stage history rather
      // than from the product row, which only knows where it is now.
      const event = product.stageHistory?.find((e) => APPROVED_STAGES.has(e.to_stage));
      out.push({
        id: `approved-${product.id}`,
        title: "Sample approved",
        meta: [product.name, event ? `approved ${shortDate(event.created_at)}` : null]
          .filter(Boolean)
          .join(" · "),
        chip: "Approved",
      });
    }
  }

  for (const pack of techpacks) {
    if (!pack.client_signed_at) continue;
    out.push({
      id: `signed-${pack.id}`,
      title: pack.title || `Tech pack v${pack.version}`,
      meta: [pack.product_name, `signed ${shortDate(pack.client_signed_at)}`].filter(Boolean).join(" · "),
      chip: "Signed",
    });
  }

  return out;
}

// ── Coming up ────────────────────────────────────────────────

export interface UpcomingItem {
  id: string;
  title: string;
  date: string;
  productName: string;
}

export function upcomingItems(projects: PortalProject[], limit = 6): UpcomingItem[] {
  const now = Date.now();
  const out: UpcomingItem[] = [];
  for (const project of projects) {
    for (const product of project.products) {
      for (const m of product.milestones) {
        if (m.completed_at) continue;
        const due = new Date(m.due_date).getTime();
        if (Number.isNaN(due) || due < now) continue;
        out.push({ id: m.id, title: m.title, date: m.due_date, productName: product.name });
      }
    }
  }
  return out
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
    .slice(0, limit);
}
