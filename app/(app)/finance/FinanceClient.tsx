"use client";

import Link from "next/link";
import { useState } from "react";
import { Lock, TriangleAlert } from "lucide-react";
import { Toolbar } from "@/components/surface";
import { Dash, MoneyCard, MoneyEmpty, Tile, money, usd } from "@/components/money/Money";
import { cn } from "@/lib/utils";
import type { FinanceReport } from "./actions";
import type { ProjectMoneyReport } from "./project-money";
import { ProjectMoney } from "./ProjectMoney";
import { ReconcilePanel } from "./ReconcilePanel";
import { CommissionSummary } from "./CommissionSummary";
import type { CommissionReport } from "@/lib/commission";

// ─────────────────────────────────────────────────────────────
// Finance.
//
// Four sections, reordered: is this up to date, which projects are
// making money, what are we owed, are we making money overall. The
// projects section used to sit last, under the ageing buckets and a
// twelve-month table — the one looked at daily buried under the two
// looked at monthly.
//
// Nothing here writes except the reconcile panel. Every figure links
// through to the page that owns it, so Cost Tracker and Invoices stay
// the place where things change.
//
// Two honesties the data forces, both on screen rather than papered
// over: this is cash basis, and ageing runs from the day an invoice
// was raised because invoices here carry no due date.
// ─────────────────────────────────────────────────────────────

const TH =
  "px-2 pb-2 text-right text-[10.5px] font-semibold tracking-[0.07em] text-[var(--sa-text-tertiary)] uppercase whitespace-nowrap";
const TD = "sa-nums border-t border-[var(--sa-border)] px-2 py-2.5 text-right whitespace-nowrap";

/** The ageing ramp, shortest debt in the palest blue. */
const BUCKET_COLOURS = ["var(--sa-s3)", "var(--sa-s2)", "var(--sa-s1)", "var(--sa-chip)"];

export function FinanceClient({
  report,
  projects,
  commissions,
}: {
  report: FinanceReport;
  projects: ProjectMoneyReport;
  commissions: CommissionReport;
}) {
  const [showAllMonths, setShowAllMonths] = useState(false);

  if (!report.allowed) {
    return (
      <div className="p-4 sm:p-6">
        <div className="mx-auto max-w-md rounded-[var(--sa-r-card)] border border-[var(--sa-border)] bg-[var(--sa-window)] p-6 text-center">
          <Lock size={18} className="mx-auto text-[var(--sa-text-tertiary)]" />
          <h1 className="mt-2 text-[14px] font-semibold text-[var(--sa-text-primary)]">
            Finance is restricted
          </h1>
          <p className="mt-1 text-[12.5px] text-[var(--sa-text-secondary)]">
            You need costing access to see revenue, margins and what clients owe. An admin can
            grant it under Team.
          </p>
        </div>
      </div>
    );
  }

  const months = showAllMonths ? report.months : report.months.slice(0, 6);
  const grossMargin =
    report.totalRevenue > 0
      ? ((report.totalRevenue - report.totalCogs) / report.totalRevenue) * 100
      : null;
  const net = report.totalRevenue - report.totalCogs - report.totalOperating;

  // Nothing received, nothing spent, nothing owed and nothing priced.
  // A correct and completely blank page reads as broken rather than
  // as new, so it says which it is.
  const nothingYet =
    report.totalRevenue === 0 &&
    report.totalCogs === 0 &&
    report.totalOperating === 0 &&
    report.owed === 0 &&
    projects.rows.length === 0;

  const widest = Math.max(1, ...report.buckets.map((b) => b.amount));

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="shrink-0">
        <Toolbar
          back="/dashboard"
          crumbs={[{ label: "Finance" }]}
          actions={
            <div className="flex shrink-0 items-center gap-2">
              <Link href="/costs" className="mac-button">
                File a cost
              </Link>
              <Link href="/invoices" className="mac-button mac-button-primary">
                Raise an invoice
              </Link>
            </div>
          }
        />
      </div>

      {/* flex-1 + min-h-0 rather than h-full: a flex child at
          height:100% measures the whole container, not the room left
          inside it, and its default min-height:auto lets the content
          push it past the overflow box. */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 pt-4 pb-12 sm:px-6">
          <header>
            <h1 className="text-[24px] leading-tight font-semibold tracking-[-0.01em] text-[var(--sa-text-primary)]">
              Finance
            </h1>
            <p className="mt-0.5 text-[13px] text-[var(--sa-text-tertiary)]">
              US dollars · cash basis · figures as of today
            </p>
          </header>

          {/* A correct and completely blank page reads as broken rather
              than as new, so a new agency gets the reason and the two
              things to do about it — and four dashes rather than four
              cards of nothing. */}
          {nothingYet ? (
            <>
              <MoneyEmpty
                title="No money has moved yet"
                line="This page fills in as invoices are paid and costs are filed. Start with whichever you have first."
                actions={
                  <>
                    <Link href="/invoices" className="mac-button mac-button-primary">
                      Raise an invoice
                    </Link>
                    <Link href="/costs" className="mac-button">
                      File a cost
                    </Link>
                  </>
                }
              />
              <div className="flex flex-wrap gap-2.5">
                <Tile label="Outstanding" value={<Dash />} note="nothing owed" />
                <Tile label="Revenue" value={<Dash />} note="nothing received" />
                <Tile label="Expected margin" value={<Dash />} note="no priced styles" />
                <Tile label="Not billed yet" value={<Dash />} />
              </div>
              <p className="text-[12px] text-[var(--sa-text-tertiary)]">
                A figure that is not set shows a dash, never $0.
              </p>
            </>
          ) : (
            <>
          <ReconcilePanel />

          <ProjectMoney report={projects} />

          {/* ── Commission ──
              Directly under the per-collection ranking, because it is
              a slice of exactly those figures. Three numbers and a way
              in; the section itself lives at /finance/commissions, so
              paying somebody is one click from the sidebar rather than
              a scroll down this page. */}
          <CommissionSummary report={commissions} />

          {/* ── Receivables ── */}
          <MoneyCard
            title="Receivables"
            action={
              <Link
                href="/invoices"
                className="text-[12.5px] font-semibold text-[var(--sa-accent)] hover:underline"
              >
                Open Invoices
              </Link>
            }
          >
            <div className="flex flex-col gap-3.5">
              <div className="flex flex-wrap gap-2.5">
                <Tile
                  label="Outstanding"
                  value={money(report.owed, { zeroIsDash: true })}
                  note={`${report.receivables.length} client${report.receivables.length === 1 ? "" : "s"}`}
                />
                <Tile
                  label="Over 30 days"
                  value={money(report.owedOver30, { zeroIsDash: true })}
                  note="since raised"
                />
                <Tile
                  label="Oldest"
                  value={report.oldestDays > 0 ? `${report.oldestDays} days` : <Dash />}
                  note="since raised"
                />
                <Tile
                  label="Dormant clients"
                  value={money(report.owedDormant, { zeroIsDash: true })}
                  note="owe money, no recent activity"
                />
              </div>

              {report.owedDormant > 0 && (
                <p className="flex items-start gap-1.5 text-[12px] leading-relaxed text-[var(--sa-text-secondary)]">
                  <TriangleAlert size={12} className="mt-0.5 shrink-0 text-[var(--sa-warning)]" />
                  <span>
                    <strong className="font-semibold text-[var(--sa-text-primary)]">
                      {usd(report.owedDormant)} is owed by clients marked inactive.
                    </strong>{" "}
                    The Invoices page and the morning digest both leave these out, because they are
                    not work in progress. They are still money owed — worth either chasing or
                    writing off deliberately, rather than leaving them to sit.
                  </span>
                </p>
              )}

              {report.buckets.some((b) => b.amount > 0) && (
                <div className="flex flex-wrap gap-1.5">
                  {report.buckets.map((b, i) => (
                    <div
                      key={b.label}
                      className="flex min-w-[90px] flex-col gap-1.5"
                      style={{ flex: `${Math.max(b.amount, widest * 0.06)} 1 0` }}
                    >
                      <span
                        aria-hidden
                        className="h-2 rounded-full"
                        style={{ background: BUCKET_COLOURS[i] }}
                      />
                      <span className="text-[12px] text-[var(--sa-text-tertiary)]">{b.label}</span>
                      <span className="sa-nums text-[14px] font-semibold text-[var(--sa-text-primary)]">
                        {money(b.amount, { zeroIsDash: true })}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {report.receivables.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="sa-nums w-full min-w-[620px] border-collapse text-[13px]">
                    <thead>
                      <tr>
                        <th scope="col" className={cn(TH, "pr-2 pl-0 text-left")}>Client</th>
                        {report.buckets.map((b) => (
                          <th key={b.label} scope="col" className={TH}>{b.label}</th>
                        ))}
                        <th scope="col" className={TH}>Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.receivables.map((r) => (
                        <tr key={r.clientId}>
                          <th
                            scope="row"
                            className="border-t border-[var(--sa-border)] py-2.5 pr-2 text-left font-medium whitespace-nowrap text-[var(--sa-text-primary)]"
                          >
                            {r.clientName}
                            {r.dormant && (
                              <span className="ml-1.5 text-[11px] font-normal text-[var(--sa-text-tertiary)]">
                                dormant
                              </span>
                            )}
                          </th>
                          {r.byBucket.map((amount, i) => (
                            <td key={i} className={TD}>{money(amount, { zeroIsDash: true })}</td>
                          ))}
                          <td className={cn(TD, "font-semibold")}>{money(r.total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <p className="text-[12px] leading-relaxed text-[var(--sa-text-tertiary)]">
                Age is counted from the day an invoice was raised. Invoices have no due date, so 60
                days old is not the same as 30 days overdue.
              </p>
            </div>
          </MoneyCard>

          {/* ── Profit and loss ── */}
          <MoneyCard
            title="Profit and loss"
            action={
              <Link
                href="/costs"
                className="text-[12.5px] font-semibold text-[var(--sa-accent)] hover:underline"
              >
                Open Cost Tracker
              </Link>
            }
          >
            <div className="flex flex-col gap-3.5">
              <div className="flex flex-wrap gap-2.5">
                <Tile
                  label="Revenue"
                  value={money(report.totalRevenue, { zeroIsDash: true })}
                  note="money that arrived"
                />
                <Tile
                  label="Gross profit"
                  value={money(report.totalRevenue - report.totalCogs, { zeroIsDash: true })}
                  note={grossMargin != null ? `${Math.round(grossMargin)}% margin` : "nothing received"}
                  tone={
                    report.totalRevenue === 0
                      ? undefined
                      : grossMargin != null && grossMargin < 0
                        ? "bad"
                        : "good"
                  }
                />
                <Tile label="Overheads" value={money(report.totalOperating, { zeroIsDash: true })} />
                {/* These four are all-time, every month in the
                    ledger. The caption used to read "last 6 months"
                    and change to "last 24" when the table below was
                    expanded — describing the table, not the figure,
                    and making a total that never moved look as though
                    it had just been recalculated. */}
                <Tile
                  label="Net"
                  value={money(net, { zeroIsDash: true })}
                  note="everything received less everything spent"
                  tone={report.totalRevenue === 0 ? undefined : net >= 0 ? "good" : "bad"}
                />
              </div>

              {months.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="sa-nums w-full min-w-[620px] border-collapse text-[13px]">
                    <thead>
                      <tr>
                        <th scope="col" className={cn(TH, "pr-2 pl-0 text-left")}>Month</th>
                        <th scope="col" className={TH}>Revenue</th>
                        <th scope="col" className={TH}>Cost of sales</th>
                        <th scope="col" className={TH}>Gross</th>
                        <th scope="col" className={TH}>Margin</th>
                        <th scope="col" className={TH}>Overheads</th>
                        <th scope="col" className={TH}>Net</th>
                      </tr>
                    </thead>
                    <tbody>
                      {months.map((m) => (
                        <tr key={m.month}>
                          <th
                            scope="row"
                            className="border-t border-[var(--sa-border)] py-2.5 pr-2 text-left font-medium whitespace-nowrap text-[var(--sa-text-primary)]"
                          >
                            {m.label}
                          </th>
                          <td className={TD}>{money(m.revenue, { zeroIsDash: true })}</td>
                          <td className={TD}>{money(m.cogs, { zeroIsDash: true })}</td>
                          <td className={TD}>{money(m.grossProfit, { zeroIsDash: true })}</td>
                          <td className={TD}>
                            {m.revenue > 0 ? `${Math.round((m.grossProfit / m.revenue) * 100)}%` : <Dash />}
                          </td>
                          <td className={TD}>{money(m.operating, { zeroIsDash: true })}</td>
                          <td
                            className={cn(
                              TD,
                              "font-semibold",
                              m.net >= 0 ? "text-[var(--sa-success)]" : "text-[var(--sa-danger)]",
                            )}
                          >
                            {money(m.net, { zeroIsDash: true })}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-[12.5px] text-[var(--sa-text-tertiary)]">
                  No month has any money in it yet.
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[12px] text-[var(--sa-text-tertiary)]">
                  Cash basis: revenue is money that arrived in the month, not invoices raised.
                </p>
                {report.months.length > 6 && (
                  <button
                    onClick={() => setShowAllMonths((v) => !v)}
                    className="text-[12.5px] font-semibold text-[var(--sa-accent)] hover:underline"
                  >
                    {showAllMonths ? "Show the last 6 months" : `Show all ${report.months.length} months`}
                  </button>
                )}
              </div>
            </div>
          </MoneyCard>

          <p className="text-[12px] leading-relaxed text-[var(--sa-text-tertiary)]">
            Expected figures come from the styles — client price against factory cost, at the
            planned quantity. Actual figures come from the cost ledger, on the date the money
            moved. A figure that is not set shows a dash, never $0.
          </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
