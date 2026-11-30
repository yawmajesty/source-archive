"use server";

import Anthropic from "@anthropic-ai/sdk";
import { revalidatePath } from "next/cache";
import { getAgencyContext } from "@/lib/agency-data";
import { getAgencySupabase } from "@/lib/supabase-agency";
import { can } from "@/lib/permissions";
import { STAGE_LABEL } from "@/lib/stages";
import {
  ACTION_SPECS, DUMP_TOOL, dumpSystemPrompt, sanitiseAction,
  type DumpAction, type ApplyResult,
} from "@/lib/dump";
import { changeProductStage } from "@/app/(app)/products/[id]/stage-actions";
import { addProductUpdate } from "@/app/(app)/products/[id]/update-actions";

// ─────────────────────────────────────────────────────────────
// Turning a brain dump into a list of changes to approve.
//
// Two halves, deliberately apart. propose() reads and writes nothing —
// it hands the model an inventory of what exists and gets back a list of
// intentions. apply() takes a list that a person has read, edited and
// ticked, and is the only half that touches a row.
//
// The model never sees a table name or writes a value directly. It picks
// from the actions in lib/dump.ts and fills in their parameters, and the
// list it returns is sanitised against those same definitions here —
// again on apply, because a Server Function is reachable by direct POST
// and what arrives is not necessarily what was shown.
// ─────────────────────────────────────────────────────────────

const MODEL = "claude-sonnet-5-5";
/** Enough of the book to match a sentence against, without the whole database. */
const MAX_PRODUCTS = 400;

function anthropic(): Anthropic | null {
  const key = process.env.ANTHROPIC_API_KEY;
  return key ? new Anthropic({ apiKey: key }) : null;
}

interface Inventory {
  lines: string[];
  productIds: Set<string>;
}

/** What exists, as plain text for the model to match names against. */
async function inventory(): Promise<Inventory> {
  const supabase = await getAgencySupabase();
  const [clientsRes, projectsRes, productsRes] = await Promise.all([
    supabase.from("clients").select("id, name, status"),
    supabase.from("projects").select("id, name, client_id"),
    supabase
      .from("products")
      .select("id, name, style_no, stage, project_id, category")
      .limit(MAX_PRODUCTS),
  ]);

  const clients = new Map(
    ((clientsRes.data ?? []) as Array<{ id: string; name: string; status: string | null }>)
      .map((c) => [c.id, c]),
  );
  const projects = new Map(
    ((projectsRes.data ?? []) as Array<{ id: string; name: string; client_id: string }>)
      .map((p) => [p.id, p]),
  );

  const lines: string[] = [];
  const productIds = new Set<string>();
  for (const p of (productsRes.data ?? []) as Array<{
    id: string; name: string | null; style_no: string | null;
    stage: string | null; project_id: string | null; category: string | null;
  }>) {
    const project = p.project_id ? projects.get(p.project_id) : undefined;
    const client = project ? clients.get(project.client_id) : undefined;
    productIds.add(p.id);
    lines.push(
      [
        p.id,
        p.name ?? "Unnamed",
        p.style_no ? `#${p.style_no}` : "",
        client?.name ? `client: ${client.name}` : "",
        project?.name ? `collection: ${project.name}` : "",
        p.category ? `category: ${p.category}` : "",
        `stage: ${STAGE_LABEL[p.stage ?? ""] ?? p.stage ?? "unknown"}`,
      ].filter(Boolean).join(" | "),
    );
  }
  return { lines, productIds };
}

export interface ProposeResult {
  actions: DumpAction[];
  unmatched: string[];
  error?: string;
}

export async function proposeFromDump(text: string): Promise<ProposeResult> {
  const ctx = await getAgencyContext();
  if (!ctx) return { actions: [], unmatched: [], error: "Not a member of any agency" };
  if (!can(ctx.role, ctx.permissions, "product.edit")) {
    return { actions: [], unmatched: [], error: "You don't have permission to change products" };
  }

  const note = text.trim();
  if (!note) return { actions: [], unmatched: [], error: "Say something first" };

  const ai = anthropic();
  if (!ai) {
    return { actions: [], unmatched: [], error: "The AI key is not set on this deployment (ANTHROPIC_API_KEY)." };
  }

  const inv = await inventory();
  if (inv.lines.length === 0) {
    return { actions: [], unmatched: [], error: "There are no products to change yet." };
  }

  let raw: unknown;
  try {
    const res = await ai.messages.create({
      model: MODEL,
      max_tokens: 4000,
      system: dumpSystemPrompt(new Date().toISOString().slice(0, 10)),
      tools: [DUMP_TOOL],
      tool_choice: { type: "tool", name: "propose_changes" },
      messages: [{
        role: "user",
        content: [
          "INVENTORY (id | name | style no | client | collection | category | stage)",
          inv.lines.join("\n"),
          "",
          "THE NOTE",
          note,
        ].join("\n"),
      }],
    });
    const block = res.content.find((c) => c.type === "tool_use");
    raw = block && block.type === "tool_use" ? block.input : null;
  } catch (err) {
    console.error("[dump] the model call failed:", err);
    return { actions: [], unmatched: [], error: "Could not read that just now. Try again in a moment." };
  }

  const parsed = (raw ?? {}) as { actions?: unknown[]; unmatched?: unknown[] };
  const actions: DumpAction[] = [];
  for (const [i, a] of (parsed.actions ?? []).entries()) {
    const clean = sanitiseAction({ ...(a as object), id: `act-${i}` });
    if (!clean) continue;
    // A product id the model invented is worse than no action at all.
    if (clean.productId && !inv.productIds.has(clean.productId)) continue;
    actions.push(clean);
  }

  return {
    actions,
    unmatched: ((parsed.unmatched ?? []) as unknown[]).map((u) => String(u).slice(0, 200)).slice(0, 20),
  };
}

// ── Applying ─────────────────────────────────────────────────

async function applyOne(action: DumpAction, agencyId: string): Promise<ApplyResult> {
  const supabase = await getAgencySupabase();
  const spec = ACTION_SPECS[action.type];

  switch (action.type) {
    case "product.stage": {
      const stage = String(action.fields.stage ?? "");
      const res = await changeProductStage(action.productId!, stage);
      return res.success
        ? { id: action.id, ok: true, message: `Moved to ${STAGE_LABEL[stage] ?? stage}` }
        : { id: action.id, ok: false, message: res.error };
    }

    case "product.update": {
      const res = await addProductUpdate({
        product_id: action.productId!,
        text: String(action.fields.text ?? ""),
      });
      return res.success
        ? { id: action.id, ok: true, message: "Update posted" }
        : { id: action.id, ok: false, message: res.error };
    }

    case "product.fields": {
      const patch: Record<string, unknown> = {};
      for (const f of spec.fields) {
        if (f.key in action.fields) patch[f.key] = action.fields[f.key];
      }
      if (Object.keys(patch).length === 0) {
        return { id: action.id, ok: false, message: "Nothing to change" };
      }
      const { error } = await supabase.from("products").update(patch).eq("id", action.productId!);
      if (error) {
        // description arrives with migration 054; say so rather than
        // passing on Postgres's own wording.
        const missing = /column|schema cache/i.test(error.message);
        return {
          id: action.id,
          ok: false,
          message: missing && /description/i.test(error.message)
            ? "Descriptions need migration 054 run first"
            : error.message,
        };
      }
      revalidatePath(`/products/${action.productId}`);
      return { id: action.id, ok: true, message: `Changed ${Object.keys(patch).join(", ")}` };
    }

    case "task.create": {
      const { error } = await supabase.from("tasks").insert({
        id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        agency_id: agencyId,
        title: String(action.fields.title ?? "").slice(0, 300),
        due_date: action.fields.due_date ?? null,
        status: "open",
      });
      if (error) return { id: action.id, ok: false, message: error.message };
      revalidatePath("/tasks");
      return { id: action.id, ok: true, message: "Task added" };
    }

    case "cost.create": {
      const amount = Number(action.fields.amount_usd ?? 0);
      if (!Number.isFinite(amount) || amount === 0) {
        return { id: action.id, ok: false, message: "A cost needs an amount" };
      }
      const { error } = await supabase.from("costs").insert({
        id: `cost-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        agency_id: agencyId,
        description: String(action.fields.description ?? "").slice(0, 300),
        amount,
        currency: "USD",
        fx_rate: 1,
        // Named for pounds, holds dollars — see lib/client-overview.ts.
        amount_gbp: Math.round(amount * 100) / 100,
        direction: "out",
        cost_type: "operating",
        billable_to_client: false,
        paid_by: "Agency",
        date_paid: action.fields.date_paid ?? new Date().toISOString().slice(0, 10),
      });
      if (error) return { id: action.id, ok: false, message: error.message };
      revalidatePath("/costs");
      return { id: action.id, ok: true, message: "Cost recorded" };
    }
  }
}

export async function applyDumpActions(actions: unknown[]): Promise<{
  results: ApplyResult[];
  error?: string;
}> {
  const ctx = await getAgencyContext();
  if (!ctx) return { results: [], error: "Not a member of any agency" };
  if (!can(ctx.role, ctx.permissions, "product.edit")) {
    return { results: [], error: "You don't have permission to change products" };
  }

  const clean = (actions ?? [])
    .map(sanitiseAction)
    .filter((a): a is DumpAction => a != null && a.include);

  if (clean.length === 0) return { results: [], error: "Nothing ticked to apply." };

  const results: ApplyResult[] = [];
  for (const action of clean) {
    try {
      results.push(await applyOne(action, ctx.agency.id));
    } catch (err) {
      results.push({
        id: action.id,
        ok: false,
        message: err instanceof Error ? err.message : "Failed",
      });
    }
  }

  revalidatePath("/dashboard");
  return { results };
}
