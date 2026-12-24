# cine: re-skin in one file
Edit **config.js** only. Timing, beat grid (96 bpm) and music are fixed, so changing text never moves a cut.
**Limits** (over-limit text is shrunk to fit and a warning prints): brand 18 · hook 28 (1-4 words, last word highlighted) · subline 50 · benefits x3 (24 each) ·
statValue 6 · statLabel 28 · credit 28 · tagline 32 · modalTitle 24 · modalBody 80 · modalButton 20 · modalDismiss 14 · cta 24 · handle 28.
**theme**: `'noir-gold'` (default) · `'velvet'` · `'teal-ember'`, or `{ bg: '#hex', ink: '#hex', accent: '#hex' }`. One accent; every other colour is a mix of the three.
**stickers**: any of fire, heart, sparkle, star, clapper, camera, popcorn, film-reel (at least one).
**logo / image**: a path like `'assets/logo.png'` (transparent PNG) / `'assets/photo.jpg'`, or `null`. With `null` every shot uses a type-only or generated-scene version.
**Re-render** (video + SFX + -14 LUFS mix + poster):
`MOTION_REEL=/path/to/motion-reel-skill node rerender.mjs`   (needs node, ffmpeg and `npm i playwright` in the folder above this one)
Output: `../out/cine/final.mp4`, `poster.png` (copied here too). About 10 minutes on one CPU core.
Preview in a browser: serve the parent folder and open `cine/index.html` (space = play, arrows = step). `node check.mjs` prints limit warnings without rendering.
Fonts (OFL, bundled in fonts/): Playfair Display, Caveat, DM Mono. Digits and `$ + ! ? ' - . , : / @ &` are all covered.
