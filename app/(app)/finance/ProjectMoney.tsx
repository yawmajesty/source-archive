"use client";

import { useMemo, useState } from "react";
import { ChevronRight, EyeOff, TriangleAlert } from "lucide-react";
import { SegmentedControl } from "@/components/surface";
import {
  BarLegend, ExpectedActual, FilterSelect, MoneyBar, Tile, Verdict, money, pct, usd,
} from "@/components/money/Money";
import { cn } from "@/lib/utils";
import type { ProjectMoneyReport, ProjectMoneyRow } from "./project-money";
import { ProjectPnlDialog } from "./ProjectPnlDialog";

// ─────────────────────────────────────────────────────────────
// Which projects are making money.
//
// Two columns on a desktop, one card each, and inside every card the
// two claims kept apart: what the styles say the work is worth, and
// what has cleared the bank. The sentence under the bar is where the
// gap between them gets named — invoiced and unpaid, not billed yet,
// a style with no price.
// ─────────────────────────────────────────────────────────────

type Sort = "recent" | "margin" | "net" | "owed" | "unbilled";

const SORTS: Array<{ value: Sort; label: string; of: (r: ProjectMoneyRow) => number | string }> = [
  { value: "recent", label: "Recently paid", of: (r) => r.pnl.lastPayment ?? "" },
  { value: "margin", label: "Expected margin", of: (r) => r.pnl.expectedMargin },
  { value: "net", label: "Net so far", of: (r) => r.pnl.net },
  { value: "owed", label: "Owed to us", of: (r) => r.pnl.invoicedOutstanding },
  { value: "unbilled", label: "Not billed yet", of: (r) => r.pnl.toInvoice },
];

function shortDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function ProjectMoney({ report }: { report: ProjectMoneyReport }) {
  const [sort, setSort] = useState<Sort>("recent");
  const [showAll, setShowAll] = useState(false);
  const [showIgnored, setShowIgnored] = useState(false);
  const [openRow, setOpenRow] = useState<ProjectMoneyRow | null>(null);

  const rows = useMemo(() => {
    const of = SORTS.find((s) => s.value === sort)!.of;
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
  const t = report.totals;

  if (!report.allowed) return null;

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-x-5 gap-y-2.5">
        <div className="min-w-0">
          <h2 className="text-[18px] font-semibold text-[var(--sa-text-primary)]">
            Which projects are making money
          </h2>
          <p className="mt-0.5 text-[13px] text-[var(--sa-text-tertiary)]">
            Expected is what the styles say. Actual is what has cleared the bank. They are never
            added together.
          </p>
        </div>
        {report.rows.length > 0 && (
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Five labels will not sit side by side on a phone — they
                wrap inside their own pills and the control goes ragged.
                The narrow screen gets the same five as a picker. */}
            <span className="hidden text-[13px] text-[var(--sa-text-secondary)] sm:inline">Rank by</span>
            <span className="hidden sm:inline-flex">
              <SegmentedControl<Sort> value={sort} onChange={setSort} options={SORTS} />
            </span>
            <span className="sm:hidden">
              <FilterSelect<Sort> label="Rank by" value={sort} onChange={setSort} options={SORTS} />
            </span>
          </div>
        )}
      </div>

      {report.rows.length === 0 ? (
        <p className="rounded-[var(--sa-r-panel)] border border-[var(--sa-border)] bg-[var(--sa-window)] px-3.5 py-3 text-[12.5px] text-[var(--sa-text-tertiary)]">
          No project has money or priced styles against it yet.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap gap-2.5">
            <Tile
              label="Expected margin"
              value={money(t.expectedMargin)}
              note={`across ${report.rows.length} project${report.rows.length === 1 ? "" : "s"}`}
              tone={t.expectedMargin < 0 ? "bad" : undefined}
            />
            <Tile
              label="Net so far"
              value={money(t.net)}
              note="received less spent"
              tone={t.received === 0 && t.spent === 0 ? undefined : t.net >= 0 ? "good" : "bad"}
            />
            <Tile label="Owed to us" value={money(t.outstanding, { zeroIsDash: true })} note="invoiced, not arrived" />
            <Tile label="Not billed yet" value={money(t.toInvoice, { zeroIsDash: true })} note="work still to invoice" />
          </div>

          <BarLegend />

          <div className="grid gap-3.5 xl:grid-cols-2">
            {shown.map((r) => (
              <Card key={r.projectId} row={r} onOpen={() => setOpenRow(r)} />
            ))}
          </div>

          {rows.length > 8 && (
            <button
              onClick={() => setShowAll((v) => !v)}
              className="self-start text-[13px] font-medium text-[var(--sa-accent)] hover:underline"
            >
              {showAll ? "Show the top 8" : `Show all ${rows.length} projects`}
            </button>
          )}
        </>
      )}

      {/* Left out on purpose, and said so rather than hidden: a figure
          that silently disappears from a total is worse than one that
          is there with a line through it. */}
      {ignored.length > 0 && (
        <div>
          <button
            onClick={() => setShowIgnored((v) => !v)}
            className="flex items-center gap-1.5 py-1 text-[13px] text-[var(--sa-text-tertiary)] hover:text-[var(--sa-text-secondary)]"
          >
            <ChevronRight size={13} className={cn("transition-transform", showIgnored && "rotate-90")} />
            {ignored.length} project{ignored.length === 1 ? "" : "s"} left out of the figures
          </button>
          {showIgnored && (
            <div className="mt-1.5 flex flex-col gap-1 rounded-[var(--sa-r-panel)] border border-[var(--sa-border)] bg-[var(--sa-window)] p-2">
              {ignored.map((r) => (
                <button
                  key={r.projectId}
                  onClick={() => setOpenRow(r)}
                  className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 rounded-[var(--sa-r-field)] px-2 py-1.5 text-left hover:bg-[var(--sa-hover)]"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <EyeOff size={12} className="shrink-0 text-[var(--sa-text-tertiary)]" />
                    <span className="truncate text-[13px] text-[var(--sa-text-primary)]">
                      {r.projectName}
                    </span>
                    <span className="truncate text-[12px] text-[var(--sa-text-tertiary)]">
                      {r.clientName}
                    </span>
                  </span>
                  <span className="sa-nums text-[12px] text-[var(--sa-text-tertiary)]">
                    {usd(r.pnl.received)} received · {usd(r.pnl.spent)} spent
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {report.unallocatedRevenue > 0 && (
        <p className="flex items-start gap-1.5 text-[12px] leading-relaxed text-[var(--sa-text-secondary)]">
          <TriangleAlert size={12} className="mt-0.5 shrink-0 text-[var(--sa-warning)]" />
          <span>
            {usd(report.unallocatedRevenue)} of income sits against a client with no project on it,
            so it is missing from the figures above. The panel at the top files it.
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
    </section>
  );
}

function Card({ row, onOpen }: { row: ProjectMoneyRow; onOpen: () => void }) {
  const p = row.pnl;
  const invoiced = p.expectedRevenue > 0 ? p.invoicedTotal / p.expectedRevenue : 0;
  const arrived = p.collected ?? 0;

  const sentence = [
    p.expectedRevenue > 0
      ? arrived >= 0.999
        ? "All of the expected revenue has arrived"
        : arrived <= 0 && p.invoicedTotal <= 0
          ? "Nothing invoiced yet"
          : `${Math.round(arrived * 100)}% of the expected revenue has arrived`
      : null,
    p.invoicedOutstanding > 0 ? `${usd(p.invoicedOutstanding)} invoiced and unpaid` : "nothing unpaid",
    p.toInvoice > 0 ? `${usd(p.toInvoice)} not billed yet` : "nothing left to bill",
    p.unpricedStyles > 0
      ? `${p.unpricedStyles} style${p.unpricedStyles === 1 ? "" : "s"} with no price`
      : null,
    p.expectedMargin < 0 ? "the styles cost more than they are priced at" : null,
  ].filter(Boolean);

  return (
    <section className="flex flex-col gap-3 rounded-[var(--sa-r-card)] border border-[var(--sa-border)] bg-[var(--sa-window)] p-4">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          {/* The name is the control, not the whole card: a card that
              is one big button swallows the text selection somebody
              needs to copy a figure out of it. */}
          <button
            type="button"
            onClick={onOpen}
            className="flex items-center gap-1 text-left text-[16px] font-semibold tracking-[0.01em] text-[var(--sa-text-primary)] hover:text-[var(--sa-accent)]"
          >
            <span className="truncate">{row.projectName}</span>
            <ChevronRight size={14} className="shrink-0 text-[var(--sa-text-tertiary)]" />
          </button>
          <p className="truncate text-[12px] text-[var(--sa-text-tertiary)]">
            {[
              row.clientName,
              row.season,
              p.lastPayment ? `last paid ${shortDate(p.lastPayment)}` : "nothing paid yet",
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <Verdict label={row.verdict.label} tone={row.verdict.tone} title={row.verdict.detail} />
      </div>

      <ExpectedActual
        left={{
          caption: "Expected, from the styles",
          rows: [
            ["Revenue", money(p.expectedRevenue, { zeroIsDash: true })],
            ["Cost", money(p.expectedCost, { zeroIsDash: true })],
          ],
          total: { label: "Margin", value: money(p.expectedMargin), pct: pct(p.expectedMarginPct) },
          // Expected margin is red only when negative; a healthy
          // margin is just the number, because green on both sides of
          // the card would make the two look like one reading.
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
        <p className="text-[12px] leading-snug text-[var(--sa-text-tertiary)]">
          {sentence.join(" · ")}
        </p>
      </div>
    </section>
  );
}
