// Lore Template (9:16). Pure function of time: window.seek(t) paints frame t.
// ENGINE ONLY: config, story clock, fonts, images, sound cues and frame loop live here.
// Each art style is a self-contained module in themes/<id>.js — see themes/_CONTRACT.md.
// ALL copy and colours come from config.js (window.CONFIG / window.THEMES).
import * as M from './lib/motion.js';
import { makeKit, DISPLAY, UI, font } from './themes/_kit.js';
import * as town from './themes/town.js';
import * as stickman from './themes/stickman.js';
import * as collage from './themes/collage.js';
import * as pixel from './themes/pixel.js';
import * as chalk from './themes/chalk.js';
import * as riso from './themes/riso.js';

const THEME_MODULES = { town, stickman, collage, pixel, chalk, riso };
const THEME_NAMES = Object.keys(THEME_MODULES);

// ------------------------------------------------------------------ config
const DEFAULTS = {
  theme: 'town', brand: 'BRAND', opener: 'In this town…', hook: 'ONE DOOR STAYED OPEN',
  subline: 'Every shop on Main Street closes at six.',
  benefits: ['Benefit one', 'Benefit two', 'Benefit three'], statValue: '100+', statLabel: 'reasons to care',
  cta: 'Learn more', handle: 'yourbrand.com', logo: null, image: null,
};
const CF = Object.assign({}, DEFAULTS, window.CONFIG || {});
CF.benefits = [0, 1, 2].map((i) => String((CF.benefits || [])[i] ?? DEFAULTS.benefits[i]));

const LIMITS = { brand: 18, opener: 24, hook: 28, subline: 50, statValue: 6, statLabel: 28, cta: 24, handle: 28 };
for (const [k, max] of Object.entries(LIMITS)) {
  if (String(CF[k]).length > max) console.warn(`config.${k} is ${String(CF[k]).length} chars (max ${max}): shrunk to fit`);
}
CF.benefits.forEach((b, i) => { if (b.length > 24) console.warn(`config.benefits[${i}] is ${b.length} chars (max 24): shrunk to fit`); });

// theme id -> module; a custom { bg, ink, accent } object keeps the requested colours on the town module
const custom = !!CF.theme && typeof CF.theme === 'object';
const SCENE = (typeof CF.theme === 'string' && THEME_MODULES[CF.theme]) ? CF.theme : 'town';
const MOD = THEME_MODULES[SCENE];
const fallbackPal = MOD.meta.palette;
const rawPal = custom ? CF.theme : (((window.THEMES || {})[SCENE]) || fallbackPal);
const PAL = {
  bg: rawPal.bg || fallbackPal.bg,
  ink: rawPal.ink || fallbackPal.ink,
  accent: rawPal.accent || fallbackPal.accent,
};
const K = makeKit(CF, PAL);

// ------------------------------------------------------------------ sound: every accent, on the 120 bpm grid
// Beat numbers (u) = beat * 0.5 seconds. tools/make_audio.py reads the same list.
export const HITS = [
  [0, 'opener lands', 'impact'],
  [0.1, 'opener rise', 'pop', { pitch: 'A5', gain: 0.8 }],
  [0.5, 'opener word', 'tick'], [1.0, 'opener word', 'tick'], [1.5, 'opener word', 'tick'],
  [1.7, 'underline', 'whoosh', { len: 0.4, from: 500, to: 2400 }],
  [3.55, 'dive into the world', 'whoosh', { len: 0.45, from: 400, to: 2600 }],
  [4.3, 'narration', 'tick'], [5.3, 'narration', 'tick'], [6.3, 'narration', 'tick'],
  [7.3, 'narration', 'tick'], [8.3, 'narration', 'tick'], [9.3, 'narration', 'tick'],
  [8, 'riser into the turn', 'riser', { len: 1.0 }],
  [10, 'THE TURN', 'impact'],
  [10, 'sub drop', 'sub', { len: 0.5 }],
  [10.55, 'lights on', 'bell', { pitch: 'D6' }],
  [11, 'lights sparkle', 'pop', { pitch: 'A5' }], [11.5, 'lights sparkle', 'pop', { pitch: 'D6' }],
  [13.55, 'hook exit', 'whoosh', { len: 0.4, from: 2400, to: 500 }],
  [14, 'benefit 1', 'thud'],
  [14.3, 'word', 'pop', { pitch: 'D6' }], [14.6, 'word', 'pop', { pitch: 'F6' }], [14.9, 'word', 'pop', { pitch: 'A6' }],
  [16, 'benefit 2', 'thud'],
  [16.3, 'word', 'pop', { pitch: 'D6' }], [16.6, 'word', 'pop', { pitch: 'F6' }], [16.9, 'word', 'pop', { pitch: 'A6' }],
  [18, 'benefit 3', 'thud'],
  [18.3, 'word', 'pop', { pitch: 'D6' }], [18.6, 'word', 'pop', { pitch: 'F6' }], [18.9, 'word', 'pop', { pitch: 'A6' }],
  [18.4, 'rocket', 'whoosh', { len: 0.8, from: 500, to: 3000 }],
  [20, 'stat roll', 'tick'], [20.5, 'stat roll', 'tick'], [21, 'stat roll', 'tick'], [21.5, 'stat roll', 'tick'],
  [21.8, 'stat lands', 'thud'],
  [22.1, 'stat label', 'bell', { pitch: 'D6' }],
  [22.5, 'ring', 'pop', { pitch: 'G5' }], [23.5, 'ring', 'pop', { pitch: 'A5' }], [24.5, 'ring', 'pop', { pitch: 'D6' }],
  [25.45, 'flood', 'whoosh', { len: 0.6, from: 500, to: 2800 }],
  [26, 'riser into end', 'riser', { len: 2.0 }],
  [26.2, 'iris sparkle', 'bell', { pitch: 'A5' }],
  [27.0, 'iris open', 'pop', { pitch: 'D6' }],
  [28, 'END CARD', 'impact'],
  [28.3, 'cta word', 'pop', { pitch: 'D6' }], [28.55, 'cta word', 'pop', { pitch: 'F6' }], [28.8, 'cta word', 'pop', { pitch: 'A6' }],
  [28.9, 'handle', 'pop', { pitch: 'D6', gain: 0.9 }],
  [29.25, 'lockup', 'bell', { pitch: 'C6' }],
  [29.5, 'tail', 'crash', { len: 1.8 }],
];

// ------------------------------------------------------------------ film
const IMG = {};
if (CF.logo) IMG.logo = CF.logo;
if (CF.image) IMG.image = CF.image;
const state = (u) => ({ u, turn: u - 10, gold: M.E.outCubic(M.prog(u, 19.6, 21.2)) });
const drawFrame = typeof MOD.default === 'function' ? MOD.default : (typeof MOD.draw === 'function' ? MOD.draw : null);

M.film({
  fonts: [font(100, 800, DISPLAY), font(40, 600, UI)],
  images: IMG,
  hits: HITS,
  samples: () => 6,
  async init(ctx, im) {
    if (typeof MOD.init === 'function') await MOD.init(ctx, K, im || {});
  },
  draw(ctx, u, t, im) {
    const s = { ...state(u), t };
    ctx.save();
    ctx.fillStyle = K.BG; ctx.fillRect(0, 0, K.W, K.H);
    if (drawFrame) drawFrame(ctx, s, K, im || {});
    ctx.restore();
  },
  post(ctx, u, t, im) {
    if (typeof MOD.post === 'function') {
      const s = { ...state(u), t };
      ctx.save(); MOD.post(ctx, s, K, im || {}); ctx.restore();
    }
  },
});
