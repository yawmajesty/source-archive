import { SERVICES } from "@/lib/site-content";
import { Frame, SectionHeading, SectionStrip } from "./Primitives";

/**
 * The six things we do.
 *
 * Each card hides a photograph above its top edge that flips into view
 * on hover, in the notched tag shape the brand uses — that clip-path
 * and the whole choreography live in site.css. `focus-within` is in
 * there too, so the image also appears for anyone tabbing through
 * rather than pointing.
 */
export function Services() {
  return (
    <section id="services" className="st-sec">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-8">
        <SectionStrip label="Services" number="02" />

        <div className="flex flex-wrap items-end justify-between gap-6">
          <SectionHeading className="max-w-[720px]">
            Everything between the idea and the delivery.
          </SectionHeading>
          <p className="max-w-[380px] text-[17px] leading-[1.55] text-[var(--st-muted)]">
            Take the full service, or bring us in at the stage where you need help. Either way, one
            team stays with your product the whole way through.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          {SERVICES.map((s) => (
            <div
              key={s.n}
              className="st-svc st-rv flex flex-1 basis-[320px] flex-col justify-end gap-3.5 rounded-[18px] bg-[var(--st-sand)] p-7"
            >
              <div className="st-svc-img bg-[var(--st-char)]">
                <Frame
                  image={s.image}
                  labelClassName="text-[var(--st-dim)]"
                  className="text-[11px]"
                />
              </div>

              <p className="font-[family-name:var(--st-mono)] text-[13px] text-[var(--st-blue)]">
                [{s.n}]
              </p>
              <h3 className="text-[24px] font-bold tracking-[-0.02em]">{s.title}</h3>
              <p className="text-[16px] leading-[1.55] text-[var(--st-muted)]">{s.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
