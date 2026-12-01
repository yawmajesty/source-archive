import Link from "next/link";
import type { SiteContent } from "@/lib/site-content";
import { Arrow, StickerPill } from "./Primitives";

/**
 * The closing ask.
 *
 * The garment marquee is the list doubled and translated by half its
 * width, which is what makes the loop seamless — the second copy is
 * decorative repetition, so the whole strip is hidden from screen
 * readers rather than read out twice.
 */
export function ClosingCta({ content }: { content: SiteContent }) {
  return (
    <section className="st-panel st-cta bg-[var(--st-blue)] text-[var(--st-bg)]">
      <div className="relative mx-auto flex max-w-[1200px] flex-col items-center gap-8 text-center">
        {content.ctaPills.map((p, i) => (
          <StickerPill key={i} bg={p.bg} fg={p.fg} className={p.pos}>
            {p.label}
          </StickerPill>
        ))}

        {content.brandAssetsReady && (
          <img src={content.brand.markOffwhite} alt="" className="block h-auto w-[72px]" />
        )}

        <h2 className="max-w-[1100px] font-[family-name:var(--st-display)] text-[clamp(44px,9vw,132px)] leading-[0.98] font-bold">
          {content.ctaHeading}
        </h2>

        <div className="st-mq-wrap self-stretch overflow-hidden" aria-hidden="true">
          <div className="st-mq">
            {[...content.garments, ...content.garments].map((g, i) => (
              <span key={i}>{g}</span>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap justify-center gap-x-10 gap-y-3 font-[family-name:var(--st-mono)] text-[13px] tracking-[0.04em] uppercase">
          {content.closingSteps.map((s, i) => (
            <span key={i}>{s}</span>
          ))}
        </div>

        <Link
          href={content.briefUrl}
          className="inline-flex items-center gap-3.5 rounded-full bg-[var(--st-bg)] px-9 py-[22px] text-[20px] font-bold text-[var(--st-ink)] no-underline"
        >
          {content.ctaButton}
          <Arrow direction="next" size={20} />
        </Link>

        <p className="max-w-[460px] text-[16px] leading-[1.5]">{content.ctaFootnote}</p>
      </div>
    </section>
  );
}
