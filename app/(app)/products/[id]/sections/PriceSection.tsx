"use client";

import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button, SegmentedControl } from "@/components/surface";
import { computeBreakdown, type CostSheet, type CostSheetLine } from "@/lib/cost-sheet";
import { pricesDiffer } from "@/lib/price-notify";
import type { CompositionTier, PriceTier, Product } from "@/lib/mock-data";
import { updateProductFields } from "../actions";
import { Band, Figure, Section } from "./Primitives";

// ─────────────────────────────────────────────────────────────
// Price — the handoff's second section, and the reason it is a
// section rather than a rail card.
//
// The page had the money in a 320px column: a Pricing card with an
// Edit button, four collapsed tier editors under a disclosure, and
// price history under those. Nothing on screen connected the cost to
// the price, so the one number this agency lives on — the margin —
// was not written anywhere. You worked it out in your head, from two
// figures in different panels.
//
// Three things the old card got wrong, beyond the layout:
//
//  1. It labelled quoted_cost_usd "Price to client". It is not. It is
//     what the FACTORY quotes US, as PRICE_FIELD_LABELS has always
//     said, and the portal was briefly showing it to brands as their
//     own unit price because of exactly this confusion.
//  2. There was therefore no field anywhere on this page for
//     client_unit_price_usd — the number the portal actually reads.
//     Every style showed "Price to come" to the client unless the
//     price had arrived through a CSV import.
//  3. Margin went unstated, so nothing flagged a style being sold
//     under what it costs.
// ─────────────────────────────────────────────────────────────

type Mode = "simple" | "lines";

const money = (n: number) =>
  (n < 0 ? "-$" : "$") + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const num = (v: string | number | null | undefined): number => {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? ""));
  return Number.isFinite(n) ? n : 0;
};

const parseOrNull = (raw: string): number | null => {
  const t = raw.trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
};

/** The five bands of the stacked bar, darkest first. */
const SEG_COLOURS = ["var(--sa-s1)", "var(--sa-s2)", "var(--sa-s3)", "var(--sa-s4)", "var(--sa-s5)"];

interface Seg {
  name: string;
  detail: string;
  amount: number;
  colour: string;
}

export function PriceSection({
  product,
  sheet,
  sheetLines,
  onSaved,
  onClientPriceChanged,
  onOpenSheet,
}: {
  product: Product;
  sheet: CostSheet | null;
  sheetLines: CostSheetLine[];
  onSaved: (p: Partial<Product>) => void;
  onClientPriceChanged: (fields: string[]) => void;
  onOpenSheet: () => void;
}) {
  const breakdown = useMemo(
    () => (sheet ? computeBreakdown(sheet, sheetLines) : null),
    [sheet, sheetLines],
  );

  // A sheet with costed lines is the better answer, so that is the mode
  // the page opens in when one exists. Without a sheet there is nothing
  // for "line by line" to show, so the toggle starts on one price.
  const [mode, setMode] = useState<Mode>(
    breakdown && breakdown.landed > 0 ? "lines" : "simple",
  );

  const [target, setTarget] = useState(fmtField(product.target_cost_usd));
  const [factory, setFactory] = useState(fmtField(product.quoted_cost_usd));
  const [client, setClient] = useState(fmtField(product.client_unit_price_usd));
  const [error, setError] = useState<string | null>(null);

  // Keep the fields in step when something else on the page writes a
  // price — the cost sheet dialog pushing its landed total back, say.
  useEffect(() => setTarget(fmtField(product.target_cost_usd)), [product.target_cost_usd]);
  useEffect(() => setFactory(fmtField(product.quoted_cost_usd)), [product.quoted_cost_usd]);
  useEffect(() => setClient(fmtField(product.client_unit_price_usd)), [product.client_unit_price_usd]);

  /**
   * Writes one field on blur, not on each keystroke.
   *
   * client_unit_price_usd is the only one of the three the brand can
   * see, so it is the only one that raises the "tell the client?"
   * prompt — and only when a price was already there to change.
   */
  async function save(field: "target_cost_usd" | "quoted_cost_usd" | "client_unit_price_usd", raw: string) {
    const next = parseOrNull(raw);
    const before = product[field] ?? null;
    if (!pricesDiffer(before, next) && before === next) return;
    setError(null);
    const res = await updateProductFields(product.id, { [field]: next });
    if (!res.success) {
      setError(res.error);
      return;
    }
    onSaved({ [field]: next } as Partial<Product>);
    if (field === "client_unit_price_usd" && before != null && pricesDiffer(before, next)) {
      onClientPriceChanged(["client_unit_price_usd"]);
    }
  }

  const targetN = num(target);
  const linesTotal = breakdown?.landed ?? 0;
  const factoryN = mode === "lines" && breakdown ? linesTotal : num(factory);
  const clientN = num(client);
  const margin = clientN - factoryN;
  const marginPct = clientN > 0 ? Math.round((margin / clientN) * 100) : null;
  const overTarget = targetN > 0 ? factoryN - targetN : null;

  const pct = (n: number) => (clientN > 0 ? `${Math.round((n / clientN) * 100)}%` : "");

  // What the client's money is actually buying, one band per thing.
  const segs: Seg[] = useMemo(() => {
    if (mode === "simple" || !breakdown) {
      return factoryN > 0
        ? [{
            name: "Garment price",
            detail: "One price for the finished garment, no breakdown",
            amount: factoryN,
            colour: SEG_COLOURS[1],
          }]
        : [];
    }
    const rows: Array<[string, string, number]> = [
      ["Shell fabric", lineNames(sheetLines, "shell"), breakdown.shell],
      ["Lining", lineNames(sheetLines, "lining"), breakdown.lining],
      ["Trims", lineNames(sheetLines, "trim"), breakdown.trim],
      ["Other materials", lineNames(sheetLines, "other"), breakdown.other],
      ["Cut, make, trim", sheet?.labor_notes || "The factory's making charge", breakdown.labor],
      ["Freight", "Per garment, as quoted", breakdown.freight],
      ["Duty", sheet?.duty_pct ? `${sheet.duty_pct}% of ex-factory` : "", breakdown.duty],
      ["Overhead", sheet?.overhead_pct ? `${sheet.overhead_pct}% on landed` : "", breakdown.overhead],
    ];
    return rows
      .filter(([, , amt]) => amt > 0)
      .map(([name, detail, amount], i) => ({
        name,
        // A note that only repeats the heading is worse than none:
        // labor_notes is routinely typed as "Cut, make, trim", under a
        // row already headed Cut, make, trim.
        detail: detail.trim().toLowerCase() === name.toLowerCase() ? "" : detail,
        amount,
        colour: SEG_COLOURS[i % SEG_COLOURS.length],
      }));
  }, [mode, breakdown, sheet, sheetLines, factoryN]);

  const qty = product.order_qty ?? product.moq ?? 0;

  return (
    <Section
      id="price"
      title="Price"
      action={
        mode === "lines" ? (
          <Button kind="primary" onClick={onOpenSheet}>
            Edit cost sheet
          </Button>
        ) : null
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2">
          <SegmentedControl<Mode>
            value={mode}
            onChange={setMode}
            options={[
              { value: "simple", label: "One price" },
              { value: "lines", label: "Line by line" },
            ]}
          />
          {/* The currency the factory quoted in. Every figure on this
              page is USD, so this records what was actually said rather
              than converting anything — a quote in CNY that somebody
              typed as a dollar figure is a mistake worth being able to
              see. */}
          <label className="flex items-center gap-1.5 text-[12px] text-[var(--sa-text-tertiary)]">
            Quoted in
            <select
              value={product.quoted_cost_currency ?? "USD"}
              onChange={async (e) => {
                const v = e.target.value;
                const res = await updateProductFields(product.id, { quoted_cost_currency: v });
                if (res.success) onSaved({ quoted_cost_currency: v } as Partial<Product>);
              }}
              className="min-h-[30px] rounded-full border border-[var(--sa-border)] bg-[var(--sa-window)] px-2.5 text-[12.5px] text-[var(--sa-text-primary)] outline-none focus:border-[var(--sa-accent)]"
            >
              {["USD", "GBP", "EUR", "CNY"].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </label>
          <span className="text-[12px] text-[var(--sa-text-tertiary)]">
            {mode === "simple"
              ? "Type the price the factory gave you. Switch to line by line once a sample is locked and you want each line from the factory."
              : breakdown
                ? "Factory cost is the sum of the cost sheet lines."
                : "No cost sheet yet — open the editor to start one."}
          </span>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Figure
            label="Target cost"
            value={target}
            onChange={setTarget}
            note="Type to change"
          />
          {mode === "simple" ? (
            <Figure
              label="Factory cost"
              value={factory}
              onChange={setFactory}
              note={overTargetNote(overTarget)}
              noteTone={overTarget != null && overTarget > 0.004 ? "warn" : "good"}
            />
          ) : (
            <Figure
              label="Factory cost"
              value={money(factoryN)}
              note={overTargetNote(overTarget)}
              noteTone={overTarget != null && overTarget > 0.004 ? "warn" : "good"}
            />
          )}
          <Figure
            label="Client price"
            value={client}
            onChange={setClient}
            note="What the brand pays per unit"
          />
          <Figure
            label="Our margin"
            value={money(margin)}
            valueTone={margin < 0 ? "bad" : "good"}
            note={marginPct != null ? `${marginPct}% of client price` : "Set a client price"}
          />
        </div>

        {/* The three editable figures write on blur. Doing it per
            keystroke would be a server round trip per digit. */}
        <div className="hidden" aria-hidden />
        <BlurSaver
          values={{ target_cost_usd: target, quoted_cost_usd: factory, client_unit_price_usd: client }}
          onBlurSave={save}
        />

        {error ? (
          <p className="text-[12px] text-[var(--sa-warning)]">Couldn&apos;t save: {error}</p>
        ) : null}

        {segs.length > 0 && clientN > 0 ? (
          <div className="flex flex-col gap-1.5">
            <div className="flex justify-between gap-3 text-[12px] text-[var(--sa-text-tertiary)]">
              <span>Where the client price goes</span>
              <span className="sa-nums">{money(clientN)} per unit</span>
            </div>
            <div
              aria-hidden
              className="flex h-[18px] gap-0.5 overflow-hidden rounded-[5px] bg-[var(--sa-border)]"
            >
              {segs.map((s) => (
                <span key={s.name} style={{ flex: `${s.amount} 1 0`, background: s.colour }} className="min-w-0" />
              ))}
              <span
                style={{ flex: `${Math.max(margin, 0)} 1 0`, background: "var(--sa-success)" }}
                className="min-w-0"
              />
            </div>
          </div>
        ) : null}

        <ul aria-label="Cost breakdown per unit" className="m-0 list-none p-0">
          {segs.map((s) => (
            <Row key={s.name} dot={s.colour} name={s.name} detail={s.detail} amount={money(s.amount)} pct={pct(s.amount)} />
          ))}
          {mode === "lines" && breakdown ? (
            <Row
              dot="var(--sa-text-primary)"
              name="Factory cost"
              detail={
                [sheet?.factory_name, sheet?.quantity ? `at ${sheet.quantity.toLocaleString()} units` : null]
                  .filter(Boolean)
                  .join(", ") || "Everything above, per garment"
              }
              amount={money(factoryN)}
              pct=""
              bold
            />
          ) : null}
          <Row
            dot="var(--sa-success)"
            name="Our margin"
            detail="Sourcing, development and production management"
            amount={money(margin)}
            pct={marginPct != null ? `${marginPct}%` : ""}
          />
          <Row
            dot="transparent"
            name="Client price"
            detail="What the brand pays per unit"
            amount={money(clientN)}
            pct=""
            bold
          />
        </ul>

        {qty > 0 ? (
          <p className="text-[13px] text-[var(--sa-text-tertiary)]">
            At {qty.toLocaleString()} units: cost {money(factoryN * qty)}, revenue {money(clientN * qty)},
            profit {money(margin * qty)}.
          </p>
        ) : null}

        <QuantityTiers product={product} onSaved={onSaved} onClientPriceChanged={onClientPriceChanged} />
        <FabricTiers product={product} onSaved={onSaved} onClientPriceChanged={onClientPriceChanged} />
      </div>
    </Section>
  );
}

function fmtField(v: number | null | undefined): string {
  return v == null ? "" : String(v);
}

function overTargetNote(diff: number | null): string {
  if (diff == null) return "No target set";
  if (diff > 0.004) return `${money(diff)} over target`;
  if (diff < -0.004) return `${money(-diff)} under target`;
  return "On target";
}

function lineNames(lines: CostSheetLine[], section: string): string {
  return lines.filter((l) => l.section === section).map((l) => l.label).join(", ");
}

function Row({
  dot, name, detail, amount, pct, bold,
}: {
  dot: string;
  name: string;
  detail: string;
  amount: string;
  pct: string;
  bold?: boolean;
}) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[var(--sa-border)] py-2.5">
      <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: dot }} />
      <div className="min-w-0 flex-1 basis-[200px]">
        <p className={bold ? "text-[13px] font-bold text-[var(--sa-text-primary)]" : "text-[13px] font-semibold text-[var(--sa-text-primary)]"}>
          {name}
        </p>
        {detail ? <p className="text-[12px] text-[var(--sa-text-tertiary)]">{detail}</p> : null}
      </div>
      <p className="sa-nums text-[13px] font-semibold whitespace-nowrap text-[var(--sa-text-primary)]">{amount}</p>
      <p className="sa-nums basis-10 text-right text-[12px] text-[var(--sa-text-tertiary)]">{pct}</p>
    </li>
  );
}

/**
 * Saves a figure when focus leaves it.
 *
 * A listener on the capture phase rather than a handler per input: the
 * Figure tiles are shared with the cost sheet dialog, and threading an
 * onBlur through each of them for this one screen's sake would make the
 * tile know about saving.
 */
function BlurSaver({
  values,
  onBlurSave,
}: {
  values: Record<string, string>;
  onBlurSave: (field: any, raw: string) => void;
}) {
  useEffect(() => {
    function onBlur(e: FocusEvent) {
      const el = e.target as HTMLElement | null;
      if (!el || el.tagName !== "INPUT") return;
      const label = (el as HTMLInputElement).getAttribute("aria-label");
      const field =
        label === "Target cost" ? "target_cost_usd"
        : label === "Factory cost" ? "quoted_cost_usd"
        : label === "Client price" ? "client_unit_price_usd"
        : null;
      if (!field) return;
      onBlurSave(field, (el as HTMLInputElement).value);
    }
    document.addEventListener("focusout", onBlur, true);
    return () => document.removeEventListener("focusout", onBlur, true);
  }, [values, onBlurSave]);
  return null;
}

// ── Price by quantity ────────────────────────────────────────

/**
 * One table for both sides of a volume break.
 *
 * price_tiers is what the client pays at that quantity and
 * internal_price_tiers is what the factory charges us. They were two
 * separate collapsed editors in the rail, so the only way to see
 * whether a tier still made money was to open both and subtract.
 */
function QuantityTiers({
  product, onSaved, onClientPriceChanged,
}: {
  product: Product;
  onSaved: (p: Partial<Product>) => void;
  onClientPriceChanged: (fields: string[]) => void;
}) {
  const [rows, setRows] = useState(() => mergeTiers(product.price_tiers, product.internal_price_tiers));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const planned = product.order_qty ?? product.moq ?? null;

  async function persist(next: typeof rows) {
    setRows(next);
    setSaving(true);
    setError(null);
    const clientTiers: PriceTier[] = next
      .filter((r) => num(r.moq) > 0 && num(r.client) > 0)
      .map((r) => ({ moq: Math.round(num(r.moq)), unit_price_usd: num(r.client) }))
      .sort((a, b) => a.moq - b.moq);
    const internalTiers: PriceTier[] = next
      .filter((r) => num(r.moq) > 0 && num(r.factory) > 0)
      .map((r) => ({ moq: Math.round(num(r.moq)), unit_price_usd: num(r.factory) }))
      .sort((a, b) => a.moq - b.moq);
    const res = await updateProductFields(product.id, {
      price_tiers: clientTiers,
      internal_price_tiers: internalTiers,
    });
    setSaving(false);
    if (!res.success) {
      setError(res.error);
      return;
    }
    onSaved({ price_tiers: clientTiers, internal_price_tiers: internalTiers });
    if ((product.price_tiers?.length ?? 0) > 0) onClientPriceChanged(["price_tiers"]);
  }

  const set = (i: number, key: "moq" | "factory" | "client", v: string) =>
    setRows((prev) => prev.map((r, n) => (n === i ? { ...r, [key]: v } : r)));

  const cell =
    "sa-nums min-h-[30px] rounded-full border border-[var(--sa-border)] bg-[var(--sa-window)] px-2.5 text-right text-[13px] text-[var(--sa-text-primary)] outline-none focus:border-[var(--sa-accent)]";

  return (
    <Band label="Price by quantity" action={saving ? <span className="text-[11.5px] text-[var(--sa-text-tertiary)]">Saving…</span> : null}>
      {rows.length === 0 ? (
        <p className="text-[12.5px] text-[var(--sa-text-tertiary)]">
          No volume breaks yet. Add one to show the client what a bigger run costs.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="sa-nums w-full max-w-[560px] border-collapse text-[13px]">
            <thead>
              <tr className="text-[11px] tracking-[0.06em] text-[var(--sa-text-tertiary)] uppercase">
                <th scope="col" className="pb-1.5 pr-2 text-left font-semibold">Units</th>
                <th scope="col" className="px-2 pb-1.5 text-right font-semibold">Factory cost</th>
                <th scope="col" className="px-2 pb-1.5 text-right font-semibold">Client price</th>
                <th scope="col" className="pb-1.5 pl-2 text-right font-semibold">Margin</th>
                <th scope="col" className="pb-1.5" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const f = num(r.factory);
                const c = num(r.client);
                const pct = c > 0 ? Math.round(((c - f) / c) * 100) : null;
                const isPlanned = planned != null && Math.round(num(r.moq)) === planned;
                return (
                  <tr key={i}>
                    <td className="border-t border-[var(--sa-border)] py-1.5 pr-2">
                      <div className="flex items-center gap-2">
                        <input
                          aria-label="Units"
                          value={r.moq}
                          onChange={(e) => set(i, "moq", e.target.value)}
                          onBlur={() => persist(rows)}
                          className={`${cell} w-[72px]`}
                        />
                        {isPlanned ? (
                          <span className="rounded-full bg-[var(--sa-selected)] px-2 py-0.5 text-[12px] font-medium whitespace-nowrap text-[var(--sa-accent)]">
                            Planned
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="border-t border-[var(--sa-border)] px-2 py-1.5 text-right">
                      <input
                        aria-label={`Factory cost at ${r.moq}`}
                        value={r.factory}
                        onChange={(e) => set(i, "factory", e.target.value)}
                        onBlur={() => persist(rows)}
                        className={`${cell} w-[84px]`}
                      />
                    </td>
                    <td className="border-t border-[var(--sa-border)] px-2 py-1.5 text-right">
                      <input
                        aria-label={`Client price at ${r.moq}`}
                        value={r.client}
                        onChange={(e) => set(i, "client", e.target.value)}
                        onBlur={() => persist(rows)}
                        className={`${cell} w-[84px]`}
                      />
                    </td>
                    <td
                      className={`border-t border-[var(--sa-border)] py-1.5 pl-2 text-right font-semibold ${
                        pct == null ? "text-[var(--sa-text-tertiary)]" : pct < 0 ? "text-[var(--sa-danger)]" : "text-[var(--sa-success)]"
                      }`}
                    >
                      {pct == null ? "—" : `${pct}%`}
                    </td>
                    <td className="border-t border-[var(--sa-border)] py-1.5 pl-1 text-right">
                      <button
                        type="button"
                        aria-label="Remove this tier"
                        onClick={() => persist(rows.filter((_, n) => n !== i))}
                        className="rounded p-1 text-[var(--sa-text-tertiary)] hover:text-[var(--sa-warning)]"
                      >
                        <Trash2 size={13} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {error ? <p className="text-[12px] text-[var(--sa-warning)]">{error}</p> : null}
      <div>
        <Button
          kind="quiet"
          onClick={() => setRows((prev) => [...prev, { moq: "", factory: "", client: "" }])}
        >
          <Plus size={12} strokeWidth={2.5} /> Add a tier
        </Button>
      </div>
    </Band>
  );
}

function mergeTiers(
  client: PriceTier[] | null | undefined,
  internal: PriceTier[] | null | undefined,
): Array<{ moq: string; factory: string; client: string }> {
  const byMoq = new Map<number, { moq: string; factory: string; client: string }>();
  const get = (moq: number) => {
    if (!byMoq.has(moq)) byMoq.set(moq, { moq: String(moq), factory: "", client: "" });
    return byMoq.get(moq)!;
  };
  for (const t of internal ?? []) get(t.moq).factory = String(t.unit_price_usd);
  for (const t of client ?? []) get(t.moq).client = String(t.unit_price_usd);
  return [...byMoq.values()].sort((a, b) => num(a.moq) - num(b.moq));
}

// ── Price by fabric ──────────────────────────────────────────

/**
 * Kept, and kept here, because it has no place in the handoff's
 * drawing and is the only way wool and cashmere are ever quoted: what
 * varies is the cloth, not the run, and a volume table cannot say it.
 */
function FabricTiers({
  product, onSaved, onClientPriceChanged,
}: {
  product: Product;
  onSaved: (p: Partial<Product>) => void;
  onClientPriceChanged: (fields: string[]) => void;
}) {
  const [rows, setRows] = useState(() => mergeComposition(product.composition_tiers, product.internal_composition_tiers));
  const [error, setError] = useState<string | null>(null);

  const hasAny = rows.length > 0;
  const [open, setOpen] = useState(hasAny);

  async function persist(next: typeof rows) {
    setRows(next);
    setError(null);
    const clientTiers: CompositionTier[] = next
      .filter((r) => r.label.trim() && num(r.client) > 0)
      .map((r) => ({ label: r.label.trim(), unit_price_usd: num(r.client), note: r.note.trim() || null }));
    const internalTiers: CompositionTier[] = next
      .filter((r) => r.label.trim() && num(r.factory) > 0)
      .map((r) => ({ label: r.label.trim(), unit_price_usd: num(r.factory), note: r.note.trim() || null }));
    const res = await updateProductFields(product.id, {
      composition_tiers: clientTiers,
      internal_composition_tiers: internalTiers,
    });
    if (!res.success) {
      setError(res.error);
      return;
    }
    onSaved({ composition_tiers: clientTiers, internal_composition_tiers: internalTiers });
    if ((product.composition_tiers?.length ?? 0) > 0) onClientPriceChanged(["composition_tiers"]);
  }

  const set = (i: number, key: "label" | "factory" | "client" | "note", v: string) =>
    setRows((prev) => prev.map((r, n) => (n === i ? { ...r, [key]: v } : r)));

  const cell =
    "min-h-[30px] rounded-full border border-[var(--sa-border)] bg-[var(--sa-window)] px-2.5 text-[13px] text-[var(--sa-text-primary)] outline-none focus:border-[var(--sa-accent)]";

  return (
    <Band
      label="Price by fabric"
      action={
        <Button kind="quiet" onClick={() => setOpen((v) => !v)}>
          {open ? "Hide" : hasAny ? `Show ${rows.length}` : "Add"}
        </Button>
      }
    >
      {!open ? (
        <p className="text-[12.5px] text-[var(--sa-text-tertiary)]">
          {hasAny
            ? `${rows.length} blend${rows.length === 1 ? "" : "s"} priced separately.`
            : "For cloth that changes the price more than the run does — cashmere against a blend."}
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {rows.map((r, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2">
              <input
                aria-label="Composition"
                placeholder="70% cashmere, 30% wool"
                value={r.label}
                onChange={(e) => set(i, "label", e.target.value)}
                onBlur={() => persist(rows)}
                className={`${cell} min-w-0 flex-1 basis-[200px]`}
              />
              <input
                aria-label="Factory cost for this blend"
                placeholder="Factory"
                value={r.factory}
                onChange={(e) => set(i, "factory", e.target.value)}
                onBlur={() => persist(rows)}
                className={`${cell} sa-nums w-[94px] text-right`}
              />
              <input
                aria-label="Client price for this blend"
                placeholder="Client"
                value={r.client}
                onChange={(e) => set(i, "client", e.target.value)}
                onBlur={() => persist(rows)}
                className={`${cell} sa-nums w-[94px] text-right`}
              />
              <button
                type="button"
                aria-label="Remove this blend"
                onClick={() => persist(rows.filter((_, n) => n !== i))}
                className="rounded p-1 text-[var(--sa-text-tertiary)] hover:text-[var(--sa-warning)]"
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))}
          {error ? <p className="text-[12px] text-[var(--sa-warning)]">{error}</p> : null}
          <div>
            <Button
              kind="quiet"
              onClick={() => setRows((prev) => [...prev, { label: "", factory: "", client: "", note: "" }])}
            >
              <Plus size={12} strokeWidth={2.5} /> Add a blend
            </Button>
          </div>
        </div>
      )}
    </Band>
  );
}

function mergeComposition(
  client: CompositionTier[] | null | undefined,
  internal: CompositionTier[] | null | undefined,
): Array<{ label: string; factory: string; client: string; note: string }> {
  const byLabel = new Map<string, { label: string; factory: string; client: string; note: string }>();
  const get = (label: string, note: string | null | undefined) => {
    if (!byLabel.has(label)) byLabel.set(label, { label, factory: "", client: "", note: note ?? "" });
    return byLabel.get(label)!;
  };
  for (const t of internal ?? []) get(t.label, t.note).factory = String(t.unit_price_usd);
  for (const t of client ?? []) get(t.label, t.note).client = String(t.unit_price_usd);
  return [...byLabel.values()];
}
