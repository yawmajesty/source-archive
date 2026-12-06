// ─────────────────────────────────────────────────────────────
// Which cost lines a consulting client is allowed to see.
//
// In a managed workspace the agency works inside the brand's own
// workspace, and some of the numbers there are the agency's business
// rather than the brand's — a consulting fee, a sourcing margin, a
// tooling charge being absorbed. Today every number in that workspace
// is shared with everyone in it, so there is nowhere to put one.
//
// This adds a visibility flag per cost line, chosen by the agency.
//
// Four rules make it safe, and they are the feature rather than polish:
//
//   1. HIDDEN IS THE DEFAULT. A field with no entry is hidden. Forget to
//      set one and the client sees less than intended, never more. A
//      default of visible would leak every new cost type ever added,
//      silently, until somebody noticed.
//
//   2. THE FILTER RUNS ON THE SERVER. What a brand is sent has the
//      hidden keys ABSENT — not present-and-hidden-by-CSS, not loaded
//      then conditionally rendered. A value in the browser is public
//      whatever the interface draws. This is the rule that cannot bend.
//
//   3. A TOTAL CONTAINING A HIDDEN LINE IS ITSELF HIDDEN. Otherwise the
//      client subtracts the visible lines from the total and reads the
//      fee anyway. They get a total of what they can see, labelled as
//      partial.
//
//   4. HIDDEN IS ALSO READ-ONLY. A field you can write to is a field you
//      can find: put a number in, watch the total move, work backwards.
//      Rule 2 mostly handles this — the key is not in their document, so
//      there is nothing to write to — and the save path checks as well.
//
// Pure. No database, no React. The filter is applied in brand-catalog.ts
// and enforced again on save in the collections actions.
// ─────────────────────────────────────────────────────────────

import type { CostBreakdown } from "./brand-catalog";

/** Every cost line that can be hidden, including the two summary figures. */
export const GATEABLE_FIELDS = [
  "estimated_cost",
  "fabric",
  "trims",
  "labor",
  "wash_finish",
  "packaging",
  "freight_duty",
  "other",
] as const;

export type GateableField = (typeof GATEABLE_FIELDS)[number];

export const FIELD_LABEL: Record<GateableField, string> = {
  estimated_cost: "Unit cost",
  fabric: "Fabric",
  trims: "Trims",
  labor: "Labour",
  wash_finish: "Wash / finish",
  packaging: "Packaging",
  freight_duty: "Freight & duty",
  other: "Other",
};

/** What is stored on the row: field → shown to the brand. */
export type CostVisibility = Partial<Record<GateableField, boolean>>;

/**
 * Rule 1. Absent means hidden.
 *
 * Written as its own function rather than inlined so there is exactly
 * one place that decides, and so the default cannot be flipped by a
 * stray `?? true` somewhere downstream.
 */
export function isVisibleToBrand(
  visibility: CostVisibility | null | undefined,
  field: GateableField,
): boolean {
  return visibility?.[field] === true;
}

/** Whatever is in the column, turned into something safe to read. */
export function parseVisibility(raw: unknown): CostVisibility {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const row = raw as Record<string, unknown>;
  const out: CostVisibility = {};
  for (const field of GATEABLE_FIELDS) {
    if (row[field] === true) out[field] = true;
  }
  return out;
}

export interface GatedCosting {
  estimated_cost: number | null;
  cost_breakdown: CostBreakdown | null;
  /** True when something was removed, so the interface can say so. */
  partial: boolean;
  /** The lines that were withheld, for the agency's own view only. */
  hidden: GateableField[];
}

/**
 * Rules 1, 2 and 3 together.
 *
 * Takes a product's costing as stored and returns what a brand member
 * in a managed workspace may receive. Hidden keys are deleted, not
 * nulled: a null still tells them the field exists.
 */
export function gateCosting(
  costing: {
    estimated_cost: number | null;
    cost_breakdown: CostBreakdown | null;
  },
  visibility: CostVisibility | null | undefined,
): GatedCosting {
  const hidden: GateableField[] = [];

  const breakdown = costing.cost_breakdown ?? null;
  let gatedBreakdown: CostBreakdown | null = null;

  if (breakdown) {
    const kept: Record<string, number> = {};
    for (const field of GATEABLE_FIELDS) {
      if (field === "estimated_cost") continue;
      const value = (breakdown as Record<string, number | undefined>)[field];
      if (value === undefined || value === null) continue;
      if (isVisibleToBrand(visibility, field)) kept[field] = value;
      else hidden.push(field);
    }
    gatedBreakdown = Object.keys(kept).length > 0 ? (kept as CostBreakdown) : null;
  }

  // Rule 3. A total that includes something they cannot see would let
  // them subtract their way to it, so it goes too.
  const totalVisible = isVisibleToBrand(visibility, "estimated_cost");
  if (!totalVisible && costing.estimated_cost !== null) hidden.push("estimated_cost");

  const anyHidden = hidden.length > 0;
  const estimated = totalVisible && !anyHidden ? costing.estimated_cost : null;

  return {
    estimated_cost: estimated,
    cost_breakdown: gatedBreakdown,
    partial: anyHidden,
    hidden,
  };
}

/** What the visible lines add up to. Never presented as the real total. */
export function visibleSubtotal(breakdown: CostBreakdown | null): number | null {
  if (!breakdown) return null;
  const values = Object.values(breakdown as Record<string, number | undefined>).filter(
    (v): v is number => typeof v === "number" && Number.isFinite(v),
  );
  return values.length > 0 ? values.reduce((a, b) => a + b, 0) : null;
}

/**
 * Rule 4, on the way back in.
 *
 * A brand may only write to fields they can see. Returns the patch with
 * anything else stripped, and what was stripped, so the caller can
 * refuse loudly rather than silently dropping an edit.
 */
export function stripHiddenFromPatch(
  patch: Record<string, unknown>,
  visibility: CostVisibility | null | undefined,
): { patch: Record<string, unknown>; refused: GateableField[] } {
  const refused: GateableField[] = [];
  const out: Record<string, unknown> = { ...patch };

  if ("estimated_cost" in out && !isVisibleToBrand(visibility, "estimated_cost")) {
    delete out.estimated_cost;
    refused.push("estimated_cost");
  }

  if (out.cost_breakdown && typeof out.cost_breakdown === "object") {
    const incoming = out.cost_breakdown as Record<string, unknown>;
    const kept: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(incoming)) {
      const field = key as GateableField;
      if (!GATEABLE_FIELDS.includes(field)) continue;
      if (isVisibleToBrand(visibility, field)) kept[key] = value;
      else refused.push(field);
    }
    out.cost_breakdown = kept;
  }

  return { patch: out, refused };
}
