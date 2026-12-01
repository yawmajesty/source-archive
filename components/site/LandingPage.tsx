import "@/app/_site/site.css";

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
 * Shown at / to anyone not signed in. Everything is a server component
 * except the five pieces that genuinely need the browser: the nav, the
 * process deck, the two carousels and the scroll-lit headline.
 *
 * `data-site` is the scope for the landing palette. It also walls the
 * page off from the app's dark mode, which lives on <html> and would
 * otherwise follow a visitor out of the backend onto the marketing site.
 */
export function LandingPage() {
  return (
    <div data-site>
      <RevealRoot />
      <SiteNav />
      <Hero />
      <WhoWeWorkWith />
      <Services />
      <ProcessDeck />
      <PlatformShowcase />
      <WorkCarousel />
      <WhyUs />
      <Testimonials />
      <FaqSection />
      <ClosingCta />
      <SiteFooter />
    </div>
  );
}
