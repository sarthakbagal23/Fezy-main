// ============================================================================
//  REEL TEMPLATE: the ONLY file you edit to re-skin the video.
//  Timing, music and layout are fixed, so changing text never breaks the sync.
//  Text longer than its limit is shrunk to fit (and a warning is printed).
// ============================================================================
window.THEMES = {
  signal: { bg: '#07130F', ink: '#F2F5EC', accent: '#C8FF2E' },   // forest black + acid lime
  orchid: { bg: '#12091F', ink: '#F6F0FF', accent: '#FF5CD6' },   // aubergine + hot magenta
  citrus: { bg: '#FFE14D', ink: '#101010', accent: '#FF2E63' },   // sun yellow + black + hot coral
};

window.CONFIG = {
  brand:     'NORTHWIND',                          // max 18 chars
  hook:      'BUILD SOMETHING PEOPLE REMEMBER',    // max 28 chars, 1-4 words work best
  subline:   'A 48-hour hackathon for ambitious builders',   // max 50 chars
  benefits:  ['Ship fast', 'Meet your team', 'Win real prizes'],   // exactly 3, max 24 chars each
  statValue: '120+',                               // max 6 chars, e.g. 120+  48h  $5K  3x
  statLabel: 'builders competing',                 // max 28 chars
  cta:       'Register now',                       // max 24 chars
  handle:    'northwind.dev',                      // URL or @handle, max 28 chars

  logo:  null,   // e.g. 'assets/logo.png'  (null = type-only)
  image: null,   // e.g. 'assets/photo.jpg' (null = type-only)

  theme: 'signal',   // 'signal' | 'orchid' | 'citrus'  OR  { bg:'#...', ink:'#...', accent:'#...' }
};
