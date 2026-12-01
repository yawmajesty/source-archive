import { BRIEF_URL, FAQS, FAQ_IMAGE } from "@/lib/site-content";
import { Frame, PillLink, SectionStrip } from "./Primitives";

/**
 * The questions we get asked before anyone gets in touch.
 *
 * Native `<details>`, so it opens without JavaScript, is keyboard
 * operable for free and is announced correctly by a screen reader.
 * The numbering, the +/× and the hover indent are drawn in site.css.
 */
export function FaqSection() {
  return (
    <section id="faq" className="st-sec st-sec-nt">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-8">
        <SectionStrip label="FAQ" number="07" />

        <div className="flex flex-wrap gap-x-16 gap-y-10">
          <div className="flex flex-1 basis-[300px] flex-col items-start gap-5">
            <h2 className="font-[family-name:var(--st-display)] text-[clamp(34px,4.4vw,60px)] leading-none font-bold">
              Before you get in touch
            </h2>
            <p className="max-w-[360px] text-[17px] leading-[1.55] text-[var(--st-muted)]">
              The questions we hear most. If yours is not here, put it in your brief and we will
              answer it directly.
            </p>

            <div className="h-[260px] w-full max-w-[400px] overflow-hidden rounded-[18px] bg-[var(--st-char)]">
              <Frame image={FAQ_IMAGE} labelClassName="text-[var(--st-dim)]" />
            </div>

            <PillLink href={BRIEF_URL} variant="blue">
              Brief a project
            </PillLink>
          </div>

          <div className="st-faqs flex flex-2 basis-[520px] flex-col">
            {FAQS.map((f, i) => (
              <details
                key={f.q}
                className={`st-faq border-t border-[var(--st-ink)] ${
                  i === FAQS.length - 1 ? "border-b" : ""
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
