/** Websites Fezy writes: words and choices only. Templates own every pixel. */

export const SITE_KINDS = ["business", "product", "personal", "informational", "fun", "portfolio", "event"] as const;
export type SiteKind = (typeof SITE_KINDS)[number];

export const SITE_TEMPLATE_IDS = ["studio", "launch", "parade", "sky"] as const;
export type SiteTemplateId = (typeof SITE_TEMPLATE_IDS)[number];

export type SiteTemplateInfo = { id: SiteTemplateId; name: string; description: string };

export const SITE_TEMPLATES: readonly SiteTemplateInfo[] = [
  { id: "studio", name: "Studio", description: "Light and confident with big type. Best for businesses, portfolios and people." },
  { id: "launch", name: "Launch", description: "Dark and glowing with an interactive product panel. Best for apps and products." },
  { id: "parade", name: "Parade", description: "Bold black with typed words and a walking crowd. Best for anything fun." },
  { id: "sky", name: "Sky", description: "Soft sky, serif headlines and a glass explorer. Best for explainers and events." }
];

export const SITE_ACCENTS = ["blue", "violet", "green", "orange", "rose", "amber"] as const;
export type SiteAccent = (typeof SITE_ACCENTS)[number];

export const SITE_ICONS = [
  "sparkles", "zap", "heart", "star", "shield", "clock", "calendar", "map-pin", "users", "message",
  "book", "lightbulb", "leaf", "sun", "coffee", "utensils", "camera", "palette", "code", "chart",
  "music", "dumbbell", "home", "rocket", "gift", "globe", "wrench", "paw", "ticket", "trophy"
] as const;
export type SiteIcon = (typeof SITE_ICONS)[number];

export type SiteSection = { title: string; body: string; icon: SiteIcon; points: string[] };
export type SiteStep = { title: string; body: string };
export type SiteFact = { value: string; label: string };
export type SiteFaq = { question: string; answer: string };

/** Waitlist wiring, present only once the user has added one. */
export type WaitlistConfig = {
  /** Base URL of the connected Supabase project. */
  restUrl: string;
  /** PUBLIC anon key. Never a service role or secret key. */
  anonKey: string;
  table: string;
  heading: string;
  blurb: string;
  buttonLabel: string;
};

export type SiteContent = {
  siteKind: SiteKind;
  /** The subject's name: a product, a person, a topic, whatever fits. */
  title: string;
  /** One plain sentence saying what this is. Used for search results and the repo. */
  tagline: string;
  /** Short line above the headline. */
  eyebrow: string;
  headline: string;
  /** Words inside `headline` a template may set apart. Empty when none. */
  headlineAccent: string;
  intro: string;
  /** Short phrases for the moving parts: typed words, a marquee. */
  rotating: string[];
  sectionsTitle: string;
  sections: SiteSection[];
  stepsTitle: string;
  steps: SiteStep[];
  facts: SiteFact[];
  faqs: SiteFaq[];
  /** `href` is only ever something the user gave: a link, an email or a phone number. */
  cta?: { label: string; note?: string; href?: string };
  closing?: { headline: string; body: string };
  footerNote: string;
  accent: SiteAccent;
  waitlist?: WaitlistConfig;
};

/** What the chat holds for a site: enough to draw it, change it and publish it. */
export type SiteDraft = {
  idea: string;
  content: SiteContent;
  templateId: SiteTemplateId;
  /** Set once the site is online, so a change updates it instead of making another. */
  repo?: string;
};
