import { sampleStatusLabel, type SampleStatus } from "@/lib/brand-sampling";
import { cn } from "@/lib/utils";

// A sample's status is a real status, so it does take the three
// colours: in flight is blue, settled is green, and only a sample sent
// back to be redone is the one red.
const STYLES: Record<SampleStatus, string> = {
  requested:       "bg-[var(--sa-chip)] text-[var(--sa-text-secondary)]",
  in_progress:     "bg-[var(--sa-selected)] text-[var(--sa-selected-text)]",
  shipped:         "bg-[var(--sa-selected)] text-[var(--sa-selected-text)]",
  received:        "bg-[var(--sa-selected)] text-[var(--sa-selected-text)]",
  under_review:    "bg-[var(--sa-chip)] text-[var(--sa-text-secondary)]",
  approved:        "bg-[var(--sa-success-bg)] text-[var(--sa-success)]",
  rejected_revise: "bg-[var(--sa-warning)] text-white dark:text-[#1C1C1E]",
};

export function SampleStatusBadge({ status, size = "sm" }: { status: SampleStatus; size?: "sm" | "xs" }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full font-medium leading-none whitespace-nowrap",
        size === "xs" ? "px-1.5 py-0.5 text-[9px]" : "px-2 py-0.5 text-[10px]",
        STYLES[status],
      )}
    >
      {sampleStatusLabel(status)}
    </span>
  );
}
