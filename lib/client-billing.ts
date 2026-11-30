// ─────────────────────────────────────────────────────────────
// Who the invoice is actually billed to.
//
// `clients.name` is what the agency calls them — "Nemesis". Their
// accountant needs the registered company, the tax number and the
// address, and an invoice without those is one their bookkeeper sends
// back. So the invoice carries a Bill to block when there is one.
//
// Every field is optional and the whole thing is optional. A client with
// no billing details invoices exactly as before — this is something you
// fill in when a client asks for it, not a gate on raising a quote.
//
// One JSONB column rather than six, because the fields differ by country
// and the agency should not need another hand-run migration the first
// time a client turns out to be in a place that uses a different number.
//
// Pure. No "use server" here.
// ─────────────────────────────────────────────────────────────

export interface ClientBilling {
  /** The registered name, where it differs from what we call them. */
  company: string;
  /** What the number is called where they are: EIN, VAT, ABN, Company no. */
  taxLabel: string;
  taxId: string;
  /** Free text, newlines kept. */
  address: string;
  /** Where invoices should be sent, if not the usual contact. */
  email: string;
  /** Anything else their accounts team needs printed. */
  reference: string;
}

export const EMPTY_BILLING: ClientBilling = {
  company: "", taxLabel: "", taxId: "", address: "", email: "", reference: "",
};

/** The labels offered, with free text allowed — jurisdictions vary. */
export const TAX_LABELS = ["EIN", "VAT no.", "ABN", "GST no.", "Company no.", "Tax ID"];

export const BILLING_FIELDS: Array<{ key: keyof ClientBilling; label: string; multiline?: boolean; placeholder?: string }> = [
  { key: "company", label: "Registered company name", placeholder: "Nemesis Studios LLC" },
  { key: "taxId", label: "Tax number", placeholder: "12-3456789" },
  { key: "address", label: "Billing address", multiline: true, placeholder: "1 Example Street\nBrooklyn, NY 11201\nUnited States" },
  { key: "email", label: "Billing email", placeholder: "accounts@example.com" },
  { key: "reference", label: "Anything else to print", placeholder: "PO number, cost centre…" },
];

/** Whatever is in the column, turned into something safe to render. */
export function parseBilling(raw: unknown): ClientBilling {
  if (!raw || typeof raw !== "object") return { ...EMPTY_BILLING };
  const r = raw as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 500) : "");
  return {
    company: str(r.company),
    taxLabel: str(r.taxLabel) || "Tax ID",
    taxId: str(r.taxId),
    address: str(r.address),
    email: str(r.email),
    reference: str(r.reference),
  };
}

export function hasBilling(b: ClientBilling | null | undefined): boolean {
  if (!b) return false;
  return Boolean(b.company || b.taxId || b.address || b.email || b.reference);
}

/** Null when there is nothing worth storing, so the column stays empty. */
export function billingForSave(b: ClientBilling): ClientBilling | null {
  return hasBilling(b) ? b : null;
}

/**
 * The Bill to block, as lines.
 *
 * Shared by the PDF and the HTML so the two can never print a different
 * address for the same invoice.
 */
export function billingLines(b: ClientBilling | null | undefined, fallbackName: string): string[] {
  const lines: string[] = [];
  if (!b || !hasBilling(b)) return lines;
  lines.push(b.company || fallbackName);
  if (b.address) lines.push(...b.address.split("\n").map((l) => l.trim()).filter(Boolean));
  if (b.taxId) lines.push(`${b.taxLabel || "Tax ID"}: ${b.taxId}`);
  if (b.email) lines.push(b.email);
  if (b.reference) lines.push(b.reference);
  return lines;
}
