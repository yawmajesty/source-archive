import "@/app/_site/site.css";

import type { SiteContent } from "@/lib/site-content";
import { ClosingCta } from "./ClosingCta";
import { FaqSection } from "./FaqSection";
import { Hero } from "./Hero";
import { PlatformShowcase } from "./PlatformShowcase";
import { ProcessDeck } from "./ProcessDeck";
import { RevealRoot } from "./RevealRoot";
import { Services } from "./Services";
import { SiteFooter } from "./SiteFooter";
import { SiteNav } from "./SiteNav";
import { Testimonials } from "./Testimonials";
import { WhoWeWorkWith } from "./WhoWeWorkWith";
import { WhyUs } from "./WhyUs";
import { WorkCarousel } from "./WorkCarousel";

/**
 * sourcearchive.studio — the public landing page.
 *
 * Shown at / to anyone not signed in. Every word and picture comes in
 * as `content`, merged from the defaults in lib/site-content.ts and
 * whatever the Website editor has saved, so nothing here needs a
 * deploy to change.
 *
 * Everything is a server component except the six pieces that need the
 * browser: the nav, the process deck, the two carousels, the case
 * study pop-up and the scroll-lit headline.
 *
 * `data-site` is the scope for the landing palette. It also walls the
 * page off from the app's dark mode, which lives on <html> and would
 * otherwise follow a visitor out of the backend onto the marketing site.
 */
export function LandingPage({ content }: { content: SiteContent }) {
  return (
    <div data-site>
      <RevealRoot />
      <SiteNav content={content} />
      <Hero content={content} />
      <WhoWeWorkWith content={content} />
      <Services content={content} />
      <ProcessDeck content={content} />
      <PlatformShowcase content={content} />
      <WorkCarousel content={content} />
      <WhyUs content={content} />
      <Testimonials content={content} />
      <FaqSection content={content} />
      <ClosingCta content={content} />
      <SiteFooter content={content} />
    </div>
  );
}
