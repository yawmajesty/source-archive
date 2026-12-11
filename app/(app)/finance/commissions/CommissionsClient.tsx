"use client";

import Link from "next/link";
import { Lock } from "lucide-react";
import { Toolbar } from "@/components/surface";
import type { CommissionReport } from "@/lib/commission";
import type { ProjectMoneyRow } from "../project-money";
import { CommissionPanel } from "../CommissionPanel";

// ─────────────────────────────────────────────────────────────
// Commission, as a page of its own.
//
// It started as a card halfway down Finance, under the per-collection
// ranking it is computed from. Correct place, wrong depth: paying
// somebody meant scrolling past four other sections to find it, and
// the thing you open the app to do should be one click from the
// sidebar like Invoices and the Cost Tracker are.
//
// The overview keeps a short summary that links here, so the figure
// is still visible where the rest of the money is.
// ─────────────────────────────────────────────────────────────

export function CommissionsClient({
  report,
  projects,
}: {
  report: CommissionReport;
  projects: ProjectMoneyRow[];
}) {
  return (
    <div className="flex h-full min-h-0 flex-col gap-2.5">
      <div className="shrink-0">
        <Toolbar
          back="/finance"
          crumbs={[{ label: "Finance", href: "/finance" }, { label: "Commission" }]}
          actions={
            <Link href="/costs" className="mac-button">
              Cost Tracker
            </Link>
          }
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 pt-4 pb-12 sm:px-6">
          <header>
            <h1 className="text-[24px] leading-tight font-semibold tracking-[-0.01em] text-[var(--sa-text-primary)]">
              Commission
            </h1>
            <p className="mt-0.5 text-[13px] text-[var(--sa-text-tertiary)]">
              A share of each collection&rsquo;s profit · US dollars · figures as of today
            </p>
          </header>

          {report.allowed ? (
            <CommissionPanel report={report} projects={projects} title="Who you pay" />
          ) : (
            <div className="mx-auto mt-8 max-w-md rounded-[var(--sa-r-card)] border border-[var(--sa-border)] bg-[var(--sa-window)] p-6 text-center">
              <Lock size={18} className="mx-auto text-[var(--sa-text-tertiary)]" />
              <h2 className="mt-2 text-[14px] font-semibold text-[var(--sa-text-primary)]">
                Commission is restricted
              </h2>
              <p className="mt-1 text-[12.5px] text-[var(--sa-text-secondary)]">
                You need costing access to see what each collection makes and what is owed on it.
                An admin can grant it under Team.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
