// ─────────────────────────────────────────────────────────────
// What the Website editor shows, described as data.
//
// Every sentence on the landing page is editable, which is roughly
// ninety fields. Hand-writing ninety inputs would mean the editor
// drifting out of step with the page the first time a section changed,
// so the editor renders itself from this list instead. Add a field
// here and it appears in the backend; it cannot be forgotten.
//
// Paths are dot notation into SiteContent ("hero.heading"). Inside a
// list, paths are relative to the item ("title").
//
// Pure data. No React, no server.
// ─────────────────────────────────────────────────────────────

export type Field =
  | { kind: "text"; path: string; label: string; hint?: string }
  | { kind: "textarea"; path: string; label: string; rows?: number; hint?: string }
  | { kind: "image"; path: string; label: string; hint?: string }
  | { kind: "colour"; path: string; label: string; hint?: string }
  | { kind: "toggle"; path: string; label: string; hint?: string }
  /** A plain list of strings, one per line. */
  | { kind: "lines"; path: string; label: string; hint?: string }
  /** A list of images, added and removed one at a time. */
  | { kind: "gallery"; path: string; label: string; hint?: string }
  /** A repeating group. Rows can be added, removed and reordered. */
  | {
      kind: "list";
      path: string;
      label: string;
      hint?: string;
      /** Which field to show as the row's name when collapsed. */
      titleKey: string;
      /** Used in the "Add a …" button. */
      noun: string;
      fields: Field[];
      min?: number;
      max?: number;
    };

export interface Section {
  id: string;
  title: string;
  description: string;
  fields: Field[];
}

/** The landing palette, offered wherever a colour is chosen. */
export const COLOUR_OPTIONS: { value: string; label: string }[] = [
  { value: "var(--st-bg)", label: "Off-white" },
  { value: "var(--st-ink)", label: "Black" },
  { value: "var(--st-blue)", label: "Cobalt" },
  { value: "var(--st-navy)", label: "Navy" },
  { value: "var(--st-peri)", label: "Periwinkle" },
  { value: "var(--st-char)", label: "Charcoal" },
  { value: "var(--st-sand)", label: "Sand" },
];

/** The actual hex behind each token, for the swatches in the editor. */
export const COLOUR_HEX: Record<string, string> = {
  "var(--st-bg)": "#EFEDEA",
  "var(--st-ink)": "#141414",
  "var(--st-blue)": "#224CE0",
  "var(--st-navy)": "#20347C",
  "var(--st-peri)": "#8799DD",
  "var(--st-char)": "#2A2B2F",
  "var(--st-sand)": "#E3E0DA",
};

const linkFields: Field[] = [
  { kind: "text", path: "label", label: "Text" },
  { kind: "text", path: "href", label: "Links to", hint: "#services jumps down the page. /brief opens the brief form." },
];

const pillFields: Field[] = [
  { kind: "text", path: "label", label: "Text" },
  { kind: "colour", path: "bg", label: "Background" },
  { kind: "colour", path: "fg", label: "Text colour" },
  { kind: "text", path: "pos", label: "Position", hint: "Advanced. Leave alone unless a pill is sitting badly." },
];

export const SITE_SECTIONS: Section[] = [
  {
    id: "nav",
    title: "Menu and buttons",
    description: "The floating menu at the top, and where the main button goes.",
    fields: [
      { kind: "text", path: "navCta", label: "Menu button" },
      { kind: "text", path: "briefUrl", label: "Where every “Brief a project” button goes" },
      { kind: "list", path: "navLinks", label: "Menu links", titleKey: "label", noun: "link", fields: linkFields },
    ],
  },
  {
    id: "hero",
    title: "Hero",
    description: "The first thing anyone sees.",
    fields: [
      { kind: "textarea", path: "hero.heading", label: "Headline", rows: 2 },
      { kind: "textarea", path: "hero.body", label: "Paragraph", rows: 3 },
      { kind: "text", path: "hero.ctaPrimary", label: "First button" },
      { kind: "text", path: "hero.ctaSecondary", label: "Second button" },
      { kind: "image", path: "hero.image", label: "Background image or film still", hint: "Landscape, at least 2000px wide." },
    ],
  },
  {
    id: "who",
    title: "01 — Who we work with",
    description: "The three cards that open as you point at them.",
    fields: [
      { kind: "text", path: "whoLabel", label: "Section label" },
      {
        kind: "list",
        path: "audiences",
        label: "Cards",
        titleKey: "title",
        noun: "card",
        fields: [
          { kind: "text", path: "n", label: "Number" },
          { kind: "text", path: "title", label: "Title" },
          { kind: "textarea", path: "body", label: "Description", rows: 3 },
          { kind: "colour", path: "bg", label: "Background" },
          { kind: "image", path: "image", label: "Image" },
        ],
      },
    ],
  },
  {
    id: "services",
    title: "02 — Services",
    description: "Each card hides a photo that flips out when you point at it.",
    fields: [
      { kind: "text", path: "servicesLabel", label: "Section label" },
      { kind: "textarea", path: "servicesHeading", label: "Headline", rows: 2 },
      { kind: "textarea", path: "servicesIntro", label: "Paragraph beside the headline", rows: 3 },
      {
        kind: "list",
        path: "services",
        label: "Services",
        titleKey: "title",
        noun: "service",
        fields: [
          { kind: "text", path: "n", label: "Number" },
          { kind: "text", path: "title", label: "Title" },
          { kind: "textarea", path: "body", label: "Description", rows: 3 },
          { kind: "image", path: "image", label: "Photo" },
        ],
      },
    ],
  },
  {
    id: "process",
    title: "03 — Process",
    description: "The deck of cards that deals itself as the page scrolls.",
    fields: [
      { kind: "text", path: "processLabel", label: "Section label" },
      { kind: "textarea", path: "processHeading", label: "Headline", rows: 2 },
      { kind: "text", path: "processHint", label: "Hint under the stage list" },
      {
        kind: "list",
        path: "process",
        label: "Stages",
        titleKey: "title",
        noun: "stage",
        fields: [
          { kind: "text", path: "n", label: "Number" },
          { kind: "text", path: "title", label: "Title" },
          { kind: "textarea", path: "body", label: "Description", rows: 3 },
          { kind: "colour", path: "bg", label: "Card background" },
          { kind: "colour", path: "fg", label: "Card text" },
        ],
      },
    ],
  },
  {
    id: "platform",
    title: "04 — Platform",
    description: "The browser window and the three feature tiles.",
    fields: [
      { kind: "text", path: "platformLabel", label: "Section label" },
      { kind: "textarea", path: "platformHeading", label: "Headline", rows: 2 },
      { kind: "textarea", path: "platformIntro", label: "Paragraph beside the headline", rows: 3 },
      { kind: "image", path: "platformShot", label: "Screenshot of the app", hint: "A wide screenshot of the client view." },
      {
        kind: "list",
        path: "platformFeatures",
        label: "Feature tiles",
        titleKey: "title",
        noun: "tile",
        fields: [
          { kind: "text", path: "title", label: "Title" },
          { kind: "textarea", path: "body", label: "Description", rows: 3 },
        ],
      },
      { kind: "text", path: "platformCta", label: "Button" },
      { kind: "list", path: "platformPills", label: "Floating labels", titleKey: "label", noun: "label", fields: pillFields },
    ],
  },
  {
    id: "work",
    title: "05 — Selected work",
    description:
      "The projects you have taken to market. Clicking a tile opens the case study over the page.",
    fields: [
      { kind: "text", path: "workLabel", label: "Section label" },
      { kind: "textarea", path: "workHeading", label: "Headline", rows: 2 },
      {
        kind: "list",
        path: "work",
        label: "Projects",
        titleKey: "client",
        noun: "project",
        fields: [
          { kind: "text", path: "client", label: "Client name" },
          { kind: "text", path: "meta", label: "Category / services / country" },
          { kind: "image", path: "cover", label: "Tile image", hint: "Portrait or square works best." },
          { kind: "textarea", path: "summary", label: "The story", rows: 7, hint: "Shown when someone opens the project. Blank lines start a new paragraph." },
          { kind: "gallery", path: "gallery", label: "More images", hint: "Shown as a carousel inside the case study." },
        ],
      },
    ],
  },
  {
    id: "why",
    title: "06 — Why Source Archive",
    description: "The argument, the three facts, and the two ways to work with you.",
    fields: [
      { kind: "text", path: "whyLabel", label: "Section label" },
      { kind: "text", path: "whyPill", label: "Floating label" },
      {
        kind: "lines",
        path: "whyHeadline",
        label: "Headline",
        hint: "One line per line of the headline. They light up one after another as the page scrolls.",
      },
      {
        kind: "list",
        path: "whyFacts",
        label: "Facts",
        titleKey: "title",
        noun: "fact",
        fields: [
          { kind: "text", path: "title", label: "Title" },
          { kind: "textarea", path: "body", label: "Description", rows: 3 },
        ],
      },
      { kind: "text", path: "waysLabel", label: "Label above the two cards" },
      {
        kind: "list",
        path: "waysToWork",
        label: "Ways to work with you",
        titleKey: "title",
        noun: "option",
        fields: [
          { kind: "text", path: "title", label: "Title" },
          { kind: "textarea", path: "body", label: "Description", rows: 3 },
          { kind: "text", path: "note", label: "Minimum order line" },
          { kind: "image", path: "image", label: "Image" },
          { kind: "colour", path: "frameBg", label: "Image frame colour", hint: "Only visible until the image is added." },
        ],
      },
    ],
  },
  {
    id: "testimonials",
    title: "Testimonials",
    description: "Swiped one at a time.",
    fields: [
      { kind: "text", path: "testimonialsLabel", label: "Section label" },
      {
        kind: "list",
        path: "testimonials",
        label: "Quotes",
        titleKey: "attribution",
        noun: "quote",
        fields: [
          { kind: "textarea", path: "quote", label: "Quote", rows: 4 },
          { kind: "text", path: "attribution", label: "Name, role, brand" },
          { kind: "image", path: "image", label: "Photo" },
          { kind: "colour", path: "bg", label: "Frame colour" },
        ],
      },
    ],
  },
  {
    id: "faq",
    title: "07 — FAQ",
    description: "The questions you get asked before anyone gets in touch.",
    fields: [
      { kind: "text", path: "faqLabel", label: "Section label" },
      { kind: "textarea", path: "faqHeading", label: "Headline", rows: 2 },
      { kind: "textarea", path: "faqIntro", label: "Paragraph under the headline", rows: 3 },
      { kind: "image", path: "faqImage", label: "Image" },
      { kind: "text", path: "faqCta", label: "Button" },
      {
        kind: "list",
        path: "faqs",
        label: "Questions",
        titleKey: "q",
        noun: "question",
        fields: [
          { kind: "text", path: "q", label: "Question" },
          { kind: "textarea", path: "a", label: "Answer", rows: 4 },
        ],
      },
    ],
  },
  {
    id: "closing",
    title: "Closing section",
    description: "The last ask, with the scrolling list of what you make.",
    fields: [
      { kind: "textarea", path: "ctaHeading", label: "Big headline", rows: 2 },
      { kind: "lines", path: "garments", label: "What you make", hint: "One per line. They scroll past in a loop." },
      { kind: "lines", path: "closingSteps", label: "The steps", hint: "One per line." },
      { kind: "text", path: "ctaButton", label: "Button" },
      { kind: "textarea", path: "ctaFootnote", label: "Line under the button", rows: 2 },
      { kind: "list", path: "ctaPills", label: "Floating labels", titleKey: "label", noun: "label", fields: pillFields },
    ],
  },
  {
    id: "footer",
    title: "Footer",
    description: "The bottom of the page.",
    fields: [
      { kind: "text", path: "footerTagline", label: "Tagline" },
      { kind: "text", path: "footerContact", label: "Instagram and email" },
      { kind: "list", path: "footerLinks", label: "Links", titleKey: "label", noun: "link", fields: linkFields },
    ],
  },
  {
    id: "brand",
    title: "Logos",
    description:
      "Until these are uploaded and switched on, the page sets the name in type instead. Upload all four, then turn the switch on.",
    fields: [
      { kind: "toggle", path: "brandAssetsReady", label: "Use the uploaded logos" },
      { kind: "text", path: "brand.markBlue", label: "Brand mark, blue", hint: "For the menu, on a light background." },
      { kind: "text", path: "brand.wordBlue", label: "Wordmark, blue" },
      { kind: "text", path: "brand.markOffwhite", label: "Brand mark, off-white", hint: "For the closing section, on cobalt." },
      { kind: "text", path: "brand.lockupOffwhite", label: "Lockup, off-white", hint: "For the footer, on black." },
    ],
  },
];

/* ── reading and writing a value at a dot path ─────────── */

export function getAt(obj: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((acc, key) => {
    if (acc && typeof acc === "object") return (acc as Record<string, unknown>)[key];
    return undefined;
  }, obj);
}

/** Returns a copy. Nothing in the editor mutates the loaded content. */
export function setAt<T>(obj: T, path: string, value: unknown): T {
  const keys = path.split(".");
  const clone = structuredClone(obj) as Record<string, unknown>;
  let node: Record<string, unknown> = clone;
  for (const key of keys.slice(0, -1)) {
    const next = node[key];
    node[key] = typeof next === "object" && next !== null ? next : {};
    node = node[key] as Record<string, unknown>;
  }
  node[keys[keys.length - 1]] = value;
  return clone as T;
}
