"use client";

import { useRef, useState } from "react";
import type { SiteContent } from "@/lib/site-content";
import { ArrowButton, Frame, SectionHeading, SectionStrip } from "./Primitives";
import { CaseStudyModal } from "./CaseStudyModal";

/** One tile plus the gap, so the arrows advance by exactly one project. */
const TILE_STEP = 396;

/**
 * Selected work, as a row you can drag, swipe or step through.
 *
 * The track bleeds off the right edge of the page rather than stopping
 * at the content column, so it reads as continuing rather than ending.
 * Each tile carries its number and a "View project" tag — both drawn
 * in site.css off a CSS counter, so adding a project needs no
 * renumbering.
 *
 * A tile is a button, not a link: it opens the case study over the
 * page rather than navigating away.
 */
export function WorkCarousel({ content }: { content: SiteContent }) {
  const track = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<number | null>(null);

  const slide = (dir: -1 | 1) =>
    track.current?.scrollBy({ left: dir * TILE_STEP, behavior: "smooth" });

  return (
    <section id="work" className="st-sec">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-8">
        <SectionStrip label={content.workLabel} number="05" />

        <div className="flex flex-wrap items-end justify-between gap-6">
          <SectionHeading>{content.workHeading}</SectionHeading>
          <div className="flex gap-2">
            <ArrowButton direction="prev" label="Previous projects" onClick={() => slide(-1)} />
            <ArrowButton direction="next" label="Next projects" onClick={() => slide(1)} filled />
          </div>
        </div>

        <div
          ref={track}
          className="st-track st-work mr-[calc(50%-50vw)] flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth pr-[calc(50vw-50%)]"
        >
          {content.work.map((w, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setOpen(i)}
              aria-haspopup="dialog"
              className="st-tile st-rv flex w-[384px] max-w-[82vw] shrink-0 cursor-pointer snap-start flex-col overflow-hidden rounded-[18px] border-0 bg-[var(--st-sand-2)] p-0 text-left"
            >
              <div className="h-[300px] w-full overflow-hidden bg-[var(--st-sand-3)]">
                <div className="st-ph h-full">
                  <Frame
                    image={w.cover}
                    width={384}
                    labelClassName="text-[var(--st-muted-2)]"
                    className="text-[13px]"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5 px-[18px] pt-4 pb-[18px]">
                <h3 className="text-[17px] font-bold">{w.client}</h3>
                <p className="font-[family-name:var(--st-mono)] text-[12px] text-[var(--st-muted)]">
                  {w.meta}
                </p>
              </div>
            </button>
          ))}
        </div>
      </div>

      {open !== null && content.work[open] && (
        <CaseStudyModal
          project={content.work[open]}
          index={open}
          total={content.work.length}
          briefUrl={content.briefUrl}
          onClose={() => setOpen(null)}
        />
      )}
    </section>
  );
}
