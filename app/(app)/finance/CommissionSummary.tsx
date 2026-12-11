"use client";

import Link from "next/link";
import { Dash, MoneyCard, Tile, usd } from "@/components/money/Money";
import type { CommissionReport } from "@/lib/commission";

// ─────────────────────────────────────────────────────────────
// Commission, in three figures, on the overview.
//
// The whole section used to sit here, which put the one action it
// exists for — paying somebody — four sections down a scroll. It has
// its own page now; this is the part the overview needs: what is
// owed, and a way in.
//
// The same shape Receivables uses, for the same reason. A number on
// the overview and the page that owns it one click away.
// ─────────────────────────────────────────────────────────────

export function CommissionSummary({ report }: { report: CommissionReport }) {
  if (!report.allowed) return null;

  const open = (
    <Link
      href="/finance/commissions"
      className="text-[12.5px] font-semibold text-[var(--sa-accent)] hover:underline"
    >
      Open Commission
    </Link>
  );

  // Before the database step, and before anybody has been added, this
  // is one line and a way in rather than a card of zeroes.
  if (!report.ready || report.rollups.every((r) => r.lines.length === 0)) {
    return (
      <MoneyCard title="Commission" action={open}>
        <p className="text-[12.5px] leading-snug text-[var(--sa-text-secondary)]">
          {report.ready
            ? "Nobody has a share of a collection yet. Give the people who bring work in a percentage of what it makes, and what you owe them is worked out as the money arrives."
            : "One database step away. Open Commission to see which file to run."}
        </p>
      </MoneyCard>
    );
  }

  // The people actually owed something, biggest first. Everyone else
  // is on the page; the overview only answers "who is waiting".
  const waiting = report.rollups.filter((r) => r.owed > 0.004);

  return (
    <MoneyCard title="Commission" action={open}>
      <div className="flex flex-col gap-3.5">
        <div className="flex flex-wrap gap-2.5">
          <Tile
            label="Owed now"
            value={report.totals.owed > 0 ? usd(report.totals.owed) : <Dash />}
            note={
              waiting.length === 0
                ? "Everybody is paid up"
                : `${waiting.length} ${waiting.length === 1 ? "person" : "people"} waiting`
            }
          />
          <Tile
            label="Earned so far"
            value={report.totals.earned > 0 ? usd(report.totals.earned) : <Dash />}
            note="On profit, as it arrives"
          />
          <Tile
            label="Paid out"
            value={report.totals.paid > 0 ? usd(report.totals.paid) : <Dash />}
            note="Already in the Cost Tracker"
          />
        </div>

        {waiting.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            {waiting.slice(0, 4).map((r) => (
              <span key={r.partner.id} className="text-[12.5px] whitespace-nowrap">
                <span className="text-[var(--sa-text-secondary)]">{r.partner.name}</span>{" "}
                <span className="sa-nums font-semibold text-[var(--sa-text-primary)]">
                  {usd(r.owed)}
                </span>
              </span>
            ))}
            {waiting.length > 4 && (
              <span className="text-[12.5px] text-[var(--sa-text-tertiary)]">
                and {waiting.length - 4} more
              </span>
            )}
          </div>
        )}

        {report.totals.outstanding > 0 && (
          <p className="text-[12px] leading-snug text-[var(--sa-text-tertiary)]">
            {usd(report.totals.outstanding)} is invoiced on these collections and not yet paid, so
            what is owed will rise as it arrives.
          </p>
        )}
      </div>
    </MoneyCard>
  );
}
