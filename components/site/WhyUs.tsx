import { WAYS_TO_WORK, WHY_FACTS, WHY_HEADLINE } from "@/lib/site-content";
import { Frame, SectionStrip, StickerPill } from "./Primitives";
import { WhyHeadline } from "./WhyHeadline";

/**
 * Why us, and the two ways in.
 *
 * One black panel carrying both: the argument, then the two commercial
 * routes. Keeping them together matters — the minimums are the first
 * thing most visitors want after being told why we are good, and
 * putting them on their own would read as a pricing page.
 */
export function WhyUs() {
  return (
    <section className="st-panel bg-[var(--st-ink)] text-[var(--st-bg)]">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-8">
        <SectionStrip label="Why Source Archive" number="06" tone="periwinkle" />

        <div className="flex flex-wrap gap-x-16 gap-y-8">
          <div className="relative flex flex-1 basis-full flex-col gap-8">
            <StickerPill
              bg="var(--st-blue)"
              fg="var(--st-bg)"
              className="top-[-18px] right-[4%] rotate-[6deg]"
            >
              Vetted factories
            </StickerPill>

            <WhyHeadline lines={WHY_HEADLINE} />

            <div className="st-why-facts flex flex-wrap gap-x-8">
              {WHY_FACTS.map((f) => (
                <div
                  key={f.title}
                  className="flex flex-col gap-2 border-t border-[var(--st-line-dark)] py-5"
                >
                  <h3 className="text-[19px] font-bold">{f.title}</h3>
                  <p className="text-[16px] leading-[1.55] text-[var(--st-dim)]">{f.body}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="st-ways flex flex-1 basis-full flex-wrap gap-3">
            <p className="font-[family-name:var(--st-mono)] text-[13px] tracking-[0.04em] text-[var(--st-peri)] uppercase">
              Two ways to work with us
            </p>

            {WAYS_TO_WORK.map((w) => (
              <div
                key={w.title}
                className="flex flex-col gap-3.5 bg-[var(--st-bg)] p-8 text-[var(--st-ink)]"
              >
                <div
                  className="st-ways-img -mx-8 -mt-8 mb-2.5 h-[320px]"
                  style={{ background: w.frameBg }}
                >
                  <Frame image={w.image} labelClassName="text-[var(--st-dim)]" />
                </div>

                <h3 className="text-[26px] font-bold tracking-[-0.02em]">{w.title}</h3>
                <p className="text-[16px] leading-[1.55] text-[var(--st-muted)]">{w.body}</p>
                <p className="font-[family-name:var(--st-mono)] text-[13px] text-[var(--st-blue)]">
                  {w.note}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
