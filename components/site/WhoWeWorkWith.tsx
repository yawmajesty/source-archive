import { hasImage, type SiteContent } from "@/lib/site-content";
import { imageUrl as sizedImage } from "@/lib/image-url";
import { SectionStrip, frameLabel } from "./Primitives";

/**
 * Brands / Influencers / Companies.
 *
 * Cards that share the row. Whichever one you point at grows and opens
 * its description; with the cursor elsewhere the first is the one left
 * open, so the section is never sitting closed. On a phone, and
 * anywhere without hover, all of them are simply open — site.css
 * handles that, since a description you cannot reach is worse than no
 * animation at all.
 */
export function WhoWeWorkWith({ content }: { content: SiteContent }) {
  return (
    <section className="st-sec st-sec-nb">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-8">
        <SectionStrip label={content.whoLabel} number="01" />

        <div className="st-who flex flex-wrap gap-3">
          {content.audiences.map((a, i) => (
            <div
              key={i}
              className="st-who-card st-rv relative flex h-[440px] flex-col justify-between gap-6 overflow-hidden rounded-[18px] p-6 text-[var(--st-bg)]"
              style={{ background: a.bg }}
            >
              {hasImage(a.image) && (
                <>
                  <img
                    src={sizedImage(a.image.src, 600)}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                  {/* The copy sits on the photograph, so it needs its own floor. */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-[rgb(20_20_20/0.72)] to-transparent"
                  />
                </>
              )}

              <div className="relative flex justify-between gap-3 font-[family-name:var(--st-mono)] text-[12px] tracking-[0.04em] uppercase">
                <span>{a.n}</span>
                {!hasImage(a.image) && <span>{frameLabel(a.image.label)}</span>}
              </div>

              <div className="relative flex flex-col gap-3">
                <h3 className="font-[family-name:var(--st-display)] text-[38px] leading-none font-bold">
                  {a.title}
                </h3>
                <p className="st-who-desc text-[16px] leading-[1.5]">{a.body}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
