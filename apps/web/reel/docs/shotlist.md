# Reel Template: shot list
15 s · 128 bpm (period 0.469 s) · 32 beats · format: 9x16 (1080x1920) only
Music: synthesized house, G minor, drop on beat 8, end card on beat 28 · VO: none
Palette "signal": bg #07130F (forest black) · ink #F2F5EC · accent #C8FF2E (acid lime), the only accent
Type: Bricolage Grotesque 800 (display) + Inter 600 (UI), both bundled in fonts/

All copy lives in `config.js` (window.CONFIG). Scene lengths and the beat grid are fixed, so changing text never changes timing or music.
Hook auto-splits into two balanced lines (last word takes the accent). Every text element auto-fits its box.

| # | beats | time | shot | on screen | motion | out (what carries) | sound |
|---|-------|------|------|-----------|--------|--------------------|-------|
| 1 | 0-2 | 0.00-0.94 | Hook line 1 | pure type, ink on bg, fills width | glyphs rise through a mask with springs, accent bar sweeps under, 6% push-in | line zooms (log space) into its own counter shape | impact @0, click @1 |
| 2 | 2-4 | 0.94-1.88 | Hook line 2 | bg flips to accent, ink text, last word cut out in bg colour | slams in from the right with squash-and-settle, shake on land | whip left: shot 3 enters as 2 exits | thud @2, whoosh peak @3.8 |
| 3 | 4-8 | 1.88-3.75 | Subline + brand | three marquee rows of the brand name scrolling in alternate directions behind the subline | subline rises word by word on half-beats; rows accelerate toward the drop | marquee rows wipe up and out, revealing accent | riser ending @8, tick x4 on words |
| 4 | 8-10 | 3.75-4.69 | Benefit 1 (the drop) | accent full-frame, benefit in ink, huge, one big ring in bg colour | text pushes in from left while shot 3 leaves, ring scales in log space | ring expands through the frame | impact @8, pop @9 |
| 5 | 10-12 | 4.69-5.63 | Benefit 2 | bg, benefit in ink with accent underline slab | stacks up from below with overshoot, slab draws left to right | slab drops and becomes the floor of shot 6 | click @10, pop @11 |
| 6 | 12-14 | 5.63-6.56 | Benefit 3 | ink-coloured full frame, benefit in bg colour | whip from right, per-word stagger on the half-beat | push-through into rhythm stack | thud @12, pop @13 |
| 7 | 14-16 | 6.56-7.50 | Rhythm stack | hook words and brand repeated as 4 stacked lines, alternating solid and outline | lines slam in on 14, 14.5, 15, 15.5 and scale together | stack collapses to a single point | click x4, sub @14, whoosh @15.7 |
| 8 | 16-22 | 7.50-10.31 | Proof stat | stat value huge, label under it; type-only: rings and radial lines; if `image` set: masked panel with parallax behind | digits roll up 16-18, impact shake @18, label snaps @18.5, ring pulse @20, slow push | value scales to flood the frame | tick (counter) 16-18, thud @18, bell @18.5, pop @20 |
| 9 | 22-26 | 10.31-12.19 | Recap chips | the 3 benefits as pill chips, stacked, popping in; with `image`: full-bleed crop behind, slow drift | chips spring in on 22, 22.5, 23, 23.5, then hold; background shifts one palette step | chips drain left | blip x3, whoosh peak @25.8 |
| 10 | 26-28 | 12.19-13.13 | Anticipation | everything clears to bg, one accent dot at centre | dot breathes, then grows in log space to flood | flood = end card colour | riser ends @28 |
| 11 | 28-32 | 13.13-15.00 | End card | accent field, CTA huge in ink, handle beneath, brand lockup, logo if set | CTA slams in, handle rises, lockup settles; hold still for the last 1.9 s | none | impact @28, bell @29, crash tail |

Formats:
- 9x16 only. Text is composed inside FORMAT.safe (clear of the top and bottom UI bands of Reels/TikTok), line lengths capped by the char limits in config.js.
- No image or logo set: shots 8 and 9 use the type-only version; the end card drops the logo slot and re-centres. Both versions get checked in the critique loop.

Editable fields (config.js): brand (18), hook (28), subline (50), benefits x3 (24 each), statValue (6), statLabel (28), cta (24), handle (28), logo (file or null), image (file or null), theme ("signal" | "orchid" | "citrus" | custom bg/ink/accent).
Presets: signal #07130F/#F2F5EC/#C8FF2E · orchid #12091F/#F6F0FF/#FF5CD6 · citrus #FFE14D/#101010/#FF2E63

Demo copy for the first render: NORTHWIND / "BUILD SOMETHING PEOPLE REMEMBER" / "A 48-hour hackathon for ambitious builders" / "Ship fast", "Meet your team", "Win real prizes" / 120+ "builders competing" / "Register now" / northwind.dev

Longest gap without a new event: beats 20-22 (0.94 s) in the stat shot. Average shot length: 1.36 s.
