"use client";

import { useState, useTransition } from "react";
import { Check, RefreshCw, TriangleAlert } from "lucide-react";
import { Panel } from "@/components/surface";
import { Tag, usd } from "@/components/money/Money";
import { cn } from "@/lib/utils";
import { backfillPaidInvoices, type BackfillLine, type BackfillReport } from "./backfill-actions";

// ─────────────────────────────────────────────────────────────
// Are these figures up to date?
//
// The question the whole page depends on, asked at the top of it.
// Every paid invoice should be in the P&L and filed against a
// project; this checks, says what it would change, and only then
// writes.
//
// Two presses, deliberately. Putting a few hundred rows into the cost
// ledger is not something to find out about afterwards, and a dry run
// that names every payment is the difference between trusting the
// result and auditing it by hand.
// ─────────────────────────────────────────────────────────────

const OUTCOME: Record<string, { chip: string; tone: "good" | "warn" | "mute" }> = {
  booked: { chip: "Will add", tone: "good" },
  linked: { chip: "Will file", tone: "good" },
  already: { chip: "Counted", tone: "mute" },
  "no-project": { chip: "No project", tone: "warn" },
  skipped: { chip: "Nothing to book", tone: "mute" },
  failed: { chip: "Failed", tone: "warn" },
};

/** What this payment's row will actually do, in a sentence. */
function sentence(l: BackfillLine, applied: boolean): string {
  const month = l.month ? `${l.month} revenue` : "revenue";
  switch (l.outcome) {
    case "booked":
      return applied
        ? `Added to ${month}${l.projectName ? ` · filed to ${l.projectName}` : " · no project"}`
        : `Will be added to ${month}${l.projectName ? ` and filed to ${l.projectName}` : ", unallocated"}`;
    case "linked":
      return applied
        ? `Filed to ${l.projectName}`
        : `Already in the P&L · will be filed to ${l.projectName}`;
    case "already":
      return `Already counted${l.projectName ? ` · ${l.projectName}` : ""}`;
    case "no-project":
      return l.detail ?? "In the ledger, but nothing says which project it belongs to.";
    case "failed":
      return l.detail ?? "Could not be written.";
    default:
      return l.detail ?? "Nothing to book.";
  }
}

export function ReconcilePanel() {
  const [report, setReport] = useState<BackfillReport | null>(null);
  const [applied, setApplied] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [pending, startTransition] = useTransition();

  function run(dryRun: boolean) {
    startTransition(async () => {
      const next = await backfillPaidInvoices(dryRun);
      setReport(next);
      setApplied(!dryRun);
      setShowAll(false);
    });
  }

  const toDo = report ? report.booked + report.linked : 0;
  const lines = report?.lines ?? [];
  const shown = showAll ? lines : lines.slice(0, 6);
  const upToDate = applied || (report != null && report.allowed && toDo === 0);

  return (
    <Panel>
      <div className="flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2.5">
          <div className="min-w-0 flex-1 basis-[320px]">
            <h2 className="text-[16px] font-semibold text-[var(--sa-text-primary)]">
              Are these figures up to date?
            </h2>
            <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--sa-text-tertiary)]">
              Every paid invoice should be in the P&amp;L and filed against a project. This checks,
              shows you what it would change, then writes it.
            </p>
          </div>

          {upToDate ? (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--sa-success-bg)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--sa-success)]">
              <Check size={13} /> Up to date, checked just now
            </span>
          ) : report == null ? (
            <button
              onClick={() => run(true)}
              disabled={pending}
              className="mac-button mac-button-primary shrink-0"
            >
              {pending ? "Checking…" : "Check what's missing"}
            </button>
          ) : (
            <div className="flex shrink-0 items-center gap-2">
              <button onClick={() => run(true)} disabled={pending} className="mac-button">
                <RefreshCw size={13} className={pending ? "animate-spin" : undefined} />
                Check again
              </button>
              <button
                onClick={() => run(false)}
                disabled={pending}
                className="mac-button mac-button-primary"
              >
                {pending ? "Updating…" : `Update ${toDo} payment${toDo === 1 ? "" : "s"}`}
              </button>
            </div>
          )}
        </div>

        {report && !report.allowed && (
          <p className="text-[12.5px] text-[var(--sa-warning)]">
            You don&apos;t have permission to reconcile payments.
          </p>
        )}

        {report && report.allowed && (
          <div className="flex flex-col gap-2.5 border-t border-[var(--sa-border)] pt-3">
            <p className="text-[12.5px] leading-relaxed text-[var(--sa-text-secondary)]">
              <strong className="font-semibold text-[var(--sa-text-primary)]">
                {report.paidInvoices} paid invoice{report.paidInvoices === 1 ? "" : "s"}
              </strong>{" "}
              checked.{" "}
              {report.booked > 0 && (
                <>
                  {report.booked} {applied ? "added" : "to add"} ({usd(report.bookedTotal)}).{" "}
                </>
              )}
              {report.linked > 0 && (
                <>
                  {report.linked} {applied ? "filed against a project" : "to file against a project"}.{" "}
                </>
              )}
              {report.already > 0 && <>{report.already} already counted. </>}
              {toDo === 0 && !applied && <>Nothing is missing.</>}
              {report.failed > 0 && (
                <span className="text-[var(--sa-warning)]">
                  {report.failed} could not be written.
                </span>
              )}
            </p>

            {report.noProject > 0 && (
              <p className="flex items-start gap-1.5 text-[12px] leading-relaxed text-[var(--sa-text-secondary)]">
                <TriangleAlert size={12} className="mt-0.5 shrink-0 text-[var(--sa-warning)]" />
                <span>
                  {report.noProject} payment{report.noProject === 1 ? "" : "s"} can&apos;t be matched
                  to a project from what&apos;s on the invoice. They still count as income, but they
                  sit outside the project figures until you set the project on them in Cost Tracker.
                </span>
              </p>
            )}

            {lines.length > 0 && (
              <ul className="m-0 list-none overflow-hidden rounded-[var(--sa-r-panel)] border border-[var(--sa-border)] p-0">
                {shown.map((l) => {
                  const o = OUTCOME[l.outcome] ?? OUTCOME.skipped;
                  return (
                    <li
                      key={l.invoiceId}
                      className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-[var(--sa-border)] px-3 py-2 last:border-0"
                    >
                      <span className="min-w-0 flex-1 basis-[220px]">
                        <span className="block truncate text-[12.5px] font-medium text-[var(--sa-text-primary)]">
                          {l.client} · {l.what}
                        </span>
                        <span
                          className={cn(
                            "block truncate text-[11.5px]",
                            o.tone === "warn"
                              ? "text-[var(--sa-warning)]"
                              : "text-[var(--sa-text-tertiary)]",
                          )}
                        >
                          {sentence(l, applied)}
                        </span>
                      </span>
                      <span className="sa-nums shrink-0 text-[12.5px] whitespace-nowrap text-[var(--sa-text-primary)]">
                        {usd(l.amountUsd)}
                      </span>
                      <span className="shrink-0">
                        <Tag>{applied && o.tone === "good" ? "Done" : o.chip}</Tag>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}

            {lines.length > 6 && (
              <button
                onClick={() => setShowAll((v) => !v)}
                className="self-start text-[12.5px] font-medium text-[var(--sa-accent)] hover:underline"
              >
                {showAll ? "Show fewer" : `Show all ${lines.length}`}
              </button>
            )}
          </div>
        )}
      </div>
    </Panel>
  );
}
