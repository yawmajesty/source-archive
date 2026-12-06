import { stageLabel, type Stage } from "@/lib/brand-catalog";
import { cn } from "@/lib/utils";

/**
 * A stage, as a chip.
 *
 * Under the redesign handoff colour says one of three things: blue is
 * where you are, green is done, red is a problem. A stage is none of
 * those — it is a position in a line — and the old rules painted
 * sampling and quality check amber, which made two perfectly ordinary
 * steps look like faults.
 *
 * So the chip is neutral and carries a dot tinted along the same cool
 * ramp as the dashboard's stage bar. The order still reads at a
 * glance, it matches the bar on the dashboard, and the word is there
 * for anyone the colour does not reach.
 */
const STAGE_TINT: Record<Stage, string> = {
  concept:                 "#C2CCDC",
  design:                  "#AEBED9",
  tech_pack:               "#99AFD6",
  sampling:                "#84A0D3",
  approved_for_production: "#6F91D1",
  in_production:           "#4F7CCE",
  quality_check:           "#2460CF",
  shipped:                 "#1E55A8",
  delivered:               "#1B7F45",
};

export function StageBadge({ stage, size = "sm" }: { stage: Stage; size?: "sm" | "xs" }) {
  const dims = size === "xs" ? "gap-1 px-1.5 py-0.5 text-[9px]" : "gap-1.5 px-2 py-0.5 text-[10px]";
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full bg-[var(--sa-chip)] font-medium leading-none whitespace-nowrap text-[var(--sa-text-secondary)]",
        dims,
      )}
    >
      <span
        aria-hidden="true"
        className="h-1.5 w-1.5 shrink-0 rounded-full"
        style={{ background: STAGE_TINT[stage] ?? "var(--sa-text-tertiary)" }}
      />
      {stageLabel(stage)}
    </span>
  );
}
