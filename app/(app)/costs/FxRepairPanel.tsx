"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { TriangleAlert } from "lucide-react";
import { Button, Panel } from "@/components/surface";
import { usd } from "@/components/money/Money";
import { cn } from "@/lib/utils";
import { describeRate, formatCurrency } from "@/lib/fx";
import { findBadConversions, fixConversions, type BadConversion } from "./fx-actions";

// ─────────────────────────────────────────────────────────────
// Putting right what three frozen numbers got wrong.
//
// The Cost Tracker converted foreign currency with GBP 1.27, CNY 0.14
// and EUR 1.09, written into the code and never touched. Sterling and
// the euro drifted a percent. The yuan is out by nearly seven.
//
// This finds every entry converted that way, works out what it should
// have been at the published rate for its OWN date, and shows the
// difference BEFORE anything is written. Money does not move on a
// page load.
//
// Entries where somebody typed a rate themselves are not listed. That
// number came off a bank statement, and a bank statement beats a
// central bank's reference rate for what actually left the account.
//
// Once there is nothing to fix this renders nothing at all. It is a
// repair, not a feature, and it should disappear when the repair is
// done.
// ─────────────────────────────────────────────────────────────

const GRID = "grid grid-cols-[72px_minmax(0,1fr)_110px_96px_96px_92px] items-center gap-3";
const CH = "text-[10.5px] font-semibold tracking-[0.07em] text-[var(--sa-text-tertiary)] uppercase";

export function FxRepairPanel() {
  const router = useRouter();
  const [rows, setRows] = useState<BadConversion[] | null>(null);
  const [netChange, setNetChange] = useState(0);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    findBadConversions()
      .then((r) => {
        if (cancelled) return;
        setRows(r.rows);
        setNetChange(r.netChange);
      })
      .catch(() => {
        // A rate service that is down is not a reason to break the
        // ledger. The banner simply does not appear.
        if (!cancelled) setRows([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (done != null) {
    return (
      <Panel>
        <p className="px-4 py-3 text-[12.5px] text-[var(--sa-text-secondary)]">
          {done} {done === 1 ? "entry" : "entries"} reconverted at the rate published on the day
          each one was paid. The figures here, on Finance and on each collection now agree.
        </p>
      </Panel>
    );
  }

  if (!rows || rows.length === 0) return null;

  const worse = netChange < 0;

  return (
    <Panel>
      <div className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="flex min-w-0 flex-1 items-start gap-3 sm:basis-[280px]">
          <TriangleAlert size={16} className="mt-0.5 shrink-0 text-[var(--sa-warning)]" />
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-[var(--sa-text-primary)]">
              {rows.length} {rows.length === 1 ? "entry was" : "entries were"} converted at an
              out-of-date rate
            </p>
            <p className="mt-0.5 text-[12.5px] leading-snug text-[var(--sa-text-secondary)]">
              They used exchange rates written into the app rather than the rate on the day they
              were paid. Correcting them moves the books{" "}
              <span className="sa-nums font-semibold text-[var(--sa-text-primary)]">
                {worse ? "down" : "up"} {usd(Math.abs(netChange))}
              </span>
              .
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2 max-sm:justify-end">
          <Button kind="quiet" onClick={() => setOpen((v) => !v)}>
            {open ? "Hide the list" : "See what changes"}
          </Button>
          <Button
            kind="primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError(null);
              const res = await fixConversions(rows.map((r) => r.id));
              setBusy(false);
              if (!res.success) {
                setError(res.error ?? "Something went wrong.");
                return;
              }
              setDone(res.fixed ?? 0);
              router.refresh();
            }}
          >
            {busy ? "Correcting…" : "Correct them"}
          </Button>
        </div>
      </div>

      {error && (
        <p className="border-t border-[var(--sa-border)] px-4 py-2 text-[12.5px] text-[var(--sa-danger)]">
          {error}
        </p>
      )}

      {open && (
        <div className="border-t border-[var(--sa-border)] px-4 py-2">
          <div className={cn(GRID, "hidden py-1.5 sm:grid")}>
            <span className={CH}>Paid</span>
            <span className={CH}>Entry</span>
            <span className={cn(CH, "text-right")}>Amount</span>
            <span className={cn(CH, "text-right")}>Was</span>
            <span className={cn(CH, "text-right")}>Now</span>
            <span className={cn(CH, "text-right")}>Change</span>
          </div>

          {rows.map((r) => {
            const delta = r.nowUsd - r.wasUsd;
            return (
              <div
                key={r.id}
                className={cn(
                  GRID,
                  "border-t border-[var(--sa-border)] py-2",
                  "max-sm:flex max-sm:flex-wrap max-sm:gap-x-2",
                )}
              >
                <span className="sa-nums text-[12px] text-[var(--sa-text-tertiary)]">
                  {shortDate(r.date)}
                </span>
                <span className="min-w-0 max-sm:w-full">
                  <span className="block truncate text-[12.5px] text-[var(--sa-text-primary)]">
                    {r.description || "No description"}
                  </span>
                  <span className="block truncate text-[11.5px] text-[var(--sa-text-tertiary)]">
                    {r.projectName ?? "Not a project"} · {describeRate(r.currency, r.oldRate)} →{" "}
                    {describeRate(r.currency, r.newRate)}
                  </span>
                </span>
                <span className="sa-nums text-right text-[12.5px] whitespace-nowrap text-[var(--sa-text-secondary)]">
                  {formatCurrency(r.amount, r.currency)}
                </span>
                <span className="sa-nums text-right text-[12.5px] whitespace-nowrap text-[var(--sa-text-tertiary)] line-through">
                  {usd(r.wasUsd)}
                </span>
                <span className="sa-nums text-right text-[12.5px] font-semibold whitespace-nowrap text-[var(--sa-text-primary)]">
                  {usd(r.nowUsd)}
                </span>
                <span
                  className={cn(
                    "sa-nums text-right text-[12.5px] whitespace-nowrap",
                    // Red only where it costs the agency: a bigger
                    // expense, or income that turns out to be smaller.
                    (r.direction === "in" ? -delta : delta) > 0
                      ? "text-[var(--sa-danger)]"
                      : "text-[var(--sa-text-secondary)]",
                  )}
                >
                  {delta > 0 ? "+" : "−"}
                  {usd(Math.abs(delta))}
                </span>
              </div>
            );
          })}

          <p className="border-t border-[var(--sa-border)] py-2.5 text-[11.5px] leading-snug text-[var(--sa-text-tertiary)]">
            Rates are the European Central Bank&rsquo;s daily reference rate for the day each
            entry was paid. Entries where somebody typed a rate by hand are not listed — a figure
            off your bank statement is what actually left the account, and it is left alone.
          </p>
        </div>
      )}
    </Panel>
  );
}

/** "09 Dec" — the day is what a ledger is scanned by. */
function shortDate(d: string) {
  return new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
  });
}
