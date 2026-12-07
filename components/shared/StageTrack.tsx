"use client";

import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { stageTint } from "@/lib/stage-tints";
import { stagesForProduct } from "@/lib/stages";
import type { Stage } from "@/lib/mock-data";

/**
 * The legacy seven, kept for callers that only know a stored stage
 * string and have no product to ask — the client page's roll-up of a
 * whole collection, which has no single set of optional phases.
 */
const LEGACY_STAGES: Stage[] = ["brief", "sourcing", "sampling", "approved", "production", "qc", "shipped"];

const STAGE_LABELS: Record<string, string> = {
  brief: "Concept",
  design: "Design",
  techpack: "Tech pack",
  pattern: "Pattern",
  sourcing: "Sourcing",
  sampling: "Sampling",
  review: "Review",
  approved: "Approved",
  revision: "Revision",
  production: "Production",
  qc: "QC",
  shipped: "Complete",
};

interface Props {
  currentStage: Stage;
  animated?: boolean;
  showLabels?: boolean;
  size?: "sm" | "md";
  /**
   * The product's own optional phases. Given, the bar draws the same
   * list the Stage card offers — up to nine steps with Design and Tech
   * pack in place. Omitted, it falls back to the legacy seven.
   *
   * These disagreed on the product page: the bar said Sourcing, QC and
   * Shipped while the card beside it said Pattern making, Revision
   * sample and Item complete, which is two different answers to where
   * a style is, a hand's width apart.
   */
  phases?: { needs_design?: boolean | null; needs_techpack?: boolean | null };
  /** A line under each label — "Done 28 Oct", "Round 2 due 12 Dec". */
  dates?: Record<string, string>;
}

/**
 * Where a style is, drawn across the top of its page.
 *
 * Every segment wears its own colour from the stage ramp — pale at the
 * brief, deep blue through production, green once it has shipped — so
 * the bar reads as a journey rather than a progress meter. The track
 * used to be gold, which the handoff rules out: amber is reserved for
 * nothing at all, and a stage is a position, not a warning.
 *
 * The stage it is on is the only segment with a label in full contrast;
 * everything ahead is a pale rail, so you can see at a glance how much
 * of the run is still to come.
 */
export function StageTrack({
  currentStage, animated = true, showLabels = false, size = "md", phases, dates,
}: Props) {
  const STAGES: string[] = phases
    ? stagesForProduct(phases).map((s) => s.id)
    : LEGACY_STAGES;
  const currentIndex = STAGES.indexOf(currentStage);

  return (
    <div className="flex flex-col gap-1.5">
      <div className={cn("flex gap-1", size === "sm" ? "h-1.5" : "h-2")}>
        {STAGES.map((stage, i) => {
          const reached = currentIndex >= 0 && i <= currentIndex;
          return (
            <motion.div
              key={stage}
              className="flex-1 rounded-full"
              style={{
                backgroundColor: reached ? stageTint(stage as Stage) : "var(--sa-chip)",
                // The stage it is on is the one you should find first.
                boxShadow: i === currentIndex ? "0 0 0 2.5px var(--sa-selected)" : undefined,
              }}
              initial={animated ? { scaleX: 0, transformOrigin: "left" } : false}
              animate={{ scaleX: 1 }}
              transition={{
                delay: animated ? i * 0.07 : 0,
                duration: 0.5,
                ease: [0.25, 0.46, 0.45, 0.94],
              }}
              title={STAGE_LABELS[stage]}
            />
          );
        })}
      </div>
      {/* Seven labels do not fit across a 390px screen without colliding,
          and three-letter stumps help nobody. On a phone the bar keeps
          its colours and one line says where you are. */}
      {showLabels && (
        <p className="text-[11.5px] text-[var(--sa-text-secondary)] sm:hidden">
          <span className="font-semibold text-[var(--sa-text-primary)]">
            {STAGE_LABELS[currentStage] ?? currentStage}
          </span>
          {currentIndex >= 0 && (
            <span className="sa-nums text-[var(--sa-text-tertiary)]">
              {" "}· step {currentIndex + 1} of {STAGES.length}
            </span>
          )}
        </p>
      )}
      {showLabels && (
        <div className="hidden gap-1 sm:flex">
          {STAGES.map((stage, i) => (
            <div
              key={stage}
              className={cn(
                "min-w-0 flex-1 truncate text-center text-[10.5px] leading-none",
                i === currentIndex
                  ? "font-semibold text-[var(--sa-text-primary)]"
                  : i < currentIndex
                    ? "text-[var(--sa-text-secondary)]"
                    : "text-[var(--sa-text-tertiary)]",
              )}
            >
              <span className="block truncate">{STAGE_LABELS[stage] ?? stage}</span>
              {dates?.[stage] ? (
                <span className="mt-0.5 block truncate text-[10px] font-normal text-[var(--sa-text-tertiary)]">
                  {dates[stage]}
                </span>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
