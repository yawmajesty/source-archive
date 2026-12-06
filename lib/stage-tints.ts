// ─────────────────────────────────────────────────────────────
// What colour a stage is — in one place.
//
// This map existed four times over: in the stage badge, in the product
// row's dot, on the collection dashboard and on the project page. They
// had already drifted apart, and three of the four painted sampling and
// quality check amber, which the redesign handoff rules out and which
// made two ordinary steps look like faults.
//
// Under the handoff colour says one of three things — blue is where you
// are, green is done, red is a problem. A stage is none of those; it is
// a position in a line. So a stage never takes a status colour. It gets
// a dot tinted along one cool ramp, pale to the brand blue, ending on
// the success green, and the chip around it stays neutral. The same
// ramp draws the stage bar on the dashboard, so a style reads the same
// everywhere it appears.
//
// The word is always printed beside the dot: colour is never the only
// thing carrying the meaning.
// ─────────────────────────────────────────────────────────────

import type { Stage } from "./mock-data";

export const STAGE_TINT: Record<Stage, string> = {
  brief:      "#C2CCDC",
  pattern:    "#B2C1DA",
  sourcing:   "#A2B6D8",
  sampling:   "#92AAD5",
  review:     "#819ED3",
  approved:   "#7093D1",
  revision:   "#5B81CE",
  production: "#4470CE",
  qc:         "#2460CF",
  shipped:    "#1B7F45",
};

export function stageTint(stage: Stage): string {
  return STAGE_TINT[stage] ?? "var(--sa-text-tertiary)";
}

/** The neutral chip a stage dot sits in. Same on every screen. */
export const STAGE_CHIP =
  "inline-flex items-center gap-1.5 rounded-full bg-[var(--sa-chip)] px-2 py-0.5 " +
  "text-[11px] leading-none font-medium whitespace-nowrap text-[var(--sa-text-secondary)]";
