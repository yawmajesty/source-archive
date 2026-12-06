// ─────────────────────────────────────────────────────────────
// Where the work is, and what it is waiting on.
//
// Two things the old dashboard could not answer. The stage bar is every
// style spread across the nine stages in one glance — it replaces nine
// separate counts, and it is the one component on the screen worth
// making beautiful. Beneath it, the two numbers that give the bar a
// time dimension: what moved this week, and what has not moved at all.
//
// Then the product board: the pieces that need somebody, grouped by
// client and shown as photographs, because a team recognises a garment
// faster than it reads a style number.
//
// Pure. Rows in, view models out.
// ─────────────────────────────────────────────────────────────

import { PRODUCT_STAGES, STAGE_LABEL as STAGE_LABELS } from "./stages";

/** Nothing has moved in this long and it has stopped being in progress. */
export const STALE_DAYS = 14;

export interface ProductRow {
  id: string;
  name: string | null;
  stage: string | null;
  images: unknown;
  project_id: string | null;
  style_no: string | null;
}

export interface StageEventRow {
  product_id: string;
  to_stage: string | null;
  created_at: string | null;
}

export interface StageSegment {
  id: string;
  label: string;
  count: number;
  /** Share of the whole, 0–1. Drives the width. */
  share: number;
  href: string;
}

export interface WorkSummary {
  total: number;
  segments: StageSegment[];
  movedThisWeek: number;
  notMovedIn: number;
}

function stageList(): Array<{ id: string; label: string }> {
  return (PRODUCT_STAGES as ReadonlyArray<{ id: string; label: string }>).map((s) => ({
    id: s.id,
    label: s.label,
  }));
}

export function buildWorkSummary(
  products: ProductRow[],
  events: StageEventRow[],
  now = new Date(),
): WorkSummary {
  const stages = stageList();
  const counts = new Map<string, number>(stages.map((s) => [s.id, 0]));

  for (const p of products) {
    const key = p.stage && counts.has(p.stage) ? p.stage : stages[0].id;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const total = products.length;

  const segments: StageSegment[] = stages.map((s) => {
    const count = counts.get(s.id) ?? 0;
    return {
      id: s.id,
      label: s.label,
      count,
      share: total > 0 ? count / total : 0,
      href: `/products?stage=${encodeURIComponent(s.id)}`,
    };
  });

  // The most recent move per product, so a style that bounced three
  // times this week counts once.
  const lastMove = new Map<string, number>();
  for (const e of events) {
    if (!e.created_at) continue;
    const t = new Date(e.created_at).getTime();
    if (!Number.isFinite(t)) continue;
    const seen = lastMove.get(e.product_id);
    if (seen === undefined || t > seen) lastMove.set(e.product_id, t);
  }

  const weekAgo = now.getTime() - 7 * 86_400_000;
  const staleBefore = now.getTime() - STALE_DAYS * 86_400_000;

  let movedThisWeek = 0;
  let notMovedIn = 0;

  for (const p of products) {
    const at = lastMove.get(p.id);
    if (at !== undefined && at >= weekAgo) movedThisWeek++;
    // No recorded move counts as not moving. It is the honest reading:
    // a style with no history is one nobody has touched since it was made.
    if (at === undefined || at < staleBefore) notMovedIn++;
  }

  return { total, segments, movedThisWeek, notMovedIn };
}

/* ── the product board ───────────────────────────────────── */

export interface BoardProduct {
  id: string;
  name: string;
  image: string | null;
  stageLabel: string;
  /** "waiting 6 days". Null when nothing is recorded. */
  waited: string | null;
  href: string;
  /** Sorts within a client: longest wait first. */
  waitedDays: number;
}

export interface ClientBoard {
  clientId: string;
  clientName: string;
  products: BoardProduct[];
  /** How many more there are beyond the four shown. */
  more: number;
}

/** The brief shows four per client, then a "more" tile. */
export const PER_CLIENT = 4;

function firstImage(images: unknown): string | null {
  if (!Array.isArray(images)) return null;
  const found = images.find((u) => typeof u === "string" && u.length > 0);
  return typeof found === "string" ? found : null;
}

function waitWords(days: number | null): string | null {
  if (days === null) return null;
  if (days <= 0) return "waiting today";
  if (days === 1) return "waiting 1 day";
  if (days < 7) return `waiting ${days} days`;
  if (days < 14) return "waiting over a week";
  if (days < 60) return `waiting ${Math.floor(days / 7)} weeks`;
  return `waiting ${Math.floor(days / 30)} months`;
}

/**
 * The products that need somebody, grouped by client.
 *
 * "Needs somebody" is a style that has sat in a stage where the next
 * move is ours for longer than a week. Styles finished, shipped or
 * parked are not waiting on anyone.
 */
export function buildClientBoards(
  products: ProductRow[],
  events: StageEventRow[],
  projectToClient: Map<string, { id: string; name: string }>,
  now = new Date(),
): ClientBoard[] {
  const lastMove = new Map<string, number>();
  for (const e of events) {
    if (!e.created_at) continue;
    const t = new Date(e.created_at).getTime();
    if (!Number.isFinite(t)) continue;
    const seen = lastMove.get(e.product_id);
    if (seen === undefined || t > seen) lastMove.set(e.product_id, t);
  }

  const byClient = new Map<string, ClientBoard>();

  for (const p of products) {
    if (p.stage === "shipped") continue;
    const client = p.project_id ? projectToClient.get(p.project_id) : undefined;
    if (!client) continue;

    const at = lastMove.get(p.id);
    const days = at === undefined ? null : Math.floor((now.getTime() - at) / 86_400_000);
    // A style touched in the last week is in motion, not waiting.
    if (days !== null && days < 7) continue;

    const entry = byClient.get(client.id) ?? {
      clientId: client.id,
      clientName: client.name,
      products: [],
      more: 0,
    };

    entry.products.push({
      id: p.id,
      name: p.name?.trim() || p.style_no?.trim() || "Untitled style",
      image: firstImage(p.images),
      stageLabel: STAGE_LABELS[p.stage ?? ""] ?? "Concept / design",
      waited: waitWords(days),
      waitedDays: days ?? 999,
      href: `/products/${p.id}`,
    });

    byClient.set(client.id, entry);
  }

  return [...byClient.values()]
    .map((board) => {
      board.products.sort((a, b) => b.waitedDays - a.waitedDays);
      const shown = board.products.slice(0, PER_CLIENT);
      return { ...board, more: board.products.length - shown.length, products: shown };
    })
    // The client with the most waiting on them comes first.
    .sort((a, b) => b.products.length + b.more - (a.products.length + a.more))
    .slice(0, 6);
}

/* ── regrouping the queues by when, not by what ──────────── */

export type WhenGroup = "today" | "week" | "drifting";

export const GROUP_META: Record<WhenGroup, { label: string; hint: string }> = {
  today: { label: "Today", hint: "Money, enquiries and anything already overdue" },
  week: { label: "This week", hint: "Dated things coming up" },
  drifting: { label: "Drifting", hint: "Worth a look once a month" },
};

/**
 * Which group a queue belongs in.
 *
 * The old dashboard had eleven flat queues, so "Money owed" and "Gone
 * quiet" shouted equally loudly and the eye gave up. Grouping by WHEN
 * is what restores the hierarchy: three groups, and only one of them
 * is open by default.
 */
export function groupForKind(kind: string): WhenGroup {
  switch (kind) {
    case "invoice":
    case "brief":
    case "lead":
    case "task":
      return "today";
    case "followup":
    case "approval":
    case "shoot":
      return "week";
    default:
      // stalled, margin, quiet, marketing
      return "drifting";
  }
}

/** The brief: five rows per group, then "show all". */
export const ROWS_PER_GROUP = 5;
