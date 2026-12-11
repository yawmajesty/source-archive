// ─────────────────────────────────────────────────────────────
// What a cost is for.
//
// The list lived in four places: a union type in mock-data, and three
// hard-coded arrays inside the Cost Tracker's own forms. They had
// already drifted — `agency_fee` was in the type and in no dropdown,
// so nothing could ever be filed as one, and the revenue recorder was
// writing `production`, which was in neither.
//
// One list, here, with the label and the hint that goes under it. Add
// a category by adding a line. The database column is plain text with
// no constraint, so nothing here needs a migration — but an old row
// may carry a key this list has never heard of, and `categoryLabel`
// is written to survive that rather than render blank.
//
// Pure data and pure helpers. No "use server": a const exported from
// one of those is dropped from the client bundle and arrives as
// undefined (see lib/stages.ts).
// ─────────────────────────────────────────────────────────────

export type CostCategory =
  // Development
  | "sampling"
  | "techpack"
  | "photoshoot"
  // Materials
  | "trims"
  | "packaging"
  // Making it
  | "factory"
  | "production"
  // Moving it
  | "shipping"
  | "inspection"
  // Running the agency
  | "travel"
  | "translation"
  | "agency_fee"
  | "commission"
  | "other";

export type CostGroup = "Development" | "Materials" | "Making it" | "Moving it" | "The agency";

export interface CostCategoryMeta {
  key: CostCategory;
  label: string;
  /** What belongs in it, for the hint under the picker. */
  hint: string;
  group: CostGroup;
  /**
   * Whether this is a cost of the goods or a cost of being open.
   *
   * Only the starting point when a cost is filed — it stays editable,
   * because a photo shoot billed on to a client genuinely is a cost of
   * sale and the same shoot run for the agency's own site is not.
   */
  cogs: boolean;
  /**
   * Money coming in is filed under this too, and most categories never
   * see any. Hidden from the picker when a payment is being recorded.
   */
  incomeOnly?: boolean;
  /**
   * And the other way: money that only ever goes out. Commission is
   * paid, never received, and offering it when a payment is being
   * recorded is how a payout ends up filed as income.
   */
  outgoingOnly?: boolean;
}

export const COST_CATEGORIES: CostCategoryMeta[] = [
  { key: "sampling",    label: "Sampling",         group: "Development", cogs: true,  hint: "Sample making, pattern cutting, fittings" },
  { key: "techpack",    label: "Tech packs",       group: "Development", cogs: true,  hint: "Tech pack drawing, specs, graded measurements" },
  { key: "photoshoot",  label: "Photo shoots",     group: "Development", cogs: false, hint: "Photographer, studio, models, styling, retouching" },

  { key: "trims",       label: "Trims & hardware", group: "Materials",   cogs: true,  hint: "Zips, buttons, rivets, buckles, labels, cord stops" },
  { key: "packaging",   label: "Packaging",        group: "Materials",   cogs: true,  hint: "Polybags, hangtags, tissue, cartons, stickers" },

  { key: "factory",     label: "Factory",          group: "Making it",   cogs: true,  hint: "Fabric, cut-make-trim, the factory's own invoice" },
  { key: "production",  label: "Production",       group: "Making it",   cogs: true,  hint: "Payment received for a production run", incomeOnly: true },

  { key: "shipping",    label: "Shipping",         group: "Moving it",   cogs: true,  hint: "Freight, courier, duty, customs clearance" },
  { key: "inspection",  label: "Inspection",       group: "Moving it",   cogs: true,  hint: "Third-party QC, factory audits, lab testing" },

  { key: "travel",      label: "Travel",           group: "The agency",  cogs: false, hint: "Flights, hotels, factory visits, trade shows" },
  { key: "translation", label: "Translation",      group: "The agency",  cogs: false, hint: "Interpreters, document translation" },
  { key: "agency_fee",  label: "Agency fee",       group: "The agency",  cogs: false, hint: "What the agency charges for its own time" },
  { key: "commission",  label: "Commission",       group: "The agency",  cogs: false, hint: "A share of a collection's profit paid to someone you work with", outgoingOnly: true },
  { key: "other",       label: "Other",            group: "The agency",  cogs: false, hint: "Anything that does not belong above" },
];

/** The order the groups are shown in, which is the order above. */
export const COST_GROUPS: CostGroup[] = [
  "Development",
  "Materials",
  "Making it",
  "Moving it",
  "The agency",
];

const BY_KEY = new Map(COST_CATEGORIES.map((c) => [c.key, c]));

export function costCategoryMeta(key: string | null | undefined): CostCategoryMeta | null {
  return BY_KEY.get(String(key) as CostCategory) ?? null;
}

/**
 * A category as a person should read it.
 *
 * Falls back to tidying up whatever the row actually holds rather than
 * rendering blank. Four years of entries predate this list and one of
 * them will be a category nobody remembers adding.
 */
export function categoryLabel(key: string | null | undefined): string {
  const meta = costCategoryMeta(key);
  if (meta) return meta.label;
  const raw = String(key ?? "").trim();
  if (!raw) return "Uncategorised";
  return raw.charAt(0).toUpperCase() + raw.slice(1).replace(/_/g, " ");
}

/** True when a cost of this kind is, by default, a cost of the goods. */
export function categoryIsCogs(key: string | null | undefined): boolean {
  return costCategoryMeta(key)?.cogs ?? false;
}

/** The picker's options, grouped. `income` drops the outgoing-only ones. */
export function costCategoryOptions(opts: { income?: boolean } = {}) {
  return COST_GROUPS.map((group) => ({
    group,
    items: COST_CATEGORIES.filter(
      (c) =>
        c.group === group &&
        (opts.income ? !c.outgoingOnly : !c.incomeOnly),
    ),
  })).filter((g) => g.items.length > 0);
}

/**
 * Which category a payment for an invoice belongs in.
 *
 * This used to be `production` or `sampling` and nothing else, so every
 * tech pack quote a client paid was filed as sampling — which made the
 * sampling side of a project's P&L look better than it was, by exactly
 * the amount the tech packs earned.
 */
export function revenueCategoryForInvoice(kind: string | null | undefined): CostCategory {
  if (kind === "production") return "production";
  if (kind === "techpack") return "techpack";
  return "sampling";
}

/**
 * The category a commission payout is filed under.
 *
 * Named rather than written out at each use because three places have
 * to agree on it: the payout that writes the row, the P&L that must
 * take it back out of the profit the commission is calculated on, and
 * the ledger that labels it.
 */
export const COMMISSION_CATEGORY: CostCategory = "commission";
