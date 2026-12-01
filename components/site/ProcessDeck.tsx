"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import type { SiteContent } from "@/lib/site-content";
import { SectionStrip } from "./Primitives";

/**
 * The stages, as a deck of cards that deals itself as you scroll.
 *
 * The stage advances with scroll position until the visitor picks one
 * from the list, at which point scrolling stops overriding them —
 * having a control taken back off you the moment you use it is the
 * thing that makes this pattern feel broken.
 *
 * On a phone the whole deck becomes a swipeable row and the stage list
 * disappears, which is site.css's job; the transforms set here are
 * overridden there so the cards sit flat.
 */
export function ProcessDeck({ content }: { content: SiteContent }) {
  const stages = content.process;
  const [stage, setStage] = useState(0);
  const [manual, setManual] = useState(false);
  const deckRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (manual) return;
    const deck = deckRef.current;
    if (!deck || stages.length === 0) return;

    const onScroll = () => {
      const r = deck.getBoundingClientRect();
      const progress = Math.max(
        0,
        Math.min(0.999, (window.innerHeight * 0.72 - r.top) / (window.innerHeight * 0.8)),
      );
      setStage(Math.floor(progress * stages.length));
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [manual, stages.length]);

  const total = String(stages.length).padStart(2, "0");

  return (
    <section id="process" className="st-panel bg-[var(--st-navy)] text-[var(--st-bg)]">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-8">
        <SectionStrip label={content.processLabel} number="03" tone="light" />

        <div className="flex flex-wrap items-center gap-x-[72px] gap-y-8">
          <div className="flex flex-1 basis-[340px] flex-col gap-7">
            <h2 className="text-[clamp(34px,4.2vw,56px)] leading-none font-bold tracking-[-0.035em]">
              {content.processHeading}
            </h2>

            <div className="st-plist flex flex-col border-b border-[rgb(239_237_234/0.28)]">
              {stages.map((s, i) => (
                <button
                  key={i}
                  type="button"
                  className={cn("st-pbtn", i === stage && "is-on")}
                  aria-current={i === stage}
                  onClick={() => {
                    setManual(true);
                    setStage(i);
                  }}
                >
                  <span>{s.n}</span>
                  <span>{s.title}</span>
                </button>
              ))}
            </div>

            <p className="st-phint font-[family-name:var(--st-mono)] text-[12px] tracking-[0.04em] text-[var(--st-peri)] uppercase">
              {content.processHint}
            </p>
          </div>

          <div ref={deckRef} className="st-deck min-w-0 flex-1 basis-[420px]">
            {stages.map((s, i) => {
              const offset = i - stage;
              return (
                <div
                  key={i}
                  className="st-pd"
                  style={{
                    background: s.bg,
                    color: s.fg,
                    // Behind the current card they stack and shrink; the
                    // one just passed lifts away rather than vanishing.
                    transform:
                      offset < 0
                        ? "translateY(-64px) scale(1.03)"
                        : `translateY(${offset * 22}px) scale(${1 - offset * 0.06})`,
                    zIndex: offset < 0 ? 0 : 10 - offset,
                    opacity: offset < 0 || offset > 3 ? 0 : 1,
                    pointerEvents: offset === 0 ? "auto" : "none",
                  }}
                >
                  <p className="font-[family-name:var(--st-mono)] text-[12px] tracking-[0.04em] uppercase">
                    Stage {s.n} of {total}
                  </p>
                  <div className="flex flex-col gap-3">
                    <p className="font-[family-name:var(--st-display)] text-[72px] leading-[0.9] font-bold">
                      {s.n}
                    </p>
                    <h3 className="text-[30px] font-bold tracking-[-0.02em]">{s.title}</h3>
                    <p className="max-w-[460px] text-[17px] leading-[1.5]">{s.body}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
