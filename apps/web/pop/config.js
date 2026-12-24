// ============================================================================
//  POP TEMPLATE: the ONLY file you edit to re-skin the video.
//  Timing, music and layout are fixed, so changing text never breaks the sync.
//  Text longer than its limit is shrunk to fit (and a warning is printed).
// ============================================================================
window.THEMES = {
  cobalt: { bg: '#1B2BFF', ink: '#FFF8EE', accent: '#FF7A1A' },   // cobalt + cream + tangerine
  blush:  { bg: '#FFD3E4', ink: '#1B0B2E', accent: '#7A2BFF' },   // pink + ink + violet
  sunset: { bg: '#FF5A36', ink: '#FFF3E0', accent: '#1B2BFF' },   // red-orange + cream + cobalt
};

window.CONFIG = {
  brand:       'NORTHWIND',                          // max 18
  hook:        'BUILD SOMETHING PEOPLE REMEMBER',    // max 28, 1-4 words works best
  subline:     'A 48-hour hackathon for ambitious builders',   // max 50 (notification text)
  benefits:    ['Free food all weekend', 'Mentors on call', 'Win real prizes'],   // exactly 3, max 24 each
  listTitle:   'What you get',                       // max 18 (header of the settings list)
  listDone:    'All set',                            // max 12
  statValue:   '120+',                               // max 6
  statLabel:   'builders competing',                 // max 28
  badge:       'FREE',                               // max 10 (starburst sticker)
  modalTitle:  "You're invited",                     // max 24
  modalBody:   "Spots are limited. Reserve yours before they're gone.",   // max 80
  modalButton: 'Reserve my spot',                    // max 20
  modalDismiss:'Not now',                            // max 14
  cta:         'Register now',                       // max 24
  handle:      'northwind.dev',                      // max 28

  stickers: ['fire', 'heart', 'sparkle', 'star'],    // any of: fire, heart, sparkle, star
  logo:  null,   // e.g. 'assets/logo.png'  (notification icon, modal icon, end-card lockup)
  image: null,   // e.g. 'assets/photo.jpg' (phone wallpaper, polaroid)

  theme: 'cobalt',   // 'cobalt' | 'blush' | 'sunset'  OR  { bg:'#...', ink:'#...', accent:'#...' }
};
