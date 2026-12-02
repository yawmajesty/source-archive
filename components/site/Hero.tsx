import Link from "next/link";
import { hasImage, type SiteContent } from "@/lib/site-content";
import { imageUrl as sizedImage } from "@/lib/image-url";
import { PillLink, frameLabel } from "./Primitives";

/**
 * The hero: a full-bleed image or film with the headline in a scrim at
 * the bottom.
 *
 * The two buttons sit beside the headline on a desktop and move to
 * their own row below the hero on a phone. Both sets are rendered and
 * site.css chooses — one is always hidden, so they never both show.
 */
export function Hero({ content }: { content: SiteContent }) {
  const { hero, briefUrl } = content;

  return (
    <>
      <div
        id="top"
        className="st-hero relative mx-3 mt-3 flex min-h-[760px] flex-col justify-end overflow-hidden rounded-[22px] bg-[var(--st-char)] px-7 pt-[120px] pb-8 text-[var(--st-bg)]"
      >
        {hasImage(hero.image) ? (
          <img
            src={sizedImage(hero.image.src, 1600)}
            alt=""
            fetchPriority="high"
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <p className="absolute inset-x-6 top-[44%] text-center font-[family-name:var(--st-mono)] text-[13px] tracking-[0.04em] text-[var(--st-dim)] uppercase">
            {frameLabel(hero.image.label)}
          </p>
        )}

        {/* Keeps the headline legible whatever the photograph turns out to be. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-[rgb(20_20_20/0.78)] to-transparent"
        />

        <div className="relative mx-auto flex w-full max-w-[1200px] flex-wrap items-end justify-between gap-x-12 gap-y-7">
          <div className="flex max-w-[640px] flex-1 basis-[420px] flex-col gap-4">
            <h1 className="font-[family-name:var(--st-display)] text-[clamp(26px,3.2vw,44px)] leading-[1.05] font-bold">
              {hero.heading}
            </h1>
            <p className="text-[17px] leading-[1.5]">{hero.body}</p>
          </div>

          <div className="st-hero-cta flex flex-wrap gap-2.5">
            <PillLink href={briefUrl} variant="light">
              {hero.ctaPrimary}
            </PillLink>
            <PillLink href="#platform" variant="outline">
              {hero.ctaSecondary}
            </PillLink>
          </div>
        </div>
      </div>

      {/* Phone only. */}
      <div className="st-mob-cta gap-2 px-4 pt-3">
        <Link
          href={briefUrl}
          className="flex-1 rounded-full bg-[var(--st-blue)] px-3 py-[17px] text-center text-[15px] font-bold text-[var(--st-bg)] no-underline"
        >
          {hero.ctaPrimary}
        </Link>
        <Link
          href="#platform"
          className="flex-1 rounded-full border border-[var(--st-ink)] px-3 py-4 text-center text-[15px] font-bold text-[var(--st-ink)] no-underline"
        >
          {hero.ctaSecondary}
        </Link>
      </div>
    </>
  );
}
