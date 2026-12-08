"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown, EyeOff, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { STAGE_LABEL } from "@/lib/stages";
import type { StyleLine } from "@/lib/project-pnl";
import { setProjectCountsInPnl, type ProjectMoneyRow } from "./project-money";

// ─────────────────────────────────────────────────────────────
// A project's P&L, opened over the page.
//
// The rows on the finance page say whether a collection is making
// money; this says where that came from, without leaving the page you
// were comparing projects on. Each style opens in place to show the
// three things the table has no room for: what we aimed to pay, what
// the factory actually quoted against it, and what sampling that style
// earned or cost.
// ─────────────────────────────────────────────────────────────

function shortDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function usd(v: number, decimals = 0): string {
  const sign = v < 0 ? "-" : "";
  return `${sign}$${Math.abs(v).toLocaleString("en-GB", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

const TONE: Record<string, string> = {
  good: "text-[var(--sa-success)]",
  warn: "text-[var(--sa-warning)]",
  bad: "text-[var(--sa-danger)]",
  mute: "text-[var(--sa-text-tertiary)]",
};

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

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/45 p-4 pt-[64px] pb-10"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${row.projectName} profit and loss`}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[760px] overflow-hidden rounded-[var(--sa-r-card)] border border-[var(--sa-border)] bg-[var(--sa-window)] shadow-2xl"
      >
        {/* Which project, and where it stands. */}
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 border-b border-[var(--sa-border)] px-4 py-3.5">
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold text-[var(--sa-text-primary)]">
              {row.projectName}
            </h2>
            <p className="text-[12px] text-[var(--sa-text-tertiary)]">
              {[row.clientName, row.season, `${styles.length} style${styles.length === 1 ? "" : "s"}`]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className={cn("text-[12px] font-medium", TONE[row.verdict.tone])}>
              {row.verdict.label}
            </span>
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

        <div className="grid gap-px bg-[var(--sa-border)] sm:grid-cols-2">
          <Half
            caption="What it will make"
            sub={`${p.pricedStyles} priced · ${p.units.toLocaleString()} units`}
            rows={[["Revenue", usd(p.expectedRevenue)], ["Factory cost", usd(p.expectedCost)]]}
            total={["Margin", usd(p.expectedMargin), p.expectedMarginPct]}
            tone={p.expectedRevenue === 0 && p.expectedCost === 0 ? "mute" : p.expectedMargin >= 0 ? "good" : "bad"}
          />
          <Half
            caption="What has moved"
            sub={p.lastPayment ? `Last paid ${shortDate(p.lastPayment)}` : "No payments yet"}
            rows={[["Received", usd(p.received)], ["Spent", usd(p.spent)]]}
            total={["Net", usd(p.net), p.netPct]}
            tone={p.received === 0 && p.spent === 0 ? "mute" : p.net >= 0 ? "good" : "bad"}
          />
        </div>

        {/* Per style. Press one to open its figures. */}
        <div className="max-h-[46vh] overflow-y-auto">
          {styles.length === 0 ? (
            <p className="px-4 py-5 text-[12.5px] text-[var(--sa-text-tertiary)]">
              No styles on this collection yet.
            </p>
          ) : (
            styles.map((st) => (
              <StyleRow
                key={st.id}
                style={st}
                projectName={row.projectName}
                open={open === st.id}
                onToggle={() => setOpen(open === st.id ? null : st.id)}
              />
            ))
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-[var(--sa-border)] px-4 py-3">
          <div className="min-w-0">
            {canExclude ? (
              <label className="flex cursor-pointer items-center gap-2 text-[12px] text-[var(--sa-text-secondary)]">
                <input
                  type="checkbox"
                  checked={!counts}
                  disabled={pending}
                  onChange={toggleCounts}
                  className="h-3.5 w-3.5 accent-[var(--sa-accent)]"
                />
                <EyeOff size={12} className="text-[var(--sa-text-tertiary)]" />
                Leave out of the figures — in-house work, not the company&apos;s money
              </label>
            ) : (
              <span className="text-[11.5px] text-[var(--sa-text-tertiary)]">
                Leaving a project out needs migrations/060_project_counts_in_pnl.sql.
              </span>
            )}
            {error && <p className="mt-1 text-[11.5px] text-[var(--sa-warning)]">{error}</p>}
          </div>
          <Link
            href={`/projects/${row.projectId}?tab=money`}
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--sa-accent)] px-3.5 py-1.5 text-[12px] font-semibold text-white"
          >
            Open the collection <ArrowRight size={12} />
          </Link>
        </div>
      </div>
    </div>
  );
}

function Half({
  caption, sub, rows, total, tone,
}: {
  caption: string;
  sub: string;
  rows: Array<[string, string]>;
  total: [string, string, number | null];
  tone: "good" | "bad" | "mute";
}) {
  return (
    <div className="bg-[var(--sa-window)] px-4 py-3.5">
      <p className="text-[10px] font-semibold tracking-wider text-[var(--sa-text-tertiary)] uppercase">
        {caption}
      </p>
      <p className="mt-0.5 text-[11px] text-[var(--sa-text-tertiary)]">{sub}</p>
      <dl className="mt-2 flex flex-col gap-0.5">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-baseline justify-between gap-3">
            <dt className="text-[12px] text-[var(--sa-text-secondary)]">{k}</dt>
            <dd className="font-mono text-[12.5px] text-[var(--sa-text-primary)]">{v}</dd>
          </div>
        ))}
        <div className="mt-1 flex items-baseline justify-between gap-3 border-t border-[var(--sa-border)] pt-1.5">
          <dt className="text-[12px] font-semibold text-[var(--sa-text-primary)]">{total[0]}</dt>
          <dd className={cn("font-mono text-[16px] font-semibold", TONE[tone])}>
            {total[1]}
            {total[2] != null && tone !== "mute" && (
              <span className="ml-1.5 text-[10.5px] font-normal text-[var(--sa-text-tertiary)]">
                {Math.round(total[2])}%
              </span>
            )}
          </dd>
        </div>
      </dl>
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

  return (
    <div className="border-b border-[var(--sa-border)] last:border-0">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-left hover:bg-[var(--sa-hover)]"
      >
        <ChevronDown
          size={13}
          className={cn(
            "shrink-0 text-[var(--sa-text-tertiary)] transition-transform",
            open && "rotate-180",
          )}
        />
        <span className="min-w-0 flex-1 basis-[180px]">
          <span className="block truncate text-[12.5px] font-medium text-[var(--sa-text-primary)]">
            {style.name}
          </span>
          <span className="block truncate text-[11px] text-[var(--sa-text-tertiary)]">
            {STAGE_LABEL[style.stage] ?? style.stage}
            {style.qty > 0 && <> · {style.qty.toLocaleString()} units</>}
          </span>
        </span>
        <span className="font-mono text-[12px] whitespace-nowrap text-[var(--sa-text-secondary)]">
          {style.revenue > 0 ? usd(style.revenue) : "—"}
        </span>
        <span
          className={cn(
            "w-[76px] text-right font-mono text-[12.5px] font-semibold whitespace-nowrap",
            style.unpriced ? TONE.mute : style.margin >= 0 ? TONE.good : TONE.bad,
          )}
        >
          {style.unpriced ? "unpriced" : usd(style.margin)}
        </span>
      </button>

      {open && (
        <div className="grid gap-x-4 gap-y-2.5 bg-[var(--sa-bg)] px-4 py-3 sm:grid-cols-2">
          <Block
            caption="Production"
            rows={[
              ["In collection", projectName],
              ["Stage", STAGE_LABEL[style.stage] ?? (style.stage || "—")],
              ["Target cost", style.targetUnit != null ? `${usd(style.targetUnit, 2)} a unit` : "Not set"],
              ["Factory quoted", style.costUnit != null ? `${usd(style.costUnit, 2)} a unit` : "Not quoted"],
              [
                "Against target",
                spread == null
                  ? "—"
                  : `${spread > 0 ? "+" : ""}${usd(spread, 2)} a unit`,
                spread == null ? "mute" : spread > 0 ? "bad" : "good",
              ],
              ["Client price", style.clientUnit != null ? `${usd(style.clientUnit, 2)} a unit` : "Not set"],
              [
                "Margin",
                style.unpriced ? "—" : `${usd(style.margin)}${style.marginPct != null ? ` · ${Math.round(style.marginPct)}%` : ""}`,
                style.unpriced ? "mute" : style.margin >= 0 ? "good" : "bad",
              ],
            ]}
          />
          <Block
            caption="Sampling"
            rows={[
              ["Fee charged", style.sampleFee != null ? usd(style.sampleFee, 2) : "Not set"],
              ["What it cost us", style.sampleCost != null ? usd(style.sampleCost, 2) : "Not set"],
              [
                "Sample P&L",
                style.sampleMargin == null ? "—" : usd(style.sampleMargin, 2),
                style.sampleMargin == null ? "mute" : style.sampleMargin >= 0 ? "good" : "bad",
              ],
            ]}
            footer={
              <Link
                href={`/products/${style.id}`}
                className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--sa-accent)] hover:underline"
              >
                Open the style <ArrowRight size={11} />
              </Link>
            }
          />
        </div>
      )}
    </div>
  );
}

function Block({
  caption, rows, footer,
}: {
  caption: string;
  rows: Array<[string, string] | [string, string, string]>;
  footer?: React.ReactNode;
}) {
  return (
    <div className="min-w-0 rounded-lg border border-[var(--sa-border)] bg-[var(--sa-window)] px-3 py-2.5">
      <p className="text-[10px] font-semibold tracking-wider text-[var(--sa-text-tertiary)] uppercase">
        {caption}
      </p>
      <dl className="mt-1.5 flex flex-col gap-1">
        {rows.map(([k, v, tone]) => (
          <div key={k} className="flex items-baseline justify-between gap-3">
            <dt className="shrink-0 text-[11.5px] text-[var(--sa-text-secondary)]">{k}</dt>
            <dd
              className={cn(
                "min-w-0 truncate text-right text-[11.5px] font-medium",
                tone ? TONE[tone] : "text-[var(--sa-text-primary)]",
              )}
            >
              {v}
            </dd>
          </div>
        ))}
      </dl>
      {footer && <div className="mt-2 border-t border-[var(--sa-border)] pt-2">{footer}</div>}
    </div>
  );
}
