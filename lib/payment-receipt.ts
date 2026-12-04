// ─────────────────────────────────────────────────────────────
// "A client has paid."
//
// Money arriving was the one thing in this app that told nobody. A card
// payment marked the invoice paid, wrote a cost entry and emailed the
// client a thank-you — the team found out by going and looking. A bank
// transfer marked by hand told even less.
//
// So both paths now send the same receipt to the same people, which is
// the point: whoever is chasing an invoice should not have to know, or
// care, how the client chose to pay it.
//
// Pure. The sending lives in lib/email/payment-notify.ts.
// ─────────────────────────────────────────────────────────────

export interface PaymentFacts {
  invoiceId: string;
  clientName: string;
  /** "Sampling & tech packs", "Production invoice", or null for the default. */
  invoiceTitle: string | null;
  /** "sampling" | "production" | "techpack" | null. */
  invoiceKind: string | null;
  amountUsd: number;
  /** ISO timestamp. */
  paidAt: string;
  /** How the money arrived, which changes what the email can promise. */
  method: "stripe" | "manual";
  /** For a manual mark: who clicked it. Nobody should be anonymous here. */
  recordedBy?: string | null;
}

// ── Who it goes to ───────────────────────────────────────────
//
// The same shape as the style check-in list in lib/style-checkin.ts, and
// for the same reason: this is a standing internal list, not a per-client
// setting, and there is nowhere in the app to keep one.
// PAYMENT_RECEIPT_TO in the environment overrides it without a deploy.
// Any other agency falls back to whatever address it nominated for
// notifications, never to this one's.

const RECIPIENTS_BY_AGENCY: Record<string, string[]> = {
  "ag-source-archive": [
    "yaw@sourcearchive.studio",
    "sam@sourcearchive.studio",
    "info@sourcearchive.studio",
  ],
};

export function paymentReceiptRecipients(agencyId: string, nominated: string | null): string[] {
  const fromEnv = (process.env.PAYMENT_RECEIPT_TO ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (fromEnv.length > 0) return fromEnv;

  const named = RECIPIENTS_BY_AGENCY[agencyId];
  if (named) return named;

  return nominated ? [nominated.trim()] : [];
}

// ── How it reads ─────────────────────────────────────────────

/** Dollars, with the separators, because this is money people scan. */
export function formatUsd(amount: number): string {
  return `$${(Number.isFinite(amount) ? amount : 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

const KIND_LABELS: Record<string, string> = {
  sampling: "Sampling",
  production: "Production",
  techpack: "Tech pack",
};

/** What the invoice was for, for the subject line. */
export function invoiceDescription(facts: PaymentFacts): string {
  if (facts.invoiceTitle) return facts.invoiceTitle;
  const kind = facts.invoiceKind ? KIND_LABELS[facts.invoiceKind] : null;
  return kind ? `${kind} invoice` : "Invoice";
}

/**
 * The subject line.
 *
 * Amount and client first, because that is what makes it worth opening
 * and what makes the inbox searchable a year later at tax time.
 */
export function paymentSubject(facts: PaymentFacts): string {
  return `Paid — ${formatUsd(facts.amountUsd)} from ${facts.clientName}`;
}

/**
 * How the money arrived, in a sentence.
 *
 * The distinction matters: a Stripe payment is money that has actually
 * moved, while a hand-marked one is somebody asserting it has. Only one
 * of those is evidence, so the email never blurs them.
 */
export function paymentMethodLine(facts: PaymentFacts): string {
  if (facts.method === "stripe") return "Paid by card through Stripe.";
  const who = facts.recordedBy?.trim();
  return who
    ? `Marked as paid by ${who} in the backend — not a card payment, so check it has landed.`
    : "Marked as paid in the backend — not a card payment, so check it has landed.";
}

/** 2 December 2026, 14:32 UTC. */
export function formatPaidAt(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  })}, ${d.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  })} UTC`;
}
