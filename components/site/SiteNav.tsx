"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { BRAND, BRAND_ASSETS_READY, BRIEF_URL, NAV_LINKS } from "@/lib/site-content";

/**
 * The floating pill navigation.
 *
 * Sticky inside a zero-height row so it hovers over the hero without
 * reserving space. It lifts slightly once the page has scrolled, and
 * on a phone it collapses to a single + which opens the links as full
 * width rows — the widths are handled in site.css, which owns the
 * 760px breakpoint for the whole page.
 */
export function SiteNav() {
  const [open, setOpen] = useState(false);
  const [lifted, setLifted] = useState(false);

  useEffect(() => {
    const onScroll = () => setLifted(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const linkBase =
    "st-link flex items-center h-11 px-3.5 rounded-full no-underline";

  return (
    <div className="sticky top-7 z-10 flex h-0 justify-center px-3">
      <nav
        id="st-menu"
        className={cn(
          "st-menu flex max-w-full flex-wrap items-center justify-center gap-1 self-start rounded-3xl p-[5px]",
          "border border-[rgb(20_20_20/0.12)] bg-[rgb(239_237_234/0.84)] shadow-[0_6px_24px_rgb(20_20_20/0.12)]",
          "backdrop-blur-[16px]",
          "font-[family-name:var(--st-mono)] text-[12px] tracking-[0.04em] text-[var(--st-ink)] uppercase",
          lifted && "is-lifted",
          open && "is-open",
        )}
      >
        <Link
          href="#top"
          onClick={() => setOpen(false)}
          className="flex h-11 items-center gap-2.5 px-3.5 no-underline"
        >
          <BrandMark />
        </Link>

        <button
          type="button"
          className="st-toggle h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-[var(--st-ink)] p-0 text-[var(--st-bg)]"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          aria-controls="st-menu"
          onClick={() => setOpen((v) => !v)}
        >
          <span className="st-plus" aria-hidden="true" />
        </button>

        {NAV_LINKS.map((l) => (
          <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className={linkBase}>
            {l.label}
          </Link>
        ))}

        <Link
          href={BRIEF_URL}
          className="st-link st-menu-cta flex h-11 items-center justify-center rounded-full bg-[var(--st-blue)] px-[18px] text-[var(--st-bg)] no-underline"
        >
          Brief a project
        </Link>
      </nav>
    </div>
  );
}

/**
 * The mark and wordmark, or the name set in type until the PNGs land.
 *
 * The text stands in for both marks together, so it keeps the mark's
 * slot on a phone where the wordmark alone would be hidden.
 */
function BrandMark() {
  if (!BRAND_ASSETS_READY) {
    return <span className="whitespace-nowrap">Source Archive</span>;
  }

  return (
    <>
      <img src={BRAND.markBlue} alt="" className="block h-5 w-auto" />
      <img
        src={BRAND.wordBlue}
        alt="Source Archive"
        className="st-wordmark block h-[15px] w-auto"
      />
    </>
  );
}
