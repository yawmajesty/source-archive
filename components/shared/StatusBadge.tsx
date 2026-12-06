import { cn } from "@/lib/utils";
import { stageTint } from "@/lib/stage-tints";
import type { Stage } from "@/lib/mock-data";

/**
 * A stage, as a chip.
 *
 * These used to be nine different hues — pink for review, purple for
 * production, amber for sampling. Under the redesign handoff colour
 * means one of three things and nothing else: blue is where you are,
 * green is done, red is a problem. A stage is none of those; it is a
 * position in a line, and painting sampling amber made a perfectly
 * normal step look like a fault.
 *
 * So the chip itself is neutral and carries a dot tinted along the same
 * cool ramp the dashboard's stage bar uses. The position still reads at
 * a glance, it matches the bar on the dashboard, and the word is always
 * there for anyone the colour does not reach.
 *
 * The ramp itself lives in lib/stage-tints.ts — it was copied into four
 * files and they had already drifted.
 */

const STAGE_LABELS: Record<Stage, string> = {
  brief: "Concept",
  pattern: "Pattern",
  sourcing: "Sourcing",
  sampling: "Sampling",
  review: "Review",
  approved: "Approved",
  revision: "Revision",
  production: "Production",
  qc: "QC",
  shipped: "Shipped",
};

interface Props {
  stage: Stage;
  className?: string;
}

export function StatusBadge({ stage, className }: Props) {
  const label = STAGE_LABELS[stage] ?? String(stage);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full bg-[var(--sa-chip)] px-2 py-0.5",
        "text-[11px] leading-none font-medium whitespace-nowrap text-[var(--sa-text-secondary)]",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="h-1.5 w-1.5 shrink-0 rounded-full"
        style={{ background: stageTint(stage) }}
      />
      {label}
    </span>
  );
}

/**
 * A sample's status.
 *
 * This one is a status, so it does take the three colours: in the post
 * is simply in progress, approved is green, and rejected is the one
 * red. Nothing here is amber.
 */
export function SampleStatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    sent: "bg-[var(--sa-selected)] text-[var(--sa-selected-text)]",
    in_transit: "bg-[var(--sa-chip)] text-[var(--sa-text-secondary)]",
    received: "bg-[var(--sa-selected)] text-[var(--sa-selected-text)]",
    approved: "bg-[var(--sa-success-bg)] text-[var(--sa-success)]",
    rejected: "bg-[var(--sa-warning)] text-white dark:text-[#1C1C1E]",
  };
  const label = status.replace("_", " ").replace(/\b\w/g, (c) => c.toUpperCase());
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] leading-none font-medium whitespace-nowrap",
        map[status] ?? "bg-[var(--sa-chip)] text-[var(--sa-text-secondary)]",
      )}
    >
      {label}
    </span>
  );
}
