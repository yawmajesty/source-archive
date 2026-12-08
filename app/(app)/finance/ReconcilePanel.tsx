"use client";

import { useState, useTransition } from "react";
import { Check, RefreshCw, TriangleAlert } from "lucide-react";
import { backfillPaidInvoices, type BackfillReport } from "./backfill-actions";

// ─────────────────────────────────────────────────────────────
// Reconciling the paid invoices into the P&L.
//
// Two presses, deliberately. The first counts and shows the list and
// writes nothing; the second does it. Putting a few hundred rows into
// the cost ledger is not something to find out about afterwards, and
// a dry run that names every payment is the difference between
// trusting the result and auditing it by hand.
// ─────────────────────────────────────────────────────────────

const OUTCOME: Record<string, { label: string; tone: "good" | "warn" | "mute" }> = {
  booked: { label: "Added to the P&L", tone: "good" },
  linked: { label: "Filed against its project", tone: "good" },
  already: { label: "Already counted", tone: "mute" },
  "no-project": { label: "No project found", tone: "warn" },
  skipped: { label: "Nothing to book", tone: "mute" },
  failed: { label: "Failed", tone: "warn" },
};

function usd(v: number): string {
  return `$${v.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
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
  const shown = report ? (showAll ? report.lines : report.lines.slice(0, 8)) : [];

  return (
    <div className="mt-2.5 rounded-lg border border-[var(--sa-border)] bg-[var(--sa-window)] p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-[12px] font-semibold text-[var(--sa-text-primary)]">
            Bring past payments into this table
          </p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--sa-text-secondary)]">
            Every invoice already marked paid gets checked. Any payment missing from the ledger goes
            in, and any that is there without a project is filed against one. Nothing already counted
            is counted twice, so this is safe to run again.
          </p>
        </div>
        <button
          onClick={() => run(true)}
          disabled={pending}
          className="flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--sa-border)] px-3 py-1.5 text-[11.5px] font-medium text-[var(--sa-text-secondary)] transition-colors hover:bg-[var(--sa-hover)] disabled:opacity-50"
        >
          <RefreshCw size={12} className={pending ? "animate-spin" : undefined} />
          {pending && !report ? "Checking…" : report ? "Check again" : "Check what's missing"}
        </button>
      </div>

      {report && !report.allowed && (
        <p className="mt-2.5 text-[11.5px] text-[var(--sa-warning)]">
          You don&apos;t have permission to reconcile payments.
        </p>
      )}

      {report && report.allowed && (
        <div className="mt-3 flex flex-col gap-2.5 border-t border-[var(--sa-border)] pt-2.5">
          <p className="text-[11.5px] leading-relaxed text-[var(--sa-text-secondary)]">
            <strong className="font-semibold text-[var(--sa-text-primary)]">
              {report.paidInvoices} paid invoice{report.paidInvoices === 1 ? "" : "s"}
            </strong>{" "}
            checked.{" "}
            {applied ? (
              <>
                {report.booked > 0 && <>{report.booked} added to the P&amp;L ({usd(report.bookedTotal)}). </>}
                {report.linked > 0 && <>{report.linked} filed against a project. </>}
                {report.already > 0 && <>{report.already} were already counted. </>}
              </>
            ) : (
              <>
                {report.booked > 0 && <>{report.booked} would be added ({usd(report.bookedTotal)}). </>}
                {report.linked > 0 && <>{report.linked} would be filed against a project. </>}
                {report.already > 0 && <>{report.already} are already counted. </>}
                {toDo === 0 && <>Nothing is missing — the books already match.</>}
              </>
            )}
            {report.failed > 0 && (
              <span className="text-[var(--sa-warning)]">{report.failed} could not be written. </span>
            )}
          </p>

          {report.noProject > 0 && (
            <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-[var(--sa-text-secondary)]">
              <TriangleAlert size={12} className="mt-0.5 shrink-0 text-[var(--sa-warning)]" />
              <span>
                {report.noProject} payment{report.noProject === 1 ? "" : "s"} can&apos;t be matched to a
                project from what&apos;s on the invoice. They still count as income, but they sit outside
                this table until you set the project on them in Cost Tracker.
              </span>
            </p>
          )}

          {report.lines.length > 0 && (
            <div className="overflow-x-auto rounded-lg border border-[var(--sa-border)]">
              <table className="w-full min-w-[520px] text-[11.5px]">
                <tbody>
                  {shown.map((l) => {
                    const o = OUTCOME[l.outcome] ?? OUTCOME.skipped;
                    return (
                      <tr key={l.invoiceId} className="border-b border-[var(--sa-border)] last:border-0">
                        <td className="max-w-[180px] px-2.5 py-1.5">
                          <span className="block truncate font-medium text-[var(--sa-text-primary)]">
                            {l.client}
                          </span>
                          <span className="block truncate text-[10.5px] text-[var(--sa-text-tertiary)]">
                            {l.what} · {l.reference}
                          </span>
                        </td>
                        <td className="px-2.5 py-1.5 text-right font-mono whitespace-nowrap text-[var(--sa-text-primary)]">
                          {usd(l.amountUsd)}
                        </td>
                        <td className="max-w-[160px] px-2.5 py-1.5">
                          <span className="block truncate text-[var(--sa-text-secondary)]">
                            {l.projectName ?? "—"}
                          </span>
                        </td>
                        <td className="px-2.5 py-1.5 text-right whitespace-nowrap">
                          <span
                            className={
                              o.tone === "good"
                                ? "text-[var(--sa-success)]"
                                : o.tone === "warn"
                                  ? "text-[var(--sa-warning)]"
                                  : "text-[var(--sa-text-tertiary)]"
                            }
                            title={l.detail}
                          >
                            {o.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {report.lines.length > 8 && (
            <button
              onClick={() => setShowAll((v) => !v)}
              className="self-start text-[11px] font-medium text-[var(--sa-accent)] hover:underline"
            >
              {showAll ? "Show fewer" : `Show all ${report.lines.length}`}
            </button>
          )}

          {!applied && toDo > 0 && (
            <button
              onClick={() => run(false)}
              disabled={pending}
              className="self-start rounded-full bg-[var(--sa-accent)] px-4 py-1.5 text-[12px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {/* Not "Add N": some of these are rows already in the
                  ledger gaining the project they never had, and calling
                  that adding money would read as double counting. */}
              {pending ? "Updating…" : `Update ${toDo} payment${toDo === 1 ? "" : "s"}`}
            </button>
          )}

          {applied && (
            <p className="flex items-center gap-1.5 text-[11.5px] font-medium text-[var(--sa-success)]">
              <Check size={12} /> Done. The table above now includes them.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
