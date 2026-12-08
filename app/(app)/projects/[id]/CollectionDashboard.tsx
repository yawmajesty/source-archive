"use client";

import { TrendingDown, TrendingUp } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PriceTier, Product } from "@/lib/mock-data";

// ─────────────────────────────────────────────────────────────
// The two money questions the Money tab's headline does not answer.
//
// This card used to carry a production margin of its own, worked out
// from different fields than everything else: revenue falling back to
// the factory's price when no client price was set, cost taken from
// the target rather than the quote. So it disagreed with the P&L a
// few hundred pixels above it, on the same screen, about the same
// collection — which is most of why neither number could be trusted.
//
// What is left is what nothing else shows:
//
//   sampling P&L        what a round earns against what it costs us
//   quoted vs target    how the factory's quotes landed against plan
//
// Both are about the work rather than the sale, which is why they sit
// apart from the headline instead of competing with it.
// ─────────────────────────────────────────────────────────────

function fmtUsd(v: number, opts: { whole?: boolean } = {}) {
  const sign = v < 0 ? "-" : "";
  const abs = Math.abs(v);
  return opts.whole
    ? `${sign}$${Math.round(abs).toLocaleString("en-US")}`
    : `${sign}$${abs.toFixed(2)}`;
}

function signed(v: number, opts: { whole?: boolean } = {}) {
  return `${v >= 0 ? "+" : ""}${fmtUsd(v, opts)}`;
}

/** The supplier tier a given quantity actually qualifies for. */
function supplierQuote(tiers: PriceTier[] | null | undefined, qty: number): number | null {
  if (!tiers || tiers.length === 0) return null;
  const sorted = [...tiers].sort((a, b) => a.moq - b.moq);
  let chosen = sorted[0];
  for (const t of sorted) if (qty >= t.moq) chosen = t;
  return chosen.unit_price_usd;
}

export function CollectionDashboard({
  products,
}: {
  products: Product[];
  /** Accepted for the call sites that pass it; nothing here opens a style. */
  onOpenProduct?: (id: string) => void;
}) {
  // A style dropped from production counts toward neither figure.
  const included = products.filter((p) => !p.production_excluded_at);

  // ── Sampling ──
  const samplingItems = included.filter(
    (p) => p.sample_fee_usd != null || p.sample_cost_usd != null,
  );
  const totalSampleFee = samplingItems.reduce((s, p) => s + (p.sample_fee_usd ?? 0), 0);
  const totalSampleCost = samplingItems.reduce((s, p) => s + (p.sample_cost_usd ?? 0), 0);
  const sampleMargin = totalSampleFee - totalSampleCost;
  const sampleMarginPct = totalSampleFee > 0 ? (sampleMargin / totalSampleFee) * 100 : null;
  const sampleProfitable = sampleMargin >= 0;

  // ── Quoted against target ──
  //
  // Only styles with a real supplier quote AND a target count. Letting
  // the target stand in for a missing quote would make the spread
  // trivially zero and say nothing at all.
  let spreadQuoted = 0;
  let spreadTarget = 0;
  let spreadCount = 0;
  for (const p of included) {
    const qty = p.order_qty ?? p.moq ?? 0;
    if (qty <= 0 || p.target_cost_usd == null) continue;
    const quote = supplierQuote(p.internal_price_tiers, qty) ?? p.quoted_cost_usd ?? null;
    if (quote == null) continue;
    spreadQuoted += quote * qty;
    spreadTarget += p.target_cost_usd * qty;
    spreadCount += 1;
  }
  const hasSpread = spreadCount > 0;
  const spread = hasSpread ? spreadQuoted - spreadTarget : null;
  // Over target is the bad direction here: this is the cost side, so a
  // quote above plan eats the margin.
  const overTarget = spread != null ? spread > 0 : null;
  const spreadPct = hasSpread && spreadTarget > 0 ? ((spread ?? 0) / spreadTarget) * 100 : null;

  return (
    <section className="sa-glass overflow-hidden rounded-[var(--sa-r-card)]">
      <div className="flex items-center justify-between border-b border-[var(--sa-border)] px-5 py-3">
        <span className="text-[12px] font-semibold tracking-[0.08em] text-[var(--sa-text-secondary)] uppercase">
          Sampling and supplier quotes
        </span>
      </div>

      <div className="space-y-3 px-5 py-5">
        <p className="text-[10px] font-semibold tracking-wider text-[var(--sa-text-tertiary)] uppercase">
          Sampling P&amp;L
        </p>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <PLTile label="Fee charged" value={totalSampleFee > 0 ? fmtUsd(totalSampleFee) : "—"} neutral />
          <PLTile label="Internal cost" value={totalSampleCost > 0 ? fmtUsd(totalSampleCost) : "—"} neutral />
          <PLTile
            label="Sample margin"
            value={samplingItems.length > 0 ? signed(sampleMargin) : "—"}
            positive={samplingItems.length > 0 ? sampleProfitable : null}
          />
        </div>
        {samplingItems.length === 0 ? (
          <p className="text-[11.5px] text-[var(--sa-text-tertiary)]">
            No sample fees or costs recorded. Set them on a style and this says whether sampling is
            paying for itself.
          </p>
        ) : (
          sampleMarginPct != null && (
            <Verdict
              good={sampleProfitable}
              text={`${sampleProfitable ? "Sampling profitable" : "Sampling at a loss"} · ${Math.abs(sampleMarginPct).toFixed(1)}% margin`}
            />
          )
        )}
      </div>

      {hasSpread && (
        <div className="space-y-3 border-t border-[var(--sa-border)] px-5 py-5">
          <p className="text-[10px] font-semibold tracking-wider text-[var(--sa-text-tertiary)] uppercase">
            Quoted against target
          </p>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            <PLTile label="Quoted total (supplier)" value={fmtUsd(spreadQuoted, { whole: true })} neutral />
            <PLTile label="Target cost total" value={fmtUsd(spreadTarget, { whole: true })} neutral />
            <PLTile
              label="Quoted vs target"
              value={spread != null ? signed(spread, { whole: true }) : "—"}
              positive={overTarget != null ? !overTarget : null}
            />
          </div>
          {spreadPct != null && (
            <Verdict
              good={!overTarget}
              text={`The factory quoted ${overTarget ? "above" : "below"} target by ${Math.abs(spreadPct).toFixed(1)}% across ${spreadCount} style${spreadCount === 1 ? "" : "s"}`}
            />
          )}
        </div>
      )}
    </section>
  );
}

function Verdict({ good, text }: { good: boolean; text: string }) {
  return (
    <div
      className={cn(
        "flex items-center gap-2 rounded-lg px-3 py-2 text-[12px] font-medium",
        good
          ? "bg-[var(--sa-success-bg)] text-[var(--sa-success)]"
          : "bg-[var(--sa-warning-bg)] text-[var(--sa-warning)]",
      )}
    >
      {good ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
      <span>{text}</span>
    </div>
  );
}

function PLTile({
  label, value, neutral, positive,
}: {
  label: string;
  value: string;
  neutral?: boolean;
  positive?: boolean | null;
}) {
  return (
    <div className="rounded-xl border border-[var(--sa-border)] bg-[var(--sa-window)] p-3">
      <p className="text-[10px] tracking-wide text-[var(--sa-text-tertiary)] uppercase">{label}</p>
      <p
        className={cn(
          "mt-1 font-mono text-[18px] font-semibold",
          neutral || positive == null
            ? "text-[var(--sa-text-primary)]"
            : positive
              ? "text-[var(--sa-success)]"
              : "text-[var(--sa-danger)]",
        )}
      >
        {value}
      </p>
    </div>
  );
}
