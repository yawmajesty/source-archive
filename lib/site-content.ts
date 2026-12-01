// ─────────────────────────────────────────────────────────────
// Everything the landing page says, in one file.
//
// The page itself is layout and motion; the words and the picture
// paths live here so they can be changed without touching a single
// component. Anything still in [SQUARE BRACKETS] is a placeholder
// waiting on real content, and the page is built to look right
// either way — a placeholder reads as a labelled empty frame
// rather than a broken one.
//
// Images are plain paths under /public. A null image means "no
// photograph yet": the component draws the labelled frame instead.
// ─────────────────────────────────────────────────────────────

export interface SiteImage {
  /** Path under /public, or null while the photograph is outstanding. */
  src: string | null;
  /** Shown in the empty frame, and used as the alt text once src is set. */
  label: string;
}

/** True once a real photograph has been dropped in. */
export function hasImage(img: SiteImage): img is SiteImage & { src: string } {
  return typeof img.src === "string" && img.src.length > 0;
}

/* ── where the buttons go ──────────────────────────────── */

export const BRIEF_URL = "/brief";

export const NAV_LINKS = [
  { href: "#services", label: "Services" },
  { href: "#process", label: "Process" },
  { href: "#platform", label: "Platform" },
  { href: "#work", label: "Work" },
  { href: "#faq", label: "FAQ" },
];

/* ── hero ──────────────────────────────────────────────── */

export interface Hero {
  heading: string;
  body: string;
  image: SiteImage;
}

export const HERO: Hero = {
  heading: "From first sketch to finished production",
  body: "A premium design, development and production agency for brands, influencers and companies. We take care of the whole process for you.",
  image: {
    src: null,
    label: "Full-bleed hero image or film: finished product, or the team at work in the factory",
  },
};

/* ── 01 who we work with ───────────────────────────────── */

export interface Audience {
  n: string;
  title: string;
  body: string;
  bg: string;
  image: SiteImage;
}

export const AUDIENCES: Audience[] = [
  {
    n: "01",
    title: "Brands",
    body: "Scaling 7 Figure labels building collections, and established ones that want a tighter product and a production partner they can rely on.",
    bg: "var(--st-blue)",
    image: { src: null, label: "Image: a brand we work with" },
  },
  {
    n: "02",
    title: "Influencers",
    body: "Creators with an audience and an idea. You bring the vision, we turn it into product your community will keep wearing.",
    bg: "var(--st-navy)",
    image: { src: null, label: "Image: a creator" },
  },
  {
    n: "03",
    title: "Companies",
    body: "Merchandise, uniforms and custom product for businesses that want pieces made to a fashion standard.",
    bg: "var(--st-ink)",
    image: { src: null, label: "Image: company merch or uniforms" },
  },
];

/* ── 02 services ───────────────────────────────────────── */

export interface Service {
  n: string;
  title: string;
  body: string;
  image: SiteImage;
}

export const SERVICES: Service[] = [
  {
    n: "01",
    title: "Product design",
    body: "We shape your references and ideas into designs that suit your brand and can actually be made well.",
    image: { src: null, label: "Image: product design" },
  },
  {
    n: "02",
    title: "Tech packs",
    body: "Factory-ready specifications covering measurements, construction, materials and trims, so nothing is left to guesswork.",
    image: { src: null, label: "Image: tech packs" },
  },
  {
    n: "03",
    title: "Fabric and trim sourcing",
    body: "We find the fabrics, hardware and trims your product needs, including specialist and custom materials.",
    image: { src: null, label: "Image: fabric and trims" },
  },
  {
    n: "04",
    title: "Development",
    body: "Patterns, fit, construction and costing, worked through with the right factory for your category.",
    image: { src: null, label: "Image: development" },
  },
  {
    n: "05",
    title: "Sampling",
    body: "Physical samples, reviewed and revised with you until the product is right and ready to approve.",
    image: { src: null, label: "Image: sampling" },
  },
  {
    n: "06",
    title: "Production management",
    body: "We place the order, manage the factory and the timeline, and keep you updated until your goods are finished.",
    image: { src: null, label: "Image: production" },
  },
];

/* ── 03 process ────────────────────────────────────────── */

export interface ProcessStage {
  n: string;
  title: string;
  body: string;
  bg: string;
  fg: string;
}

export const PROCESS: ProcessStage[] = [
  {
    n: "01",
    title: "Brief",
    body: "Tell us about the product, quantities, target price and launch date. We reply with a clear scope and quote.",
    bg: "var(--st-bg)",
    fg: "var(--st-ink)",
  },
  {
    n: "02",
    title: "Design",
    body: "We design the range with you, or refine what you already have, until every style is signed off.",
    bg: "var(--st-peri)",
    fg: "var(--st-ink)",
  },
  {
    n: "03",
    title: "Tech pack",
    body: "Each style gets a full specification the factory can build from without guessing.",
    bg: "var(--st-blue)",
    fg: "var(--st-bg)",
  },
  {
    n: "04",
    title: "Source",
    body: "We source fabrics and trims and match your product to a vetted factory that specialises in it.",
    bg: "var(--st-bg)",
    fg: "var(--st-ink)",
  },
  {
    n: "05",
    title: "Sample",
    body: "Samples are made, checked and revised. Nothing moves to production until you approve it.",
    bg: "var(--st-peri)",
    fg: "var(--st-ink)",
  },
  {
    n: "06",
    title: "Produce",
    body: "We manage bulk production from order to finished goods and keep you informed throughout.",
    bg: "var(--st-blue)",
    fg: "var(--st-bg)",
  },
];

/* ── 04 platform ───────────────────────────────────────── */

export const PLATFORM_PILLS = [
  { label: "01 Brief", bg: "var(--st-bg)", fg: "var(--st-ink)", pos: "top-[28px] left-[3%] rotate-[-7deg]" },
  { label: "02 Design", bg: "var(--st-ink)", fg: "var(--st-bg)", pos: "top-[120px] right-[2%] rotate-[6deg]" },
  { label: "03 Sample", bg: "var(--st-peri)", fg: "var(--st-ink)", pos: "bottom-[150px] left-[1.5%] rotate-[5deg]" },
  { label: "04 Produce", bg: "var(--st-bg)", fg: "var(--st-ink)", pos: "bottom-[60px] right-[4%] rotate-[-5deg]" },
];

export const PLATFORM_SHOT: SiteImage = {
  src: null,
  label: "Platform screenshot or screen recording",
};

export const PLATFORM_FEATURES = [
  {
    title: "Every product, one view",
    body: "See each style you are making with us and the stage it is at, without digging through emails and chat threads.",
  },
  {
    title: "[PLATFORM FEATURE 2]",
    body: "[One or two sentences on what the client can see or do, for example samples, pricing or approvals.]",
  },
  {
    title: "[PLATFORM FEATURE 3]",
    body: "[One or two sentences on what the client can see or do, for example files, timelines or order history.]",
  },
];

/* ── 05 selected work ──────────────────────────────────── */

export interface WorkTile {
  client: string;
  meta: string;
  href: string;
  image: SiteImage;
}

/** Six placeholders, replaced one at a time as real projects are cleared. */
export const WORK: WorkTile[] = Array.from({ length: 6 }, () => ({
  client: "[CLIENT NAME]",
  meta: "[CATEGORY] / [SERVICES] / [COUNTRY]",
  href: "#work",
  image: { src: null, label: "[PROJECT IMAGE]" },
}));

/* ── 06 why source archive ─────────────────────────────── */

/** Lit line by line as the section scrolls past. */
export const WHY_HEADLINE = [
  "Close to the factory floor, close to your brand.",
  "We design your product knowing exactly how it gets made,",
  "and we stay on it until production is finished.",
];

export const WHY_FACTS = [
  {
    title: "On the ground in China",
    body: "We work in person with factories we have vetted and built long relationships with.",
  },
  {
    title: "Design-led, production-minded",
    body: "The people designing your product know how it gets made, so what you approve is what you receive.",
  },
  {
    title: "One point of contact",
    body: "No chasing suppliers across time zones. You talk to us, we handle everyone else.",
  },
];

export interface WayToWork {
  title: string;
  body: string;
  note: string;
  frameBg: string;
  image: SiteImage;
}

export const WAYS_TO_WORK: WayToWork[] = [
  {
    title: "Custom production",
    body: "Your own designs, developed and produced from scratch.",
    note: "Usually from 300 pieces per style. Some styles from 100.",
    frameBg: "var(--st-char)",
    image: { src: null, label: "Image: a custom piece, detail or on body" },
  },
  {
    title: "White label",
    body: "Premium blanks and ready-developed pieces, finished with your branding. A good route if you are not ready for full custom.",
    note: "From 20 pieces.",
    frameBg: "var(--st-navy)",
    image: { src: null, label: "Image: blanks or white label pieces, flat or on a rail" },
  },
];

/* ── testimonials ──────────────────────────────────────── */

export interface Testimonial {
  quote: string;
  attribution: string;
  bg: string;
  image: SiteImage;
}

export const TESTIMONIALS: Testimonial[] = [
  {
    quote:
      "[CLIENT TESTIMONIAL 1: two or three sentences from a real client about what it was like to work with Source Archive and what the result was.]",
    attribution: "[CLIENT NAME], [ROLE], [BRAND]",
    bg: "var(--st-blue)",
    image: { src: null, label: "Image: the client or their product" },
  },
  {
    quote:
      "[CLIENT TESTIMONIAL 2: a second quote, ideally from a different type of client, such as a creator or a company.]",
    attribution: "[CLIENT NAME], [ROLE], [BRAND]",
    bg: "var(--st-navy)",
    image: { src: null, label: "Image: the client or their product" },
  },
  {
    quote:
      "[CLIENT TESTIMONIAL 3: a third quote about the outcome, for example the launch, the quality or the reorder.]",
    attribution: "[CLIENT NAME], [ROLE], [BRAND]",
    bg: "var(--st-ink)",
    image: { src: null, label: "Image: the client or their product" },
  },
];

/* ── 07 FAQ ────────────────────────────────────────────── */

export const FAQS = [
  {
    q: "What are your minimum order quantities?",
    a: "Custom production usually starts at around 300 pieces per style, and some styles can start from 100. White label starts from 20 pieces.",
  },
  {
    q: "I only have an idea. Do I need a tech pack first?",
    a: "No. We can start from references and sketches and build the designs and tech packs with you. If you already have tech packs, we pick up from there.",
  },
  {
    q: "Where do you produce?",
    a: "Mainly in China, where we work in person with our factory partners. We have also produced in Portugal.",
  },
  {
    q: "How long does it take?",
    a: "[YOUR TYPICAL TIMELINE: for example, weeks for design and tech packs, weeks for sampling, weeks for production.]",
  },
];

export const FAQ_IMAGE: SiteImage = {
  src: null,
  label: "Image: swatches, trims or a tech pack on the table",
};

/* ── closing ───────────────────────────────────────────── */

export const GARMENTS = [
  "Hoodies",
  "Tees",
  "Outerwear",
  "Denim",
  "Varsity jackets",
  "Hats",
  "Uniforms",
  "Loungewear",
];

export const CLOSING_STEPS = [
  "01 Fill in the brief",
  "02 We reply with scope and a quote",
  "03 Development starts",
];

/* ── footer ────────────────────────────────────────────── */

export const FOOTER_TAGLINE = "Design, development and production. Hong Kong.";

export const FOOTER_LINKS = [
  { href: "#services", label: "Services" },
  { href: "#process", label: "Process" },
  { href: "#platform", label: "Platform" },
  { href: "#work", label: "Work" },
  { href: BRIEF_URL, label: "Project brief" },
];

/** Outstanding: the real handles go here and appear in the footer. */
export const FOOTER_CONTACT = "[INSTAGRAM] / [EMAIL]";

/* ── brand marks ───────────────────────────────────────── */

/**
 * Flip to true once the four PNGs below are in /public/site/.
 *
 * It is a flag rather than an onError fallback because onError fires
 * while the browser is parsing the HTML, before React has hydrated —
 * so a missing file shows the browser's own broken-image icon and the
 * fallback never runs. Until this is true the page uses a text
 * wordmark, which is correct at every size and never flashes.
 */
export const BRAND_ASSETS_READY = false;

export const BRAND = {
  markBlue: "/site/brandmark-blue.png",
  wordBlue: "/site/wordmark-blue.png",
  markOffwhite: "/site/brandmark-offwhite.png",
  lockupOffwhite: "/site/lockup-offwhite.png",
};
