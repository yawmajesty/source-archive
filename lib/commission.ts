// ─────────────────────────────────────────────────────────────
// A share of what a collection makes.
//
// Work arrives through people, and those people are owed a cut. The
// agreement is always the same shape: this person, this collection,
// N per cent. What changes is the figure it is struck on, because that
// figure is not final until the last invoice is paid and the last cost
// is filed.
//
// So nothing here is stored as an amount. The rate is stored and the
// amount is computed, every time, from the collection's own P&L. A
// commission recorded as "$268" would be wrong the moment another
// invoice landed, and nobody would notice.
//
// THE RULE THAT MATTERS: commission is a percentage of profit, and a
// commission already paid is not subtracted from that profit. If it
// were, the two would chase each other down — pay 10%, profit falls,
// the 10% owed falls with it, and the sum never settles. That is why
// ProjectPnl carries profitBeforeCommission and this file reads it
// rather than net.
//
// A collection that lost money owes nothing. Not a negative figure, and
// nothing is clawed back from a job that went well.
//
// Pure data and pure helpers. No "use server": a const exported from
// one of those is dropped from the client bundle and arrives as
// undefined (see lib/stages.ts).
// ─────────────────────────────────────────────────────────────

export interface CommissionPartner {
  id: string;
  name: string;
  email: string | null;
  note: string | null;
  /** The rate usually given to this person, as a percentage. */
  defaultRate: number | null;
  /** Set when they are put away. Their history stays. */
  archivedAt: string | null;
}

/** One person's cut of one collection, with the figures worked out. */
export interface CommissionLine {
  /** project_commissions.id — also what a payout's source_ref points at. */
  id: string;
  partnerId: string;
  partnerName: string;
  projectId: string;
  projectName: string;
  clientName: string;
  /** Percentage of profit. */
  rate: number;
  note: string | null;

  /**
   * The collection's profit before any commission. Negative when the
   * job is underwater, which is allowed and shown.
   */
  base: number;
  /** What the rate comes to. Zero when the base is not positive. */
  earned: number;
  /** Payouts already filed against this arrangement. */
  paid: number;
  /**
   * Earned less paid. Signed: negative means more has gone out than
   * the figures currently justify, which happens when a cost lands
   * after a payout and is worth seeing rather than hiding at zero.
   */
  owed: number;

  /**
   * Invoiced on this collection and not yet paid. While this is above
   * zero the earned figure is not final — it will rise as the money
   * arrives, and the page says so rather than presenting a moving
   * number as a settled one.
   */
  projectOutstanding: number;
  /** Whether the collection is being left out of the agency's figures. */
  projectCounted: boolean;
}

/** Everything owed to one person, across every collection. */
export interface PartnerRollup {
  partner: CommissionPartner;
  lines: CommissionLine[];
  earned: number;
  paid: number;
  /**
   * What is still to pay, counting only the collections that are
   * behind. NEVER the signed sum: one collection paid ahead would
   * otherwise cancel out another that is genuinely owed, and a bill
   * would quietly go missing. What has been paid ahead is carried
   * separately, below.
   */
  owed: number;
  /** Paid out beyond what the figures currently justify. */
  overpaid: number;
  /** Across this partner's collections, so the total can be qualified too. */
  outstanding: number;
}

export interface CommissionReport {
  allowed: boolean;
  /** False until migration 062 has been run. */
  ready: boolean;
  partners: CommissionPartner[];
  rollups: PartnerRollup[];
  /** Collections with no commission on them, for the picker. */
  totals: {
    earned: number;
    paid: number;
    owed: number;
    overpaid: number;
    outstanding: number;
  };
}

/**
 * What a rate comes to on a given profit.
 *
 * Floored at zero in both directions: a loss-making collection owes
 * nothing, and a nonsense rate cannot produce a negative payout.
 */
export function commissionEarned(base: number, rate: number): number {
  if (!Number.isFinite(base) || !Number.isFinite(rate)) return 0;
  if (base <= 0 || rate <= 0) return 0;
  return (base * rate) / 100;
}

/** A rate as it should be typed and shown: at most two decimals. */
export function normaliseRate(input: unknown): number | null {
  // An empty box is not zero per cent. Number("") is 0, and letting
  // that through would silently agree a commission that pays nothing.
  const text = String(input ?? "").replace(/[%\s]/g, "");
  if (typeof input !== "number" && text === "") return null;
  const raw = typeof input === "number" ? input : Number(text);
  if (!Number.isFinite(raw)) return null;
  if (raw < 0 || raw > 100) return null;
  return Math.round(raw * 100) / 100;
}

/** "10%" — and "10.5%" where somebody has struck half a point. */
export function rateLabel(rate: number | null | undefined): string {
  if (rate == null || !Number.isFinite(rate)) return "—";
  return `${Number(rate.toFixed(2))}%`;
}

/** The source_ref a payout carries, which is what makes it countable. */
export function commissionSourceRef(commissionId: string): string {
  return `commission:${commissionId}`;
}
