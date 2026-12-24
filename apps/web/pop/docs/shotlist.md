# Pop Template: shot list
15 s · 120 bpm (1 beat = 0.5 s) · 30 beats · format: 9x16 (1080x1920) only
Music: synthesized house, D mixolydian, drop on beat 8, end section on beat 24 · VO: none
Palette "cobalt": bg #1B2BFF · ink #FFF8EE · accent #FF7A1A (tangerine); flame gradient adds #FFD23F
Type: Poppins 800 (display) + Inter 600 (UI), bundled in fonts/
Graphics (all vector-drawn in code, so they render identically anywhere, no emoji-font dependency):
flame/fire sticker, sparkle, heart, star, starburst badge, confetti, phone with dynamic-island pill, notification banner,
settings rows with toggles, bottom-sheet modal, touch ripple, like-counter pill. Every sticker gets a thick ink outline so it pops on any theme.

| # | beats | time | shot | graphics | motion | out | sound |
|---|-------|------|------|----------|--------|-----|-------|
| 1 | 0-2 | 0.0-1.0 | Hook A | hook text on cobalt; 3 flame stickers pop in around it | words spring-pop with overshoot, flames bounce in on 0, 0.5, 1; shake on land | hard cut | impact @0, pop x3 |
| 2 | 2-4 | 1.0-2.0 | Hook B | colour flip to cream; last word on a tangerine slab; sparkles and hearts burst out of the slab | text slams from the side, sparkles scatter radially | whip left | thud @2, tick, whoosh @3.8 |
| 3 | 4-8 | 2.0-4.0 | Phone + notifications | a phone rises from below with a small tilt; on screen: brand + subline arrive as a notification banner, a second banner stacks under it | phone springs up (4-5), banners slide down (5, 6), push-in on the screen (6-8) | screen zooms until it fills the frame | riser into 8, pop @5, pop @6 |
| 4 | 8-12 | 4.0-6.0 | Settings list (the drop) | full-screen list: header + 3 rows with toggles; each toggle flips ON and fires a check, sparkles and a mini flame on the last | rows slide in, toggles flip on 8.5 / 9.5 / 10.5 (the three benefits) | list shoves up and out | impact @8, tick/pop x3 |
| 5 | 12-14 | 6.0-7.0 | Reaction rain | last hook word giant behind a stream of flames, hearts and stars floating up like live reactions | 14 stickers launched on half-beats with wobble, word pulses on each beat | stickers sweep off top | blip x4, whoosh @13.8 |
| 6 | 14-19 | 7.0-9.5 | Proof stat | big stat in a rounded badge, orbiting flames, ring pulses, confetti on impact; like-counter pill + label under it; with `image` set: it fills the phone wallpaper behind | digits roll 14-16, impact + confetti @16, label pops @16.5, pulse @18 | stat scales into the frame | tick 14-16, thud @16, bell @16.5, pop @18 |
| 7 | 19-22 | 9.5-11.0 | Sticker recap | the 3 benefits as tilted sticker cards, plus a starburst badge ("badge" text) slapped on top | cards slap in at 19, 19.5, 20, badge spins in @20.5 with sparkles | cards fly off in a fan | pop x4 |
| 8 | 22-26 | 11.0-13.0 | Modal CTA | bottom-sheet modal over a dimmed screen: icon, title, body, primary button | sheet springs up @22, text rises, a touch ripple lands on the button @25, button squashes | button fill floods the frame | whoosh @22, click @25, impact @26 |
| 9 | 26-30 | 13.0-15.0 | End card | cta huge, handle, brand lockup (with logo if set), flame sticker bouncing beside it, confetti | cta slams, handle rises, final 1.5 s holds still | none | impact @26, blip @27, crash tail |

Fast-cut note: 9 shots, but a new visual event every beat (0.5 s) inside them: toggle flips, banners, stickers, confetti.
Longest gap without a new event: beats 17-19 (1.0 s) in the stat shot.

Editable fields (config.js): brand 18 · hook 28 · subline 50 · benefits x3 (24 each) · listTitle 18 · statValue 6 · statLabel 28 ·
badge 10 · modalTitle 24 · modalBody 80 · modalButton 20 · cta 24 · handle 28 · stickers (any of "fire", "heart", "sparkle", "star") ·
logo (file or null: used for the notification icon, modal icon and end-card lockup) · image (file or null: phone wallpaper) ·
theme ("cobalt" | "blush" | "sunset" | custom bg/ink/accent)
Presets: cobalt #1B2BFF/#FFF8EE/#FF7A1A · blush #FFD3E4/#1B0B2E/#7A2BFF · sunset #FF5A36/#FFF3E0/#1B2BFF
Demo copy: NORTHWIND / "BUILD SOMETHING PEOPLE REMEMBER" / "A 48-hour hackathon for ambitious builders" / "Free food all weekend", "Mentors on call", "Win real prizes" /
"What you get" / 120+ "builders competing" / "FREE" / "You're invited" / "Spots are limited. Reserve yours before they're gone." / "Reserve my spot" / "Register now" / northwind.dev
No logo or image set: the notification icon becomes a coloured initial, the wallpaper becomes a gradient, the lockup uses a dot. Both versions get checked.
