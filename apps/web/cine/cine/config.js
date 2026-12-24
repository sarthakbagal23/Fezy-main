// cine: the ONLY file you edit to re-skin the reel. Timing, beat grid and music are fixed;
// changing text never moves a cut. Over-limit text is shrunk to fit and a warning is printed.

window.THEMES = {
  // one accent per theme; every other colour is a mix of these three
  'noir-gold':  { bg: '#0C0A09', ink: '#F3E9D7', accent: '#D9A441' },
  'velvet':     { bg: '#2A0A14', ink: '#F7E8DC', accent: '#E8A598' },
  'teal-ember': { bg: '#0E2B33', ink: '#F4EBDD', accent: '#FF7B3D' },
};

window.CONFIG = {
  theme: 'noir-gold',                 // preset name above, or { bg: '#hex', ink: '#hex', accent: '#hex' }

  brand: 'NORTHWIND',                 // 18   slate + ticket
  hook: 'BUILD SOMETHING PEOPLE REMEMBER', // 28 (1-4 words; the last word is highlighted)
  subline: 'A 48-hour hackathon for ambitious builders', // 50  lower third
  tagline: '48 hours. One weekend.',  // 32   lower-third second line + slate
  benefits: ['Free food all weekend', 'Mentors on call', 'Win real prizes'], // 3 x 24  polaroid captions
  statValue: '120+',                  // 6    rolling film counter (digits roll, other characters pop)
  statLabel: 'builders competing',    // 28
  modalTitle: "You're invited",       // 24   polaroid caption (script font)
  modalBody: "Spots are limited. Reserve yours before they're gone.", // 80
  modalButton: 'Reserve my spot',     // 20
  modalDismiss: 'Not now',            // 14
  credit: 'A NORTHWIND production',   // 28   end card
  cta: 'Register now',                // 24
  handle: 'northwind.dev',            // 28

  stickers: ['sparkle', 'clapper', 'star', 'fire', 'heart'], // any of: fire heart sparkle star clapper camera popcorn film-reel

  logo: null,                         // e.g. 'assets/logo.png' (transparent PNG), or null
  image: null,                        // e.g. 'assets/photo.jpg', or null: generated scenes are used
};
