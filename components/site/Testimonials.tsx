"use client";

import { useRef } from "react";
import { BRAND, BRAND_ASSETS_READY, TESTIMONIALS } from "@/lib/site-content";
import { ArrowButton, Frame, MonoLabel } from "./Primitives";

/**
 * What clients say, one at a time.
 *
 * A full-width snap carousel rather than a stack, because three quotes
 * shown together stop being read. The arrows move by the track's own
 * width, so the step is always exactly one quote at any screen size.
 */
export function Testimonials() {
  const track = useRef<HTMLDivElement>(null);

  const slide = (dir: -1 | 1) =>
    track.current?.scrollBy({ left: dir * track.current.clientWidth, behavior: "smooth" });

  return (
    <section className="st-panel st-panel-gap bg-[var(--st-sand)]">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            {BRAND_ASSETS_READY && (
              <img src={BRAND.markBlue} alt="" className="block h-auto w-11" />
            )}
            <MonoLabel>In their words</MonoLabel>
          </div>
          <div className="flex gap-2">
            <ArrowButton direction="prev" label="Previous testimonial" onClick={() => slide(-1)} />
            <ArrowButton direction="next" label="Next testimonial" onClick={() => slide(1)} filled />
          </div>
        </div>

        <div
          ref={track}
          className="st-track flex snap-x snap-mandatory gap-6 overflow-x-auto scroll-smooth"
        >
          {TESTIMONIALS.map((t, i) => (
            <div
              key={i}
              className="flex w-full shrink-0 snap-start flex-wrap items-center gap-x-16 gap-y-8"
            >
              <div
                className="h-[292px] w-[340px] max-w-full shrink-0 overflow-hidden rounded-[18px] text-[var(--st-bg)]"
                style={{ background: t.bg }}
              >
                <Frame image={t.image} className="text-[12px]" />
              </div>

              <div className="flex min-w-0 flex-1 basis-[420px] flex-col gap-7">
                <p className="text-[clamp(24px,3vw,42px)] leading-[1.12] font-bold tracking-[-0.03em]">
                  {t.quote}
                </p>
                <div className="flex items-center gap-3.5">
                  <span
                    aria-hidden="true"
                    className="h-12 w-12 shrink-0 rounded-full"
                    style={{ background: t.bg }}
                  />
                  <MonoLabel className="text-[var(--st-muted)]">
                    {t.attribution} / {String(i + 1).padStart(2, "0")} of{" "}
                    {String(TESTIMONIALS.length).padStart(2, "0")}
                  </MonoLabel>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
