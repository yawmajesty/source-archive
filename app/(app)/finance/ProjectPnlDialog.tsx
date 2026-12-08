"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { ChevronRight, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { SHORT_STAGE_LABEL, normaliseStage } from "@/lib/stages";
import {
  ExpectedActual, Inner, MoneyBar, Verdict, money, pct, usd,
} from "@/components/money/Money";
import type { StyleLine } from "@/lib/project-pnl";
import { setProjectCountsInPnl, type ProjectMoneyRow } from "./project-money";

// ─────────────────────────────────────────────────────────────
// A project's P&L, opened over the page.
//
// The cards on the finance page say whether a collection is making
// money; this says where that came from, without leaving the row of
// projects you were comparing it against. Each style opens in place
// to the three things the table has no room for: what we aimed to
// pay, what the factory actually quoted against it, and what sampling
// that style earned or cost.
// ─────────────────────────────────────────────────────────────

function shortDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function ProjectPnlDialog({
  row,
  canExclude,
  onClose,
}: {
  row: ProjectMoneyRow;
  canExclude: boolean;
  onClose: () => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [counts, setCounts] = useState(row.countsInPnl);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const p = row.pnl;
  const styles = [...row.styles].sort((a, b) => b.margin - a.margin);
  const invoiced = p.expectedRevenue > 0 ? p.invoicedTotal / p.expectedRevenue : 0;
  const arrived = p.collected ?? 0;

  function toggleCounts() {
    const next = !counts;
    setCounts(next);
    setError(null);
    startTransition(async () => {
      const res = await setProjectCountsInPnl(row.projectId, next);
      if (!res.success) {
        // Put it back, or the switch claims something that did not happen.
        setCounts(!next);
        setError(res.error ?? "Couldn't save that.");
      }
    });
  }

  const sentence = [
    p.expectedRevenue > 0
      ? arrived >= 0.999
        ? "All of the expected revenue has arrived"
        : arrived <= 0 && p.invoicedTotal <= 0
          ? "Nothing invoiced yet"
          : `${Math.round(arrived * 100)}% of the expected revenue has arrived`
      : null,
    p.invoicedOutstanding > 0 ? `${usd(p.invoicedOutstanding)} invoiced and unpaid` : null,
    p.toInvoice > 0 ? `${usd(p.toInvoice)} not billed yet` : null,
    p.unpricedStyles > 0
      ? `${p.unpricedStyles} style${p.unpricedStyles === 1 ? "" : "s"} with no price`
      : null,
  ].filter(Boolean);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/45 p-4 pt-[72px] pb-10"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${row.projectName} profit and loss`}
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-[760px] flex-col overflow-hidden rounded-[var(--sa-r-dialog)] border border-[var(--sa-border)] bg-[var(--sa-window)] shadow-2xl"
      >
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 border-b border-[var(--sa-border)] px-5 pt-4 pb-3.5">
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className="text-[18px] font-semibold tracking-[0.01em] text-[var(--sa-text-primary)]">
              {row.projectName}
            </h2>
            <p className="text-[12px] text-[var(--sa-text-tertiary)]">
              {[
                row.clientName,
                row.season,
                `${styles.length} style${styles.length === 1 ? "" : "s"}`,
                p.lastPayment ? `last paid ${shortDate(p.lastPayment)}` : "nothing paid yet",
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <Verdict label={row.verdict.label} tone={row.verdict.tone} title={row.verdict.detail} />
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="sa-glass-btn flex h-[34px] w-[34px] items-center justify-center rounded-full text-[var(--sa-text-primary)]"
            >
              <X size={14} strokeWidth={1.8} />
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-3.5 px-5 py-4">
          <ExpectedActual
            size="lg"
            left={{
              caption: "Expected, from the styles",
              rows: [
                ["Revenue", money(p.expectedRevenue, { zeroIsDash: true })],
                ["Cost", money(p.expectedCost, { zeroIsDash: true })],
              ],
              total: { label: "Margin", value: money(p.expectedMargin), pct: pct(p.expectedMarginPct) },
              good:
                p.expectedRevenue === 0 && p.expectedCost === 0
                  ? null
                  : p.expectedMargin < 0
                    ? false
                    : null,
            }}
            right={{
              caption: "Actual so far, from the bank",
              rows: [
                ["Received", money(p.received, { zeroIsDash: true })],
                ["Spent", money(p.spent, { zeroIsDash: true })],
              ],
              total: { label: "Net", value: money(p.net), pct: pct(p.netPct) },
              good: p.received === 0 && p.spent === 0 ? null : p.net >= 0,
            }}
          />

          <div className="flex flex-col gap-1.5">
            <MoneyBar invoiced={invoiced} arrived={arrived} />
            <p className="text-[12px] text-[var(--sa-text-tertiary)]">{sentence.join(" · ")}</p>
          </div>

          <div>
            <div
              aria-hidden
              className="flex flex-wrap gap-x-3 gap-y-1.5 pb-1.5 pl-[26px] text-[10.5px] font-semibold tracking-[0.07em] text-[var(--sa-text-tertiary)] uppercase"
            >
              <span className="flex-1 basis-[200px]">Style</span>
              <span className="basis-[84px]">Stage</span>
              <span className="basis-[70px] text-right">Units</span>
              <span className="basis-[80px] text-right">Revenue</span>
              <span className="basis-[150px] text-right">Margin</span>
            </div>
            {styles.length === 0 ? (
              <p className="border-t border-[var(--sa-border)] py-4 text-[12.5px] text-[var(--sa-text-tertiary)]">
                No styles on this collection yet.
              </p>
            ) : (
              <ul className="m-0 max-h-[38vh] list-none overflow-y-auto p-0">
                {styles.map((st) => (
                  <StyleRow
                    key={st.id}
                    style={st}
                    projectName={row.projectName}
                    open={open === st.id}
                    onToggle={() => setOpen(open === st.id ? null : st.id)}
                  />
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-[var(--sa-border)] bg-[var(--sa-bg)] px-5 py-3">
          <div className="min-w-0">
            {canExclude ? (
              <label className="flex cursor-pointer items-center gap-2 text-[13px] text-[var(--sa-text-secondary)]">
                <input
                  type="checkbox"
                  checked={!counts}
                  disabled={pending}
                  onChange={toggleCounts}
                  className="h-4 w-4 accent-[var(--sa-accent)]"
                />
                Leave this project out of the figures
              </label>
            ) : (
              <span className="text-[12px] text-[var(--sa-text-tertiary)]">
                Leaving a project out needs migrations/060_project_counts_in_pnl.sql.
              </span>
            )}
            {error && <p className="mt-1 text-[12px] text-[var(--sa-warning)]">{error}</p>}
          </div>
          <Link
            href={`/projects/${row.projectId}?tab=money`}
            className="mac-button mac-button-primary inline-flex shrink-0 items-center gap-1.5"
          >
            Open the collection
          </Link>
        </div>
      </div>
    </div>
  );
}

function StyleRow({
  style, projectName, open, onToggle,
}: {
  style: StyleLine;
  projectName: string;
  open: boolean;
  onToggle: () => void;
}) {
  const spread = style.targetSpreadUnit;
  const stage = SHORT_STAGE_LABEL[normaliseStage(style.stage)] ?? style.stage;

  return (
    <li className="border-t border-[var(--sa-border)]">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full flex-wrap items-center gap-x-3 gap-y-1.5 py-2.5 text-left text-[13px] text-[var(--sa-text-primary)]"
      >
        <ChevronRight
          size={13}
          aria-hidden
          className={cn(
            "w-[14px] shrink-0 text-[var(--sa-text-tertiary)] transition-transform",
            open && "rotate-90",
          )}
        />
        <span className="min-w-0 flex-1 basis-[200px] font-semibold">{style.name}</span>
        <span className="basis-[84px] text-[var(--sa-text-tertiary)]">{stage}</span>
        <span className="sa-nums basis-[70px] text-right">
          {style.qty > 0 ? style.qty.toLocaleString() : <span className="text-[var(--sa-text-tertiary)]">—</span>}
        </span>
        <span className="sa-nums basis-[80px] text-right">
          {money(style.revenue, { zeroIsDash: true })}
        </span>
        <span
          className={cn(
            "sa-nums basis-[150px] text-right font-semibold",
            style.unpriced ? "text-[var(--sa-danger)]" : "text-[var(--sa-text-primary)]",
          )}
        >
          {style.unpriced
            ? "No client price set"
            : `${usd(style.margin)}${style.marginPct != null ? ` · ${Math.round(style.marginPct)}%` : ""}`}
        </span>
      </button>

      {open && (
        <div className="flex flex-wrap gap-2.5 pb-3 pl-[26px]">
          <Block
            caption="Production"
            className="flex-1 basis-[280px]"
            rows={[
              ["In collection", projectName],
              ["Stage", stage || "—"],
              ["Target cost a unit", style.targetUnit != null ? usd(style.targetUnit, { cents: true }) : "Not set"],
              ["Factory quoted a unit", style.quotedUnit != null ? usd(style.quotedUnit, { cents: true }) : "Not quoted yet"],
              [
                "Against target",
                spread == null
                  ? "—"
                  : Math.abs(spread) < 0.005
                    ? "On target"
                    : `${usd(Math.abs(spread), { cents: true })} ${spread > 0 ? "over" : "under"}`,
                spread == null || Math.abs(spread) < 0.005 ? undefined : spread > 0 ? "bad" : "good",
              ],
              ["Client price a unit", style.clientUnit != null ? usd(style.clientUnit, { cents: true }) : "Not set"],
              [
                "Margin",
                style.unpriced || style.qty <= 0
                  ? "—"
                  : `${usd(style.margin / style.qty, { cents: true })} a unit${style.marginPct != null ? ` · ${Math.round(style.marginPct)}%` : ""}`,
              ],
            ]}
          />
          <Block
            caption="Sampling"
            className="flex-1 basis-[200px]"
            rows={[
              ["Fee charged", style.sampleFee != null ? usd(style.sampleFee) : "Not set"],
              ["What it cost us", style.sampleCost != null ? usd(style.sampleCost) : "Not set"],
              [
                "Sample P&L",
                style.sampleMargin == null ? "—" : usd(style.sampleMargin),
                style.sampleMargin == null ? undefined : style.sampleMargin >= 0 ? "good" : "bad",
              ],
            ]}
            footer={
              <Link
                href={`/products/${style.id}`}
                className="text-[12px] font-semibold text-[var(--sa-accent)] hover:underline"
              >
                Open the style
              </Link>
            }
          />
        </div>
      )}
    </li>
  );
}

function Block({
  caption, rows, footer, className,
}: {
  caption: string;
  rows: Array<[string, string] | [string, string, "good" | "bad" | undefined]>;
  footer?: React.ReactNode;
  className?: string;
}) {
  return (
    <Inner caption={caption} className={className}>
      <dl className="flex flex-col">
        {rows.map(([k, v, tone]) => (
          <div key={k} className="flex items-baseline justify-between gap-4 py-[3px] text-[13px]">
            <dt className="shrink-0 text-[var(--sa-text-secondary)]">{k}</dt>
            <dd
              className={cn(
                "sa-nums min-w-0 truncate text-right font-medium",
                tone === "bad"
                  ? "text-[var(--sa-danger)]"
                  : tone === "good"
                    ? "text-[var(--sa-success)]"
                    : "text-[var(--sa-text-primary)]",
              )}
            >
              {v}
            </dd>
          </div>
        ))}
      </dl>
      {footer && <div className="mt-2 border-t border-[var(--sa-border)] pt-2">{footer}</div>}
    </Inner>
  );
}
