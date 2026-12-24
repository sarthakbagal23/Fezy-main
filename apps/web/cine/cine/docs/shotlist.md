# cine: shot list
15 s · 96.0 bpm (measured 95.997, grid fit rms 0.74 ms) · 24 beats · 1 beat = 0.625 s · 9x16 only (1080x1920), 30 fps
Music: synthesized `--flavor lofi --mode dorian --tonic D`, 6 bars. Sections: intro beats 0-4, main (the drop) beat 4 = bar 2, end beat 20 (the resolve under the end card). VO: none.
Time = 0.00125 + beat x 0.62502 s. Beats are the only unit in film.js, so changing copy never moves a cut or a sound.

## Shots

| # | beats | time (s) | shot | graphics (all vector, from CONFIG) | motion | out (what carries) | sound (hits, on grid) |
|---|-------|----------|------|-----------------------------------|--------|--------------------|-----------------------|
| 1 | 0-4 | 0.00-2.50 | **Cold open.** Warm black, letterbox bars open, hook word by word: BUILD (roman) SOMETHING (italic) PEOPLE (roman) REMEMBER (italic, accent). Stickers kick in on beat 3 | serif hook, 2 light-leak washes, film grain, gate flicker, dust, 2-3 stickers | frame 0 is already mid-move (bars at 70% open, word 1 mid-spring). One word per beat, each rack-focus blur-in. Slow 4% push on the stack | the accent word REMEMBER swells and becomes the sun disc of shot 2 (match cut on colour + position) | thud @0, pop @1 @2 @3 (D5 F5 A5), riser ends @4 |
| 2 | 4-8 | 2.50-5.00 | **B-roll A, hold #1 (2.5 s).** Golden-hour parallax: sun disc, 4 silhouette layers (city skyline front, ridges behind), drifting haze, dust motes crossing the lens. Subline as lower third at 4.5. Viewfinder HUD joins at 6.5 | skyline layers, sun, haze, bokeh specks, lower-third card (subline + thin accent rule), HUD (REC dot, timecode, focus brackets, battery) | slow dolly push in log space (1.0 to 1.18) with per-layer parallax; sun climbs 1 beat; at 7 focus brackets snap onto the sun with a rack-focus pull | HUD stays on screen across the cut (same timecode keeps counting) | **impact @4 (the drop, full-flash #1)**, click @4.5, blip @6.5, click @7 |
| 3 | 8-10 | 5.00-6.25 | **Viewfinder + slate.** Clapperboard with brand + "TAKE 1" claps on downbeat 8, REC HUD over it | slate (brand, TAKE 1, scene/roll numbers, striped clapper arm), HUD, tagline ("48 hours. One weekend.") chalked on the slate | board is already dropping on frame 0 of the shot; arm claps closed at 8 with a 6 px shake and squash; hold 9-10 with slow push | whip pan left, both shots on screen, polaroid stack arrives on the same edge | thud + click @8, tick @9, whoosh peaks @10 |
| 4 | 10-12 | 6.25-7.50 | **Benefit polaroids.** Three polaroids flick in with handwritten captions, one sticker each. Photos are the user's image in three crops, or three generated scenes (dusk skyline, sea horizon, spotlight beam) | 3 polaroids (white frame, photo, Caveat caption), 3 stickers, paper wobble | polaroid 1 @10, 2 @10.5, 3 @11, each flicked in from the whip edge with rotation + settle; stickers pop half a beat after their card; hold 11-12 with slow drift | stack slides down and out as the film strip scrolls up (sprocket edge carries) | click @10 @10.5 @11, pop @10.5 @11 @11.5 |
| 5 | 12-14.5 | 7.50-9.06 | **Proof.** Huge serif numeral rolls like a film counter (3 odometer columns, last column still spinning) and lands on 120+ at beat 13. Film strip with sprocket holes scrolls behind it, leader-style ring sweeps | numeral (Playfair 900, lining figures), film strip, lower-third label ("builders competing"), confetti/glitter in accent + ink | columns already rolling on frame 0; landing slam with squash, 10 px shake, flare streak; confetti on the impact; label slides in 13.5; hold to 14.5 | flare streak sweeps right and carries into the bokeh | whoosh @12, **impact @13** (gold flare streak, not a white flash), short crash @13, tick @13.5 |
| 6 | 14.5-16 | 9.06-10.00 | **Emoji / bokeh burst.** The last hook word, REMEMBER, huge in italic accent, with stickers and a ticket stub floating up at three depths behind it, bokeh circles drifting, user image (Ken Burns + rack focus) or generated gradient scene behind | big word, 6-8 stickers at 3 depth blurs, ticket stub "ADMIT ONE" + brand, bokeh, flare sweep | word springs from 130% to 100% (rack focus blur to sharp); stickers rise at different speeds; flare streak sweeps at 15.5 | polaroid modal drops from above into the flare | whoosh @14.5, pop @15 @15.5 (A5 D6), whoosh @15.5, riser (len 1.25) ends @16 |
| 7 | 16-20 | 10.00-12.50 | **Polaroid modal CTA, hold #2 (2.5 s).** Big polaroid drops in: photo, caption strip = modalTitle in script ("You're invited"), modalBody below, button chip "Reserve my spot", "Not now" dismiss. Touch taps the button at 18.5, ripple, light leak washes to the end card | big polaroid, body text, button chip, dismiss link, touch ripple, hand-touch dot | polaroid drops with a bouncy spring and 3 degree paper wobble; slow push in log space; touch travels in on an arc, presses at 18.5 (chip squashes), ripple; leak builds 19 to 20 | warm leak wash (accent, screen blend) fills the frame; end card is already under it on beat 20 | thud @16, tick @18.5, blip @18.5, riser ends @20 (starts 18.75), whoosh @19.5 |
| 8 | 20-24 | 12.50-15.00 | **End title card.** "A NORTHWIND production" (credit, mono small caps), cta "Register now" in large serif (roman + italic), handle in mono, ticket stub. Titles animate in 20-21.5, then a held still 21.5-24 (1.56 s) with a slow push | credit line, cta, handle, thin gold rules, grain, vignette, last letterbox bars | credit @20.5, cta words @21 (italic accent on the last word), handle @21.5; then only the 4% slow push + grain + flicker | end | **impact @20 (full-flash #2)**, bell @20.5 D6, bell @21 A6, blip @21.5 |

Cuts at beats 4, 8, 10, 12, 14.5, 16, 20 (every 1-2.5 beats outside the two holds). Longest gap without a new event: beats 4.5-6.5 (1.25 s), well under 4 s.
Light leaks (warm gradient washes, screen blend, partial alpha so the new image shows on the cut frame): 0, 4, 8, 10, 12, 14.5, 16 (small); 19.5-20 (large wash into the end card). Full-frame flashes: only 4 (drop) and 20 (end card).

## b-roll scenes used (all procedural, no footage)
golden-hour parallax skyline with haze and sun (2) · viewfinder HUD (2, 3) · clapperboard slate (3) · film strip with sprockets + leader ring (5) · dust motes across the lens (2, 5) · bokeh + flare streaks (6) · user image Ken Burns + rack focus, or generated gradient scene (4, 6, 7) · ocean horizon lines inside the generated polaroid scenes (4, 7).

## Fields (config.js: window.THEMES, window.CONFIG), limits
brand 18 · hook 28 (1-4 words, last word highlighted) · subline 50 · benefits x3 (24 each) · statValue 6 · statLabel 28 · credit 28 · tagline 32 · modalTitle 24 · modalBody 80 · modalButton 20 · modalDismiss 14 · cta 24 · handle 28 · stickers (array: fire heart sparkle star clapper camera popcorn film-reel, at least 1) · logo (file or null) · image (file or null) · theme (preset name or {bg, ink, accent}).
Over-limit text is shrunk to fit its box and a warning is printed. Everything stays in the Reels safe zone (clear of the top 250 px and bottom 430 px; right margin 150).
With logo/image null: slate and end card go type-only; shots 4, 6, 7 use generated scenes. Both versions get built and checked.

## Palette (one accent per theme; every other colour is a mix of these three)
| preset | bg | ink | accent |
|---|---|---|---|
| noir-gold (default) | #0C0A09 | #F3E9D7 | #D9A441 |
| velvet | #2A0A14 | #F7E8DC | #E8A598 |
| teal-ember | #0E2B33 | #F4EBDD | #FF7B3D |

## Fonts (bundled in cine/fonts/, OFL, woff2 + woff, 3 families / 4 files in use)
- Playfair Display 700 roman + 700 italic (hook, cta, titles), 900 roman for the stat numeral. Digits remapped to lining figures (the stock file defaults to old-style) with fonts/make-lining.py.
- Caveat 700 (polaroid captions, slate chalk).
- DM Mono 500 (HUD, timecode, credit, handle, ticket).
- Glyph check done with fontTools: all of `0-9 $ + ! ? ' ’ - . , : / @ &` plus A-Z a-z are present in every file.

## Demo copy (first render)
brand NORTHWIND · hook "BUILD SOMETHING PEOPLE REMEMBER" · subline "A 48-hour hackathon for ambitious builders" · benefits "Free food all weekend" / "Mentors on call" / "Win real prizes" · stat "120+" / "builders competing" · credit "A NORTHWIND production" · tagline "48 hours. One weekend." · modalTitle "You're invited" · modalBody "Spots are limited. Reserve yours before they're gone." · modalButton "Reserve my spot" · modalDismiss "Not now" · cta "Register now" · handle northwind.dev

## Things to confirm or know before I build
1. **The drop is beat 4, not the slate.** With the drop on bar 2, the impact lands on the b-roll cut at beat 4. The slate clap lands on downbeat 8 (the next strongest beat). If you want the clap on the drop, I swap shots 2 and 3, and the golden hour moves to 8-12. I prefer the order above.
2. **Your demo hook is 31 characters; the limit you set is 28.** I will keep it as the demo so the shrink-to-fit and the warning get exercised, and it also becomes stress test (b). Say so if you would rather raise the limit to 32.
3. **Only 24 beats at 96 bpm.** That is why the proof shot is 2.5 beats and the bokeh burst 1.5. The film strip with a 3-2-1 leader is folded into shot 5 as a ring sweep instead of a separate shot; a full 3-2-1 would cost shot 4 or 6.
4. **Tooling:** Chromium would not download here, so I use the preinstalled one in /opt/pw-browsers with Playwright pinned to 1.56.1 (rerender.mjs sets that automatically).
5. **Review:** I cannot spawn an independent reviewer agent in this environment, so critique scores will be self-assigned and labelled that way.

## As built (differences from the plan above)
- Hook demo is 31 chars (limit 28): kept as agreed; it prints a warning and shrinks to fit.
- Polaroids flick in starting 0.45 beat early so each one LANDS on its beat (10, 10.5, 11); shot 4 has a dimmed backdrop (user image or generated sunset) so the downbeat frame has mass.
- The modal starts dropping at beat 15.7 (first contact on 16); shot 7 draws from 15.75.
- The end-card wash peaks at 0.45 (not a full flash) and the modal dissolves under it, so beat 20 is never an empty frame. Only beat 4 is a strong flash.
- Hook stickers are placed from the measured lockup (above and below it), never on a word.
- Final encode: 30 fps, picture re-encoded at CRF 27 (the raw render is ~150 MB because of grain), AAC audio, -14.1 LUFS, true peak -1.2 dBTP.
