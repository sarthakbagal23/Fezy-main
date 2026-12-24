// PIXEL — "Pixel Quest" ("In this game…").
// 16-bit pixel RPG: 270x480 low-res world blitted 4x with nearest-neighbour, dither, HUD, dialogue box.
// Camera: one shot per story section (hard cuts at beats 10/14/16/18/20/26, slow pixel pans inside each).
// Overlays: full-res pixel-styled series pill, chapter ribbon and lower-case outlined captions with one gold word.
import { DISPLAY, TAU, E, prog, lerp, clamp, springU, SPRING, font, layout, fitSize, mix, hexA, cover, hash01, mulberry32 } from './_kit.js';

export const meta = {
  id: 'pixel', name: 'Pixel Quest', opener: 'In this game…',
  palette: { bg: '#221C4A', ink: '#FFF6D6', accent: '#FFCE31' },
  blurb: '16-bit pixel quest with chunky pixel type, HUD and stepped 12 fps motion.',
};

const LW = 270, LH = 480, S = 4, CX = 126;
const INK = '#14101f', NIGHT = '#221C4A', V1 = '#2f2a6b', V2 = '#4a3a9a', V3 = '#6a58c8', CREAM = '#FFF6D6', WHITE = '#fff3b0';
const YEL = '#FFCE31', RED = '#e8553f', BLUE = '#3e7fd6', GREEN = '#3fa56a', DGREEN = '#1f5a48', PINK = '#e06a9a', SKIN = '#ffd9a8', AMBER = '#d9722a';
const B4 = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
let LOW = null, LX = null, WORLD = null, WX = null, BG_N = null, BG_D = null;

function mk(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.imageSmoothingEnabled = false; return [c, x]; }
function rect(ctx, x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
function frameBox(ctx, x, y, w, h, fill, border, b = 1) { rect(ctx, x, y, w, h, border); rect(ctx, x + b, y + b, w - b * 2, h - b * 2, fill); }

function makeBg(day) {
  const [c, x] = mk(LW, LH);
  const pal = day ? ['#3a2f7a', '#6a3a9a', '#c05a8a', '#f08a5a', '#ffc861'] : ['#14101f', '#1a1538', NIGHT, V1, '#3a3684'];
  for (let y = 0; y < 304; y++) {
    const t = (y / 304) * (pal.length - 1), i = Math.min(pal.length - 2, Math.floor(t)), fr = t - i;
    for (let px = 0; px < LW; px++) { x.fillStyle = fr > B4[y & 3][px & 3] / 16 ? pal[i + 1] : pal[i]; x.fillRect(px, y, 1, 1); }
  }
  if (day) { for (let yy = 0; yy < 26; yy++) for (let xx = 0; xx < 26; xx++) { const d = Math.hypot(xx - 13, yy - 13); if (d < 12.6) rect(x, 198 + xx, 64 + yy, 1, 1, (d > 10.5 && (xx + yy) % 2) ? '#ffc861' : YEL); } }
  else { const r = mulberry32(7); for (let i = 0; i < 46; i++) rect(x, r() * LW, 4 + r() * 190, r() < 0.3 ? 2 : 1, r() < 0.3 ? 2 : 1, r() < 0.4 ? CREAM : V3); for (let yy = 0; yy < 22; yy++) for (let xx = 0; xx < 22; xx++) if (Math.hypot(xx - 11, yy - 11) < 10) rect(x, 208 + xx, 58 + yy, 1, 1, (xx - 11) + (yy - 11) > 9 ? '#c9b98a' : WHITE); }
  // far hills (stepped)
  const hill = day ? '#8a3fbf' : '#241f52', hill2 = day ? '#6a3a9a' : '#2c2760';
  for (let i = 0; i < 8; i++) { const hh = 14 + ((i * 7) % 23); rect(x, i * 38 - 12, 304 - hh, 38, hh, hill); }
  // far town roofline with a few window squares
  const roofC = day ? '#5a2f9a' : '#1b1740';
  for (let i = 0; i < 9; i++) { const bx = i * 31 - 8, bh = 10 + ((i * 13) % 14); rect(x, bx, 304 - bh - 6, 22, bh + 6, roofC); if (i % 3 === 1) { rect(x, bx + 5, 304 - bh - 3, 3, 3, day ? '#ffd96b' : '#2f2a6b'); rect(x, bx + 13, 304 - bh - 3, 3, 3, day ? '#ffd96b' : '#2f2a6b'); } }
  for (let i = 0; i < 6; i++) { const bx = i * 56 - 10, bh = 16 + ((i * 11) % 18); rect(x, bx, 304 - bh, 56, bh, hill2); }
  // grass strip + street, then foreground lawn and dark ground base
  rect(x, 0, 322, LW, 24, day ? '#3fa56a' : '#24413f');
  for (let xx = 0; xx < LW; xx += 9) rect(x, xx, 322, 1, 24, day ? '#2f7f55' : '#1c3434');
  rect(x, 0, 344, LW, 30, day ? '#4a3a7a' : '#1d1838');
  rect(x, 0, 344, LW, 2, day ? '#8a6ab0' : '#3a3268');
  for (let xx = 6; xx < LW; xx += 26) rect(x, xx, 358, 12, 3, day ? '#ffd96b' : '#4a4380');
  rect(x, 0, 374, LW, 26, day ? '#3fa56a' : '#24413f');
  for (let xx = 2; xx < LW; xx += 9) rect(x, xx, 374, 1, 6 + ((xx * 7) % 9), day ? '#63c07f' : '#2f5a52');
  rect(x, 0, 400, LW, 80, day ? '#1d1638' : '#141026');
  rect(x, 0, 400, LW, 2, day ? '#3a2a6a' : '#0c0818');
  for (let yy = 404; yy < 480; yy += 8) for (let xx = (yy % 16 ? 0 : 8); xx < LW; xx += 16) rect(x, xx + 2, yy + 2, 2, 2, day ? '#2f2560' : '#1e1840');
  return c;
}
function ensure() {
  if (LOW) return;
  [LOW, LX] = mk(LW, LH); LX.imageSmoothingEnabled = false;
  [WORLD, WX] = mk(LW, LH);
  BG_N = makeBg(false); BG_D = makeBg(true);
}

// ---------------------------------------------------------------- camera (one shot per story section)
// [beat0, beat1, zoom0, zoom1, cx0, cy0, cx1, cy1] in low-res world pixels. Hard cuts at the beat edges.
const SHOTS = [
  [0, 4, 1.00, 1.07, 135, 250, 135, 246],     // opener: wide establishing push toward the town
  [4, 10, 1.14, 1.34, 135, 252, 133, 282],    // problem: slow push onto the closed shop door
  [10, 14, 1.34, 1.42, 132, 300, 126, 288],   // turn: low on the hero as the lights snap on
  [14, 16, 1.50, 1.56, 122, 292, 128, 286],   // benefit 1: close on the shopfront
  [16, 18, 1.38, 1.44, 168, 300, 158, 294],   // benefit 2: pan framing on the neighbours
  [18, 20, 1.06, 1.10, 135, 268, 135, 262],   // benefit 3: wide celebration
  [20, 28, 1.14, 1.42, 135, 262, 135, 242],   // stat: slow push up onto the lit sign
];
function camAt(u) {
  let s = SHOTS[SHOTS.length - 1];
  for (const q of SHOTS) if (u >= q[0] && u < q[1]) { s = q; break; }
  const p = E.inOutSine(prog(u, s[0], s[1]));
  return { z: lerp(s[2], s[3], p), cx: lerp(s[4], s[6], p), cy: lerp(s[5], s[7], p) };
}
function blitCam(lx, world, c) {
  const sw = Math.min(LW, Math.round(LW / c.z)), sh = Math.min(LH, Math.round(LH / c.z));
  const sx = Math.round(clamp(c.cx - sw / 2, 0, LW - sw)), sy = Math.round(clamp(c.cy - sh / 2, 0, LH - sh));
  lx.imageSmoothingEnabled = false;
  lx.drawImage(world, sx, sy, sw, sh, 0, 0, LW, LH);
}

// ---------------------------------------------------------------- world props
function bunting(ctx, x0, y0, x1, y1, sag, lit) {
  for (let i = 0; i <= 30; i++) { const k = i / 30; rect(ctx, lerp(x0, x1, k), lerp(y0, y1, k) + Math.sin(k * Math.PI) * sag, 1, 1, '#3a3268'); }
  if (lit <= 0.02) return;
  const cols = [YEL, RED, CREAM, BLUE, GREEN], h = Math.ceil(Math.max(1, 7 * lit) / 3);
  for (let i = 0; i < 12; i++) {
    const k = (i + 0.5) / 12, x = Math.round(lerp(x0, x1, k)), y = Math.round(lerp(y0, y1, k) + Math.sin(k * Math.PI) * sag) + 1, c = cols[i % 5];
    rect(ctx, x - 3, y, 7, h, c); rect(ctx, x - 2, y + h, 5, h, c); rect(ctx, x - 1, y + 2 * h, 3, h, c);
  }
}
function lamp(ctx, x, top, base, ll) {
  rect(ctx, x - 1, top, 2, base - top, '#1a1738'); rect(ctx, x - 3, base - 2, 6, 2, '#1a1738');
  rect(ctx, x - 4, top - 6, 8, 6, ll > 0.05 ? mix('#3a3566', YEL, ll) : '#2a2650'); rect(ctx, x - 2, top - 9, 4, 3, '#1a1738');
  if (ll <= 0.05) return;
  for (let r = 1; r <= 3; r++) { const rr = 7 + r * 7, al = 0.2 * ll / r; for (let a = 0; a < 28; a++) { if ((a + r) % 2) continue; const ang = a / 28 * Math.PI * 2; rect(ctx, x + Math.cos(ang) * rr, top - 3 + Math.sin(ang) * rr * 0.8, 2, 2, hexA(YEL, al)); } }
  for (let i = 0; i < 12; i++) { const ww = 18 + i * 2; rect(ctx, x - ww / 4, base + 1 + i, ww / 2, 1, hexA(YEL, 0.09 * ll)); }
}
function cat(ctx, x, y, step) {
  const body = AMBER, dark = '#8a3a1c', dy = step ? 1 : 0;
  rect(ctx, x + 2, y - 4, 7, 3, body); rect(ctx, x + 8, y - 6, 4, 4, body);
  rect(ctx, x + 8, y - 7, 1, 1, body); rect(ctx, x + 11, y - 7, 1, 1, body); rect(ctx, x + 10, y - 5, 1, 1, dark);
  rect(ctx, x + 1, y - 6 - dy, 1, 3, body); rect(ctx, x, y - 8 - dy, 1, 2, body);
  rect(ctx, x + 3, y - 1, 1, 1, step ? dark : body); rect(ctx, x + 7, y - 1, 1, 1, step ? dark : body);
}

function sprite(ctx, px, feet, sc, shirt, hair, mood, step, arms = 0, wave = 0) {
  // 16x24 pixel person; px = left x, feet = bottom y. arms: 0 down, 1 right arm up, 2 both arms up
  const bob = step ? 1 : 0;
  rect(ctx, px + 3, feet - 1, 10, 2, hexA('#0c0818', 0.55));
  const L = '#22182e';
  rect(ctx, px + 4, feet - 6 - bob, 2, 5, L); rect(ctx, px + 10, feet - 6 - bob + (step ? 1 : 0), 2, 5, L);
  if (arms >= 2) { const dy = wave && !step ? 1 : 0; rect(ctx, px + 1, feet - 21 - bob - dy, 2, 8, shirt); rect(ctx, px + 1, feet - 23 - bob - dy, 2, 2, SKIN); }
  if (arms >= 1) { const dy = wave && step ? 1 : 0; rect(ctx, px + 13, feet - 21 - bob - dy, 2, 8, shirt); rect(ctx, px + 13, feet - 23 - bob - dy, 2, 2, SKIN); }
  rect(ctx, px + 3, feet - 14 - bob, 10, 8, shirt); rect(ctx, px + 4, feet - 15 - bob, 8, 1, shirt);
  if (arms === 0) { rect(ctx, px + 1, feet - 13 - bob, 2, 5, shirt); rect(ctx, px + 13, feet - 13 - bob, 2, 5, shirt); }
  else if (arms === 1) { rect(ctx, px + 1, feet - 13 - bob, 2, 5, shirt); }
  rect(ctx, px + 4, feet - 22 - bob, 8, 7, SKIN); rect(ctx, px + 4, feet - 23 - bob, 8, 2, hair); rect(ctx, px + 3, feet - 22 - bob, 1, 3, hair);
  rect(ctx, px + 5, feet - 19 - bob, 1, 2, INK); rect(ctx, px + 10, feet - 19 - bob, 1, 2, INK);
  rect(ctx, px + (mood > 0 ? 7 : 6), feet - 16 - bob, 2, 1, INK); if (mood > 0) { rect(ctx, px + 5, feet - 17 - bob, 1, 1, INK); rect(ctx, px + 10, feet - 17 - bob, 1, 1, INK); }
}

// pixel type with hard drop shadow
function ptext(ctx, str, x, y, size, color, o = {}) {
  const { align = 'center', fam = DISPLAY, weight = 800, track = -0.01 * size, shadow = Math.max(1, Math.round(size * 0.09)), shColor = INK } = o;
  const f = `${Math.round(weight)} ${Math.round(size)}px ${fam}`;
  ctx.save(); ctx.font = f; ctx.textAlign = align; ctx.letterSpacing = `${track}px`;
  if (shadow) { ctx.fillStyle = shColor; ctx.fillText(str, Math.round(x + shadow), Math.round(y + shadow)); }
  ctx.fillStyle = color; ctx.fillText(str, Math.round(x), Math.round(y)); ctx.restore();
}
// ---------------------------------------------------------------- scene
function scene(ctx, s, K, im) {
  const { u, t, turn } = s, tq = Math.floor(t * 12) / 12;
  const lit = clamp(E.outCubic(prog(turn, 0, 0.7)));
  const WL = (d) => clamp(E.outCubic(prog(turn, d, d + 0.3)));
  ctx.drawImage(BG_N, 0, 0);
  if (lit > 0.01) { ctx.save(); ctx.globalAlpha = lit; ctx.drawImage(BG_D, 0, 0); ctx.restore(); }
  // stars twinkle at night
  if (lit < 0.9) { const r = mulberry32(13); for (let i = 0; i < 14; i++) { const sx = r() * LW, sy = 6 + r() * 150; if (Math.floor(tq * 3 + i) % 2) rect(ctx, sx, sy, 1, 1, hexA(CREAM, 0.8 * (1 - lit))); } }
  // pixel clouds
  for (const [bx, by, sp] of [[0, 88, 4], [140, 52, 2.5], [70, 126, 3]]) { const xx = ((bx + tq * sp) % (LW + 60)) - 30; rect(ctx, xx, by, 30, 6, mix('#2f2a6b', '#ffe2b0', lit)); rect(ctx, xx + 6, by - 5, 16, 5, mix('#2f2a6b', '#ffe2b0', lit)); rect(ctx, xx + 12, by - 8, 10, 3, mix('#2f2a6b', '#ffe2b0', lit)); }
  // bunting flags switch on with the lights
  { const bl = WL(0.15); if (bl > 0.02) bunting(ctx, 24, 122, 246, 126, 24, bl); }
  // shops
  const BASE = 338, dim = (c, k) => mix('#2a2560', c, 0.3 + 0.7 * clamp(k));
  const kf = clamp(0.32 + 0.68 * lit);
  const shop = (x, w, top, wall, roof, hero, seed) => {
    // roof steps
    rect(ctx, x + w * 0.28, top - 10, w * 0.44, 4, dim(roof, kf)); rect(ctx, x + w * 0.18, top - 6, w * 0.64, 3, dim(roof, kf)); rect(ctx, x - 2, top - 2, w + 4, 4, dim(roof, kf));
    rect(ctx, x, top + 2, w, BASE - top - 2, dim(wall, kf)); rect(ctx, x, top + 2, w, 2, hexA('#FFFFFF', 0.18)); rect(ctx, x + w - 3, top + 4, 3, BASE - top - 4, hexA('#000000', 0.2));
    rect(ctx, x, top + 2, 1, BASE - top - 2, INK); rect(ctx, x + w - 1, top + 2, 1, BASE - top - 2, INK);
    if (hero) {
      // sign
      const hot = WL(0.02), sx = x + 8, sy = top + 10, sw = w - 16, sh = 18;
      frameBox(ctx, sx, sy, sw, sh, mix('#2f2a6b', YEL, hot), INK, 1);
      if (im.logo) { try { ctx.drawImage(im.logo, sx + 3, sy + 2, Math.min(sw - 6, 40), sh - 4); } catch (e) { /* logo too small: skip */ } }
      else { const ts = K.fitSize(ctx, K.BRAND, 800, DISPLAY, sw - 8, 10, 0.02); ptext(ctx, K.BRAND, x + w / 2, sy + sh / 2 + ts * 0.36, ts, hot > 0.5 ? INK : '#c9c2e8', { shadow: 0, track: 0.02 * ts }); }
      // awning
      for (let i = 0; i < Math.floor((w - 8) / 8); i++) rect(ctx, x + 4 + i * 8, top + 32, 8, 7, i % 2 ? mix('#d8d0f0', WHITE, hot) : mix('#5a2a5a', RED, 0.4 + 0.6 * kf));
      // windows + door
      const wy = top + 46;
      for (const [wx, d] of [[x + 8, 0.08], [x + w - 24, 0.16]]) { const ll = WL(d); if (ll > 0.05) rect(ctx, wx - 3, wy - 3, 22, 22, hexA(YEL, 0.22 * ll)); frameBox(ctx, wx, wy, 16, 16, mix('#2a2a58', '#ffd86b', ll), dim(CREAM, kf), 1); rect(ctx, wx + 7, wy + 1, 1, 14, dim(CREAM, kf)); rect(ctx, wx + 1, wy + 7, 14, 1, dim(CREAM, kf)); }
      for (const wx of [x + 8, x + w - 24]) { rect(ctx, wx - 3, top + 64, 22, 4, mix('#3a2140', '#7a4a2a', kf)); for (let f = 0; f < 4; f++) rect(ctx, wx + 1 + f * 5, top + 60, 3, 4, dim([RED, YEL, PINK][f % 3], kf)); }
      const dl = WL(0.04), dx = x + w / 2 - 9, dw = 18, dh = 28;
      if (dl > 0.05) rect(ctx, dx - 4, BASE - dh - 4, dw + 8, dh + 4, hexA(YEL, 0.25 * dl));
      frameBox(ctx, dx, BASE - dh, dw, dh, mix('#23234e', '#ffe9a8', dl), dim(CREAM, kf), 1); rect(ctx, dx + 3, BASE - dh + 3, dw - 6, 10, mix('#1c1c44', '#ffc861', dl)); rect(ctx, dx + dw - 5, BASE - 14, 2, 2, INK);
      if (dl > 0.05) { for (let yy = BASE + 1; yy < 374; yy++) { const k = (yy - BASE) / 36, ww = 18 + k * 30; rect(ctx, x + w / 2 - ww / 2, yy, ww, 1, hexA(YEL, 0.17 * dl * (1 - k * 0.7))); } }
    } else {
      const ll = WL(seed % 2 ? 0.22 : 0.3), wx = x + 7, wy = top + 12, ww = w - 14, wh = 16;
      if (ll > 0.05) rect(ctx, wx - 3, wy - 3, ww + 6, wh + 6, hexA(YEL, 0.22 * ll));
      frameBox(ctx, wx, wy, ww, wh, mix('#2a2a58', '#ffd86b', ll), dim(CREAM, kf), 1); rect(ctx, wx + Math.floor(ww / 2), wy + 1, 1, wh - 2, dim(CREAM, kf)); rect(ctx, wx + 1, wy + Math.floor(wh / 2), ww - 2, 1, dim(CREAM, kf));
      const dx = x + w - 18, dy = BASE - 24;
      frameBox(ctx, dx, dy, 12, 24, mix('#23234e', '#ffe9a8', WL(0.25) * 0.9), dim(CREAM, kf), 1);
      const gone = prog(turn, 0.15 + seed * 0.04, 0.5 + seed * 0.04);
      if (gone < 1) { const sw = Math.floor(Math.sin(tq * 5 + seed) * 1.5); ctx.save(); ctx.globalAlpha = 1 - gone; frameBox(ctx, x + 5 + sw, top + 36, 16, 7, CREAM, INK, 1); rect(ctx, x + 9 + sw, top + 38, 2, 3, RED); rect(ctx, x + 15 + sw, top + 38, 2, 3, RED); rect(ctx, x + 12 + sw, top + 33, 1, 3, INK); ctx.restore(); }
    }
  };
  shop(14, 58, 252, BLUE, '#28589A', false, 1);
  shop(198, 58, 256, AMBER, '#8a3a1c', false, 2);
  shop(84, 102, 212, RED, '#8a2a2f', true, 0);
  // street lamps between the shops + lawn flowers (dim before the turn, warm after)
  lamp(ctx, 78, 300, 374, WL(0.12));
  lamp(ctx, 192, 304, 374, WL(0.2));
  for (let i = 0; i < 12; i++) { const fx = 10 + i * 22 + ((i * 7) % 5), fy = 378 + ((i * 3) % 10); rect(ctx, fx, fy, 1, 2, mix('#1c3434', '#2f7f55', kf)); rect(ctx, fx - 1, fy - 2, 3, 2, dim([PINK, YEL, CREAM][i % 3], kf)); }
  // hero + neighbours (px = left x, feet on the lawn edge)
  const FEET = 374;
  if (turn < 0.05) {
    // a neighbour walks home past the shop in the problem shot; at the turn she stops and turns to look
    if (u >= 4.2) { const q = E.inOutSine(prog(u, 4.2, 10)); if (q > 0.01) sprite(ctx, Math.round(lerp(244, 160, q)), FEET + 1, 1, PINK, '#3a1a4a', -1, Math.floor(tq * 5) % 2, 0); }
    // hero walks up to the closed shop, arrives, and waits head down
    if (u >= 4) { const p = E.outCubic(prog(u, 4, 8.4)), hx = Math.round(lerp(26, 110, p)); sprite(ctx, hx, FEET, 1, BLUE, '#4a2a6a', -1, p < 0.98 ? Math.floor(tq * 6) % 2 : 0, 0); }
    else { sprite(ctx, 110, FEET, 1, BLUE, '#4a2a6a', -1, 0, 0); }
    if (u >= 2) cat(ctx, 88, 384, Math.floor(tq * 2) % 2);
  } else {
    const hopT = Math.round(Math.sin(Math.min(1, Math.max(0, turn) / 1.6) * Math.PI) * 12);
    const heroArms = u >= 20 ? 1 : 2, heroBob = u >= 14 && u < 20 ? Math.round(Math.abs(Math.sin((u - 14) * 3.14)) * 3) : 0;
    sprite(ctx, 110, FEET - hopT - heroBob, 1, BLUE, '#4a2a6a', 1, Math.floor(tq * 8) % 2, heroArms, 1);
    // neighbours: a different group and framing for each shot (hard cut at 16 and 18 gives a new picture)
    const groups = u < 16 ? [
      [30, GREEN, '#2a1a3a', 0.26, 2], [58, YEL, '#6a2a1a', 0.34, 1], [160, PINK, '#3a1a4a', 0, 2], [212, BLUE, '#5a3a1a', 0.3, 1], [238, GREEN, '#5a2a10', 0.42, 2],
    ] : u < 18 ? [
      [70, YEL, '#6a2a1a', 0.26, 2], [148, PINK, '#3a1a4a', 0, 2], [200, BLUE, '#5a3a1a', 0.34, 1],
    ] : [
      [18, GREEN, '#2a1a3a', 0.26, 2], [46, YEL, '#6a2a1a', 0.34, 1], [160, PINK, '#3a1a4a', 0, 2], [206, BLUE, '#5a3a1a', 0.3, 1], [236, GREEN, '#5a2a10', 0.42, 2],
    ];
    groups.forEach(([nx, sh, hr, d, arms], i) => {
      const k = d <= 0 ? 1 : clamp(springU(turn, d, SPRING.bouncy), 0, 1.12); if (k <= 0) return;
      const party = u >= 18 ? Math.round(Math.abs(Math.sin((u - 18) * 3.14 + i * 0.9)) * 6) : 0, bob = Math.round(Math.sin(t * 2.2 + i * 1.3) * 1.5);
      ctx.save(); ctx.translate(nx + 8, FEET); ctx.scale(k, k); ctx.translate(-(nx + 8), -FEET);
      sprite(ctx, nx, FEET + bob - party, 1, sh, hr, 1, Math.floor((tq + i * 0.37) * 4) % 2, arms, 1);
      ctx.restore();
    });
    cat(ctx, Math.min(144, 92 + Math.round(clamp(turn, 0, 8) * 6)), 384, Math.floor(tq * 5) % 2);
  }
  // floating sparkles after the turn
  if (lit > 0.2) { const r = mulberry32(23); for (let i = 0; i < 8; i++) { const sx = 16 + r() * 238, sy = 200 + r() * 120 - ((tq * 16 + i * 21) % 60); const on = Math.floor(tq * 6 + i) % 2; if (on) { rect(ctx, sx, sy, 2, 2, YEL); rect(ctx, sx - 2, sy, 1, 2, CREAM); rect(ctx, sx + 3, sy, 1, 2, CREAM); } } }
  // pixel confetti: burst at the turn, gentle fall through the benefits
  const cp = prog(u, 10, 11.5);
  if (cp > 0 && cp < 1) { const r = mulberry32(37); for (let i = 0; i < 26; i++) { const a = r() * Math.PI * 2, v = 30 + r() * 80, x = 135 + Math.cos(a) * v * E.outCubic(cp), y = 250 + Math.sin(a) * v * 0.8 * E.outCubic(cp) + 60 * cp * cp; if (cp < 0.92) rect(ctx, x, y, 2, 2, [YEL, CREAM, RED, PINK, BLUE][i % 5]); } }
  if (u >= 14 && u < 26) { const r = mulberry32(29); for (let i = 0; i < 12; i++) { const sx = 14 + r() * 240, sp = 12 + r() * 16, ph = r() * 40, yy = ((tq * sp + ph + i * 23) % 190) + 150, c = [YEL, PINK, CREAM, BLUE][i % 4]; if (Math.floor(tq * 6 + i) % 2) rect(ctx, sx + Math.sin(tq * 3 + i) * 5, yy, 2, 2, hexA(c, 0.85)); } }
  if (turn >= 0 && turn < 0.35) { ctx.fillStyle = hexA('#FFFFFF', 0.85 * (1 - turn / 0.35)); ctx.fillRect(0, 0, LW, LH); }
}

// ---------------------------------------------------------------- full-res pixel UI + captions
function lowWords(str, fallback = null) { const a = String(str ?? '').toLowerCase().trim().split(/\s+/).filter(Boolean); return a.length ? a : fallback; }
function stepShape(ctx, x, y, w, h, c, color, i = 0) {
  const X = Math.round(x + i), Y = Math.round(y + i), W = Math.round(w - 2 * i), H = Math.round(h - 2 * i), cc = Math.max(2, Math.min(c - i, W / 2, H / 2));
  if (W <= 0 || H <= 0) return;
  ctx.fillStyle = color;
  ctx.fillRect(X, Y + cc, W, H - 2 * cc);
  ctx.fillRect(X + cc, Y, W - 2 * cc, cc);
  ctx.fillRect(X + cc, Y + H - cc, W - 2 * cc, cc);
}
function stepFrame(ctx, x, y, w, h, c, fill, border, b = 6) { stepShape(ctx, x, y, w, h, c, border); stepShape(ctx, x, y, w, h, c, fill, b); }
function pxSq(ctx, x, y, s, col, alpha = 1) { if (alpha <= 0.01) return; ctx.save(); ctx.globalAlpha *= clamp(alpha); ctx.fillStyle = col; const q = Math.max(2, Math.round(s)); ctx.fillRect(Math.round(x - q / 2), Math.round(y - q / 2), q, q); ctx.restore(); }
// lower-case caption type: Display 800, thick dark outline + hard pixel shadow
function capText(ctx, str, x, y, size, fill, o = {}) {
  const { align = 'center', fam = DISPLAY, weight = 800, track = -0.02 * size, outline = INK, lw = Math.max(8, size * 0.13), shadow = size * 0.065, shadowColor = INK } = o;
  str = String(str ?? ''); if (!str) return;
  const f = font(size, weight, fam);
  ctx.save(); ctx.font = f; ctx.textAlign = align; ctx.textBaseline = 'alphabetic'; ctx.letterSpacing = `${track}px`; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const pass = (dx, dy, fillC, strokeC, lineW) => { ctx.save(); ctx.translate(dx, dy); if (lineW > 0 && strokeC) { ctx.lineWidth = lineW; ctx.strokeStyle = strokeC; ctx.strokeText(str, x, y); } ctx.fillStyle = fillC; ctx.fillText(str, x, y); ctx.restore(); };
  if (shadow > 0) pass(shadow, shadow, shadowColor, outline && lw > 0 ? shadowColor : null, outline && lw > 0 ? lw : 0);
  pass(0, 0, fill, outline, outline ? lw : 0);
  ctx.restore();
}
// one word per line, spring pop, last word in the accent colour
function capStack(ctx, K, st, cx, cy, u, u0, o = {}) {
  const { col = CREAM, acc = YEL, stagger = 0.14, kind = SPRING.bouncy, enter = 40, lwK = 0.13, shadowK = 0.065, alpha = 1 } = o;
  if (alpha <= 0.01) return;
  K.stackDrawAt(ctx, st, cx, cy, (ln, i, base) => {
    const k = springU(u, u0 + i * stagger, kind); if (k <= 0) return;
    const kc = Math.min(1, k), last = i === st.lines.length - 1, wc = base - ln.asc / 2, sc = 0.86 + 0.14 * kc;
    ctx.save(); ctx.globalAlpha *= alpha;
    ctx.translate(cx, wc + (1 - kc) * enter); ctx.scale(sc, sc);
    capText(ctx, ln.w, 0, base - wc, ln.size, last ? acc : col, { track: ln.track, lw: Math.max(9, ln.size * lwK), shadow: ln.size * shadowK });
    ctx.restore();
  });
}
function portrait(ctx, x, y, s, open) {
  const c = s / 16, R = (gx, gy, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(Math.round(x + gx * c), Math.round(y + gy * c), Math.ceil(w * c), Math.ceil(h * c)); };
  R(0, 0, 16, 16, '#3a2f7a');
  R(5, 1, 6, 2, '#4a2a6a'); R(4, 2, 8, 2, '#4a2a6a'); R(3, 4, 2, 6, '#4a2a6a'); R(11, 4, 2, 6, '#4a2a6a');
  R(4, 4, 8, 8, SKIN); R(5, 12, 6, 2, BLUE);
  R(5, 7, 2, 2, INK); R(9, 7, 2, 2, INK);
  if (open) { R(6, 10, 4, 2, '#8c1522'); R(7, 11, 2, 1, '#ff6b74'); } else { R(6, 10, 4, 1, INK); }
  R(4, 9, 1, 1, PINK); R(10, 9, 1, 1, PINK);
}

// ---------------------------------------------------------------- overlay shots (full-res, over the 4x world)
function openerF(ctx, u, K) {
  const ws = lowWords(K.CF.opener, null) || K.OPENER_W.map((w) => w.toLowerCase());
  const st = K.stackLayout(ctx, ws, 850, 460, 250, -0.02);
  const cy = 760, exit = E.inCubic(prog(u, 3.55, 4));
  K.scrim(ctx, 540, cy, 780, 520, '#0c0818', 0.42 * (1 - exit));
  ctx.save(); ctx.translate(540, cy); ctx.scale(1 + 0.03 * prog(u, 0, 4) + 6 * exit, 1 + 0.03 * prog(u, 0, 4) + 6 * exit); ctx.translate(-540, -cy);
  ctx.globalAlpha = 1 - 0.95 * exit;
  capStack(ctx, K, st, 540, cy, u, 0.1, { stagger: 0.15 });
  const by = Math.min(1120, cy + st.total / 2 + 50), n = 8, bw = 56, gap = 10, x0 = 540 - (n * bw + (n - 1) * gap) / 2;
  for (let j = 0; j < n; j++) {
    const k = clamp(springU(u, 1.08 + j * 0.045, SPRING.bouncy), 0, 1.2); if (k <= 0) continue;
    const kk = Math.min(1, k), hh = (j % 2 ? 20 : 26) * kk, xx = x0 + j * (bw + gap), yy = by + (j % 2 ? 6 : 0) + (1 - kk) * 30;
    ctx.save(); ctx.globalAlpha *= kk;
    rect(ctx, xx - 4, yy - 4, bw + 8, hh + 8, INK); rect(ctx, xx, yy, bw, hh, j % 2 ? CREAM : YEL); rect(ctx, xx + 6, yy + 4, 12, 4, hexA('#FFFFFF', 0.45));
    ctx.restore();
  }
  ctx.restore();
}

function problemF(ctx, u, K) {
  const cap = K.capAt(u); if (!cap) return;
  const kin = springU(u, cap.t0 + 0.02, SPRING.snappy), kout = E.inCubic(prog(u, cap.t1 - 0.2, cap.t1));
  if (kin <= 0 || kout >= 1) return;
  const bx = 80, bw = 850, bh = 250, kk = Math.min(1, kin), yy = 1100 + Math.round((1 - kk) * 90 + kout * 110);
  ctx.save(); ctx.globalAlpha = 1 - kout * 0.9;
  stepShape(ctx, bx + 10, yy + 10, bw, bh, 24, 'rgba(8,6,18,0.55)');
  stepFrame(ctx, bx, yy, bw, bh, 24, '#17122e', CREAM, 8);
  rect(ctx, bx + 18, yy + 18, 8, 8, YEL); rect(ctx, bx + bw - 26, yy + 18, 8, 8, YEL); rect(ctx, bx + 18, yy + bh - 26, 8, 8, YEL); rect(ctx, bx + bw - 26, yy + bh - 26, 8, 8, YEL);
  // portrait
  const px0 = bx + 34, py0 = yy + 46, ps = 158;
  stepFrame(ctx, px0, py0, ps, ps, 12, '#2f2a6b', V3, 6);
  portrait(ctx, px0 + 6, py0 + 6, ps - 12, Math.floor(u * 2) % 2 === 0);
  // lower-case caption words, one gold emphasis
  const ws = cap.ws.map((w) => String(w).toLowerCase());
  const blk = K.fitBlockC(ctx, ws, 560, 150, 58, 34, 2, -0.01);
  const tx = px0 + ps + 44, tw = bx + bw - 36 - tx, top = yy + 46;
  let wi = 0;
  blk.lines.forEach((ln, li) => ln.words.forEach((w) => {
    const idx = wi++, k = springU(u, cap.t0 + 0.02 + idx * 0.05, SPRING.snappy); if (k <= 0) return;
    const wx = tx + (tw - ln.width) / 2 + w.x + w.wd / 2, wy = top + (150 - blk.total) / 2 + li * blk.pitch + blk.asc;
    ctx.save(); ctx.translate(0, (1 - Math.min(1, k)) * 26); ctx.globalAlpha *= Math.min(1, k * 1.3);
    capText(ctx, w.w, wx, wy, blk.size, idx === cap.hi ? YEL : CREAM, { track: blk.track, lw: Math.max(9, blk.size * 0.15), shadow: blk.size * 0.06 });
    ctx.restore();
  }));
  // blinking continue arrow
  if (Math.floor((u - cap.t0) * 2) % 2 === 0) { const ax = bx + bw - 56, ay = yy + bh - 44; rect(ctx, ax, ay, 18, 6, YEL); rect(ctx, ax + 6, ay + 6, 6, 6, YEL); rect(ctx, ax + 9, ay + 11, 3, 3, YEL); }
  ctx.restore();
}

function hookF(ctx, u, K) {
  const ws = lowWords(K.CF.hook, null) || K.HOOK_W.map((w) => w.toLowerCase());
  const st = K.stackLayout(ctx, ws, 850, 450, 270, -0.02);
  const cy = 760, exit = E.inCubic(prog(u, 13.55, 14)), bp = prog(u, 10, 10.8);
  K.scrim(ctx, 540, cy, 770, 500, '#0c0818', 0.44);
  // pixel sparkle burst on the turn
  if (bp > 0 && bp < 1) {
    const r = mulberry32(5);
    for (let i = 0; i < 22; i++) {
      const a = r() * TAU, d = 190 + E.outCubic(bp) * (240 + r() * 260), sz = Math.max(4, Math.round((16 + r() * 20) * (1 - bp * 0.7)));
      const sx = 540 + Math.cos(a) * d, sy = cy + 40 + Math.sin(a) * d * 0.85;
      pxSq(ctx, sx, sy, sz + 8, INK, 1 - bp); pxSq(ctx, sx, sy, sz, [YEL, CREAM, RED, PINK, BLUE][i % 5], 1 - bp);
    }
  }
  ctx.save(); ctx.translate(0, -exit * 900); ctx.globalAlpha = 1 - 0.95 * exit;
  if (u < 10.3) { ctx.fillStyle = hexA('#FFFFFF', 0.55 * (1 - prog(u, 10, 10.3))); ctx.fillRect(0, 0, K.W, K.H); }
  K.shake(ctx, u, 10, 18, 5, 0.16);
  capStack(ctx, K, st, 540, cy, u, 9.95, { stagger: 0.12, kind: SPRING.snappy, enter: 170 });
  // gold underline tiles sweep in
  const by = Math.min(1130, cy + st.total / 2 + 48), ul = E.outCubic(prog(u, 10.35, 11.0)), n = 10, bw = 46, gap = 8, x0 = 540 - (n * (bw + gap) - gap) / 2;
  for (let j = 0; j < n; j++) { const p = clamp(ul * 1.6 - j * 0.06); if (p <= 0) continue; const xx = x0 + j * (bw + gap), hh = 14 * Math.min(1, p), yy = by + (j % 2) * 8; rect(ctx, xx - 4, yy - 4, bw + 8, hh + 8, INK); rect(ctx, xx, yy, bw, hh, j % 2 ? CREAM : YEL); }
  ctx.restore();
}

function benefitF(ctx, u, K, wI) {
  const a = 14 + wI * 2, b = a + 2, exit = E.inCubic(prog(u, b - 0.16, b)); if (exit >= 1) return;
  const raw = lowWords(K.BENEFITS[wI], null), ws = raw || K.BENE_W[wI].map((w) => w.toLowerCase());
  const st = K.stackLayout(ctx, ws, 770, 230, 190, -0.02);
  const cy = 1296, kin = clamp(springU(u, a + 0.02, SPRING.snappy), 0, 1.04);
  const pw = Math.min(850, Math.max(...st.lines.map((l) => l.L.width)) + 130), ph = st.total + 84;
  ctx.save(); ctx.translate(0, -exit * 90); ctx.globalAlpha = 1 - exit;
  ctx.save(); ctx.translate(540, cy); const sc = 0.9 + 0.1 * kin; ctx.scale(sc, sc); ctx.translate(-540, -cy);
  stepShape(ctx, 540 - pw / 2 + 10, cy - ph / 2 + 12, pw, ph, 22, 'rgba(8,6,18,0.5)');
  stepFrame(ctx, 540 - pw / 2, cy - ph / 2, pw, ph, 22, 'rgba(20,16,31,0.84)', YEL, 6);
  rect(ctx, 540 - pw / 2 + 18, cy - ph / 2 + 18, 8, 8, CREAM); rect(ctx, 540 + pw / 2 - 26, cy - ph / 2 + 18, 8, 8, CREAM); rect(ctx, 540 - pw / 2 + 18, cy + ph / 2 - 26, 8, 8, CREAM); rect(ctx, 540 + pw / 2 - 26, cy + ph / 2 - 26, 8, 8, CREAM);
  ctx.restore();
  // numbered chip above the banner
  const chipY = cy - ph / 2 - 46, ck = clamp(springU(u, a + 0.02, SPRING.bouncy), 0, 1.08);
  if (ck > 0) {
    ctx.save(); ctx.translate(540, chipY); ctx.scale(ck, ck);
    stepShape(ctx, -58 + 5, -27 + 6, 116, 54, 14, 'rgba(8,6,18,0.5)');
    stepFrame(ctx, -58, -27, 116, 54, 14, YEL, INK, 5);
    capText(ctx, `0${wI + 1}`, 0, 12, 32, INK, { track: 2, outline: null, lw: 0, shadow: 0 });
    ctx.restore();
  }
  capStack(ctx, K, st, 540, cy, u, a + 0.1, { stagger: 0.17, enter: 30, lwK: 0.13, shadowK: 0.06 });
  ctx.restore();
}

function statF(ctx, u, K, im) {
  const val = K.STAT || '0', hasImg = !!im.image, cy = hasImg ? 1030 : 930, exitZ = E.inCubic(prog(u, 25.2, 26));
  K.scrim(ctx, 540, cy + 40, 780, 520, '#0c0818', 0.52 * (1 - exitZ * 0.6));
  // pixel sparkle bursts on the beat
  for (const [u0, col] of [[22.5, YEL], [23.5, CREAM], [24.5, YEL]]) {
    const p = prog(u, u0, u0 + 1.3); if (p <= 0 || p >= 1) continue;
    const rr = 250 + E.outCubic(p) * 380, al = 1 - p;
    for (let i = 0; i < 26; i++) {
      const ang = (i / 26) * TAU + u0, dist = rr * (i % 2 ? 1 : 0.8), sx = 540 + Math.cos(ang) * dist, sy = cy + Math.sin(ang) * dist * 0.78, sz = 22 * (1 - p * 0.45);
      pxSq(ctx, sx, sy, sz + 8, INK, al); pxSq(ctx, sx, sy, sz, col, al);
    }
  }
  if (hasImg) {
    const k = clamp(springU(u, 19.95, SPRING.gentle), 0, 1.04), yy = 336 - (1 - k) * 320, iw = 548, ih = 356;
    ctx.save(); ctx.translate(540, yy + ih / 2 + 22); ctx.rotate(-0.025);
    stepShape(ctx, -iw / 2 - 6, -ih / 2 - 6, iw + 42, ih + 42, 22, 'rgba(8,6,18,0.55)');
    stepFrame(ctx, -iw / 2 - 18, -ih / 2 - 18, iw + 36, ih + 36, 22, CREAM, INK, 10);
    ctx.save(); ctx.beginPath(); ctx.rect(-iw / 2, -ih / 2, iw, ih); ctx.clip(); cover(ctx, im.image, -iw / 2, -ih / 2, iw, ih, { zoom: 1.04 + 0.02 * (u - 20) }); ctx.restore();
    stepFrame(ctx, -40, -ih / 2 - 36, 80, 36, 10, YEL, INK, 5);
    ctx.restore();
  }
  ctx.save(); ctx.translate(540, cy); ctx.scale(1 + 0.25 * exitZ, 1 + 0.25 * exitZ); ctx.translate(-540, -cy); ctx.globalAlpha = 1 - 0.9 * exitZ;
  const size = fitSize(ctx, val, 800, DISPLAY, 800, 420, -0.03), L = layout(ctx, val, font(size, 800, DISPLAY), -0.03 * size), tr = -0.03 * size;
  const x0 = 540 - L.width / 2, base = cy + L.asc / 2;
  const wob = springU(u, 21.8, SPRING.wobbly) - 1;
  ctx.save(); ctx.translate(540, base); ctx.scale(1 + 0.035 * wob, 1 - 0.045 * wob); ctx.translate(-540, -base);
  L.glyphs.forEach((g, i) => {
    const gx = x0 + g.cx, lw = Math.max(14, size * 0.12), sh = size * 0.06, dg = (m) => String(((m % 10) + 10) % 10);
    if (/[0-9]/.test(g.ch)) {
      const d = +g.ch, e = E.outExpo(prog(u, 20.0 + i * 0.1, 21.8)), pos = d - 10 * (2 + (i % 3)) * (1 - e), n = Math.floor(pos), fr = pos - n, pitch = L.asc * 1.16;
      ctx.save(); ctx.beginPath(); ctx.rect(x0 + g.x - 16, base - L.asc - 70, g.adv + 32, L.asc + 140); ctx.clip();
      for (const [mm, yy] of [[n, base - fr * pitch], [n + 1, base + (1 - fr) * pitch]]) capText(ctx, dg(mm), gx, yy, size, YEL, { track: tr, lw, shadow: sh });
      ctx.restore();
    } else {
      const k = clamp(springU(u, 21.55 + i * 0.05, SPRING.bouncy), 0, 1.06); if (k <= 0) return;
      ctx.save(); ctx.translate(gx, base); ctx.scale(k, k); capText(ctx, g.ch, 0, 0, size, YEL, { track: tr, lw, shadow: sh }); ctx.restore();
    }
  });
  ctx.restore();
  // label
  const lab = String(K.LABEL || '').toLowerCase(), lsz = fitSize(ctx, lab, 800, DISPLAY, 800, 62, -0.01);
  K.riseOut(ctx, lab, 540, base + lsz * 1.5 + 18, lsz, CREAM, springU(u, 22.1, SPRING.snappy), { fam: DISPLAY, weight: 800, track: -0.01 * lsz, align: 'center', outline: INK, lw: Math.max(12, lsz * 0.17) });
  ctx.restore();
}

// mosaic tile wipe on the low-res buffer, then a gold cross marks the hand-off to the end card
function wipeTiles(lx, u, K) {
  const p = prog(u, 26.05, 27.5), cols = 15, rows = 27, cw = LW / cols, ch = LH / rows;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const hsh = hash01(c * 31 + r * 17, 4), loc = clamp(p * 1.7 - hsh * 0.75); if (loc <= 0) continue;
    rect(lx, c * cw, r * ch, cw + 1, ch + 1, loc > 0.82 && hsh > 0.86 ? V1 : INK);
  }
  if (p > 0.75) { const q = clamp((p - 0.75) / 0.25), cx = CX, cy = 240, rw = Math.round(30 * q), rh = Math.round(10 * q); rect(lx, cx - rw, cy - 2, rw * 2, 4, K.ACC); rect(lx, cx - rh, cy - 2 - rh, 4, rh * 2, K.ACC); frameBox(lx, cx - 11, cy - 11, 22, 22, INK, K.ACC, 2); rect(lx, cx - 4, cy - 4, 8, 8, K.ACC); }
}

// signature Viral Reel HUD, in pixel plates: dark series pill + gold chapter ribbon
function hud(ctx, u, K, end) {
  const pin = springU(u, end ? 28.02 : 0.2, SPRING.bouncy);
  if (pin > 0) {
    const txt = K.BRAND, sz = 30, tw = layout(ctx, txt, font(sz, 800, DISPLAY), 0.12 * sz).width;
    const pw = Math.min(850, Math.max(300, tw + 76)), ph = 58, s = clamp(pin, 0, 1.06);
    ctx.save(); ctx.translate(540, 292); ctx.scale(s, s);
    stepFrame(ctx, -pw / 2, -ph / 2, pw, ph, 16, 'rgba(20,16,31,0.88)', YEL, 4);
    capText(ctx, txt, 0, sz * 0.36, sz, YEL, { track: 0.12 * sz, outline: null, lw: 0, shadow: 3, shadowColor: '#000000' });
    ctx.restore();
  }
  const rk = end ? springU(u, 28.08, SPRING.bouncy) : springU(u, 4.08, SPRING.bouncy);
  const out = end ? 0 : E.inCubic(prog(u, 25.65, 26));
  if (rk <= 0 || out >= 1) return;
  // pop pulse on every new shot
  let pulse = 0;
  if (!end) for (const s of [10, 14, 16, 18, 20]) { const d = u - s; if (d >= 0 && d < 1.2) pulse += 0.055 * Math.exp(-d * 5.5) * Math.cos(d * 17); }
  const txt = String(K.OPENER || '').toUpperCase(), sz = fitSize(ctx, txt, 800, DISPLAY, 730, 36, 0.05), tw = layout(ctx, txt, font(sz, 800, DISPLAY), 0.05 * sz).width;
  const pw = Math.min(850, Math.max(520, tw + 88)), ph = 68, s = clamp(rk, 0, 1.06) * (1 + pulse);
  ctx.save(); ctx.translate(540, 358); ctx.scale(s, s); ctx.globalAlpha *= 1 - out;
  stepShape(ctx, -pw / 2 + 8, -ph / 2 + 8, pw, ph, 20, 'rgba(8,6,18,0.5)');
  stepFrame(ctx, -pw / 2, -ph / 2, pw, ph, 20, YEL, INK, 6);
  capText(ctx, txt, 0, sz * 0.36, sz, INK, { track: 0.05 * sz, outline: null, lw: 0, shadow: 0 });
  ctx.restore();
}

function endCardF(ctx, u, uq, K, im) {
  const W = K.W, H = K.H;
  ctx.fillStyle = INK; ctx.fillRect(0, 0, W, H);
  // dot grid background
  for (let row = 0, y = 24; y < 1500; row++, y += 36) for (let x = 24 + (row % 2 ? 18 : 0); x < W; x += 36) rect(ctx, x, y, 4, 4, y < 560 ? V1 : '#1c1740');
  // stepped ring glow behind the CTA
  { const cx = 540, cy = 840; for (let i = 0; i < 3; i++) { const rr = 300 + i * 70; for (let a = 0; a < 72; a++) { if ((a + i) % 2) continue; const ang = a / 72 * TAU; pxSq(ctx, cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr * 0.8, 20, i === 0 ? hexA(YEL, 0.5) : hexA(V2, 0.7)); } } }
  // twinkling gold pixel stars
  { const r = mulberry32(83); for (let i = 0; i < 18; i++) { const x = 60 + r() * 960, y = 440 + r() * 1000, on = Math.floor(uq * 2 + i) % 3; if (on) pxSq(ctx, x, y, 10, on === 1 ? YEL : CREAM); } }
  // pixel checker strip bottom
  for (let x = 0; x < W; x += 32) { rect(ctx, x, 1760, 32, 32, V1); rect(ctx, x + ((x / 32) % 2 ? 16 : 0), 1792, 32, 32, V2); rect(ctx, x, 1824, 32, 32, NIGHT); rect(ctx, x + ((x / 32) % 2 ? 16 : 0), 1856, 32, 32, V1); }
  rect(ctx, 0, 1736, W, 16, YEL);
  // CTA stack (lower case, last word gold)
  const ws = K.CTA_W.map((w) => w.toLowerCase());
  const st = K.stackLayout(ctx, ws, 820, 380, 240, -0.02), cy = 840;
  ctx.save(); K.shake(ctx, u, 28.28, 12, 6, 0.14);
  capStack(ctx, K, st, 540, cy, u, 28.22, { stagger: 0.11, kind: SPRING.snappy, enter: 180, lwK: 0.12, shadowK: 0.065 });
  ctx.restore();
  // handle pill
  const hk = springU(u, 28.85, SPRING.bouncy);
  if (hk > 0) {
    const txt = String(K.HANDLE || '').toLowerCase(), hs = fitSize(ctx, txt, 800, DISPLAY, 700, 50, 0), tw = layout(ctx, txt, font(hs, 800, DISPLAY), 0).width;
    const hw = Math.min(850, Math.max(360, tw + 110)), hh = 96, hy = Math.min(1310, cy + st.total / 2 + 140), s = clamp(hk, 0, 1.06);
    ctx.save(); ctx.translate(540, hy); ctx.scale(s, s);
    stepShape(ctx, -hw / 2 + 8, -hh / 2 + 8, hw, hh, 22, 'rgba(0,0,0,0.45)');
    stepFrame(ctx, -hw / 2, -hh / 2, hw, hh, 22, CREAM, INK, 6);
    capText(ctx, txt, 0, hs * 0.36, hs, INK, { track: 0, outline: null, lw: 0, shadow: 0 });
    ctx.restore();
  }
  // brand lockup
  const lk = springU(u, 29.2, SPRING.snappy);
  if (lk > 0) {
    const kl = clamp(lk, 0, 1), lyc = 1424, txt = K.BRAND;
    let lw = 0, lh = 64; if (im.logo) { lw = Math.min(140, im.logo.width * (lh / im.logo.height)); lh = im.logo.height * lw / im.logo.width; }
    const bs = fitSize(ctx, txt, 800, DISPLAY, 690 - (im.logo ? lw + 26 : 56), 46, 0.08), tw = layout(ctx, txt, font(bs, 800, DISPLAY), 0.08 * bs).width, tot = (im.logo ? lw + 26 : 56) + tw, x = Math.max(84, 540 - tot / 2), y = lyc + (1 - kl) * 24 + bs * 0.36;
    ctx.save(); ctx.globalAlpha = kl;
    if (im.logo) ctx.drawImage(im.logo, x, lyc - lh / 2, lw, lh);
    else { stepFrame(ctx, x, lyc - 20, 38, 38, 10, YEL, INK, 4); rect(ctx, x + 15, lyc - 11, 8, 8, INK); }
    capText(ctx, txt, x + (im.logo ? lw + 26 : 56), y, bs, CREAM, { align: 'left', track: 0.08 * bs, outline: null, lw: 0, shadow: 0 });
    ctx.restore();
  }
  hud(ctx, u, K, true);
}
export function init() { ensure(); }
export default function draw(ctx, s, K, im) {
  ensure();
  const { u } = s, uq = Math.floor(u * 6) / 6;
  if (u >= 28) { endCardF(ctx, u, uq, K, im); return; }
  // 1) paint the whole 270x480 world, then cut to the current camera shot
  const wx = WX;
  wx.save(); wx.imageSmoothingEnabled = false; wx.fillStyle = INK; wx.fillRect(0, 0, LW, LH);
  scene(wx, s, K, im);
  wx.restore();
  // 2) camera crop into the low-res display buffer (+ mosaic wipe in the transition)
  const lx = LX;
  lx.save(); lx.imageSmoothingEnabled = false; lx.fillStyle = INK; lx.fillRect(0, 0, LW, LH);
  blitCam(lx, WORLD, camAt(u));
  if (u >= 26) wipeTiles(lx, u, K);
  lx.restore();
  // 3) blit the low-res buffer 4x crisp onto the main canvas
  ctx.imageSmoothingEnabled = false; ctx.drawImage(LOW, 0, 0, K.W, K.H);
  ctx.imageSmoothingEnabled = true;
  if (u >= 26) return;
  // 4) full-res pixel HUD + caption overlays
  if (u < 4) openerF(ctx, u, K);
  else if (u < 10) problemF(ctx, u, K);
  else if (u < 14) hookF(ctx, u, K);
  else if (u < 16) benefitF(ctx, u, K, 0);
  else if (u < 18) benefitF(ctx, u, K, 1);
  else if (u < 20) benefitF(ctx, u, K, 2);
  else statF(ctx, u, K, im);
  hud(ctx, u, K, false);
}
