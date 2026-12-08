"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, TrendingDown, TrendingUp } from "lucide-react";
import { cn } from "@/lib/utils";
import { computeProjectPnl, pnlVerdict, type LedgerRow, type StyleLine } from "@/lib/project-pnl";
import type { Product } from "@/lib/mock-data";
import type { SavedInvoice } from "@/lib/data";
import { CollectionDashboard } from "./CollectionDashboard";

// ─────────────────────────────────────────────────────────────
// One collection's money, in full.
//
// The Money tab was a forecast and nothing else: client price times
// quantity, less cost times quantity, with no idea whether any of it
// had been invoiced or paid. So a project could show a healthy margin
// having never billed a penny, and nothing on the page said so.
//
// Four questions, in the order they get asked:
//
//   what will it make      the styles, priced
//   what have we billed    invoices raised and paid
//   what has moved         every line in and out of the ledger
//   where does it come from which styles carry the margin
//
// The forecast panel that was here is kept at the bottom — it carries
// the sampling P&L and the quoted-against-target spread, which
// nothing else shows.
// ─────────────────────────────────────────────────────────────

function usd(v: number, decimals = 0): string {
  const sign = v < 0 ? "-" : "";
  return `${sign}$${Math.abs(v).toLocaleString("en-GB", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

function when(d: string | null | undefined): string {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

const TONE: Record<string, string> = {
  good: "text-[var(--sa-success)]",
  warn: "text-[var(--sa-warning)]",
  bad: "text-[var(--sa-danger)]",
  mute: "text-[var(--sa-text-tertiary)]",
};

export function ProjectMoneyTab({
  products,
  invoices,
  ledger,
  onOpenProduct,
}: {
  products: Product[];
  invoices: SavedInvoice[];
  ledger: LedgerRow[];
  onOpenProduct: (id: string) => void;
}) {
  const pnl = useMemo(
    () => computeProjectPnl({ products, invoices, ledger }),
    [products, invoices, ledger],
  );
  const verdict = pnlVerdict(pnl);

  const [showAllStyles, setShowAllStyles] = useState(false);
  const [showAllLines, setShowAllLines] = useState(false);

  // Biggest contributor first: on a twenty-style collection, four of
  // them are usually the whole margin.
  const byMargin = useMemo(
    () => [...pnl.styles].filter((s) => !s.excluded).sort((a, b) => b.margin - a.margin),
    [pnl.styles],
  );
  const styles = showAllStyles ? byMargin : byMargin.slice(0, 6);

  const movements = useMemo(
    () => [...ledger].sort((a, b) => String(b.date_paid ?? "").localeCompare(String(a.date_paid ?? ""))),
    [ledger],
  );
  const lines = showAllLines ? movements : movements.slice(0, 8);

  const live = invoices.filter((i) => i.status !== "draft");

  return (
    <div className="flex flex-col gap-4">
      {/* ── The headline: both sides, never added together ── */}
      <section className="sa-glass overflow-hidden rounded-[var(--sa-r-card)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--sa-border)] px-5 py-3">
          <span className="text-[12px] font-semibold tracking-[0.08em] text-[var(--sa-text-secondary)] uppercase">
            Is this making money
          </span>
          <span className={cn("text-[12px] font-medium", TONE[verdict.tone])} title={verdict.detail}>
            {verdict.label}
          </span>
        </div>

        <div className="grid gap-px bg-[var(--sa-border)] sm:grid-cols-2">
          <Column
            caption="What it will make"
            sub={`${pnl.pricedStyles} priced style${pnl.pricedStyles === 1 ? "" : "s"} · ${pnl.units.toLocaleString()} units`}
            rows={[
              ["Revenue", usd(pnl.expectedRevenue)],
              ["Factory cost", usd(pnl.expectedCost)],
            ]}
            total={["Margin", usd(pnl.expectedMargin), pnl.expectedMarginPct]}
            good={pnl.expectedRevenue === 0 && pnl.expectedCost === 0 ? null : pnl.expectedMargin >= 0}
          />
          <Column
            caption="What has moved"
            sub={pnl.lastMovement ? `Last movement ${when(pnl.lastMovement)}` : "Nothing yet"}
            rows={[
              ["Received", usd(pnl.received)],
              ["Spent", usd(pnl.spent)],
            ]}
            total={["Net", usd(pnl.net), pnl.netPct]}
            // Nothing either way is not a profit of zero.
            good={pnl.received === 0 && pnl.spent === 0 ? null : pnl.net >= 0}
          />
        </div>

        {pnl.expectedRevenue > 0 && (
          <div className="border-t border-[var(--sa-border)] px-5 py-3.5">
            <div className="relative h-[8px] overflow-hidden rounded-full bg-[var(--sa-chip)]">
              <div
                className="absolute inset-y-0 left-0 rounded-full bg-[var(--sa-s4)]"
                style={{ width: `${Math.min(1, pnl.invoicedTotal / pnl.expectedRevenue) * 100}%` }}
              />
              <div
                className="absolute inset-y-0 left-0 rounded-full bg-[var(--sa-accent)]"
                style={{ width: `${(pnl.collected ?? 0) * 100}%` }}
              />
            </div>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[var(--sa-text-tertiary)]">
              <Key colour="var(--sa-accent)" label={`${usd(pnl.received)} received`} />
              <Key colour="var(--sa-s4)" label={`${usd(pnl.invoicedOutstanding)} invoiced, unpaid`} />
              <Key colour="var(--sa-chip)" label={`${usd(pnl.toInvoice)} not billed yet`} />
              {pnl.unpricedStyles > 0 && (
                <span className="text-[var(--sa-warning)]">
                  {pnl.unpricedStyles} style{pnl.unpricedStyles === 1 ? "" : "s"} with no client price
                </span>
              )}
            </div>
          </div>
        )}
      </section>

      {/* ── Invoices ── */}
      <section className="sa-glass overflow-hidden rounded-[var(--sa-r-card)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--sa-border)] px-5 py-3">
          <span className="text-[12px] font-semibold tracking-[0.08em] text-[var(--sa-text-secondary)] uppercase">
            Billed
          </span>
          <Link href="/invoices" className="flex items-center gap-1 text-[11.5px] font-medium text-[var(--sa-accent)] hover:underline">
            Invoices <ArrowRight size={11} />
          </Link>
        </div>
        {live.length === 0 ? (
          <p className="px-5 py-4 text-[12.5px] text-[var(--sa-text-tertiary)]">
            Nothing invoiced on this collection yet.
            {pnl.toInvoice > 0 && <> The styles are priced at {usd(pnl.toInvoice)}.</>}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-[12px]">
              <tbody>
                {live.map((inv) => {
                  const total = (inv.line_items ?? []).reduce((s, l) => s + (l.amount_usd ?? 0), 0);
                  const pct = inv.deposit_percent ?? 100;
                  const due = pct > 0 && pct <= 100 ? total * (pct / 100) : total;
                  const paid = inv.status === "paid";
                  return (
                    <tr key={inv.id} className="border-b border-[var(--sa-border)] last:border-0">
                      <td className="max-w-[220px] px-5 py-2.5">
                        <span className="block truncate font-medium text-[var(--sa-text-primary)]">
                          {inv.title ?? `Round ${inv.round} ${inv.invoice_kind ?? "sampling"}`}
                        </span>
                        <span className="block text-[11px] text-[var(--sa-text-tertiary)]">
                          {paid ? `Paid ${when(inv.paid_at)}` : `Raised ${when(inv.created_at)}`}
                          {pct < 100 && <> · {pct}% deposit of {usd(total)}</>}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono whitespace-nowrap text-[var(--sa-text-primary)]">
                        {usd(due, 2)}
                      </td>
                      <td className="px-5 py-2.5 text-right whitespace-nowrap">
                        <span className={paid ? TONE.good : TONE.warn}>{paid ? "Paid" : "Unpaid"}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* ── The ledger, for this project only ── */}
      <section className="sa-glass overflow-hidden rounded-[var(--sa-r-card)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--sa-border)] px-5 py-3">
          <span className="text-[12px] font-semibold tracking-[0.08em] text-[var(--sa-text-secondary)] uppercase">
            Money in and out
          </span>
          <Link href="/costs" className="flex items-center gap-1 text-[11.5px] font-medium text-[var(--sa-accent)] hover:underline">
            Cost Tracker <ArrowRight size={11} />
          </Link>
        </div>
        {movements.length === 0 ? (
          <p className="px-5 py-4 text-[12.5px] text-[var(--sa-text-tertiary)]">
            Nothing has moved against this collection. Costs and payments tagged to it appear here.
          </p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px] text-[12px]">
                <tbody>
                  {lines.map((row, i) => {
                    const amount = Number(row.amount_gbp) || 0;
                    const incoming = row.direction === "in";
                    return (
                      <tr key={`${row.description}-${i}`} className="border-b border-[var(--sa-border)] last:border-0">
                        <td className="px-5 py-2.5 whitespace-nowrap text-[var(--sa-text-tertiary)]">
                          {when(row.date_paid)}
                        </td>
                        <td className="max-w-[260px] px-3 py-2.5">
                          <span className="block truncate text-[var(--sa-text-primary)]">
                            {row.description || "—"}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          {row.category && (
                            <span className="rounded-full bg-[var(--sa-chip)] px-2 py-0.5 text-[10.5px] capitalize text-[var(--sa-text-secondary)]">
                              {row.category}
                            </span>
                          )}
                        </td>
                        <td
                          className={cn(
                            "px-5 py-2.5 text-right font-mono whitespace-nowrap",
                            incoming ? TONE.good : "text-[var(--sa-text-primary)]",
                          )}
                        >
                          {incoming ? "+" : "−"}{usd(amount, 2)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {movements.length > 8 && (
              <button
                onClick={() => setShowAllLines((v) => !v)}
                className="px-5 py-2.5 text-[11.5px] font-medium text-[var(--sa-accent)] hover:underline"
              >
                {showAllLines ? "Show the last 8" : `Show all ${movements.length} movements`}
              </button>
            )}
          </>
        )}
      </section>

      {/* ── Where the margin comes from ── */}
      <section className="sa-glass overflow-hidden rounded-[var(--sa-r-card)]">
        <div className="border-b border-[var(--sa-border)] px-5 py-3">
          <span className="text-[12px] font-semibold tracking-[0.08em] text-[var(--sa-text-secondary)] uppercase">
            Where the margin comes from
          </span>
        </div>
        {byMargin.length === 0 ? (
          <p className="px-5 py-4 text-[12.5px] text-[var(--sa-text-tertiary)]">No styles yet.</p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-[12px]">
                <thead className="border-b border-[var(--sa-border)]">
                  <tr className="text-[10px] tracking-wider text-[var(--sa-text-tertiary)] uppercase">
                    <th className="px-5 py-1.5 text-left font-semibold">Style</th>
                    <th className="px-3 py-1.5 text-right font-semibold">Units</th>
                    <th className="px-3 py-1.5 text-right font-semibold">Revenue</th>
                    <th className="px-3 py-1.5 text-right font-semibold">Cost</th>
                    <th className="px-3 py-1.5 text-right font-semibold">Margin</th>
                    <th className="px-5 py-1.5 text-right font-semibold">%</th>
                  </tr>
                </thead>
                <tbody>
                  {styles.map((s) => (
                    <StyleRow key={s.id} style={s} onOpen={() => onOpenProduct(s.id)} />
                  ))}
                </tbody>
              </table>
            </div>
            {byMargin.length > 6 && (
              <button
                onClick={() => setShowAllStyles((v) => !v)}
                className="px-5 py-2.5 text-[11.5px] font-medium text-[var(--sa-accent)] hover:underline"
              >
                {showAllStyles ? "Show the top 6" : `Show all ${byMargin.length} styles`}
              </button>
            )}
          </>
        )}
      </section>

      {/* The forecast panel this tab used to be. It carries the sampling
          P&L and the quoted-against-target spread, which nothing above
          shows. */}
      <CollectionDashboard products={products} onOpenProduct={onOpenProduct} />
    </div>
  );
}

function Key({ colour, label }: { colour: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: colour }} />
      {label}
    </span>
  );
}

function Column({
  caption, sub, rows, total, good,
}: {
  caption: string;
  sub: string;
  rows: Array<[string, string]>;
  total: [string, string, number | null];
  /** null when nothing has happened, so neither arrow is honest. */
  good: boolean | null;
}) {
  return (
    <div className="bg-[var(--sa-window)] px-5 py-4">
      <p className="text-[10px] font-semibold tracking-wider text-[var(--sa-text-tertiary)] uppercase">
        {caption}
      </p>
      <p className="mt-0.5 text-[11px] text-[var(--sa-text-tertiary)]">{sub}</p>
      <dl className="mt-2.5 flex flex-col gap-1">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-baseline justify-between gap-3">
            <dt className="text-[12.5px] text-[var(--sa-text-secondary)]">{k}</dt>
            <dd className="font-mono text-[13px] text-[var(--sa-text-primary)]">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-2 flex items-center justify-between gap-3 border-t border-[var(--sa-border)] pt-2">
        <span className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--sa-text-primary)]">
          {good === null ? null : good ? (
            <TrendingUp size={13} className="text-[var(--sa-success)]" />
          ) : (
            <TrendingDown size={13} className="text-[var(--sa-danger)]" />
          )}
          {total[0]}
        </span>
        <span
          className={cn(
            "font-mono text-[18px] font-semibold",
            good === null ? TONE.mute : good ? TONE.good : TONE.bad,
          )}
        >
          {total[1]}
          {total[2] != null && good !== null && (
            <span className="ml-1.5 text-[11px] font-normal text-[var(--sa-text-tertiary)]">
              {Math.round(total[2])}%
            </span>
          )}
        </span>
      </div>
    </div>
  );
}

function StyleRow({ style, onOpen }: { style: StyleLine; onOpen: () => void }) {
  return (
    <tr
      onClick={onOpen}
      className="cursor-pointer border-b border-[var(--sa-border)] last:border-0 hover:bg-[var(--sa-hover)]"
    >
      <td className="max-w-[220px] px-5 py-2">
        <span className="block truncate font-medium text-[var(--sa-text-primary)]">{style.name}</span>
        {style.unpriced && (
          <span className="block text-[10.5px] text-[var(--sa-warning)]">
            {style.qty <= 0 ? "No quantity set" : "No client price set"}
          </span>
        )}
      </td>
      <td className="px-3 py-2 text-right font-mono text-[var(--sa-text-secondary)]">
        {style.qty > 0 ? style.qty.toLocaleString() : "—"}
      </td>
      <td className="px-3 py-2 text-right font-mono text-[var(--sa-text-primary)]">
        {style.revenue > 0 ? usd(style.revenue) : "—"}
      </td>
      <td className="px-3 py-2 text-right font-mono text-[var(--sa-text-secondary)]">
        {style.cost > 0 ? usd(style.cost) : "—"}
      </td>
      <td
        className={cn(
          "px-3 py-2 text-right font-mono font-semibold",
          style.unpriced ? TONE.mute : style.margin >= 0 ? TONE.good : TONE.bad,
        )}
      >
        {style.unpriced ? "—" : usd(style.margin)}
      </td>
      <td className="px-5 py-2 text-right font-mono text-[var(--sa-text-tertiary)]">
        {style.marginPct != null && !style.unpriced ? `${Math.round(style.marginPct)}%` : "—"}
      </td>
    </tr>
  );
}
