import type { SiteContent } from "@/lib/site-content";
import { Frame, PillLink, SectionStrip } from "./Primitives";

/**
 * The questions we get asked before anyone gets in touch.
 *
 * Native `<details>`, so it opens without JavaScript, is keyboard
 * operable for free and is announced correctly by a screen reader.
 * The numbering, the +/× and the hover indent are drawn in site.css.
 */
export function FaqSection({ content }: { content: SiteContent }) {
  return (
    <section id="faq" className="st-sec st-sec-nt">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-8">
        <SectionStrip label={content.faqLabel} number="07" />

        <div className="flex flex-wrap gap-x-16 gap-y-10">
          <div className="flex flex-1 basis-[300px] flex-col items-start gap-5">
            <h2 className="font-[family-name:var(--st-display)] text-[clamp(34px,4.4vw,60px)] leading-none font-bold">
              {content.faqHeading}
            </h2>
            <p className="max-w-[360px] text-[17px] leading-[1.55] text-[var(--st-muted)]">
              {content.faqIntro}
            </p>

            <div className="h-[260px] w-full max-w-[400px] overflow-hidden rounded-[18px] bg-[var(--st-char)]">
              <Frame image={content.faqImage} width={400} labelClassName="text-[var(--st-dim)]" />
            </div>

            <PillLink href={content.briefUrl} variant="blue">
              {content.faqCta}
            </PillLink>
          </div>

          <div className="st-faqs flex flex-2 basis-[520px] flex-col">
            {content.faqs.map((f, i) => (
              <details
                key={i}
                className={`st-faq border-t border-[var(--st-ink)] ${
                  i === content.faqs.length - 1 ? "border-b" : ""
                }`}
              >
                <summary className="flex cursor-pointer items-center justify-between gap-4 py-[22px] text-[20px] font-bold">
                  {f.q}
                  <span className="st-faq-x" aria-hidden="true" />
                </summary>
                <p className="text-[16px] leading-[1.55] text-[var(--st-muted)]">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
