/**
 * Launch Video — the contract between copy generation and the installed video
 * templates (vertical 9:16, or landscape 16:9 for reel, pop and cine). The skill supplies content only; the templates own timing,
 * animation, audio, and layout.
 */

export type MotionTemplateId = "reel" | "pop" | "cine" | "lore";
/** Vertical for Reels, TikTok and Shorts; landscape for YouTube, sites and decks. */
export type MotionFormat = "9x16" | "16x9";
export type MotionTheme = string | { bg: string; ink: string; accent: string };

export type MotionAssetsToFetch = {
  url: string;
  /** Relative to the selected template folder. */
  save_as: "assets/logo.png" | "assets/photo.jpg";
};

type MotionSharedConfig = {
  brand: string;
  hook: string;
  subline: string;
  benefits: [string, string, string];
  statValue: string;
  statLabel: string;
  cta: string;
  handle: string;
  logo: "assets/logo.png" | null;
  image: "assets/photo.jpg" | null;
  theme: MotionTheme;
};

export type ReelConfig = MotionSharedConfig;

export type PopConfig = MotionSharedConfig & {
  listTitle: string;
  listDone: string;
  badge: string;
  modalTitle: string;
  modalBody: string;
  modalButton: string;
  modalDismiss: string;
  stickers: Array<"fire" | "heart" | "sparkle" | "star">;
};

export type CineConfig = MotionSharedConfig & {
  tagline: string;
  credit: string;
  modalTitle: string;
  modalBody: string;
  modalButton: string;
  modalDismiss: string;
  stickers: Array<"fire" | "heart" | "sparkle" | "star" | "clapper" | "camera" | "popcorn" | "film-reel">;
};

export type LoreConfig = MotionSharedConfig & {
  opener: string;
};

export type MotionVideo =
  | { template: "reel"; config: ReelConfig }
  | { template: "pop"; config: PopConfig }
  | { template: "cine"; config: CineConfig }
  | { template: "lore"; config: LoreConfig };

/** One spoken line of the generated voiceover. */
export type MotionVoiceLine = {
  /** When the line starts, in seconds from the start of the film. */
  at: number;
  /** The spoken words, kept with the audio so edits can compare scripts. */
  text: string;
  /**
   * The generated audio as a data URL (audio/mpeg). Empty when only the script
   * travels: clips are too big to send back with an edit, so the browser keeps
   * them and puts them back on lines that didn't change.
   */
  audio: string;
};

/** Fish Audio voiceover attached to a reel. */
export type MotionVoice = {
  provider: "fish";
  voiceId: string;
  model: string;
  lines: MotionVoiceLine[];
};

export type MotionPackage = {
  /** Missing on videos made before landscape existed: those are vertical. */
  format?: MotionFormat;
  videos: MotionVideo[];
  assets_to_fetch: MotionAssetsToFetch[];
  caption: string;
  /** URLs the facts came from; empty in prompt mode. */
  sources: string[];
  notes: string[];
  /** Spoken narration (viral reels only). Absent when the voiceover is off. */
  voice?: MotionVoice | null;
};

/** The short confirmation view shown before a linked page is turned into video config. */
export type MotionBrief = {
  whatItIs: string;
  benefits: string[];
  stat: { value: string; label: string; sourceLine: string } | null;
  hook: string;
  template: MotionTemplateId;
  theme: string;
  format?: MotionFormat;
  images: { usable: number; skipped: number; skippedReasons: string[] };
  note: string | null;
};

/** Templates that have a landscape layout. Lore's 3D town is composed for vertical only. */
export const LANDSCAPE_TEMPLATES: readonly MotionTemplateId[] = ["reel", "pop", "cine"];

/** All limits are tied to the fields in apps/web/reel, apps/web/pop, apps/web/cine/cine, and apps/web/lore. */
export const MOTION_LIMITS = {
  brand: 18,
  opener: 24,
  hook: 28,
  subline: 50,
  benefits: 24,
  statValue: 6,
  statLabel: 28,
  cta: 24,
  handle: 28,
  listTitle: 18,
  listDone: 12,
  badge: 10,
  modalTitle: 24,
  modalBody: 80,
  modalButton: 20,
  modalDismiss: 14,
  tagline: 32,
  credit: 28,
  caption: 600
} as const;

export const MOTION_TEMPLATES: Array<{
  id: MotionTemplateId;
  name: string;
  description: string;
  themes: readonly string[];
}> = [
  {
    id: "reel",
    name: "Reel",
    description: "bold kinetic typography for launches, B2B, premium brands, and text-led announcements",
    themes: ["signal", "orchid", "citrus"]
  },
  {
    id: "pop",
    name: "Pop",
    description: "playful social-native graphics for consumer apps, sign-ups, hackathons, and community events",
    themes: ["cobalt", "blush", "sunset"]
  },
  {
    id: "cine",
    name: "Cine",
    description: "cinematic editorial storytelling with film grain, polaroids, and an end-card reveal",
    themes: ["noir-gold", "velvet", "teal-ember"]
  },
  {
    id: "lore",
    name: "Lore",
    description: "reel-trend story templates — blocky game town, lit 3D stickman set, paper collage, pixel quest, chalkboard doodle, risograph zine — 1-3 word narration captions, a turn/hook, three benefits, a count-up stat, and a gold end card",
    themes: ["town", "stickman", "collage", "pixel", "chalk", "riso"]
  }
];

export const MOTION_THEME_PALETTES = {
  signal: { bg: "#07130F", ink: "#F2F5EC", accent: "#C8FF2E" },
  orchid: { bg: "#12091F", ink: "#F6F0FF", accent: "#FF5CD6" },
  citrus: { bg: "#FFE14D", ink: "#101010", accent: "#FF2E63" },
  cobalt: { bg: "#1B2BFF", ink: "#FFF8EE", accent: "#FF7A1A" },
  blush: { bg: "#FFD3E4", ink: "#1B0B2E", accent: "#7A2BFF" },
  sunset: { bg: "#FF5A36", ink: "#FFF3E0", accent: "#1B2BFF" },
  "noir-gold": { bg: "#0C0A09", ink: "#F3E9D7", accent: "#D9A441" },
  velvet: { bg: "#2A0A14", ink: "#F7E8DC", accent: "#E8A598" },
  "teal-ember": { bg: "#0E2B33", ink: "#F4EBDD", accent: "#FF7B3D" },
  town: { bg: "#2B3A67", ink: "#FFFFFF", accent: "#FFC53D" },
  stickman: { bg: "#0A0D16", ink: "#F5F7FF", accent: "#FF6B35" },
  collage: { bg: "#EDE6D6", ink: "#1B1A17", accent: "#E23D28" },
  pixel: { bg: "#221C4A", ink: "#FFF6D6", accent: "#FFCE31" },
  chalk: { bg: "#1F3A32", ink: "#F4F1E4", accent: "#FFE066" },
  riso: { bg: "#F4EFE2", ink: "#1D2A6B", accent: "#FF4F8B" }
} as const;
