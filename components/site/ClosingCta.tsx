import Link from "next/link";
import { BRAND, BRAND_ASSETS_READY, BRIEF_URL, CLOSING_STEPS, GARMENTS } from "@/lib/site-content";
import { Arrow, StickerPill } from "./Primitives";

/**
 * The closing ask.
 *
 * The garment marquee is the list doubled and translated by half its
 * width, which is what makes the loop seamless — the second copy is
 * decorative repetition, so the whole strip is hidden from screen
 * readers rather than read out twice.
 */
export function ClosingCta() {
  return (
    <section className="st-panel st-cta bg-[var(--st-blue)] text-[var(--st-bg)]">
      <div className="relative mx-auto flex max-w-[1200px] flex-col items-center gap-8 text-center">
        <StickerPill
          bg="var(--st-bg)"
          fg="var(--st-ink)"
          className="top-1 left-[1%] rotate-[-7deg]"
        >
          No tech pack needed
        </StickerPill>
        <StickerPill
          bg="var(--st-ink)"
          fg="var(--st-bg)"
          className="top-24 right-0 rotate-[6deg]"
        >
          White label from 20 pieces
        </StickerPill>

        {BRAND_ASSETS_READY && (
          <img src={BRAND.markOffwhite} alt="" className="block h-auto w-[72px]" />
        )}

        <h2 className="max-w-[1100px] font-[family-name:var(--st-display)] text-[clamp(44px,9vw,132px)] leading-[0.98] font-bold">
          Tell us what you want to make
        </h2>

        <div className="st-mq-wrap self-stretch overflow-hidden" aria-hidden="true">
          <div className="st-mq">
            {[...GARMENTS, ...GARMENTS].map((g, i) => (
              <span key={i}>{g}</span>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap justify-center gap-x-10 gap-y-3 font-[family-name:var(--st-mono)] text-[13px] tracking-[0.04em] uppercase">
          {CLOSING_STEPS.map((s) => (
            <span key={s}>{s}</span>
          ))}
        </div>

        <Link
          href={BRIEF_URL}
          className="inline-flex items-center gap-3.5 rounded-full bg-[var(--st-bg)] px-9 py-[22px] text-[20px] font-bold text-[var(--st-ink)] no-underline"
        >
          Brief a project
          <Arrow direction="next" size={20} />
        </Link>

        <p className="max-w-[460px] text-[16px] leading-[1.5]">
          It takes a few minutes, and it gives us what we need to come back with a real answer on
          scope, cost and timing.
        </p>
      </div>
    </section>
  );
}
