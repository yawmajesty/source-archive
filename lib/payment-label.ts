// ─────────────────────────────────────────────────────────────
// What a payment is called in the books.
//
// The Stripe webhook used to write "Stripe payment · invoice
// abebe459-b245-41e4-a317-ead62d808f61" into the cost tracker. That is a
// row nobody can read: going through the accounts, there was no way to
// tell which payment was for which job without opening the database.
//
// So a payment is named the way a person would name it — who paid, and
// what for — with a short reference kept on the end so the line can
// still be matched back to its invoice during a reconciliation.
//
//     DUCA — Round 4 sampling · INV-abebe459
//
// Pure, and shared by the webhook and the backfill, so a payment
// recorded last July reads the same as one recorded this morning.
// ─────────────────────────────────────────────────────────────

export interface LabelInput {
  clientName: string | null | undefined;
  invoiceId: string;
  title?: string | null;
  round?: number | null;
  kind?: string | null;
  /**
   * What makes this payment different from the others on the same
   * invoice — "deposit", "balance", "part payment 2 of 3".
   *
   * An invoice settled in parts writes several ledger lines, and
   * without this they are three identical descriptions with three
   * different amounts, which is precisely the sort of row that gets
   * taken for a duplicate and deleted.
   */
  note?: string | null;
}

/** "Round 4 sampling", "Tech Pack Quote", "Production invoice". */
export function invoiceWhat(input: Pick<LabelInput, "title" | "round" | "kind">): string {
  const title = input.title?.trim();
  if (title) return title;

  const round = typeof input.round === "number" && input.round > 0 ? input.round : null;
  switch (input.kind) {
    case "production":
      return round && round > 1 ? `Production invoice — round ${round}` : "Production invoice";
    case "techpack":
      return "Tech pack quote";
    case "sampling":
      return round ? `Round ${round} sampling` : "Sampling";
    default:
      return round ? `Round ${round}` : "Invoice";
  }
}

/** The first segment of the invoice's id — enough to find it again. */
export function invoiceRef(invoiceId: string): string {
  return `INV-${String(invoiceId).replace(/-/g, "").slice(0, 8)}`;
}

/**
 * The description written onto the cost entry.
 *
 * Client names in this database carry stray trailing spaces, so they are
 * trimmed here rather than at every call site.
 */
export function paymentDescription(input: LabelInput): string {
  const who = (input.clientName ?? "").trim() || "Client";
  const note = (input.note ?? "").trim();
  return [who, "—", invoiceWhat(input), "·", note, note ? "·" : "", invoiceRef(input.invoiceId)]
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ");
}

/**
 * The filename the attached invoice carries.
 *
 * Only ASCII survives a storage key, and a name that sanitises down to
 * nothing but an extension is worse than a dull one — the same reasoning
 * as receiptName in lib/cost-receipts.ts.
 */
export function invoiceFileName(input: LabelInput): string {
  const who = (input.clientName ?? "").trim().replace(/[^\w]+/g, "-").replace(/^-|-$/g, "");
  const what = invoiceWhat(input).replace(/[^\w]+/g, "-").replace(/^-|-$/g, "");
  const parts = [who, what].filter(Boolean).join("-");
  return `${parts || "Invoice"}-${invoiceRef(input.invoiceId)}.pdf`;
}

/** True of a description the webhook wrote before it knew how to name things. */
export function isUnlabelledPayment(description: string | null | undefined): boolean {
  return /^Stripe payment · invoice [0-9a-f-]{36}$/i.test(String(description ?? "").trim());
}
