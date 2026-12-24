# cine: critique log
**Reviewer: SELF-ASSIGNED.** No independent reviewer agent could be spawned in this environment, so every score below was given by the same model that built the film. Treat them as a checklist outcome, not an outside opinion.
Scale 1-10. Criteria: **Hook** (type, reveal, first frame) · **Cuts** (beat-locked, every shot starts mid-motion, whips clipped) · **B-roll** (variety, reads as footage) · **Texture** (grain, leaks, vignette, letterbox, flicker) · **Modal** (polaroid card, tap, CTA clarity) · **Fit** (safe zone, long text) · **Reskin** (themes, logo/image, no breakage).
Evidence each round: per-beat contact sheet (24 frames), phone-size sheet, transition strips, stress stills, safe-zone overlay.

## Round 1: contact sheet + first stills
| Hook | Cuts | B-roll | Texture | Modal | Fit | Reskin |
|---|---|---|---|---|---|---|
| 8 | 6 | 8 | 8 | 6 | 7 | n/a |
Found: (1) polaroid 1 caption clipped by polaroid 2; (2) modal body text touching the card; (3) near-layer stickers hiding the word REMEMBER; (4) beat-10 downbeat frame almost empty (card still mid-flight); (5) beat-20 frame a flat warm wash (violates "no empty first frames").
Fixed: zig-zag polaroid layout with no overlap; 70 px gap under the modal card; near stickers kept to bands above/below the word, plus a dark backing under the word; polaroids now LAND on their beat (flick starts 0.45 beat earlier); S4 gets a dimmed backdrop; wash lowered from 0.85 to 0.45 and the modal card dissolves under it, credit line already moving at beat 20.

## Round 2: transition strips + stress stills
Strips: whip slate to polaroids (beats 9.6-10.2) and wash to end card (19.7-20.6) are both clipped to their own edges, no seams, no blank frame. Stress: (b) longest text in every field, (c) one-word hook, (d) velvet, (e) teal-ember + logo + image, (f) noir-gold + logo + image. All fields fit; 3-line modal body, 3-line CTA and shrunk handle stay inside the safe zone (overlay check: nothing outside y 250-1490 or right of x 930).
| Hook | Cuts | B-roll | Texture | Modal | Fit | Reskin |
|---|---|---|---|---|---|---|
| 8 | 8 | 8 | 8 | 8 | 8 | 8 |
Found: hook stickers sat on top of long first words (WILDEST); one-word hook looks small (a 13-letter word can only be as big as the width allows).
Fixed: stickers now positioned from the measured lockup (above/below, never on a word). One-word hook left as is: it is centred and readable; a short word (e.g. "Remember") fills the width.

## Round 3: final build, contact + phone sheet, sync
Phone-size sheet: hook, lower thirds, numeral, modal button and end-card CTA all legible at thumbnail scale. Every downbeat (0, 4, 8, 10, 12, 14.5, 16, 20) shows a full image. Sync: 31 of 35 hits within 20 ms of a detected onset (median 3.7 ms); the 3 end-card bells are soft tonal hits the onset detector does not pick up, left on the grid.
| Hook | Cuts | B-roll | Texture | Modal | Fit | Reskin |
|---|---|---|---|---|---|---|
| 9 | 8 | 8 | 9 | 8 | 9 | 8 |
Known weak spots (not scored away): the film-strip digit columns at beat 12 are a blur by design but unreadable for ~0.3 s; the "+" glyph in Playfair is thin next to the Black digits; stickers behind the modal can sit near the button; Ken Burns on a user photo only gets a 1.1x to 1.18x push.
