"use client";

import { useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { changeProductStage, confirmProductStage } from "./stage-actions";
import { setProductPhases } from "./techpack-actions";
import { STAGE_LABEL, stagesForProduct } from "@/lib/stages";
import { Panel, PanelHeader, Switch } from "@/components/surface";
import { cn } from "@/lib/utils";

/**
 * The designer's stage control, in the product page's right rail.
 *
 * Every move is recorded with who moved it and why, and reaches the client
 * portal — so this is the one control that turns internal progress into
 * something the client can see without anyone writing an update by hand.
 *
 * The handoff draws it as a numbered vertical list with the stage it is
 * on carried in a filled capsule: a position on a track, not a status
 * badge. A stage behind the current one keeps its number slot but wears
 * a tick, so you can see how far along a style is without reading.
 */
export function StageSelector({ productId, stage, canChange, needsDesign, needsTechpack }: {
  productId: string;
  stage: string;
  canChange: boolean;
  /** Which optional phases this product opted into. */
  needsDesign?: boolean;
  needsTechpack?: boolean;
}) {
  // The two optional phases live here rather than in their own card.
  // They are the only thing that changes what this list contains, and
  // keeping them in a separate panel meant switching one on and
  // watching a list somewhere else grow a step — with two components
  // holding their own copy of the same flag, which went out of step
  // the moment either was toggled.
  const [design, setDesign] = useState(Boolean(needsDesign));
  const [techpack, setTechpack] = useState(Boolean(needsTechpack));
  const [phaseError, setPhaseError] = useState<string | null>(null);

  async function togglePhase(which: "design" | "techpack", next: boolean) {
    setPhaseError(null);
    if (which === "design") setDesign(next); else setTechpack(next);
    const res = await setProductPhases(
      productId,
      which === "design" ? { needs_design: next } : { needs_techpack: next },
    );
    if (!res.success) {
      setPhaseError(res.error);
      // Put the switch back, or it claims something that did not happen.
      if (which === "design") setDesign(!next); else setTechpack(!next);
    }
  }

  // A product cannot be moved into a phase it never signed up for, so the
  // list it offers is the product's own, not the canonical one.
  const stages = stagesForProduct({ needs_design: design, needs_techpack: techpack });
  const [current, setCurrent] = useState(stage);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [justMoved, setJustMoved] = useState(false);
  const [justConfirmed, setJustConfirmed] = useState(false);

  async function move(to: string) {
    if (busy) return;
    // Pressing the stage it is already in means "it is still here", which
    // is worth recording: until somebody does, the daily check-in email
    // has no date to show for this style.
    if (to === current) return confirmStillHere();
    setBusy(to); setError(null);
    const res = await changeProductStage(productId, to);
    if (!res.success) setError(res.error);
    else {
      setCurrent(to);
      setJustMoved(true);
      setTimeout(() => setJustMoved(false), 2500);
    }
    setBusy(null);
  }

  /** Records today against the current stage. The client is not told. */
  async function confirmStillHere() {
    setBusy(current); setError(null);
    const res = await confirmProductStage(productId);
    if (!res.success) setError(res.error);
    else {
      setJustConfirmed(true);
      setTimeout(() => setJustConfirmed(false), 2500);
    }
    setBusy(null);
  }

  const currentIndex = stages.findIndex((s) => s.id === current);
  const flash = justMoved ? "Client can see this" : justConfirmed ? "Noted — still here" : null;

  return (
    <Panel>
      <PanelHeader
        title="Stage"
        count={currentIndex >= 0 ? `${currentIndex + 1}/${stages.length}` : null}
        hint={STAGE_LABEL[current] ?? current}
        right={
          flash && (
            <span className="flex shrink-0 items-center gap-1 rounded-full bg-[var(--sa-success-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--sa-success)]">
              <Check size={11} /> <span className="hidden sm:inline">{flash}</span>
            </span>
          )
        }
      />

      {!canChange ? (
        <p className="px-4 pb-4 text-[12.5px] text-[var(--sa-text-tertiary)]">
          You don&apos;t have permission to change this.
        </p>
      ) : (
        <div className="flex flex-col gap-1 px-2.5 pb-2.5">
          {stages.map((s, i) => {
            const isCurrent = s.id === current;
            const isPast = currentIndex >= 0 && i < currentIndex;
            return (
              <button
                key={s.id}
                onClick={() => move(s.id)}
                disabled={!!busy}
                aria-current={isCurrent ? "step" : undefined}
                title={isCurrent ? `${s.hint} — press again to record that it is still here` : s.hint}
                className={cn(
                  "flex items-center gap-2.5 rounded-full px-2 py-1.5 text-left transition-colors",
                  "focus-visible:ring-2 focus-visible:ring-[var(--sa-accent)] focus-visible:outline-none",
                  "disabled:pointer-events-none disabled:opacity-60",
                  isCurrent
                    ? "bg-[var(--sa-accent)] text-white"
                    : "text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)]",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "sa-nums flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold",
                    isCurrent
                      ? "bg-white/25 text-white"
                      : isPast
                        ? "bg-[var(--sa-success-bg)] text-[var(--sa-success)]"
                        : "bg-[var(--sa-chip)] text-[var(--sa-text-tertiary)]",
                  )}
                >
                  {busy === s.id ? <Loader2 size={10} className="animate-spin" /> : isPast ? <Check size={10} strokeWidth={2.5} /> : i + 1}
                </span>
                <span className="min-w-0 flex-1 truncate text-[12.5px]">{s.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* A stored value from before this list existed still needs showing. */}
      {canChange && currentIndex === -1 && (
        <p className="px-4 pb-3 text-[11.5px] text-[var(--sa-text-tertiary)]">
          Currently <strong>{STAGE_LABEL[current] ?? current}</strong> — pick one above to move it onto the new track.
        </p>
      )}

      {error && <p className="px-4 pb-3 text-[11.5px] text-[var(--sa-warning)]">{error}</p>}

      <div className="flex flex-col gap-2.5 border-t border-[var(--sa-border)] px-4 py-3.5">
        <p className="text-[11px] font-semibold tracking-[0.07em] text-[var(--sa-text-tertiary)] uppercase">
          Extra phases
        </p>
        <p className="text-[12px] text-[var(--sa-text-tertiary)]">
          Switch one on and it joins the bar at the top, making up to nine stages.
        </p>
        <Switch
          checked={design}
          onChange={(next) => togglePhase("design", next)}
          disabled={!canChange}
          label="Design"
          hint="We draw it up."
        />
        <Switch
          checked={techpack}
          onChange={(next) => togglePhase("techpack", next)}
          disabled={!canChange}
          label="Tech pack"
          hint="A spec both sides sign before sampling."
        />
        {phaseError && <p className="text-[11.5px] text-[var(--sa-warning)]">{phaseError}</p>}
      </div>
    </Panel>
  );
}
