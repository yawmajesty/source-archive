import { BRIEF_URL, PLATFORM_FEATURES, PLATFORM_PILLS, PLATFORM_SHOT } from "@/lib/site-content";
import { Frame, PillLink, SectionHeading, SectionStrip, StickerPill } from "./Primitives";

/**
 * The platform, shown as a browser window rising out of a cobalt panel.
 *
 * The window is deliberately cropped at the bottom edge of the panel
 * rather than floating inside it — it reads as a screen you are
 * looking into rather than a screenshot pasted on.
 */
export function PlatformShowcase() {
  return (
    <section id="platform" className="st-sec st-sec-nb">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-8">
        <SectionStrip label="Platform" number="04" />

        <div className="flex flex-wrap items-end justify-between gap-6">
          <SectionHeading className="max-w-[760px]">
            Your product development, in one place.
          </SectionHeading>
          <p className="max-w-[400px] text-[17px] leading-[1.55] text-[var(--st-muted)]">
            Every project runs on our own product development platform. You brief us there, and you
            follow each product there as it moves from design to production.
          </p>
        </div>

        <div className="st-rv relative box-border rounded-[22px] bg-[var(--st-blue)] px-[6%] pt-14">
          {PLATFORM_PILLS.map((p) => (
            <StickerPill key={p.label} bg={p.bg} fg={p.fg} className={p.pos}>
              {p.label}
            </StickerPill>
          ))}

          <div className="st-pf-win flex h-[440px] flex-col overflow-hidden rounded-t-[14px] bg-[var(--st-bg)]">
            <div className="flex items-center gap-2 border-b border-[var(--st-sand-3)] px-4 py-3.5">
              <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-[var(--st-blue)]" />
              <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-[var(--st-peri)]" />
              <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-[var(--st-navy)]" />
              <span className="ml-3 font-[family-name:var(--st-mono)] text-[12px] text-[var(--st-muted)]">
                app.sourcearchive.studio
              </span>
            </div>

            <div className="flex-1 overflow-hidden">
              <Frame
                image={PLATFORM_SHOT}
                labelClassName="text-[var(--st-muted-2)]"
                className="text-[13px]"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          {PLATFORM_FEATURES.map((f) => (
            <div
              key={f.title}
              className="st-rv flex flex-1 basis-[300px] flex-col gap-3 rounded-[18px] bg-[var(--st-sand)] p-7"
            >
              <h3 className="text-[22px] font-bold tracking-[-0.02em]">{f.title}</h3>
              <p className="text-[16px] leading-[1.55] text-[var(--st-muted)]">{f.body}</p>
            </div>
          ))}
        </div>

        <PillLink href={BRIEF_URL} variant="blue" className="self-start">
          Brief a project
        </PillLink>
      </div>
    </section>
  );
}
