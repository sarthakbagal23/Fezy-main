// ============================================================================
//  LORE TEMPLATE: the ONLY file you edit to re-skin the video.
//  Timing, music and layout are fixed, so changing text never breaks the sync.
//  Text longer than its limit is shrunk to fit (and a warning is printed).
// ============================================================================
// One main look (town) and five optional alt looks, one shared story clock. Pick a theme id or pass your own colours
// ({ bg:'#...', ink:'#...', accent:'#...' } keeps the town look with your palette).
window.THEMES = {
  town:     { bg: '#2B3A67', ink: '#FFFFFF', accent: '#FFC53D' },  // blocky game town   · opener: "In this town…"
  stickman: { bg: '#0A0D16', ink: '#F5F7FF', accent: '#FF6B35' },  // lit set + stickmen · opener: "In this world…"
  collage:  { bg: '#EDE6D6', ink: '#1B1A17', accent: '#E23D28' },  // paper collage      · opener: "Here's the thing…"
  pixel:    { bg: '#221C4A', ink: '#FFF6D6', accent: '#FFCE31' },  // 16-bit pixel quest · opener: "In this game…"
  chalk:    { bg: '#1F3A32', ink: '#F4F1E4', accent: '#FFE066' },  // chalkboard doodle  · opener: "Picture this…"
  riso:     { bg: '#F4EFE2', ink: '#1D2A6B', accent: '#FF4F8B' },  // risograph zine     · opener: "Word on the street…"
};

window.CONFIG = {
  theme: 'town',                     // main look; alt looks: 'stickman' | 'collage' | 'pixel' | 'chalk' | 'riso'  OR  { bg, ink, accent }

  brand:     'MOONLIGHT BAKERY',     // max 18: the shop sign, the signboard, the end-card lockup
  opener:    'In this town…',        // max 24: the first card. Match the theme, e.g. 'In this town…' 'In this world…' 'In this game…'
  hook:      'ONE DOOR STAYED OPEN', // max 28, 1-4 words: the turn, slammed in when the world changes
  subline:   'Every shop on Main Street closes at six.',   // max 50: the problem, told as 1-3 word captions
  benefits:  ['Warm bread daily', 'Open till midnight', 'Neighbours welcome'],  // exactly 3, max 24 each
  statValue: '200+',                 // max 6 chars, digits roll up; e.g. 120+  48h  $5K  3x
  statLabel: 'locals fed every day', // max 28
  cta:       'Come say hi',          // max 24
  handle:    'moonlightbakery.com',  // URL or @handle, max 28

  logo:  null,   // e.g. 'assets/logo.png'  (sign + end-card lockup; null = text sign only)
  image: null,   // e.g. 'assets/photo.jpg' (photo/frame in the stat shot; null = type only)
};
