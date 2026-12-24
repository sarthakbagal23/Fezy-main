# Lore template — design review and QA log

Status: 6 themes, locked story, 16.0 s · 1080×1920 · 30 fps · 120 bpm.
Every theme was reviewed as a 15-frame contact sheet (0.9, 1.7, 3.2, 4.4, 5.8, 6.6, 7.8, 8.8, 9.6, 11.0, 12.0, 12.8, 13.45, 14.5, 15.4 s) with the demo config
(MOONLIGHT BAKERY, "In this town…" story, no logo, no photo). The sheets were checked for: opener legibility, caption fit,
turn readability, benefit/stat contrast, transition continuity, end-card lockup, and that all copy sits inside the social safe box.

## Round 1 — three storybook themes rejected

The first build shipped three themes with the same paper-craft look and only different colour palettes.
Critique: "one theme, three paint jobs" — no reason for a client to pick one over another, and none of them matched
the short-video formats clients actually ask for. Decision: replace them with six themes that differ in drawing
model, type treatment, motion and transition, not only in colour:

| id | format reference | drawing model | motion rule | transition |
|---|---|---|---|---|
| town | blocky game-town story | flat blocks, thick outlines, day/night palette flip | spring overshoot on words, characters hop in | yellow tile flash |
| stickman | film-lit 3D set + flat characters | dark set, cone spotlights, long shadows, flat cut-out people | smooth dolly and lighting cue | light flood |
| collage | torn-paper documentary | paper scraps, tape, marker, newsprint textures | pieces slide/rotate in like pinned notes | torn-sheet wipe |
| pixel | 16-bit RPG quest | 270×480 buffer ×4 nearest neighbour, dither, sprites, dialogue box | stepped 12 fps motion | mosaic tiles |
| chalk | chalkboard doodle | slate board, speckled chalk glyph bitmaps, hand-drawn strokes | strokes draw themselves on | sponge wipe |
| riso | risograph zine | warm paper, 3 multiply spot inks, halftone, misregistered type | flat print + register jitter at the turn | page feed |

## Round 2 — first pass of the new themes (contact-sheet findings and fixes)

| theme | findings on sheet | fix | after fix |
|---|---|---|---|
| town | blank frames (NaN canvas transform); opener/benefit blocks tight; S8 wipe crossed the end-card beat | helper called with an extra `ctx` arg; stack caps/centres retuned; wipe window moved to 26.05–27.1 beats | pass |
| stickman | none — opener, captions, lit turn, crowd, stat and end card clear | — | pass |
| collage | S2 captions missing (stale frame kept after a thrown error); stat number sat on the shop sign | hoisted `ACC` in `problem()`; added torn paper blob + dotted ring behind the stat | pass |
| pixel | blank canvas after S1 (wrong `sprite()` signature and call order); giant green grid filled the lower frame; stray rectangle rings around the stat | normalised `sprite(ctx, px, feet, …)`, imported `disc`; rebuilt background as street → lawn strip → dark ground base; replaced box rings with pixel sparkle bursts | pass |
| chalk | first version: baseline drift in cached chalk text; wipe reused a fragile board-swap hack; stat label sat on the chalk shopfront | explicit baseline anchor in `ctext`; single `skipBoard` path in `scene`/`wipe`; dark scrim behind the stat block | pass |
| riso | sun went muddy brown (blue × yellow × pink multiply); opener and hook type sat on artwork and lost contrast; stat rings looked like pale rectangles; label crossed the blue skyline | sun is now yellow + pink overprint with a pink dot ring; paper panels behind opener and hook; dotted circle rings for the stat beats; paper strip behind the stat label | pass |

## Round 3 — contract checks

- Safe box (x 80–930, y 260–1480): all headlines, captions, chips, stat blocks and end-card elements stay inside on every sheet.
  Scene props (skyline, board tray, street strip) intentionally bleed past it.
- Durations: 16.0 s, 120 bpm, 32 beats; HITS in `film.js` match the 53 cues in `tools/make_audio.py`.
- Audio: `mix.wav` 48 kHz stereo s24le, 16.000 s, −14.0 LUFS integrated, true peak −1.6 dBFS; the muxed mp4 (AAC 48 kHz stereo) measures −14.1 LUFS and −1.4 dBFS true peak (≤ −1 dBTP).
- Fonts: only Montserrat 800 (`Display`) and Inter 600 (`UI`) from `fonts/` (OFL).
- Rendering: 6/6 themes render snapshots without console errors; full 16 s mp4 renders with muxed `audio/mix.wav`.
- Integration: preview routes serve the bare template, the theme modules and reject traversal; skills tests and web typecheck pass.

## Round 4 — audit pass (fixes applied after review)

- `check.mjs` now accepts `--theme <id>` (it used to validate `config.js` only) and validates `{ bg, ink, accent }` colours.
- Removed dead code: empty shake wrappers in `town.js` / `stickman.js`, unused imports in five theme modules, leftover no-op locals in `riso.js`.
- Preview file route: dropped `immutable` from `cache-control` (unhashed filenames) and set `max-age=300`.
- Docs aligned with the code: shot-list notes for town, collage, pixel, chalk and riso now describe the effects the modules draw; `RESKIN.md` states that each theme owns its colours (a `{ bg, ink, accent }` object re-skins `town`) and documents the check `--theme` flag and the renderer capture flags.
- Not changed (accepted): the six themes repeat overlay scaffolding on purpose, so a theme can be re-skinned in one file without touching shared code; `film.js` keeps the `gold` state field for compatibility with existing theme contracts; the app-side skill config accepts preset theme ids only.

## Round 5 — live preview page fixes

- Bare `/motion-preview/lore` (no valid `format` query) now sets `?format=9x16` before the film module loads, so the live preview is not drawn in a 16:9 canvas. An empty or unknown `format` value counts as missing. Other templates keep their previous behaviour.
- The preview canvas fits the viewport (`max-width: 100vw; max-height: 100vh` with a `100dvh` fallback) so it letterboxes in wide windows instead of overflowing.
- Verified in the browser: canvas 1080×1920, aspect 0.5625, fully visible at 442×811 and 1282×720 panes; theme files and config query still load (`filmReady` true).

## Round 6 — "make the templates nice like our real reels": lit 3D town, camera shots, reel HUD (Dec 2026)

User feedback: the six looks did not feel like the real reels (Doomsday Lore Reel, AP Chem): lit 3D blocky worlds, one camera shot per segment,
lower-case thick-outlined captions with one accent word, series pill and yellow chapter ribbon at the top. Rework:

- `town` is now a real three.js scene (r169, MIT, vendored in `lore/vendor/three`; local import map added by the preview page route and `rerender.mjs`; look kit in `themes/_threekit.js`, adapted from the Roblox reel kit): golden-hour blocky town with a two-storey shop (brand sign or `im.logo`, clock, striped awning, display window, door with a CLOSED/OPEN swing sign), neighbours' houses, lamp posts, string lights, trees, fence, paving, hills, clouds, a rising sun, confetti and five blocky avatars with faces and poses. Dusk and cool before the turn; at beat 10 windows, sign, lamps and bulbs switch on in sequence, the sky cross-fades to warm, the sun rises and the crowd pops in around the hero. Seven camera shots with slow pushes, pans and arcs, handheld drift and impact shakes; 2D overlays are painted on top.
- All six themes now carry the reel HUD: dark series pill (brand) at the top, accent chapter ribbon with the opener (pulses on every shot change, exits before beat 26), lower-case Montserrat 800 captions with thick dark outline, soft shadow and the last word in the accent colour, numbered chips and the same end-card structure. Each theme draws one camera shot per segment (hard cuts on the story beats).
- `pixel.js` bug found on the first full pass: numeric `mix(a, b, k)` calls hit the kit's colour `mix()` (`h.slice is not a function`) and froze the film on the opener. Replaced with `lerp`.
- `town` fixing rounds from browser contact sheets: camera distances rescaled for a 9:16 frame (first pass was far too close), dusk/warm light levels and bloom retuned (sign and windows had blown out), sign emissive cut so the brand stays readable when lit, stat digits settled on the baseline (rolling fix), S3 camera/sign framing and S4 hero position adjusted, stray passer-by removed, end-card `hash01` import added.
- Verified in the browser preview (render mode, seeked stills): all six themes at 11 frames each plus two Hyperframes snapshots of the 3D town (hardware WebGL, default Moonlight Bakery copy). `check.mjs` is clean for every theme; the preview page scripts load without console errors (only the three.js PMREM sigma notice).
- Shipped demo refreshed: the default town render was re-run (`node lore/rerender.mjs`, Hyperframes 0.8.34, hardware WebGL, 3 workers, 1 m 50 s): `lore/final.mp4` (1080×1920, 30 fps, 480 frames, 16.0 s, H.264 + AAC) and `lore/poster.png` now show the 3D Moonlight Bakery reel. Frames pulled from the mp4 at 1.5/3.5/5.5/7.5/8.8/10/12/14.9 s were checked as a contact sheet.
- Audit pass fixes: removed dead code in `town.js` (unused imports, consts, field) and `riso.js` (`void W/H` no-ops); `chalk.js` no longer keeps `KX`/`LXREF` module state (helpers take `ctx, K`); `packages/skills/src/skills/motion-content.ts` now describes the new looks and reel HUD in the lore prompt.
- Remaining: only `town` was re-rendered to mp4; the other five looks were verified as browser stills. The pill/ribbon/caption helpers stay duplicated in each theme on purpose (a theme stays a single self-contained file). `final.mp4` is the only full render; `out/lore/<other>.mp4` files are from the previous look.

### Round 7 — town is the main look
User feedback: keep the town look; the other five looks are weaker. Decision: make `town` the default for every viral reel and treat the other five as opt-in alternates.
- Prompt: `motion-content.ts` tells the model to always use theme `town` for lore and to pick another look only when the user asks for it (by look name or opener phrase). The viral-reel mode note, the edit-mode note and the brief note say the same.
- Guard: `loreThemeChoice()` keeps a non-town theme only when the user's words name that look or its opener phrase (for example "pixel art", "chalkboard", "riso", "In this world…"). Otherwise the theme becomes `town` and a dropped look's default opener becomes "In this town…". Brand-derived page colours re-skin `town` only; an asked-for alt look keeps its own palette.
- Copy: skill registry, intent router, lore comments, `RESKIN.md`, `_CONTRACT.md`, `shotlist.md` and the landing page feature card now say town is the main look and the other five are alternates. On the landing card the town row stays highlighted ("Picked") and the five alt rows are dimmed ("Main + 5 alt").
- Tests: `motion-content.test.ts` and `viral-reel.test.ts` assert town by default and an alternate look only on request, for `generateMotion`, `generateMotionBrief` and the viral-reel skill.

## Known limits

- Review was done on stills and contact sheets, not on a watched video playback; motion feel (spring timing, wipe pacing) was checked only by the
  keyframe times above. The six full mp4 renders were verified by probe (frame count, size, frame rate, audio levels), not watched.
- Renders use Hyperframes 0.8.34 with local Chrome and screenshot capture (`--experimental-fast-capture=false`); a machine without Chrome needs `HYPERFRAMES_BROWSER_PATH`.
- Auto-captions are split by `chunkText` (≤ 3 words, ≤ 15 characters); very long single words shrink to fit but can look small.
