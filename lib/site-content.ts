// ─────────────────────────────────────────────────────────────
// Everything the landing page says and shows.
//
// One shape, defined once. The defaults below are what ships in the
// code; the Website editor in the backend stores an override in
// Supabase, and the page renders the two merged together.
//
// Merged rather than replaced, deliberately. It means the page works
// before the migration is run, survives an empty or half-filled row,
// and picks up any field added in code later without anyone having to
// go and fill it in. A missing value falls back to the default; it
// never renders blank.
//
// Pure. No "use server", no database — site-content-db.ts does the
// loading and saving.
// ─────────────────────────────────────────────────────────────

export interface SiteImage {
  /** Path or URL, or null while the photograph is outstanding. */
  src: string | null;
  /** Shown in the empty frame, and used as the alt text once src is set. */
  label: string;
}

/** True once a real photograph has been put in. */
export function hasImage(img: SiteImage | null | undefined): img is SiteImage & { src: string } {
  return Boolean(img && typeof img.src === "string" && img.src.length > 0);
}

export interface Audience {
  n: string;
  title: string;
  body: string;
  bg: string;
  image: SiteImage;
}

export interface Service {
  n: string;
  title: string;
  body: string;
  image: SiteImage;
}

export interface ProcessStage {
  n: string;
  title: string;
  body: string;
  bg: string;
  fg: string;
}

export interface Pill {
  label: string;
  bg: string;
  fg: string;
  /** Tailwind position classes, so a pill can be nudged without code. */
  pos: string;
}

export interface PlatformFeature {
  title: string;
  body: string;
}

export interface WorkProject {
  client: string;
  /** The line under the name: category / services / country. */
  meta: string;
  /** The story, shown when the tile is opened. */
  summary: string;
  /** The tile image. */
  cover: SiteImage;
  /** Everything else, shown as a carousel inside the case study. */
  gallery: SiteImage[];
}

export interface WhyFact {
  title: string;
  body: string;
}

export interface WayToWork {
  title: string;
  body: string;
  note: string;
  frameBg: string;
  image: SiteImage;
}

export interface Testimonial {
  quote: string;
  attribution: string;
  bg: string;
  image: SiteImage;
}

export interface Faq {
  q: string;
  a: string;
}

export interface NavLink {
  href: string;
  label: string;
}

export interface SiteContent {
  briefUrl: string;
  navLinks: NavLink[];
  navCta: string;

  hero: {
    heading: string;
    body: string;
    ctaPrimary: string;
    ctaSecondary: string;
    image: SiteImage;
  };

  whoLabel: string;
  audiences: Audience[];

  servicesLabel: string;
  servicesHeading: string;
  servicesIntro: string;
  services: Service[];

  processLabel: string;
  processHeading: string;
  processHint: string;
  process: ProcessStage[];

  platformLabel: string;
  platformHeading: string;
  platformIntro: string;
  platformPills: Pill[];
  platformShot: SiteImage;
  platformFeatures: PlatformFeature[];
  platformCta: string;

  workLabel: string;
  workHeading: string;
  work: WorkProject[];

  whyLabel: string;
  whyPill: string;
  /** Lit line by line as the section scrolls past. */
  whyHeadline: string[];
  whyFacts: WhyFact[];
  waysLabel: string;
  waysToWork: WayToWork[];

  testimonialsLabel: string;
  testimonials: Testimonial[];

  faqLabel: string;
  faqHeading: string;
  faqIntro: string;
  faqImage: SiteImage;
  faqCta: string;
  faqs: Faq[];

  ctaPills: Pill[];
  ctaHeading: string;
  garments: string[];
  closingSteps: string[];
  ctaButton: string;
  ctaFootnote: string;

  footerTagline: string;
  footerLinks: NavLink[];
  footerContact: string;

  /** Flip on once the four PNGs are uploaded. */
  brandAssetsReady: boolean;
  brand: { markBlue: string; wordBlue: string; markOffwhite: string; lockupOffwhite: string };
}

/** An empty frame carrying the label that says what belongs in it. */
const frame = (label: string): SiteImage => ({ src: null, label });

export const DEFAULT_SITE_CONTENT: SiteContent = {
  briefUrl: "/brief",
  navLinks: [
    { href: "#services", label: "Services" },
    { href: "#process", label: "Process" },
    { href: "#platform", label: "Platform" },
    { href: "#work", label: "Work" },
    { href: "#faq", label: "FAQ" },
  ],
  navCta: "Brief a project",

  hero: {
    heading: "From first sketch to finished production",
    body: "A premium design, development and production agency for brands, influencers and companies. We take care of the whole process for you.",
    ctaPrimary: "Brief a project",
    ctaSecondary: "See the platform",
    image: frame(
      "Full-bleed hero image or film: finished product, or the team at work in the factory",
    ),
  },

  whoLabel: "Who we work with",
  audiences: [
    {
      n: "01",
      title: "Brands",
      body: "Scaling 7 Figure labels building collections, and established ones that want a tighter product and a production partner they can rely on.",
      bg: "var(--st-blue)",
      image: frame("Image: a brand we work with"),
    },
    {
      n: "02",
      title: "Influencers",
      body: "Creators with an audience and an idea. You bring the vision, we turn it into product your community will keep wearing.",
      bg: "var(--st-navy)",
      image: frame("Image: a creator"),
    },
    {
      n: "03",
      title: "Companies",
      body: "Merchandise, uniforms and custom product for businesses that want pieces made to a fashion standard.",
      bg: "var(--st-ink)",
      image: frame("Image: company merch or uniforms"),
    },
  ],

  servicesLabel: "Services",
  servicesHeading: "Everything between the idea and the delivery.",
  servicesIntro:
    "Take the full service, or bring us in at the stage where you need help. Either way, one team stays with your product the whole way through.",
  services: [
    {
      n: "01",
      title: "Product design",
      body: "We shape your references and ideas into designs that suit your brand and can actually be made well.",
      image: frame("Image: product design"),
    },
    {
      n: "02",
      title: "Tech packs",
      body: "Factory-ready specifications covering measurements, construction, materials and trims, so nothing is left to guesswork.",
      image: frame("Image: tech packs"),
    },
    {
      n: "03",
      title: "Fabric and trim sourcing",
      body: "We find the fabrics, hardware and trims your product needs, including specialist and custom materials.",
      image: frame("Image: fabric and trims"),
    },
    {
      n: "04",
      title: "Development",
      body: "Patterns, fit, construction and costing, worked through with the right factory for your category.",
      image: frame("Image: development"),
    },
    {
      n: "05",
      title: "Sampling",
      body: "Physical samples, reviewed and revised with you until the product is right and ready to approve.",
      image: frame("Image: sampling"),
    },
    {
      n: "06",
      title: "Production management",
      body: "We place the order, manage the factory and the timeline, and keep you updated until your goods are finished.",
      image: frame("Image: production"),
    },
  ],

  processLabel: "Process",
  processHeading: "One team. Six stages. You approve every step.",
  processHint: "Scroll, or pick a stage",
  process: [
    {
      n: "01",
      title: "Brief",
      body: "Tell us about the product, quantities, target price and launch date. We set up a call to work out the scope, then come back with a quote.",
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
  ],

  platformLabel: "Platform",
  platformHeading: "Your product development, in one place.",
  platformIntro:
    "Every project runs on our own product development platform. You brief us there, and you follow each product there as it moves from design to production.",
  platformPills: [
    { label: "01 Brief", bg: "var(--st-bg)", fg: "var(--st-ink)", pos: "top-[28px] left-[3%] rotate-[-7deg]" },
    { label: "02 Design", bg: "var(--st-ink)", fg: "var(--st-bg)", pos: "top-[120px] right-[2%] rotate-[6deg]" },
    { label: "03 Sample", bg: "var(--st-peri)", fg: "var(--st-ink)", pos: "bottom-[150px] left-[1.5%] rotate-[5deg]" },
    { label: "04 Produce", bg: "var(--st-bg)", fg: "var(--st-ink)", pos: "bottom-[60px] right-[4%] rotate-[-5deg]" },
  ],
  platformShot: frame("Platform screenshot or screen recording"),
  platformFeatures: [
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
  ],
  platformCta: "Brief a project",

  workLabel: "Selected work",
  workHeading: "Products we have taken to market.",
  work: Array.from({ length: 6 }, () => ({
    client: "[CLIENT NAME]",
    meta: "[CATEGORY] / [SERVICES] / [COUNTRY]",
    summary:
      "[What the client came to us with, what we made and how it turned out. Two or three short paragraphs.]",
    cover: frame("[PROJECT IMAGE]"),
    gallery: [] as SiteImage[],
  })),

  whyLabel: "Why Source Archive",
  whyPill: "Vetted factories",
  whyHeadline: [
    "Close to the factory floor, close to your brand.",
    "We design your product knowing exactly how it gets made,",
    "and we stay on it until production is finished.",
  ],
  whyFacts: [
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
  ],
  waysLabel: "Two ways to work with us",
  waysToWork: [
    {
      title: "Custom production",
      body: "Your own designs, developed and produced from scratch.",
      note: "Usually from 300 pieces per style. Some styles from 100.",
      frameBg: "var(--st-char)",
      image: frame("Image: a custom piece, detail or on body"),
    },
    {
      title: "White label",
      body: "Premium blanks and ready-developed pieces, finished with your branding. A good route if you are not ready for full custom.",
      note: "From 20 pieces.",
      frameBg: "var(--st-navy)",
      image: frame("Image: blanks or white label pieces, flat or on a rail"),
    },
  ],

  testimonialsLabel: "In their words",
  testimonials: [
    {
      quote:
        "[CLIENT TESTIMONIAL 1: two or three sentences from a real client about what it was like to work with Source Archive and what the result was.]",
      attribution: "[CLIENT NAME], [ROLE], [BRAND]",
      bg: "var(--st-blue)",
      image: frame("Image: the client or their product"),
    },
    {
      quote:
        "[CLIENT TESTIMONIAL 2: a second quote, ideally from a different type of client, such as a creator or a company.]",
      attribution: "[CLIENT NAME], [ROLE], [BRAND]",
      bg: "var(--st-navy)",
      image: frame("Image: the client or their product"),
    },
    {
      quote:
        "[CLIENT TESTIMONIAL 3: a third quote about the outcome, for example the launch, the quality or the reorder.]",
      attribution: "[CLIENT NAME], [ROLE], [BRAND]",
      bg: "var(--st-ink)",
      image: frame("Image: the client or their product"),
    },
  ],

  faqLabel: "FAQ",
  faqHeading: "Before you get in touch",
  faqIntro:
    "The questions we hear most. If yours is not here, put it in your brief and we will answer it directly.",
  faqImage: frame("Image: swatches, trims or a tech pack on the table"),
  faqCta: "Brief a project",
  faqs: [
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
  ],

  ctaPills: [
    { label: "No tech pack needed", bg: "var(--st-bg)", fg: "var(--st-ink)", pos: "top-1 left-[1%] rotate-[-7deg]" },
    { label: "White label from 20 pieces", bg: "var(--st-ink)", fg: "var(--st-bg)", pos: "top-24 right-0 rotate-[6deg]" },
  ],
  ctaHeading: "Tell us what you want to make",
  garments: [
    "Hoodies",
    "Tees",
    "Outerwear",
    "Denim",
    "Varsity jackets",
    "Hats",
    "Uniforms",
    "Loungewear",
    "Accessories",
    "Leather bags",
    "Gloves",
    "Scarves",
    "Jewellery",
    "Packaging",
  ],
  closingSteps: [
    "01 Fill in the brief",
    "02 We set up a call to find the scope",
    "03 Development starts",
  ],
  ctaButton: "Brief a project",
  ctaFootnote:
    "It takes a few minutes, and it gives us what we need before we get on a call with you.",

  footerTagline: "Design, development and production. Hong Kong.",
  footerLinks: [
    { href: "#services", label: "Services" },
    { href: "#process", label: "Process" },
    { href: "#platform", label: "Platform" },
    { href: "#work", label: "Work" },
    { href: "/brief", label: "Project brief" },
  ],
  footerContact: "[INSTAGRAM] / [EMAIL]",

  brandAssetsReady: false,
  brand: {
    markBlue: "/site/brandmark-blue.png",
    wordBlue: "/site/wordmark-blue.png",
    markOffwhite: "/site/brandmark-offwhite.png",
    lockupOffwhite: "/site/lockup-offwhite.png",
  },
};

/**
 * The stored override laid over the defaults.
 *
 * Objects merge key by key, so a field nobody has touched keeps its
 * default and a field added in code later appears on its own. Arrays
 * replace wholesale, because a list the editor has saved is the list —
 * merging index by index would resurrect a case study somebody deleted.
 *
 * A value of the wrong type is ignored rather than rendered, so a
 * malformed row degrades to the shipped copy instead of a broken page.
 */
export function mergeSiteContent(stored: unknown): SiteContent {
  return deepMerge(DEFAULT_SITE_CONTENT, stored) as SiteContent;
}

function deepMerge(base: unknown, over: unknown): unknown {
  // Absent from the override: keep the default.
  if (over === undefined) return base;

  // An explicit null clears a value — a photograph removed, a line
  // emptied. It may not replace an object or an array, though: the page
  // reaches into those, so a null there is a crash rather than a blank.
  if (over === null) return isPlainObject(base) || Array.isArray(base) ? base : null;

  // A default of null carries no type to compare against. Every image
  // starts as { src: null }, so without this the type check below threw
  // away every uploaded photograph — the saved URL was a string, the
  // default was null, the types did not match, and the default won.
  // That shipped once and made image uploads look like they had failed.
  if (base === null) return over;

  if (Array.isArray(base)) return Array.isArray(over) ? over : base;

  if (isPlainObject(base)) {
    if (!isPlainObject(over)) return base;
    const out: Record<string, unknown> = { ...base };
    for (const [k, v] of Object.entries(over)) {
      out[k] = k in base ? deepMerge(base[k], v) : v;
    }
    return out;
  }

  // Otherwise a primitive only wins when it is the same kind of thing.
  return typeof over === typeof base ? over : base;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
