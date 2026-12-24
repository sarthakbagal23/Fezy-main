# Lore theme module contract

`lore/film.js` is the engine: config, story clock, fonts, images, sound cues, frame loop.
Each art style is one self-contained ES module in this folder: `town.js`, `stickman.js`, `collage.js`, `pixel.js`, `chalk.js`, `riso.js`.

## Module shape

```js
export const meta = {
  id: 'pixel',                      // file name without .js
  name: 'Pixel Quest',              // shown in docs / skills registry
  opener: 'In this game…',          // recommended default opener (<= 24 chars)
  palette: { bg: '#221C4A', ink: '#FFF6D6', accent: '#FFCE31' },
  blurb: 'One sentence.',
};
export async function init(ctx, K, im) {} // optional: pre-render offscreen canvases / patterns, or build a 3D stage (film awaits it)
export function post(ctx, s, K, im) {} // optional: screen-space pass after draw (grain, scanlines); NOT motion-blurred
export default function draw(ctx, s, K, im) { /* paint the WHOLE 1080x1920 frame for time u */ }
```

- `ctx` is a 2D context of a 1080×1920 canvas. `im` is `{ logo?: HTMLImageElement, image?: HTMLImageElement }` (keys absent when not configured).
- `s = { u, t, turn, gold }`:
  - `u` — beat number, 0..32 (1 beat = 0.5 s, 120 bpm). **All timing uses `u`.**
  - `t` — seconds, 0..16.
  - `turn = u - 10` — beats since the turn (5.0 s).
  - `gold = E.outCubic(prog(u, 19.6, 21.2))` — 0..1 warm "golden hour" ramp.
- `K.prog(u, a, b)` gives 0..1 progress between beats a and b. `K.springU(u, u0, K.SPRING.bouncy)` gives a spring from beat u0.

## Story clock (beats)

| shot | beats | seconds | what must be on screen |
| --- | --- | --- | --- |
| S1 opener | 0–4 | 0–2.0 | `K.OPENER` (words `K.OPENER_W`, last word = accent). Words land ~`0.1 + i*0.15` (glyph/word stagger), underline or flourish ~1.1, exit 3.55–4.0. |
| S2 problem | 4–10 | 2.0–5.0 | One caption at a time from `K.CAPS`: `K.capAt(u)` → `{ws, hi, t0, t1, i, n}` (`ws` = words, `hi` = index of the word to accent, `t0..t1` = life in beats). Enter at `t0 + 0.02`, exit `t1 - 0.2 .. t1`. Scene shows the world BEFORE the turn (asleep, closed, grey, cold, "the problem"). |
| S3 hook / turn | 10–14 | 5.0–7.0 | World transforms AT 10.0 (impact, shake, lights/colour/portal). `K.HOOK_W` stack slams in at `9.95 + i*0.12`, last word accent; underline ~10.35–11.0; exit 13.55–14.0 (move up/out). |
| S4 benefit 1 | 14–16 | 7.0–8.0 | `K.BENE_W[0]`, chapter chip "01", words pop from 14.06 + i*0.24 (sound pops at 14.3/14.6/14.9); exit 15.84–16. |
| S5 benefit 2 | 16–18 | 8.0–9.0 | `K.BENE_W[1]` + chip "02"; exit 17.84–18. |
| S6 benefit 3 | 18–20 | 9.0–10.0 | `K.BENE_W[2]` + chip "03"; exit 19.84–20. |
| S7 stat | 20–26 | 10.0–13.0 | `K.STAT` rolls up 20.0→21.8 (digits roll; non-digits pop 21.55+), `K.LABEL` rises at 22.1; beat pulses at 22.5/23.5/24.5; `im.image` (if present) enters ~19.95; exit/zoom 25.0–26.0. |
| S8 transition | 26–28 | 13.0–14.0 | Dramatic reveal into the end card (iris, flood, wipe, peel, dissolve — in the theme's own language), starts at 26.0, complete by ~28.0. |
| S9 end card | 28–32 | 14.0–16.0 | Opener chip 28.08; `K.CTA_W` stack slams 28.22 + i*0.11, last word accent (shake at 28.28); `K.HANDLE` pill 28.85; brand lockup `K.BRAND` (+ `im.logo` if present) 29.2; hold to 32. |

Sound cues (HITS in `film.js`, beat numbers = `u`) — hit these moments visually:
`0` impact, `0.1` pop, `0.5/1.0/1.5` ticks, `1.7` underline whoosh, `3.55` dive whoosh, `4.3/5.3/6.3/7.3/8.3/9.3` narration ticks, `8.0` riser, `10` impact+sub, `10.55` bell, `11/11.5` sparkle pops, `13.55` exit whoosh, `14/16/18` thuds, `14.3/14.6/14.9` (16.3/16.6/16.9, 18.3/18.6/18.9) word pops, `18.4` rocket whoosh, `20/20.5/21/21.5` stat ticks, `21.8` stat thud, `22.1` stat bell, `22.5/23.5/24.5` ring pops, `25.45` flood whoosh, `26.0` riser, `26.2` bell, `27.0` pop, `28` impact, `28.3/28.55/28.8` CTA pops, `28.9` handle pop, `29.25` lockup bell, `29.5` crash.

## The kit (`K`)

- Copy tokens: `CF, BRAND, OPENER, OPENER_W, HOOK_W, CTA_W, BENE_W, BENEFITS, STAT, LABEL, HANDLE, CTA, CAPS, capAt(u)`.
- Palette: `BG, INK, ACC, OUT` (dark ink for outlines), `ONACC` (readable text on ACC), `light` (true on light backgrounds).
- Math/motion: `TAU, E, prog, lerp, clamp, bump, springU, SPRING, wobble, ring, kf, shake, mix, hexRgb, zoomAbout, hash01, mulberry32, noise1, hexA, contrast, DISPLAY, UI, BEAT, STORY, SAFE`.
- Type: `font(size, weight, fam)`, `layout(ctx, str, f, track)`, `fitSize(ctx, str, weight, fam, maxW, maxPx, track)`, `text(ctx, str, x, y, f, color, align, track)`, `glyph(ctx, ch, x, y, f, color, sx, sy, rot)`, `wrapWordsC(ctx, ws, size, trackEm, maxW)`, `fitBlockC(ctx, ws, maxW, maxH, cap, min, maxLines)`, `stackLayout(ctx, ws, maxW, maxH, cap, trackEm)` + `stackDrawAt(ctx, st, cx, cy, fn)`.
- Draw helpers: `disc(ctx,x,y,r,color)`, `fill(ctx,color)`, `rrect(ctx,x,y,w,h,r)`, `cover(ctx,img,x,y,w,h,{fx,fy,zoom,radius})`, `crop`, `scrim(ctx,cx,cy,rx,ry,color,a)`, `outGlyph`, `outText`, `riseOut(ctx,str,x,base,size,fill, k, {fam,weight,track,align,outline,lw})`, `spark`, `shoot`.
- Only two font faces exist: **Display = Montserrat 800**, **UI = Inter 600**. Both are loaded before draw. (Pixel/chalk/riso text effects must be built from these two faces.)

## Imports and the 3D `town` theme

- A theme imports only `./_kit.js`. The one exception is `town.js`: it also imports `./_threekit.js`, the shared three.js look kit (lit renderer, bloom, blocky avatars, props, poses).
- `_threekit.js` loads three.js (MIT, r169) from `../vendor/three/three.module.js`. That file is listed in the preview file route, and both the preview page route and `rerender.mjs` add the import map `{"three": "./vendor/three/three.module.js"}` for the `lore` template. No network is needed at preview or render time.
- `town.init` builds the WebGL scene in an offscreen 810×1440 canvas and `town.draw` blits it with `ctx.drawImage` before painting the 2D overlays. If WebGL is missing, `town` silently falls back to a painted 2D backdrop.
- `town` is the main look (the default for every viral reel); keep three.js inside `town`. The other five themes are opt-in alternates and stay pure 2D canvas modules.

## Hard rules

1. 1080×1920, 30 fps, pure function of time. No `Math.random`, no timers, no state carried between frames. Cache immutable offscreen canvases/patterns in `init`.
2. Keep ALL text and critical content inside `K.SAFE`: **x 80..930, y 260..1480** (social UI covers the top 250 px, bottom 430 px and right 150 px). Backgrounds and decoration may bleed to the edge.
3. Every string shown must come from `K` tokens (never hardcode demo copy). Never draw an empty string.
4. Limits: opener 24, hook 28, subline 50, benefits 24 each, statValue 6, statLabel 28, cta 24, brand 18, handle 28 — shrink to fit, never overflow.
5. `im.logo` / `im.image` are optional. Use `im.logo` for the brand sign / lockup, `im.image` in the stat shot, and never break when absent.
6. Paint the full opaque frame. Target < 8 ms per draw call at 1080×1920 (draw runs 6× per frame for motion blur). Pre-render heavy textures in `init`.
7. Do not edit `film.js`, `_kit.js`, `config.js`, `check.mjs` or `rerender.mjs` — only your own theme file.

## Test loop (run from `fezy/apps/web`)

```bash
export HYPERFRAMES_BROWSER_PATH="C:/Program Files/Google/Chrome/Application/chrome.exe"
node lore/rerender.mjs --theme pixel --opener "In this game…" --snap 0.9,1.7,3.2,4.4,5.8,6.6,7.8,8.8,9.6,11.0,12.6,13.4,14.5,15.4
```

Stills land in `out/lore/snaps/pixel-frame-*.png` (times in seconds). Downscale to small JPEGs to view them (`read_files` needs < 768 KB):

```bash
mkdir -p out/lore/prev
for f in out/lore/snaps/pixel-frame-*.png; do b=$(basename "$f" .png); ffmpeg -y -loglevel error -i "$f" -vf scale=432:768 -q:v 4 "out/lore/prev/$b.jpg"; done
```

Then view the JPEGs with `read_files` and iterate until every shot looks deliberate, readable and on-style.
Full render: `node lore/rerender.mjs --theme pixel --opener "In this game…"` → `out/lore/pixel.mp4` (~1–2 min).
