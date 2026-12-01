"use client";

import { useRef } from "react";
import Link from "next/link";
import { WORK } from "@/lib/site-content";
import { ArrowButton, Frame, SectionHeading, SectionStrip } from "./Primitives";

/** One tile plus the gap, so the arrows advance by exactly one project. */
const TILE_STEP = 396;

/**
 * Selected work, as a row you can drag, swipe or step through.
 *
 * The track bleeds off the right edge of the page rather than stopping
 * at the content column, so it reads as continuing rather than ending.
 * Each tile carries its number and a "View project" tag — both drawn
 * in site.css off a CSS counter, so adding a project needs no renumbering.
 */
export function WorkCarousel() {
  const track = useRef<HTMLDivElement>(null);

  const slide = (dir: -1 | 1) =>
    track.current?.scrollBy({ left: dir * TILE_STEP, behavior: "smooth" });

  return (
    <section id="work" className="st-sec">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-8">
        <SectionStrip label="Selected work" number="05" />

        <div className="flex flex-wrap items-end justify-between gap-6">
          <SectionHeading>Products we have taken to market.</SectionHeading>
          <div className="flex gap-2">
            <ArrowButton direction="prev" label="Previous projects" onClick={() => slide(-1)} />
            <ArrowButton direction="next" label="Next projects" onClick={() => slide(1)} filled />
          </div>
        </div>

        <div
          ref={track}
          className="st-track st-work mr-[calc(50%-50vw)] flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth pr-[calc(50vw-50%)]"
        >
          {WORK.map((w, i) => (
            <Link
              key={i}
              href={w.href}
              className="st-tile st-rv flex w-[384px] max-w-[82vw] shrink-0 snap-start flex-col overflow-hidden rounded-[18px] bg-[var(--st-sand-2)] no-underline"
            >
              <div className="h-[300px] overflow-hidden bg-[var(--st-sand-3)]">
                <div className="st-ph h-full">
                  <Frame
                    image={w.image}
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
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
