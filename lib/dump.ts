import { PRODUCT_STAGES } from "./stages";
// ─────────────────────────────────────────────────────────────
// The brain dump on the Command Centre.
//
// You come off a factory call with eight things in your head. Typing
// them into eight different pages is why half of them never get typed at
// all. So: say it or write it once, and the model works out which style,
// which collection and which client each sentence is about, then shows
// the list for approval before a single row is written.
//
// The safety of the whole thing rests on this file. The model never
// writes anything and never names a column. It fills in parameters for
// a fixed set of actions declared here, every one of which is validated
// again on the server against these same definitions before it runs.
// Anything it proposes that is not in this list simply does not exist.
//
// Pure. No "use server" here, because the browser needs these too.
// ─────────────────────────────────────────────────────────────

export type DumpActionType =
  | "product.stage"
  | "product.update"
  | "product.fields"
  | "task.create"
  | "cost.create";

export type FieldKind = "text" | "textarea" | "number" | "money" | "date" | "stage";

export interface FieldSpec {
  key: string;
  label: string;
  kind: FieldKind;
}

export interface ActionSpec {
  type: DumpActionType;
  label: string;
  /** What it does, in the words shown above the list. */
  blurb: string;
  /** Needs a product resolved before it can run. */
  needsProduct: boolean;
  fields: FieldSpec[];
}

/**
 * The only columns a dump may touch on a product.
 *
 * Deliberately excludes stage, which has its own action and its own
 * rules, and anything that decides money elsewhere — an invoice is not
 * edited from here.
 */
export const PRODUCT_EDITABLE: FieldSpec[] = [
  { key: "target_cost_usd", label: "Target cost", kind: "money" },
  { key: "quoted_cost_usd", label: "Quoted cost", kind: "money" },
  { key: "client_unit_price_usd", label: "Client price", kind: "money" },
  { key: "sample_fee_usd", label: "Sample fee", kind: "money" },
  { key: "moq", label: "MOQ", kind: "number" },
  { key: "order_qty", label: "Order qty", kind: "number" },
  { key: "lead_time_days", label: "Lead time (days)", kind: "number" },
  { key: "expected_sample_date", label: "Expected sample date", kind: "date" },
  { key: "description", label: "Description", kind: "textarea" },
  { key: "fabric", label: "Fabric", kind: "text" },
  { key: "size_range", label: "Sizes", kind: "text" },
  { key: "style_no", label: "Style no.", kind: "text" },
  { key: "category", label: "Category", kind: "text" },
  { key: "notes", label: "Notes", kind: "textarea" },
];

export const ACTION_SPECS: Record<DumpActionType, ActionSpec> = {
  "product.stage": {
    type: "product.stage",
    label: "Move stage",
    blurb: "Moves a style to a different stage. The client is told, as always.",
    needsProduct: true,
    fields: [{ key: "stage", label: "Stage", kind: "stage" }],
  },
  "product.update": {
    type: "product.update",
    label: "Post an update",
    blurb: "Adds a note to a style's updates. Internal unless released.",
    needsProduct: true,
    fields: [{ key: "text", label: "Update", kind: "textarea" }],
  },
  "product.fields": {
    type: "product.fields",
    label: "Change details",
    blurb: "Changes prices, quantities, dates or text on a style.",
    needsProduct: true,
    fields: PRODUCT_EDITABLE,
  },
  "task.create": {
    type: "task.create",
    label: "Add a task",
    blurb: "Puts something on the task list.",
    needsProduct: false,
    fields: [
      { key: "title", label: "Task", kind: "text" },
      { key: "due_date", label: "Due", kind: "date" },
    ],
  },
  "cost.create": {
    type: "cost.create",
    label: "Record a cost",
    blurb: "Adds a row to the cost tracker, in US dollars.",
    needsProduct: false,
    fields: [
      { key: "description", label: "What for", kind: "text" },
      { key: "amount_usd", label: "Amount (USD)", kind: "money" },
      { key: "date_paid", label: "Date", kind: "date" },
    ],
  },
};

export const DUMP_ACTION_TYPES = Object.keys(ACTION_SPECS) as DumpActionType[];

export interface DumpAction {
  /** Local only, so the list can be edited before anything is applied. */
  id: string;
  type: DumpActionType;
  /** One sentence, in plain words, shown as the headline of the row. */
  summary: string;
  /** The product this acts on, where it needs one. */
  productId: string | null;
  /** What to call the target on screen. */
  targetLabel: string;
  /** Only keys declared by the action's spec survive validation. */
  fields: Record<string, string | number | null>;
  /** Set when the model was unsure, e.g. two styles with the same name. */
  warning?: string | null;
  /** Unticked rows are not applied. */
  include: boolean;
}

export function isDumpActionType(value: unknown): value is DumpActionType {
  return typeof value === "string" && value in ACTION_SPECS;
}

/**
 * Strips an action down to what its own spec allows.
 *
 * Run on the server before anything is written, not only in the browser,
 * because a Server Function is reachable by direct POST and the list it
 * receives is not necessarily the list that was shown.
 */
export function sanitiseAction(raw: unknown): DumpAction | null {
  if (!raw || typeof raw !== "object") return null;
  const a = raw as Record<string, unknown>;
  if (!isDumpActionType(a.type)) return null;
  const spec = ACTION_SPECS[a.type];

  const fields: Record<string, string | number | null> = {};
  const given = (a.fields ?? {}) as Record<string, unknown>;
  for (const f of spec.fields) {
    if (!(f.key in given)) continue;
    const v = given[f.key];
    if (v == null || v === "") continue;
    if (f.kind === "number" || f.kind === "money") {
      if (typeof v === "number") {
        if (Number.isFinite(v)) fields[f.key] = v;
      } else {
        // Strip the currency symbol and separators, then insist on a
        // digit. Without that last check "not a number" cleans down to
        // an empty string, Number("") is 0, and a target cost silently
        // becomes $0.00 — worse than the field being left alone.
        const cleaned = String(v).replace(/[^\d.\-]/g, "");
        const n = Number(cleaned);
        if (/\d/.test(cleaned) && Number.isFinite(n)) fields[f.key] = n;
      }
    } else {
      fields[f.key] = String(v).slice(0, 4000);
    }
  }
  if (Object.keys(fields).length === 0) return null;

  const productId = typeof a.productId === "string" && a.productId ? a.productId : null;
  if (spec.needsProduct && !productId) return null;

  return {
    id: typeof a.id === "string" && a.id ? a.id : `act-${Math.random().toString(36).slice(2, 10)}`,
    type: a.type,
    summary: String(a.summary ?? spec.label).slice(0, 300),
    productId,
    targetLabel: String(a.targetLabel ?? "").slice(0, 200),
    fields,
    warning: typeof a.warning === "string" && a.warning ? a.warning.slice(0, 300) : null,
    include: a.include === false ? false : true,
  };
}

/** How a field's value reads in the confirmation list. */
export function formatFieldValue(kind: FieldKind, value: string | number | null): string {
  if (value == null || value === "") return "—";
  if (kind === "money") return `$${Number(value).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (kind === "number") return Number(value).toLocaleString();
  if (kind === "date") {
    const d = new Date(`${String(value).slice(0, 10)}T12:00:00Z`);
    return Number.isNaN(d.getTime()) ? String(value)
      : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  }
  return String(value);
}

// ── What the model is told, and the shape it must answer in ──
//
// Here rather than in the server action so a test can exercise the
// exact prompt and schema that ship.

export const DUMP_TOOL = {
  name: "propose_changes",
  description: "Return the changes the person's note is asking for. Return an empty list if it asks for nothing you can do.",
  input_schema: {
    type: "object" as const,
    properties: {
      actions: {
        type: "array",
        items: {
          type: "object",
          properties: {
            type: { type: "string", enum: DUMP_ACTION_TYPES },
            summary: { type: "string", description: "One short sentence in plain English, e.g. 'Move Boxy Tee to Sampling'." },
            productId: { type: ["string", "null"], description: "The exact product id from the inventory. Null for actions that need no product." },
            targetLabel: { type: "string", description: "What to call the target on screen, e.g. 'Boxy Tee — URA AW26'." },
            fields: { type: "object", description: "Parameters for this action type. Use only the keys listed for it." },
            warning: { type: ["string", "null"], description: "Set when you had to guess: two styles with the same name, an unclear amount, a date you inferred." },
          },
          required: ["type", "summary", "fields"],
        },
      },
      unmatched: {
        type: "array",
        items: { type: "string" },
        description: "Anything in the note you could not turn into an action, quoted briefly.",
      },
    },
    required: ["actions"],
  },
};

export function dumpSystemPrompt(today: string): string {
  const stageList = PRODUCT_STAGES.map((s) => `${s.id} (${s.label})`).join(", ");
  const fieldList = PRODUCT_EDITABLE.map((f) => `${f.key} (${f.label}, ${f.kind})`).join(", ");
  return [
    "You turn a sourcing agency's spoken or written notes into a list of proposed changes to their system.",
    `Today is ${today}. Dates must be returned as YYYY-MM-DD.`,
    "",
    "Rules:",
    "- Only use the product ids given in the inventory. Never invent one.",
    "- If a sentence names a style you cannot find, do not guess a different style: leave it in `unmatched`.",
    "- If two styles match a name equally well, pick the most likely and set `warning` saying so.",
    "- Money is US dollars. Strip currency symbols and return a number.",
    "- Do not propose the same change twice.",
    "- Say nothing in `summary` that the fields do not say; it is a headline, not a justification.",
    "",
    "Action types and their fields:",
    `- product.stage: { stage } where stage is one of: ${stageList}`,
    "- product.update: { text } — a note recorded against the style",
    `- product.fields: any of: ${fieldList}`,
    "- task.create: { title, due_date }",
    "- cost.create: { description, amount_usd, date_paid }",
    "",
    "Prefer product.update when a sentence is an observation rather than a change to a value.",
  ].join("\n");
}

export interface ApplyResult {
  id: string;
  ok: boolean;
  /** What happened, or why it did not. */
  message: string;
}
