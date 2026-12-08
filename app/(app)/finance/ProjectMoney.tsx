"use client";

import { useMemo, useState } from "react";
import { ArrowRight, EyeOff, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ProjectMoneyReport, ProjectMoneyRow } from "./project-money";
import { ProjectPnlDialog } from "./ProjectPnlDialog";

// ─────────────────────────────────────────────────────────────
// Which projects are making money, ranked.
//
// This replaces a four-column table — project, received, costs,
// margin — read straight off the cost ledger. Cash alone ranks a
// collection that has not invoiced yet below one that has finished,
// which answers the question backwards: it put the newest work at the
// bottom and called it the worst.
//
// So every row carries both sides. What the styles say it will make,
// and what has actually moved, with the bar showing how far through
// collecting it is. The two are kept visibly apart rather than
// averaged into one number, because the gap between them is the thing
// worth acting on: work not billed, or billed and not paid.
// ─────────────────────────────────────────────────────────────

/** "9 Dec" — enough to say how recent without the noise of a year. */
function shortDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const thisYear = new Date().getUTCFullYear();
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: d.getUTCFullYear() === thisYear ? undefined : "numeric",
  });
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

type Sort = "recent" | "margin" | "net" | "owed" | "unbilled";

/**
 * Recently paid first, by default.
 *
 * Ranking by margin put the finished jobs with the biggest numbers at
 * the top and buried the collection money arrived on yesterday — which
 * is the one being worked on. A project that has never been paid sorts
 * after every one that has, by margin, so the list still reads as a
 * ranking rather than as a pile of blanks.
 */
const SORTS: Array<{ id: Sort; label: string; of: (r: ProjectMoneyRow) => number | string }> = [
  { id: "recent", label: "Recently paid", of: (r) => r.pnl.lastPayment ?? "" },
  { id: "margin", label: "Expected margin", of: (r) => r.pnl.expectedMargin },
  { id: "net", label: "Cash so far", of: (r) => r.pnl.net },
  { id: "owed", label: "Owed to us", of: (r) => r.pnl.invoicedOutstanding },
  { id: "unbilled", label: "Not billed yet", of: (r) => r.pnl.toInvoice },
];

export function ProjectMoney({ report }: { report: ProjectMoneyReport }) {
  const [sort, setSort] = useState<Sort>("recent");
  const [showAll, setShowAll] = useState(false);
  const [showIgnored, setShowIgnored] = useState(false);
  const [openRow, setOpenRow] = useState<ProjectMoneyRow | null>(null);

  const rows = useMemo(() => {
    const of = SORTS.find((s) => s.id === sort)!.of;
    return [...report.rows].sort((a, b) => {
      const av = of(a);
      const bv = of(b);
      const d = typeof av === "string" ? String(bv).localeCompare(av) : (bv as number) - av;
      // A tie on the chosen key falls back to margin, so the order is
      // stable and still says something.
      return d !== 0 ? d : b.pnl.expectedMargin - a.pnl.expectedMargin;
    });
  }, [report.rows, sort]);

  const shown = showAll ? rows : rows.slice(0, 8);
  const ignored = report.notCounted ?? [];

  if (!report.allowed) return null;

  if (report.rows.length === 0) {
    return (
      <p className="rounded-lg border border-[var(--sa-border)] bg-[var(--sa-window)] p-3 text-[11.5px] text-[var(--sa-text-tertiary)]">
        No project has money or priced styles against it yet.
      </p>
    );
  }

  const t = report.totals;

  return (
    <div className="flex flex-col gap-2.5">
      {/* The whole book, so a row can be read as a share of it. */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Summary label="Expected margin" value={usd(t.expectedMargin)} note={`On ${usd(t.expectedRevenue)} of work`} tone={t.expectedMargin >= 0 ? "good" : "bad"} />
        <Summary label="Cash so far" value={usd(t.net)} note={`${usd(t.received)} in, ${usd(t.spent)} out`} tone={t.net >= 0 ? "good" : "bad"} />
        <Summary label="Owed to us" value={usd(t.outstanding)} note="Invoiced, not paid" tone={t.outstanding > 0 ? "warn" : "mute"} />
        <Summary label="Not billed yet" value={usd(t.toInvoice)} note="Priced work with no invoice" tone={t.toInvoice > 0 ? "warn" : "mute"} />
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] text-[var(--sa-text-tertiary)]">Rank by</span>
        <div className="inline-flex gap-0.5 rounded-full bg-[var(--sa-chip)] p-0.5">
          {SORTS.map((s) => (
            <button
              key={s.id}
              onClick={() => setSort(s.id)}
              aria-pressed={sort === s.id}
              className={cn(
                "rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors",
                sort === s.id
                  ? "bg-[var(--sa-window)] text-[var(--sa-text-primary)] shadow-sm"
                  : "text-[var(--sa-text-tertiary)] hover:text-[var(--sa-text-secondary)]",
              )}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        {shown.map((r) => (
          <Row key={r.projectId} row={r} onOpen={() => setOpenRow(r)} />
        ))}
      </div>

      {rows.length > 8 && (
        <button
          onClick={() => setShowAll((v) => !v)}
          className="self-start text-[11px] font-medium text-[var(--sa-accent)] hover:underline"
        >
          {showAll ? "Show the top 8" : `Show all ${rows.length} projects`}
        </button>
      )}

      {/* Left out on purpose, and said so rather than hidden: a figure
          that silently disappears from a total is worse than one that
          is there with a line through it. */}
      {ignored.length > 0 && (
        <div className="rounded-lg border border-[var(--sa-border)] bg-[var(--sa-window)] px-3 py-2.5">
          <button
            onClick={() => setShowIgnored((v) => !v)}
            className="flex w-full items-center gap-1.5 text-left text-[11.5px] font-medium text-[var(--sa-text-secondary)]"
          >
            <EyeOff size={12} className="text-[var(--sa-text-tertiary)]" />
            {ignored.length} project{ignored.length === 1 ? "" : "s"} left out of the figures
            <span className="ml-auto text-[var(--sa-accent)]">{showIgnored ? "Hide" : "Show"}</span>
          </button>
          {showIgnored && (
            <div className="mt-2 flex flex-col gap-1.5 border-t border-[var(--sa-border)] pt-2">
              {ignored.map((r) => (
                <button
                  key={r.projectId}
                  onClick={() => setOpenRow(r)}
                  className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 rounded px-1 py-1 text-left hover:bg-[var(--sa-hover)]"
                >
                  <span className="min-w-0 truncate text-[12px] text-[var(--sa-text-primary)]">
                    {r.projectName}
                    <span className="ml-1.5 text-[11px] text-[var(--sa-text-tertiary)]">
                      {r.clientName}
                    </span>
                  </span>
                  <span className="font-mono text-[11.5px] text-[var(--sa-text-tertiary)]">
                    {usd(r.pnl.received)} in · {usd(r.pnl.spent)} out
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {report.unallocatedRevenue > 0 && (
        <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-[var(--sa-text-secondary)]">
          <TriangleAlert size={12} className="mt-0.5 shrink-0 text-[var(--sa-warning)]" />
          <span>
            {usd(report.unallocatedRevenue)} of income sits against a client with no project on it, so
            it is missing from the cash column above. The panel below files it.
          </span>
        </p>
      )}

      {openRow && (
        <ProjectPnlDialog
          row={openRow}
          canExclude={report.canExclude}
          onClose={() => setOpenRow(null)}
        />
      )}
    </div>
  );
}

function Summary({
  label, value, note, tone,
}: {
  label: string;
  value: string;
  note: string;
  tone: "good" | "warn" | "bad" | "mute";
}) {
  return (
    <div className="rounded-lg border border-[var(--sa-border)] bg-[var(--sa-window)] px-3 py-2.5">
      <p className="text-[10px] font-semibold tracking-wider text-[var(--sa-text-tertiary)] uppercase">
        {label}
      </p>
      <p className={cn("mt-0.5 text-[17px] font-semibold tracking-[-0.01em]", TONE[tone])}>{value}</p>
      <p className="mt-0.5 text-[10.5px] text-[var(--sa-text-tertiary)]">{note}</p>
    </div>
  );
}

function Row({ row, onOpen }: { row: ProjectMoneyRow; onOpen: () => void }) {
  const p = row.pnl;
  // How far through collecting the expected revenue this project is.
  const collected = p.collected ?? 0;
  const billed = p.expectedRevenue > 0 ? Math.min(1, p.invoicedTotal / p.expectedRevenue) : 0;

  return (
    // A button, not a link: the figures open over the page so you keep
    // the collections you were comparing it against. The full
    // collection is one more press, inside.
    <button
      type="button"
      onClick={onOpen}
      className="group block w-full rounded-lg border border-[var(--sa-border)] bg-[var(--sa-window)] p-3 text-left transition-colors hover:border-[var(--sa-border-strong)]"
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1.5">
        <div className="min-w-0 flex-1 basis-[200px]">
          <p className="flex items-center gap-1.5 truncate text-[13px] font-semibold text-[var(--sa-text-primary)]">
            {row.projectName}
            <ArrowRight size={12} className="shrink-0 opacity-0 transition-opacity group-hover:opacity-60" />
          </p>
          <p className="truncate text-[11px] text-[var(--sa-text-tertiary)]">
            {[
              row.clientName,
              row.season,
              row.pnl.lastPayment ? `last paid ${shortDate(row.pnl.lastPayment)}` : "never paid",
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <span className={cn("shrink-0 text-[11px] font-medium", TONE[row.verdict.tone])} title={row.verdict.detail}>
          {row.verdict.label}
        </span>
      </div>

      {/* Expected on the left, actual on the right, never added
          together — they are two different claims about the same job. */}
      <div className="mt-2.5 grid gap-x-4 gap-y-2.5 sm:grid-cols-2">
        <Side
          caption="Expected"
          figures={[
            ["Revenue", usd(p.expectedRevenue)],
            ["Cost", usd(p.expectedCost)],
          ]}
          result={["Margin", usd(p.expectedMargin), p.expectedMarginPct]}
          tone={p.expectedMargin >= 0 ? "good" : "bad"}
        />
        <Side
          caption="Actual so far"
          figures={[
            ["Received", usd(p.received)],
            ["Spent", usd(p.spent)],
          ]}
          result={["Net", usd(p.net), p.netPct]}
          // Nothing in and nothing out is not a profit of zero, and
          // painting it green said a project that had not started was
          // doing fine.
          tone={p.received === 0 && p.spent === 0 ? "mute" : p.net >= 0 ? "good" : "bad"}
        />
      </div>

      {p.expectedRevenue > 0 && (
        <div className="mt-2.5 flex flex-col gap-1">
          {/* Two readings of the same bar: how much has been invoiced,
              and how much of that has actually arrived. */}
          <div className="relative h-[6px] overflow-hidden rounded-full bg-[var(--sa-chip)]">
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-[var(--sa-s4)]"
              style={{ width: `${billed * 100}%` }}
            />
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-[var(--sa-accent)]"
              style={{ width: `${collected * 100}%` }}
            />
          </div>
          <p className="text-[10.5px] text-[var(--sa-text-tertiary)]">
            {Math.round(collected * 100)}% of the expected revenue has arrived
            {p.invoicedOutstanding > 0 && <> · {usd(p.invoicedOutstanding)} invoiced and unpaid</>}
            {p.toInvoice > 0 && <> · {usd(p.toInvoice)} not billed yet</>}
            {p.unpricedStyles > 0 && (
              <> · {p.unpricedStyles} style{p.unpricedStyles === 1 ? "" : "s"} with no price</>
            )}
          </p>
        </div>
      )}
    </button>
  );
}

function Side({
  caption, figures, result, tone,
}: {
  caption: string;
  figures: Array<[string, string]>;
  result: [string, string, number | null];
  tone: "good" | "bad" | "mute";
}) {
  return (
    <div className="min-w-0 rounded-lg bg-[var(--sa-bg)] px-2.5 py-2">
      <p className="text-[10px] font-semibold tracking-wider text-[var(--sa-text-tertiary)] uppercase">
        {caption}
      </p>
      <dl className="mt-1 flex flex-col gap-0.5">
        {figures.map(([k, v]) => (
          <div key={k} className="flex items-baseline justify-between gap-3">
            <dt className="text-[11.5px] text-[var(--sa-text-secondary)]">{k}</dt>
            <dd className="font-mono text-[11.5px] text-[var(--sa-text-primary)]">{v}</dd>
          </div>
        ))}
        <div className="mt-0.5 flex items-baseline justify-between gap-3 border-t border-[var(--sa-border)] pt-1">
          <dt className="text-[11.5px] font-semibold text-[var(--sa-text-primary)]">{result[0]}</dt>
          <dd className={cn("font-mono text-[12.5px] font-semibold", TONE[tone])}>
            {result[1]}
            {result[2] != null && tone !== "mute" && (
              <span className="ml-1.5 text-[10.5px] font-normal text-[var(--sa-text-tertiary)]">
                {Math.round(result[2])}%
              </span>
            )}
          </dd>
        </div>
      </dl>
    </div>
  );
}
