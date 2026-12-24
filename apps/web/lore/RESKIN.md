# Re-skin the lore template (about a minute of editing)

Edit ONLY `config.js`. Timing, music and story beats are locked, so changing text never breaks the sync. The six themes are separate art-style modules in `themes/`: `town` is the main look, and the other five are alternates used only when the user asks for them. You pick one with `theme`.

## Fields

| field | limit | notes |
|---|---|---|
| brand | 18 chars | brand sign inside the world and the end-card lockup |
| opener | 24 chars | the first card, e.g. `In this town…`. Match the theme (see below); when empty, the app fills the theme default |
| hook | 28 chars | 1-4 words works best; the turn, slammed in when the world changes |
| subline | 50 chars | the problem; auto-split into 1-3 word captions, longest word takes the accent |
| benefits | 3 x 24 chars | exactly three; one 1-second shot each |
| statValue | 6 chars | digits roll up; e.g. 120+  48h  $5K  3x |
| statLabel | 28 chars | under the number |
| cta | 24 chars | end-card call to action |
| handle | 28 chars | URL or @handle |
| logo | file path or null | drawn inside the theme and in the end-card lockup; null = text-only lockup |
| image | file path or null | shown in the stat shot; null = type-only stat shot |
| theme | theme id, or `{ bg, ink, accent }` | id picks the art style; a colour object keeps the `town` art style with your colours |

Over-limit text is shrunk to fit and a warning is printed to the console.

## Themes

`town` is the main look and the default for every viral reel. The five looks after it are alternates, used only when the user asks for one (by look name or by its opener phrase).

| id | vibe | default opener | palette (bg / ink / accent) | best for |
|---|---|---|---|---|
| town | Real 3D blocky town (three.js): golden-hour shopfront that lights up, blocky avatars with faces, string lights, bloom, one camera shot per segment | In this town… | #2B3A67 / #FFFFFF / #FFC53D | local shops, communities, "one rule" stories |
| stickman | Film-lit night set with flat stickman characters: spotlights, long shadows, moon, string lights, one camera shot per segment | In this world… | #0A0D16 / #F5F7FF / #FF6B35 | big-picture brand statements, launches with a message |
| collage | Torn-paper documentary collage: paper shopfront, halftone cutouts, tape, pins, red marker and string, camera shots | Here's the thing… | #EDE6D6 / #1B1A17 / #E23D28 | explainers, problems and evidence, "how it really works" |
| pixel | 16-bit pixel quest: dither sky, hero and neighbours, lit shop, dialogue-box captions, pixel HUD, camera pans | In this game… | #221C4A / #FFF6D6 / #FFCE31 | games, apps, tech, challenges and quests |
| chalk | Chalkboard doodle: slate, chalk-drawn shop that lights up, stick-figure cast, chalk tray, slow push-in shots | Picture this… | #1F3A32 / #F4F1E4 / #FFE066 | simple ideas, education, cosy and handmade brands |
| riso | Risograph zine print: cream paper, flat spot inks, halftone, misregistered plates, print-shop street with camera shots | Word on the street… | #F4EFE2 / #1D2A6B / #FF4F8B | culture, streetwear, events, zines, bold offers |

All six looks share the reel HUD of the real reels: a dark series pill with the brand at the top, a yellow chapter ribbon carrying the opener (it pulses on every shot change), lower-case thick-outlined captions with the last word in the accent colour, one camera shot per segment, and the same end card.

Keep `opener` in step with `theme`: town → "In this town…", stickman → "In this world…", collage → "Here's the thing…", pixel → "In this game…", chalk → "Picture this…", riso → "Word on the street…". In the app, a missing opener is filled from the theme.

Colours: each preset's palette is part of its art direction and lives in its theme module (`themes/<id>.js`) — riso and chalk also use their own ink colours. `THEMES` in `config.js` holds the preset lookup. A custom `{ bg, ink, accent }` object re-skins the `town` art style; the app's skill config only sends preset ids.

## What stays fixed

- 16.0 s · 1080x1920 (9:16) · 30 fps · 120 bpm. Nine shots: opener → problem captions → hook/turn → three benefits → stat → transition → end card. Full breakdown in `docs/shotlist.md`.
- Music and sound cues (`audio/mix.wav`) never change with the copy. Every cue sits on the 120 bpm grid in `beats.json`.
- Layout boxes auto-fit the text. Colours come from the theme palette; the theme module picks the textures, type treatment and props.

## Check the copy

    cd apps/web
    node lore/check.mjs
    node lore/check.mjs --theme pixel      # check the copy as it renders with another theme

Prints `config ok` when every field fits. Warnings: a field over its limit (it will be shrunk to fit), `benefits` not exactly 3 entries, a colour that is not `#rrggbb`, or a theme id that is not one of the six (the film falls back to `town`).

## Render

Run from `apps/web` (the folder that contains `lore/`):

    # default config (town demo) -> out/lore/final.mp4, copied to lore/final.mp4 + lore/poster.png
    node lore/rerender.mjs

    # another theme with the same copy -> out/lore/pixel.mp4
    node lore/rerender.mjs --theme pixel

    # render another copy file, or override only the opener
    node lore/rerender.mjs --theme chalk --config path/to/config.js
    node lore/rerender.mjs --theme pixel --opener "In this game…"

    # still frames only (fast; times in seconds) -> out/lore/snaps/
    node lore/rerender.mjs --theme riso --snap 0.8,2.4,4.4,6.2,8.6,11.8,13.4,14.9

Options: `--theme <id>`, `--config <file.js>`, `--opener "<text>"`, `--out <file.mp4>`, `--snap <seconds,...>`, `--gpu` (passes `--browser-gpu` to Hyperframes).

Full renders call Hyperframes with screenshot capture (`--experimental-fast-capture=false --workers 3`, quality `standard`): the faster drawElement capture fails on a 2D canvas in Windows Chrome.

Needs node 22+, ffmpeg on PATH and npx (Hyperframes 0.8.34 is fetched on first use). Chrome must be installed; set `HYPERFRAMES_BROWSER_PATH` to the Chrome executable if Hyperframes cannot find it.

All renders go to `apps/web/out/lore/`. Only a render with the default config and no `--out` also copies `final.mp4` and `poster.png` next to this file.

## Audio

`audio/mix.wav` ships with the template. To rebuild it from the synth script (original synthesized sounds only, no samples):

    uv run --quiet --with numpy python lore/tools/make_audio.py

Writes `audio/music.wav`, `audio/sfx.wav` and `audio/mix.wav`: 16.000 s, 48 kHz stereo s24le, -14 LUFS, true peak <= -1 dBTP. The cue list is the `HITS` array in `film.js` (beat numbers x 0.5 = seconds).
