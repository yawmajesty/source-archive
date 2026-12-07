"use client";

import { useCallback, useEffect, useState } from "react";
import { X } from "lucide-react";
import { Button, SegmentedControl } from "@/components/surface";
import { computeBreakdown, type CostSheet, type CostSheetLine } from "@/lib/cost-sheet";
import type { Product } from "@/lib/mock-data";
import { CostSheetPanel } from "../CostSheetPanel";
import { updateCostSheet } from "../cost-sheet-actions";
import { updateProductFields } from "../actions";
import { Figure } from "./Primitives";

// ─────────────────────────────────────────────────────────────
// The cost sheet, as a dialog over the product.
//
// It used to sit at the bottom of the page under the production log,
// which is a long way from the price it determines: you costed a
// garment in one place and read the margin in another, with a screen
// and a half of scrolling in between. The handoff puts it over the
// page with the four figures pinned underneath, so the margin moves
// as you type.
//
// The editor itself is the existing panel, unchanged. It carries the
// factory share link, the save-to-fabric-library action and the
// section model — shell, lining, trims, other, plus CMT, freight,
// duty and overhead at sheet level — none of which the drawing shows
// and all of which somebody relies on.
// ─────────────────────────────────────────────────────────────

const money = (n: number) =>
  (n < 0 ? "-$" : "$") + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const QUANTITIES = ["100", "300", "500"] as const;

export function CostSheetDialog({
  product,
  sheet,
  lines,
  canEdit,
  onClose,
  onSaved,
}: {
  product: Product;
  sheet: CostSheet | null;
  lines: CostSheetLine[];
  canEdit: boolean;
  onClose: () => void;
  /** Writes the landed cost back onto the product as the factory cost. */
  onSaved: (p: Partial<Product>) => void;
}) {
  // The panel owns the sheet once it is open — it creates one, adds
  // lines and edits them — so the dialog watches rather than holds.
  const [live, setLive] = useState<{ sheet: CostSheet | null; lines: CostSheetLine[] }>({ sheet, lines });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Stable, and it must be: the panel reports upward from an effect that
  // depends on this function, so a fresh arrow each render would set
  // state, re-render, make a new arrow and run the effect again.
  const report = useCallback(
    (s: CostSheet | null, l: CostSheetLine[]) => setLive({ sheet: s, lines: l }),
    [],
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const breakdown = live.sheet ? computeBreakdown(live.sheet, live.lines) : null;
  const landed = breakdown?.landed ?? 0;
  const client = product.client_unit_price_usd ?? 0;
  const target = product.target_cost_usd ?? 0;
  const margin = client - landed;
  const marginPct = client > 0 ? Math.round((margin / client) * 100) : null;
  const diff = target > 0 ? landed - target : null;

  const qty = live.sheet?.quantity ?? product.order_qty ?? 0;

  async function setQuantity(next: string) {
    if (!live.sheet) return;
    const n = Number(next);
    setLive((p) => (p.sheet ? { ...p, sheet: { ...p.sheet, quantity: n } } : p));
    await updateCostSheet(live.sheet.id, product.id, { quantity: n });
  }

  /**
   * Closing saves the landed cost onto the product.
   *
   * Everything downstream — the margin on the collection table, the
   * P&L, the quote builder — reads quoted_cost_usd, not the sheet. A
   * cost sheet that only the cost sheet knows about is a spreadsheet
   * in a drawer.
   */
  async function saveAndClose() {
    if (!breakdown || landed <= 0) {
      onClose();
      return;
    }
    setSaving(true);
    setError(null);
    const res = await updateProductFields(product.id, { quoted_cost_usd: Number(landed.toFixed(2)) });
    setSaving(false);
    if (!res.success) {
      setError(res.error);
      return;
    }
    onSaved({ quoted_cost_usd: Number(landed.toFixed(2)) });
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/45 p-4 pt-[72px] pb-10"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Cost sheet"
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-[900px] flex-col overflow-hidden rounded-[var(--sa-r-card)] border border-[var(--sa-border)] bg-[var(--sa-window)] shadow-2xl"
      >
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-[var(--sa-border)] px-4 py-3.5">
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className="text-[15px] font-semibold text-[var(--sa-text-primary)]">Cost sheet</h2>
            <p className="text-[12px] text-[var(--sa-text-tertiary)]">
              {product.name} · per garment
              {qty > 0 ? `, at ${qty.toLocaleString()} units` : ""} · {live.sheet?.currency ?? "USD"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {live.sheet ? (
              <SegmentedControl
                value={String(live.sheet.quantity)}
                onChange={setQuantity}
                options={[
                  ...QUANTITIES.map((q) => ({ value: q, label: q })),
                  ...(QUANTITIES.includes(String(live.sheet.quantity) as (typeof QUANTITIES)[number])
                    ? []
                    : [{ value: String(live.sheet.quantity), label: String(live.sheet.quantity) }]),
                ]}
              />
            ) : null}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="rounded-full p-1.5 text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)]"
            >
              <X size={16} strokeWidth={1.8} />
            </button>
          </div>
        </div>

        <div className="max-h-[56vh] overflow-y-auto px-4 py-3.5">
          <CostSheetPanel
            productId={product.id}
            sheet={live.sheet}
            lines={live.lines}
            canEdit={canEdit}
            bare
            onChange={report}
          />
        </div>

        <div className="flex flex-wrap gap-2.5 border-t border-[var(--sa-border)] bg-[var(--sa-bg)] px-4 py-3.5">
          <Figure
            label="Factory cost"
            value={money(landed)}
            note={
              diff == null
                ? "No target set"
                : diff > 0.004
                  ? `${money(diff)} over target`
                  : diff < -0.004
                    ? `${money(-diff)} under target`
                    : "On target"
            }
            noteTone={diff != null && diff > 0.004 ? "warn" : "good"}
          />
          <Figure label="Target cost" value={target > 0 ? money(target) : "—"} note="Set in the Price section" />
          <Figure label="Client price" value={client > 0 ? money(client) : "—"} note="Set in the Price section" />
          <Figure
            label="Our margin"
            value={money(margin)}
            valueTone={margin < 0 ? "bad" : "good"}
            note={marginPct != null ? `${marginPct}% of client price` : "Set a client price"}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-[var(--sa-border)] px-4 py-3">
          <span className="text-[12px] text-[var(--sa-text-tertiary)]">
            {error
              ? <span className="text-[var(--sa-warning)]">{error}</span>
              : "Saving writes the landed cost onto the style as its factory cost, and logs it in price history."}
          </span>
          <div className="flex gap-2">
            <Button kind="glass" onClick={onClose}>Cancel</Button>
            <Button kind="primary" onClick={saveAndClose} disabled={saving}>
              {saving ? "Saving…" : "Save cost sheet"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
