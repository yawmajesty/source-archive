import Link from "next/link";
import { BRAND, BRAND_ASSETS_READY, FOOTER_CONTACT, FOOTER_LINKS, FOOTER_TAGLINE } from "@/lib/site-content";

export function SiteFooter() {
  return (
    <footer className="st-panel st-foot bg-[var(--st-ink)] text-[var(--st-bg)]">
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-end justify-between gap-x-12 gap-y-8">
        <div className="flex flex-col gap-4">
          <FooterLockup />
          <p className="font-[family-name:var(--st-mono)] text-[13px] tracking-[0.04em] text-[var(--st-peri)] uppercase">
            {FOOTER_TAGLINE}
          </p>
        </div>

        <div className="flex flex-wrap gap-x-7 gap-y-2 font-[family-name:var(--st-mono)] text-[13px] tracking-[0.04em] uppercase">
          {FOOTER_LINKS.map((l) => (
            <Link key={l.label} href={l.href} className="py-3 no-underline">
              {l.label}
            </Link>
          ))}
          <span className="py-3 text-[var(--st-peri)]">{FOOTER_CONTACT}</span>
        </div>
      </div>
    </footer>
  );
}

/** The lockup, or the name set in type until the PNG lands. */
function FooterLockup() {
  if (!BRAND_ASSETS_READY) {
    return (
      <p className="font-[family-name:var(--st-display)] text-[28px] leading-none font-bold">
        Source Archive
      </p>
    );
  }

  return (
    <img
      src={BRAND.lockupOffwhite}
      alt="Source Archive"
      className="block h-auto w-[200px]"
    />
  );
}
