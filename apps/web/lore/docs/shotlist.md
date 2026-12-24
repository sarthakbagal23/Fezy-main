# Lore Template: shot list

16 s · 120 bpm (period 0.5 s) · 32 beats · format: 9x16 (1080x1920) only
Music: synthesized 120 bpm track (music box and pad; bass, kick, claps and shaker enter on the turn), impacts on the turn (beat 10) and the end card (beat 28) · VO: none
Type: Montserrat 800 (Display) + Inter 600 (UI), both OFL and bundled in `fonts/`; each theme restyles them
Structure: core `film.js` runs the story clock, caption split, fonts, theme loading and sound cues; `themes/<id>.js` draws the whole look for one art style, including its end card (six modules)
Main look: `town`. Opt-in alt looks: `stickman`, `collage`, `pixel`, `chalk`, `riso` (see the art-direction notes below)
Every look now uses the real-reel HUD and camera grammar: one camera shot per segment (hard cuts), a dark series pill with the brand at the top, an accent chapter ribbon with the opener that pulses on each cut, and huge lower-case Montserrat 800 captions with a thick dark outline, soft shadow and one accent word.

All copy lives in `config.js` (window.CONFIG). Scene lengths and the beat grid are fixed, so changing text never changes timing or music.
`u` = beats (1 beat = 0.5 s); sound cues in `HITS` use the same beat numbers. `t` = seconds.
Subline auto-splits into 1-3 word captions (longest word takes the accent). Every text block auto-fits its box.
Safe zone: left 72, top 250, right 150, bottom 430 px. Text stays inside x 80-930, y 260-1480.

| # | beats | time (s) | shot | picture | on-screen text | motion | sound |
|---|-------|----------|------|---------|----------------|--------|-------|
| 1 | 0-4 | 0.00-2.00 | S1 Opener | the theme world in its "before" state, behind the title card | opener, e.g. IN THIS TOWN… (last word in accent) | words land one at a time from u 0.1; accent underline/flourish sweeps 1.05-1.8; slow push-in; card exits 3.55-4.0 | impact @0, pop @0.1, word ticks @0.5/1.0/1.5, underline whoosh @1.7, dive-in whoosh @3.55 |
| 2 | 4-10 | 2.00-5.00 | S2 Problem | the world in its dim / one-colour / off state; the problem is visible in the scene | subline as 1-3 word captions, key word accented | captions pop in and out across 4.2-9.72, one chunk at a time; world holds its "before" look; riser starts at 8 | narration ticks @4.3/5.3/6.3/7.3/8.3/9.3; riser 8-10 |
| 3 | 10-14 | 5.00-7.00 | S3 Turn / hook | the world transforms on the beat (lights on, colour floods, level-up) | hook, 1-4 words (last word in accent) | impact shake @10; words slam in, staggered; hook exits 13.55-14.0 | impact @10, sub drop @10, bell @10.55, sparkle pops @11/11.5, whoosh out @13.55 |
| 4 | 14-16 | 7.00-8.00 | S4 Benefit 1 | benefit 1 acted out in the world | benefits[0], numbered 01 | big stacked title; words pop at 14.3/14.6/14.9; leaves 15.84-16.0 | thud @14, word pops @14.3/14.6/14.9 |
| 5 | 16-18 | 8.00-9.00 | S5 Benefit 2 | benefit 2 acted out in the world | benefits[1], numbered 02 | new layout beat, same word-pop rhythm at 16.3/16.6/16.9 | thud @16, word pops @16.3/16.6/16.9 |
| 6 | 18-20 | 9.00-10.00 | S6 Benefit 3 | benefit 3 acted out in the world, rising away | benefits[2], numbered 03 | word pops at 18.3/18.6/18.9 | thud @18, action whoosh @18.4, word pops @18.3/18.6/18.9 |
| 7 | 20-26 | 10.00-13.00 | S7 Proof stat | stat number huge; label under it; beat rings behind; if `image` is set, it drops in (~19.95) in a themed frame | statValue, statLabel | digits roll 20.0-21.8; other characters pop from 21.55; label rises 22.1; rings pulse 22.5/23.5/24.5; slow push; flood out 25.45-26.0 | ticks @20/20.5/21/21.5, thud @21.8, bell @22.1, pops @22.5/23.5/24.5, flood whoosh @25.45 |
| 8 | 26-28 | 13.00-14.00 | S8 Transition | the theme's reveal from the stat colour into the end-card world (iris, wipe, ink flood, light bloom…) | none | reveal expands to fill the frame; sparkle/burst details ride its edge | riser 26-28, bell @26.2, pop @27.0 |
| 9 | 28-32 | 14.00-16.00 | S9 End card | end-card field; opener chip at top; CTA stack centre; handle pill; brand lockup (+ logo) | cta (last word in accent), handle, brand, opener chip | CTA words slam in 28.22+; handle springs in 28.85+; lockup settles 29.2+; hold still to 16.0 | impact @28, CTA pops @28.3/28.55/28.8, handle pop @28.9, lockup bell @29.25, crash tail @29.5 |

Timing notes:
- Average shot length: 1.8 s. Longest hold: end card (beats 28-32, 2.0 s); no new text after beat 29.25 — the crash tail and music carry the last 1.25 s.
- Sections in `beats.json`: intro beat 0, main beat 10, end beat 28. Downbeats every 2 beats.
- `image: null` = type-only stat shot. `logo: null` = text-only lockup with an accent dot.

Formats:
- 9x16 only (1080x1920, 30 fps). Text sits inside the safe zone, clear of the top and bottom UI bands of Reels/TikTok.
- Both variants of the stat shot (with and without image) and of the lockup (with and without logo) use the same timing.

Editable fields (config.js): brand (18), opener (24), hook (28), subline (50), benefits x3 (24 each), statValue (6), statLabel (28), cta (24), handle (28), logo (file or null), image (file or null), theme (`town` | `stickman` | `collage` | `pixel` | `chalk` | `riso` | custom bg/ink/accent).
Presets: town #2B3A67/#FFFFFF/#FFC53D · stickman #0A0D16/#F5F7FF/#FF6B35 · collage #EDE6D6/#1B1A17/#E23D28 · pixel #221C4A/#FFF6D6/#FFCE31 · chalk #1F3A32/#F4F1E4/#FFE066 · riso #F4EFE2/#1D2A6B/#FF4F8B

Demo copy for the default render: theme `town` / MOONLIGHT BAKERY / "In this town…" / "ONE DOOR STAYED OPEN" / "Every shop on Main Street closes at six." / "Warm bread daily", "Open till midnight", "Neighbours welcome" / 200+ "locals fed every day" / "Come say hi" / moonlightbakery.com

## Art direction by theme

Each theme is a self-contained module (`themes/<id>.js`) that owns the frame for all nine shots. The story clock, text and sound cues are the same in every theme; the picture, type treatment, props and transition are not.

### town · "In this town…" · lit 3D blocky town (three.js)
Palette: #2B3A67 dusk blue · #FFFFFF white · #FFC53D amber
- World: a real three.js scene (r169, vendored in `lore/vendor/three`, look kit in `themes/_threekit.js`): a two-storey corner shop with a brand sign (text or `im.logo`), clock, striped teal awning, big display window and door; neighbours' houses, lamp posts, trees, fence, hills, clouds, a rising sun and string lights. Blocky avatars have faces that act (smile, worry, yell) and soft shadows. Dusk and cool before the turn, with the sign dark and windows dim.
- Camera: one shot per segment with hard cuts (beats 4/10/14/16/18/20/26) and slow pushes, pans or arcs inside each; handheld drift; impact shake at the turn and benefits.
- HUD: dark series pill with the brand (top centre), amber chapter ribbon with the opener (pulses on each shot change, exits 25.4–25.95), lower-case Montserrat 800 captions with a thick dark outline, soft shadow and the last word in amber.
- Opener: “in this town…” stack over the dusk establishing shot while the hero walks up to the shop.
- Problem: subline chunks pop in the lower third while the hero waits at the closed shop, then looks up at the dark sign.
- Turn: at beat 10 the shop switches on — windows, sign, lamp bulbs and string lights light in sequence, the dusk sky cross-fades to golden hour, the sun rises behind the hills, confetti bursts and neighbours pop in cheering. Hook stack slams in.
- Benefits: numbered chip (01/02/03) plus a lower-case stack; S4 the hero points at the glowing window from the left, S5 the crowd cheers from the right, S6 a wide celebration with every neighbour hopping and confetti at beat 18.
- Stat: huge amber digits roll up and land at 21.65, label rises at 22.1; optional image enters as a tilted photo card at ~19.95; slow arc across the lit storefront; exits 25.2–26.
- Transition: warm bloom from the shop plus golden tiles popping out from the centre, ending on a full amber plate.
- End card: midnight-to-amber sky, town skyline with lit windows, bokeh string lights, pill + opener chip, lower-case CTA stack, handle pill, brand lockup (+ logo).

### stickman · "In this world…" · lit 3D stage, stickman cast
Palette: #0A0D16 near-black · #F5F7FF off-white · #FF6B35 orange-red
- World: a film-lit night street set — perspective grid floor, moon, volumetric spotlight cones, long shadows, haze, string lights and a shopfront carrying the brand sign with a CLOSED/OPEN flip. Flat inked stick figures with white dot eyes act as the cast; a cat and birds pass through.
- Camera: one shot per segment (hard cuts at 4/10/14/16/18/20/26) with slow pushes and pans; the picture is drawn to an offscreen world and blitted through the shot camera.
- HUD: dark series pill with the brand, orange chapter ribbon (opener), lower-case outlined captions with one orange word; the same end card as the reel look.
- Problem: stickmen wait outside the dark, closed shop while subline chunks pop on a dark soft plate.
- Turn: the shop lights flood the set orange, doors and windows open, the cast turns to camera; hook slams in as a large white stack.
- Benefits: numbered chip plus white stack word by word while the stickmen act out each benefit in the lit set.
- Stat: giant numerals roll up over a floor light pool, orange rings, optional image as a tilted card.
- Transition: a warm light bloom expands to fill the frame.
- End card: night-to-orange gradient with bokeh lights, pill + ribbon, lower-case CTA stack, handle pill, brand lockup.

### collage · "Here's the thing…" · torn-paper documentary collage
Palette: #EDE6D6 newsprint cream · #1B1A17 ink black · #E23D28 marker red
- World: a warm desk of torn paper, newsprint and halftone pieces: a paper storefront with brand sign, striped awning, OPEN/CLOSED tag, bread crate and a paper crowd; cut-paper notes and graph scraps sit around the edges. Paper fibre and print grain throughout.
- Camera: one shot per segment (hard cuts at 4/10/14/16/18/20/26) with slow pushes / crops across the paper scene; paper pieces wobble as if pinned by hand.
- HUD: dark series pill, red marker chapter ribbon with the opener, lower-case cut-out captions on cream paper cards with thick dark outline and a red last word; the same end card layout.
- Problem: the shop sits CLOSED and grey-blue while subline captions land on paper cards.
- Turn: the shop wakes — windows go warm, the OPEN tag flips out, red marker ring and string pull taut, paper crowd pops up; hook slams in as a big cut-out headline.
- Benefits: numbered chip on a tape label plus paper-caption stack; the paper crowd acts out each beat.
- Stat: numerals flip up on a black cut-out oval, red marker circle and label strip; optional image as a taped halftone print.
- Transition: a torn paper sheet peels across the frame.
- End card: stacked paper sheets on the desk, pill + ribbon, lower-case CTA, handle pill, brand lockup with a red stamp dot.

### pixel · "In this game…" · 16-bit pixel quest
Palette: #221C4A night indigo · #FFF6D6 cream · #FFCE31 gold
- World: a 270×480 low-res scene blitted 4× nearest-neighbour — dithered night-sky banding, drifting pixel clouds, a pixel town shopfront with brand sign, sun/moon, bunting, street, grass and a sprite hero plus neighbours. Motion steps at 12 fps; the palette is dim indigo before the turn and a warm day sky after it.
- Camera: one shot per section (hard cuts and slow pixel pans/crops inside each shot); overlays stay full-res.
- HUD: pixel-styled dark series pill, gold chapter ribbon with the opener, dialogue-box captions (speaker sprite + cream box, thick dark pixel border, gold key word); lower-case captions in the box.
- Problem: the hero and a neighbour walk past the CLOSED shop while subline captions sit in the dialogue box.
- Turn: the town levels up — palette swaps to day, bunting and lights pop, windows glow, the crowd appears; hook in big lower-case pixel type.
- Benefits: numbered gold chip plus dialogue-box stack with pop-in words; camera pans across the lit shop and cast.
- Stat: chunky gold digits roll in on the shop, label in a cream pill, pixel sparkle bursts; optional image in a pixel frame.
- Transition: a pixel mosaic that breaks up and clears to dark before the end card.
- End card: dotted pixel ring, lower-case CTA stack, handle in a cream pill, brand lockup with a coin dot, pixel ground bar.

### chalk · "Picture this…" · chalkboard doodle with camera shots
Palette: #1F3A32 slate green · #F4F1E4 chalk white · #FFE066 chalk yellow
- World: a dark green slate with eraser smudges, chalk dust and a chalk tray; the chalk-drawn shopfront (brand sign, windows, door), sun, clouds, rain and tiny birds are drawn in grainy chalk strokes. A stick-figure cast (hero, neighbours, cat) acts the story.
- Camera: one shot per segment (hard cuts at 4/10/14/16/18/20/26) with slow push-ins and pans over the board; S5 is a deliberate close-up on the neighbours and hero.
- HUD: chalk-styled dark series pill, chalk-yellow chapter ribbon with the opener, lower-case chalk caption lettering with dark outline and a yellow key word, drawn tick marks.
- Problem: the slate is cool and the shop CLOSED while subline chunks pop in chalk.
- Turn: the doodles light up — windows fill with yellow chalk, the sun gets rays, hearts and figures pop out; hook scribbled big.
- Benefits: circled number chip plus chalk stack; cast acts each beat (window shine, hearts, star bursts).
- Stat: rough chalk numeral counts up inside a doodle ring, label underlined; optional image hung as a chalk-taped sketch.
- Transition: a sponge wipe clears the slate from left to right.
- End card: chalk CTA stack, handle in a chalk pill, brand lockup with a doodle loop, opener chip chalked at the top.

### riso · "Word on the street…" · risograph zine print street
Palette: #F4EFE2 paper cream · #1D2A6B blue ink · #FF4F8B fluoro pink
- World: off-white paper with visible grain; flat spot-colour shapes in blue, pink and yellow overprint with slight misregistration and halftone dots. A print-shop street: blue-ink shopfront with brand sign, CLOSED/OPEN tag, striped awning, glowing windows, garlands and a row of tiny chalk-free cut-paper figures; a big sun disc sits behind the roof, with clouds, lamp posts and birds.
- Camera: one shot per segment (hard cuts at 4/10/14/16/18/20/26) with slow pushes, pans and crops inside each shot; after the turn the pink plate floods the sky and the sun turns orange with pink rays.
- HUD: ink-dark series pill, paper chapter ribbon with registration marks and the opener, poster-caption lettering in lower-case on a light paper panel with thick dark outline and a pink key word.
- Problem: the street stays blue and paper-flat with the shop CLOSED while subline captions sit on a paper card.
- Turn: pink and yellow plates switch on with a register kick, windows glow, the crowd pops up; hook slammed over the shop.
- Benefits: paper caption card with chip “01/02/03” plus halftone shapes and figures acting the beat.
- Stat: huge blue numeral inside a cream knockout circle, digits roll, label on a paper strip; optional image as a duotone print with registration marks.
- Transition: a halftone paper page feeds up from the bottom with registration marks.
- End card: cream paper sheet with halftone blocks, sun, blue poster block with CTA stack, handle on an ink strip, brand lockup, registration marks.
