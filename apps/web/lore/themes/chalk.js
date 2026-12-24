// CHALK — "Chalkboard Doodle" ("Picture this…").
// Dark green slate, dusty chalk lettering and hand-drawn doodles that draw themselves on.
// One camera shot per story section: hard cuts, slow push-in inside every shot.
import { DISPLAY, UI, TAU, E, prog, lerp, clamp, springU, SPRING, font, layout, fitSize, cover, rrect, hexA, hash01, mulberry32, scrim } from './_kit.js';

export const meta = {
  id: 'chalk', name: 'Chalkboard Doodle', opener: 'Picture this…',
  palette: { bg: '#1F3A32', ink: '#F4F1E4', accent: '#FFE066' },
  blurb: 'Dusty chalk drawings that draw themselves on a green slate board.',
};

const CX = 505, CHALK = '#EDE9DC', YEL = '#FFE066', PINK = '#F593B5', BLU = '#82C8F2', OUT = '#0e1c17';
let BOARD = null, SPECK = null, VIG = null;
const TEX = new Map();

function ensure() {
  if (BOARD) return;
  // speckle mask used to knock chalky holes out of letters
  { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), id = x.createImageData(128, 128), r = mulberry32(97);
    for (let i = 0; i < id.data.length; i += 4) { const v = r(), a = v < 0.15 ? 235 : v < 0.28 ? 130 : v < 0.4 ? 50 : 0; id.data[i] = id.data[i + 1] = id.data[i + 2] = 255; id.data[i + 3] = a; }
    x.putImageData(id, 0, 0); SPECK = c; }
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1920; const x = c.getContext('2d');
  const g = x.createRadialGradient(540, 880, 120, 540, 900, 1300); g.addColorStop(0, '#24433A'); g.addColorStop(0.55, '#1F3A32'); g.addColorStop(1, '#0f1f1a');
  x.fillStyle = g; x.fillRect(0, 0, 1080, 1920);
  const r = mulberry32(31);
  for (let i = 0; i < 26; i++) { const sx = r() * 1080, sy = r() * 1920, rx = 120 + r() * 260, ry = 36 + r() * 90; x.save(); x.translate(sx, sy); x.rotate((r() - 0.5) * 1.3); x.globalAlpha = 0.03 + r() * 0.04; x.fillStyle = '#d7e8dd'; x.beginPath(); x.ellipse(0, 0, rx, ry, 0, 0, TAU); x.fill(); x.restore(); }
  for (let i = 0; i < 10; i++) { const sx = r() * 900, sy = r() * 1700, len = 220 + r() * 420; x.save(); x.strokeStyle = '#d7e8dd'; x.globalAlpha = 0.03 + r() * 0.03; x.lineWidth = 28 + r() * 34; x.lineCap = 'round'; x.beginPath(); x.moveTo(sx, sy); x.quadraticCurveTo(sx + len * 0.5, sy - 30 + r() * 60, sx + len, sy + (r() - 0.5) * 60); x.stroke(); x.restore(); }
  { const n = document.createElement('canvas'); n.width = n.height = 180; const nx = n.getContext('2d'), id = nx.createImageData(180, 180), rr = mulberry32(53);
    for (let i = 0; i < id.data.length; i += 4) { const v = rr(); id.data[i] = id.data[i + 1] = id.data[i + 2] = v < 0.5 ? 0 : 255; id.data[i + 3] = Math.floor(rr() * 20); }
    nx.putImageData(id, 0, 0); x.save(); x.globalAlpha = 0.55; x.fillStyle = x.createPattern(n, 'repeat'); x.fillRect(0, 0, 1080, 1920); x.restore(); }
  // wide eraser sweeps and chalk dust haze near the edges
  for (let i = 0; i < 6; i++) { const sx = 120 + r() * 840, sy = 860 + r() * 840, len = 260 + r() * 380; x.save(); x.translate(sx, sy); x.rotate((r() - 0.5) * 0.85); x.globalAlpha = 0.03 + r() * 0.028; x.fillStyle = '#e9f1e6'; x.beginPath(); x.roundRect(-len / 2, -30 - r() * 28, len, 62 + r() * 54, 30); x.fill(); x.restore(); }
  { const haze = x.createLinearGradient(0, 1660, 0, 1860); haze.addColorStop(0, 'rgba(225,236,226,0)'); haze.addColorStop(1, 'rgba(225,236,226,0.08)'); x.fillStyle = haze; x.fillRect(0, 1660, 1080, 200); }
  // chalk tray
  x.fillStyle = '#2c2019'; x.fillRect(0, 1862, 1080, 58); x.fillStyle = '#1c130e'; x.fillRect(0, 1854, 1080, 10);
  for (const [px, pw, col] of [[150, 100, CHALK], [286, 84, YEL], [760, 90, PINK]]) { x.fillStyle = col; x.beginPath(); x.roundRect(px, 1872, pw, 20, 8); x.fill(); }
  x.fillStyle = '#8a6a4a'; x.beginPath(); x.roundRect(880, 1864, 120, 34, 8); x.fill(); x.fillStyle = '#3a3346'; x.fillRect(880, 1880, 120, 12);
  BOARD = c;
  // soft vignette, stretched over the frame on every draw
  { const v = document.createElement('canvas'); v.width = 540; v.height = 960; const vx = v.getContext('2d');
    const vg = vx.createRadialGradient(270, 470, 150, 270, 480, 640); vg.addColorStop(0, 'rgba(4,10,8,0)'); vg.addColorStop(0.62, 'rgba(4,10,8,0.05)'); vg.addColorStop(1, 'rgba(4,10,8,0.55)');
    vx.fillStyle = vg; vx.fillRect(0, 0, 540, 960); VIG = v; }
}

function chalkTex(str, size, color, fam = DISPLAY, weight = 800, trackEm = -0.02, outline = 0, outColor = OUT) {
  const key = [str, size, color, fam, weight, trackEm, outline, outColor].join('|');
  if (TEX.has(key)) return TEX.get(key);
  const f = font(size, weight, fam), pad = Math.ceil(size * 0.24) + Math.ceil(outline), tr = trackEm * size;
  const m0 = document.createElement('canvas'), mx = m0.getContext('2d');
  mx.font = f; mx.letterSpacing = `${tr}px`;
  const w = Math.ceil(mx.measureText(str).width) + pad * 2 + 8, h = Math.ceil(size * 1.3) + pad * 2;
  // dusty chalk body layer (speckled holes)
  const body = document.createElement('canvas'); body.width = w; body.height = h;
  const bx = body.getContext('2d'); bx.font = f; bx.letterSpacing = `${tr}px`; bx.textBaseline = 'alphabetic';
  bx.fillStyle = color; bx.globalAlpha = 0.35; bx.fillText(str, pad + 3, pad + size * 0.94);
  bx.globalAlpha = 1; bx.fillText(str, pad, pad + size * 0.92);
  bx.globalCompositeOperation = 'destination-out'; bx.fillStyle = bx.createPattern(SPECK, 'repeat'); bx.fillRect(0, 0, w, h);
  // final layer: thick dark-slate outline (optional) under the chalk body
  const out = document.createElement('canvas'); out.width = w; out.height = h;
  const ox = out.getContext('2d');
  if (outline > 0) {
    ox.font = f; ox.letterSpacing = `${tr}px`; ox.textBaseline = 'alphabetic'; ox.textAlign = 'left';
    ox.lineJoin = 'round'; ox.lineCap = 'round'; ox.strokeStyle = outColor; ox.fillStyle = outColor; ox.lineWidth = outline;
    ox.strokeText(str, pad, pad + size * 0.92); ox.fillText(str, pad, pad + size * 0.92);
  }
  ox.drawImage(body, 0, 0);
  const T = { c: out, w, h, pad };
  TEX.set(key, T); return T;
}
function ctext(ctx, str, x, y, size, color, o = {}) {
  const { align = 'center', fam = DISPLAY, weight = 800, track = -0.02, scale = 1, rot = 0, alpha = 1, outline = 0 } = o;
  const T = chalkTex(str, size, color, fam, weight, track, outline);
  ctx.save(); ctx.globalAlpha *= clamp(alpha); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(scale, scale);
  ctx.drawImage(T.c, align === 'center' ? -T.w / 2 : -T.pad, -(T.pad + size * 0.92));
  ctx.restore();
}
const lowWords = (s, fb) => { const w = String(s ?? '').toLowerCase().trim().split(/\s+/).filter(Boolean); return w.length ? w : fb; };

// hand-drawn strokes
function wl(x1, y1, x2, y2, seed = 1, wob = 3, n = 8) {
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, a = [];
  for (let i = 0; i <= n; i++) { const p = i / n, o = (hash01(i + seed * 7, 2) - 0.5) * 2 * wob + Math.sin(p * 7 + seed) * wob * 0.5; a.push([x1 + dx * p - (dy / len) * o, y1 + dy * p + (dx / len) * o]); }
  return a;
}
function wcirc(cx, cy, rx, ry, seed = 2, n = 30, sweep = TAU * 1.05) {
  const a = [], st = -1.8 + (hash01(seed, 5) - 0.5) * 0.4;
  for (let i = 0; i <= n; i++) { const t = st + (i / n) * sweep, w = 1 + 0.05 * Math.sin(t * 3 + seed) + (hash01(i + seed * 5, 6) - 0.5) * 0.04; a.push([cx + Math.cos(t) * rx * w, cy + Math.sin(t) * ry * w]); }
  return a;
}
function cstroke(ctx, pts, p, color, lw = 6, alpha = 1) {
  if (p <= 0.01) return;
  const n = Math.max(1, Math.ceil((pts.length - 1) * clamp(p)));
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const [off, al, w] of [[2, 0.3, lw * 0.85], [0, alpha, lw]]) {
    ctx.globalAlpha = al; ctx.strokeStyle = color; ctx.lineWidth = w; ctx.beginPath();
    for (let i = 0; i <= n; i++) { const q = pts[i]; if (i) ctx.lineTo(q[0] + off, q[1] + off); else ctx.moveTo(q[0] + off, q[1] + off); }
    ctx.stroke();
  }
  ctx.restore();
}
function poly(parts) { const a = []; parts.forEach((p, k) => p.forEach((q, i) => { if (k === 0 || i > 0) a.push(q); })); return a; }
function zig(ctx, x, y, w, h, color, p, gap = 13, lw = 5) {
  if (p <= 0.01) return;
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h * clamp(p)); ctx.clip(); ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.globalAlpha = 0.85; ctx.beginPath();
  let up = true;
  for (let yy = y + 4, row = 0; yy < y + h; yy += gap, row++) { ctx.moveTo(x + 2, yy); for (let xx = x + 2; xx <= x + w - 2; xx += 12) { ctx.lineTo(xx, yy + (row % 2 ? -1 : 1) * 4); } }
  ctx.stroke(); ctx.restore();
}
function guy(ctx, x, feet, sc, color, t, i, jump = 0) {
  ctx.save(); ctx.translate(x, feet + jump); ctx.scale(sc, sc);
  cstroke(ctx, wl(0, -150, 0, -70, i + 1, 2), 1, color, 6); cstroke(ctx, poly([wl(0, -70, -20, 0, i + 2, 2), wl(0, -70, 22, 0, i + 3, 2)]), 1, color, 6);
  cstroke(ctx, wl(0, -126, -38, -92 + Math.sin(t * 3 + i) * 8, i + 4, 2), 1, color, 5); cstroke(ctx, wl(0, -126, 38, -96 + Math.sin(t * 3 + i + 1) * 8, i + 5, 2), 1, color, 5);
  cstroke(ctx, wcirc(0, -168, 26, 26, i + 6, 22), 1, color, 6);
  ctx.fillStyle = color; ctx.beginPath(); ctx.arc(-9, -172, 3, 0, TAU); ctx.arc(9, -172, 3, 0, TAU); ctx.fill();
  cstroke(ctx, wcirc(0, -158, 9, 7, i + 7, 10, Math.PI * 0.9), 1, color, 4);
  ctx.restore();
}
function twinkle(ctx, x, y, r, col, alpha, rot = 0) {
  if (alpha <= 0.01 || r <= 0.3) return;
  ctx.save(); ctx.globalAlpha *= clamp(alpha); ctx.translate(x, y); ctx.rotate(rot); ctx.strokeStyle = col; ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(3, r * 0.24); ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(r, 0); ctx.moveTo(0, -r); ctx.lineTo(0, r); ctx.stroke();
  ctx.lineWidth = Math.max(2, r * 0.16); ctx.beginPath(); ctx.moveTo(-r * 0.52, -r * 0.52); ctx.lineTo(r * 0.52, r * 0.52); ctx.moveTo(r * 0.52, -r * 0.52); ctx.lineTo(-r * 0.52, r * 0.52); ctx.stroke();
  ctx.restore();
}
function heartPts(cx, cy, r) {
  const a = []; for (let i = 0; i <= 28; i++) { const th = i / 28 * TAU; a.push([cx + r * Math.sin(th) ** 3, cy - r * (13 * Math.cos(th) - 5 * Math.cos(2 * th) - 2 * Math.cos(3 * th) - Math.cos(4 * th)) / 16]); } return a;
}

// ---------------------------------------------------------------- scene
function scene(ctx, s, K, im, skipBoard) {
  const { u, t, turn } = s, { W, H, ACC } = K;
  const lit = clamp(E.outCubic(prog(turn, 0, 0.75)));
  const WL = (d) => clamp(E.outCubic(prog(turn, d, d + 0.34)));
  if (!skipBoard) ctx.drawImage(BOARD, 0, 0);
  // warm desk-lamp wash from the top-left corner
  { const a = 0.10 + 0.05 * lit, lg = ctx.createRadialGradient(70, 230, 30, 70, 230, 820); lg.addColorStop(0, hexA('#FFE2A8', a)); lg.addColorStop(0.55, hexA('#FFE2A8', a * 0.35)); lg.addColorStop(1, hexA('#FFE2A8', 0)); ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = lg; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  const kf = 0.42 + 0.58 * lit;
  // clouds + rain (rain stops at the turn)
  for (const [cx0, cy0, sc, sd] of [[180, 470, 1, 3], [840, 400, 0.8, 7]]) {
    cstroke(ctx, poly([wcirc(cx0 - 40 * sc, cy0, 36 * sc, 30 * sc, sd, 16), wcirc(cx0 + 30 * sc, cy0 - 12 * sc, 44 * sc, 36 * sc, sd + 1, 18), wcirc(cx0 + 86 * sc, cy0 + 4 * sc, 30 * sc, 24 * sc, sd + 2, 14)]), 1, CHALK, 5, 0.5);
    const rain = 1 - prog(turn, 0.05, 0.5);
    if (rain > 0.05) for (let i = 0; i < 5; i++) { const rx = cx0 - 50 * sc + i * 34 * sc, ry = cy0 + 44 * sc + ((t * 200 + i * 37) % 84); cstroke(ctx, wl(rx, ry, rx - 8, ry + 22, sd + i, 1.5), 1, BLU, 4, 0.55 * rain); }
  }
  // chalk birds drifting across the grey sky
  { const ba = (1 - 0.55 * lit) * 0.55; if (ba > 0.03) for (let i = 0; i < 3; i++) { const bx = 150 + i * 92 + t * 4 + Math.sin(t * 0.8 + i) * 14, by = 502 + i * 30 + Math.sin(t * 2.2 + i) * 6, fl = Math.sin(t * 7 + i * 1.7) * 5; cstroke(ctx, wl(bx - 16, by - 4 + fl, bx, by, 700 + i, 2, 3), 1, CHALK, 4, ba); cstroke(ctx, wl(bx, by, bx + 16, by - 4 + fl, 710 + i, 2, 3), 1, CHALK, 4, ba); } }
  // lamp post (left)
  { const ll = WL(0.15); cstroke(ctx, wl(132, 1336, 128, 1030, 11, 2), 1, CHALK, 7, 0.85); cstroke(ctx, poly([wl(128, 1030, 150, 990, 12, 2), wl(150, 990, 190, 1000, 13, 2)]), 1, CHALK, 6, 0.85);
    cstroke(ctx, wcirc(196, 1012, 20, 15, 14, 14), 1, CHALK, 5, 0.85);
    if (ll > 0.02) { ctx.save(); ctx.globalAlpha = 0.75 * ll; const g = ctx.createLinearGradient(0, 1010, 0, 1460); g.addColorStop(0, hexA(YEL, 0.35)); g.addColorStop(1, hexA(YEL, 0)); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(180, 1016); ctx.lineTo(214, 1016); ctx.lineTo(330, 1460); ctx.lineTo(40, 1460); ctx.closePath(); ctx.fill(); ctx.restore(); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI + Math.PI * 0.06; cstroke(ctx, wl(196 + Math.cos(a) * 30, 1012 + Math.abs(Math.sin(a)) * 28, 196 + Math.cos(a) * 58, 1012 + Math.abs(Math.sin(a)) * 56, 20 + i, 2), ll, YEL, 5, 0.9); } } }
  // sun rises at the turn (top-right, behind roof)
  { const sp = E.outCubic(prog(turn, 0.02, 0.65)); if (sp > 0.01) { const sy = lerp(980, 690, sp), sx = 772; cstroke(ctx, wcirc(sx, sy, 52, 52, 31, 26), sp, YEL, 7); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + 0.2, r0 = 68, r1 = 102 + (i % 2 ? 26 : 10); cstroke(ctx, wl(sx + Math.cos(a) * r0, sy + Math.sin(a) * r0, sx + Math.cos(a) * r1, sy + Math.sin(a) * r1, 40 + i, 2), clamp(sp * 1.2 - 0.2), YEL, 6, 0.95); } } }
  // shop: roof, facade, sign, awning, door, windows
  cstroke(ctx, wl(60, 1334, 1020, 1332, 51, 2, 14), 1, CHALK, 6, 0.7);
  cstroke(ctx, poly([wl(266, 1006, 540, 878, 52, 2), wl(540, 878, 814, 1006, 53, 2)]), 1, CHALK, 8, 0.9);
  cstroke(ctx, poly([wl(280, 1006, 280, 1332, 54, 2), wl(800, 1006, 800, 1332, 55, 2), wl(280, 1332, 800, 1332, 56, 2)]), 1, CHALK, 8, 0.9);
  // sign
  cstroke(ctx, poly([wl(330, 792, 750, 794, 57, 2), wl(750, 794, 748, 878, 58, 2), wl(748, 878, 332, 876, 59, 2), wl(332, 876, 330, 792, 60, 2)]), 1, CHALK, 7, 0.9);
  if (im.logo) { try { const dw = Math.min(190, im.logo.width * (56 / im.logo.height)), dh = im.logo.height * dw / im.logo.width; ctx.save(); ctx.globalAlpha = 0.92; ctx.drawImage(im.logo, 540 - dw / 2, 836 - dh / 2, dw, dh); ctx.restore(); } catch (e) { /* skip */ } }
  else { const ts = fitSize(ctx, K.BRAND, 800, DISPLAY, 380, 46, 0.05); ctx.save(); ctx.globalAlpha = kf; ctext(ctx, K.BRAND, 540, 866, ts, lit > 0.5 ? YEL : CHALK, { track: 0.05, rot: -0.008 }); ctx.restore(); }
  // awning
  cstroke(ctx, poly([wl(298, 1002, 782, 1002, 61, 2), wl(782, 1002, 800, 1054, 62, 2), wl(800, 1054, 280, 1054, 63, 2), wl(280, 1054, 298, 1002, 64, 2)]), 1, CHALK, 6, 0.85);
  for (let i = 1; i < 8; i++) { const ax = 298 + (484 * i) / 8; cstroke(ctx, wl(ax, 1006, ax + (i - 4) * 2.2, 1050, 65 + i, 2, 4), 1, lit > 0.4 ? YEL : CHALK, 5, 0.75); }
  // windows
  const win = (wx, wy, ww, wh, delay, sd) => {
    cstroke(ctx, poly([wl(wx, wy, wx + ww, wy, sd, 2), wl(wx + ww, wy, wx + ww, wy + wh, sd + 1, 2), wl(wx + ww, wy + wh, wx, wy + wh, sd + 2, 2), wl(wx, wy + wh, wx, wy, sd + 3, 2)]), 1, CHALK, 7, 0.9);
    const ll = WL(delay);
    zig(ctx, wx + 6, wy + 6, ww - 12, wh - 12, YEL, ll, 13, 6);
    cstroke(ctx, wl(wx + ww / 2, wy + 2, wx + ww / 2, wy + wh - 2, sd + 4, 1.5, 4), 1, CHALK, 4, 0.75); cstroke(ctx, wl(wx + 2, wy + wh * 0.48, wx + ww - 2, wy + wh * 0.48, sd + 5, 1.5, 4), 1, CHALK, 4, 0.75);
  };
  win(318, 1104, 132, 132, 0.08, 71); win(630, 1104, 132, 132, 0.16, 81);
  // door
  { const dl = WL(0.04); cstroke(ctx, poly([wl(486, 1168, 594, 1168, 91, 2), wl(594, 1168, 594, 1332, 92, 2), wl(594, 1332, 486, 1332, 93, 2), wl(486, 1332, 486, 1168, 94, 2)]), 1, CHALK, 7, 0.9);
    zig(ctx, 492, 1174, 96, 150, YEL, dl, 14, 6); cstroke(ctx, wcirc(572, 1252, 5, 5, 95, 8), 1, CHALK, 4); }
  // CLOSED tag
  { const gone = prog(turn, 0.08, 0.45); if (gone < 1) { ctx.save(); ctx.globalAlpha = 1 - gone; const sw = Math.sin(t * 2 + 1) * 0.07; cstroke(ctx, wl(400, 1054, 400 + sw * 60, 1108, 96, 1, 4), 1, CHALK, 4, 0.8); ctext(ctx, 'CLOSED', 398 + sw * 60, 1132, 23, CHALK, { fam: UI, weight: 600, track: 0.12 }); cstroke(ctx, wl(348, 1140, 452, 1140, 97, 2, 6), 1, CHALK, 4, 0.7); ctx.restore(); } }
  // a chalk cat sits on the roof edge and wakes up at the turn
  { const pc = clamp(E.outCubic(prog(u, 2.0, 4.2))); if (pc > 0.01) {
      const hop = u >= 10 ? Math.abs(Math.sin(Math.min(Math.PI, (u - 10) * 1.7))) * 16 * Math.exp(-(u - 10) * 0.2) : 0;
      const sw = Math.sin(t * 3.4) * 8, tail = [];
      ctx.save(); ctx.translate(706, 948 - hop);
      cstroke(ctx, wcirc(0, -20, 17, 21, 61, 22), pc, CHALK, 6, 0.95);
      cstroke(ctx, wcirc(0, -46, 13, 12, 62, 18), pc, CHALK, 6, 0.95);
      cstroke(ctx, poly([wl(-9, -56, -11, -68, 63, 1.5, 3), wl(9, -56, 11, -68, 64, 1.5, 3)]), pc, CHALK, 5, 0.95);
      for (let i = 0; i <= 10; i++) { const p = i / 10; tail.push([17 + p * 26 + Math.sin(p * 2.6 + t * 4) * sw * p, -8 - p * 16 - Math.cos(p * 2.2) * 6]); }
      cstroke(ctx, tail, pc, CHALK, 5, 0.9);
      if (pc > 0.7) { ctx.fillStyle = hexA(CHALK, 0.92); ctx.beginPath(); ctx.arc(-5, -48, 2.4, 0, TAU); ctx.arc(5, -48, 2.4, 0, TAU); ctx.fill(); cstroke(ctx, wl(-3, -42, 0, -40, 66, 0.3, 2), 1, CHALK, 3, 0.85); cstroke(ctx, wl(0, -40, 3, -42, 67, 0.3, 2), 1, CHALK, 3, 0.85); }
      ctx.restore(); } }
  // steam curls off the lit roof vents and windows
  if (lit > 0.25) for (const [sx, sy, i] of [[340, 1090, 0], [660, 1090, 1], [540, 1150, 2]]) { const pts = []; for (let q = 0; q <= 8; q++) { const p = q / 8; pts.push([sx + Math.sin(p * 4 + t * 2.2 + i * 1.7) * (5 + p * 8), sy - p * 66 - ((t * 16 + i * 9) % 14)]); } cstroke(ctx, pts, 1, CHALK, 4, 0.2 + 0.2 * lit); }
  // street marks
  cstroke(ctx, wl(120, 1402, 960, 1400, 101, 2, 12), 1, CHALK, 5, 0.5);
  for (let i = 0; i < 6; i++) cstroke(ctx, wl(200 + i * 130, 1456, 260 + i * 130, 1454, 102 + i, 2, 4), 1, CHALK, 5, 0.35 * kf + 0.1);
  // people
  if (turn < 0.05) {
    if (u >= 4) { const p = E.inOutSine(prog(u, 4, 10)); guy(ctx, lerp(150, 400, p), 1590, 0.84, CHALK, t, 0, -Math.abs(Math.sin(u * 3)) * 6); }
    else guy(ctx, 150, 1590, 0.82, CHALK, t, 0, Math.sin(t * 2.2) * 2);
    guy(ctx, 884, 1590, 0.72, hexA(CHALK, 0.62), t, 5, Math.sin(t * 1.9 + 1) * 2);
  }
  else {
    const hop = Math.abs(Math.sin(Math.max(0, turn) * 3)) * 14;
    guy(ctx, 400, 1590, 0.86, YEL, t, 0, -hop);
    [[130, CHALK, 0.26], [250, PINK, 0.36], [860, CHALK, 0.3], [950, BLU, 0.42]].forEach(([nx, col, d], i) => { const k = clamp(springU(turn, d, SPRING.bouncy), 0, 1.1); if (k <= 0) return; ctx.save(); ctx.translate(nx, 1590); ctx.scale(k, k); ctx.translate(-nx, -1590); guy(ctx, nx, 1590, 0.76, col, t, i + 1, Math.sin(t * 2.2 + i) * 3 - Math.abs(Math.sin(t * 3 + i)) * 5 * k); ctx.restore(); });
  }
  // per-benefit acting beats (window shine, neighbour hearts, star bursts)
  acting(ctx, u, t, K);
  // squiggle confetti at the turn
  const cp = prog(turn, 0.02, 1.25);
  if (cp > 0 && cp < 1) { const r = mulberry32(77); for (let i = 0; i < 14; i++) { const a = -Math.PI * (0.08 + r() * 0.84), v = 380 + r() * 420, x = 540 + Math.cos(a) * v * E.outCubic(cp), y = 1010 + Math.sin(a) * v * E.outCubic(cp) + 480 * cp * cp, c = [YEL, PINK, CHALK, BLU][i % 4], sd = i * 3 + 1; cstroke(ctx, wl(x - 16, y, x + 16, y + 8, sd, 7, 5), 1 - cp * 0.8, c, 6, (1 - cp * cp) * 0.95); } }
  // dust motes and slow chalk-dust puffs
  const dm = mulberry32(19);
  for (let i = 0; i < 20; i++) { const x = 80 + dm() * 920, yy = 300 + ((dm() * 1400 + t * (14 + i % 5 * 6)) % 1350); ctx.save(); ctx.globalAlpha = 0.16 + 0.14 * Math.sin(t * 1.5 + i); ctx.fillStyle = CHALK; ctx.beginPath(); ctx.arc(x + Math.sin(t * 0.6 + i) * 14, yy, 1.6 + (i % 3), 0, TAU); ctx.fill(); ctx.restore(); }
  { const pf = mulberry32(23); ctx.save(); for (let i = 0; i < 5; i++) { const px = (pf() * 1080 + t * (7 + i * 3)) % 1220 - 70, py = 480 + pf() * 1040 - ((t * (9 + i * 4) + pf() * 90) % 160), pr = 70 + pf() * 90; const pg = ctx.createRadialGradient(px, py, 4, px, py, pr); pg.addColorStop(0, hexA('#E8F1EA', 0.035 + 0.03 * lit)); pg.addColorStop(1, hexA('#E8F1EA', 0)); ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(px, py, pr, 0, TAU); ctx.fill(); } ctx.restore(); }
  // warm bloom over the waking shop
  if (lit > 0.02) { ctx.save(); ctx.globalCompositeOperation = 'screen'; const bg = ctx.createRadialGradient(540, 1080, 40, 540, 1080, 760); bg.addColorStop(0, hexA('#FFD877', 0.16 * lit)); bg.addColorStop(0.6, hexA('#FFB84D', 0.07 * lit)); bg.addColorStop(1, hexA('#FFB84D', 0)); ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  if (turn >= 0 && turn < 0.28) { ctx.fillStyle = hexA('#FFF8DC', 0.4 * (1 - turn / 0.28)); ctx.fillRect(0, 0, W, H); }
}

// per-shot acting in the world: right window shines (S4), neighbours + hearts (S5), star bursts (S6)
function acting(ctx, u, t) {
  if (u >= 14 && u < 16) {
    const k = clamp(springU(u, 14.02, SPRING.bouncy), 0, 1.06), fade = 1 - E.inCubic(prog(u, 15.82, 16)), wx = 696, wy = 1170;
    const g = ctx.createRadialGradient(wx, wy, 10, wx, wy, 220); g.addColorStop(0, hexA(YEL, 0.34 * k * fade)); g.addColorStop(1, hexA(YEL, 0)); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(wx, wy, 220, 0, TAU); ctx.fill();
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + 0.25 + Math.sin(t * 2 + i) * 0.06, r0 = 104 + 6 * Math.sin(t * 5 + i), r1 = r0 + (16 + (i % 2) * 12) * k; cstroke(ctx, wl(wx + Math.cos(a) * r0, wy + Math.sin(a) * r0, wx + Math.cos(a) * r1, wy + Math.sin(a) * r1, 800 + i, 1.5, 3), k, i % 2 ? YEL : CHALK, 5, 0.9 * fade); }
    twinkle(ctx, wx - 26, wy - 14, 17 * k, CHALK, 0.9 * fade, t * 0.8); twinkle(ctx, wx + 28, wy + 20, 12 * k, YEL, 0.9 * fade, -t * 0.7);
  }
  if (u >= 16 && u < 18) {
    const fade = 1 - E.inCubic(prog(u, 17.82, 18));
    for (const [t0, hx, hy, hr, col] of [[16.1, 316, 1420, 19, YEL], [16.42, 372, 1388, 15, PINK], [16.78, 268, 1378, 14, CHALK], [17.14, 410, 1416, 16, YEL]]) {
      const k = clamp(springU(u, t0, SPRING.bouncy), 0, 1.12); if (k <= 0) continue;
      cstroke(ctx, heartPts(hx, hy - (u - t0) * 16, hr * k), 1, col, 5, 0.92 * fade);
    }
  }
  if (u >= 18 && u < 20) {
    for (const [t0, bx, by, sd] of [[18.12, 196, 790, 1], [18.5, 872, 722, 2], [18.86, 548, 636, 3]]) {
      const p = prog(u, t0, t0 + 0.9); if (p <= 0 || p >= 1) continue;
      const e = E.outCubic(p), a = 1 - p;
      for (let i = 0; i < 12; i++) { const ang = i / 12 * TAU + 0.2, r0 = 14 + e * 52, r1 = r0 + 20 * a + 8; cstroke(ctx, wl(bx + Math.cos(ang) * r0, by + Math.sin(ang) * r0, bx + Math.cos(ang) * r1, by + Math.sin(ang) * r1, 850 + i + sd * 9, 1.5, 3), 1, i % 3 ? YEL : (sd % 2 ? PINK : BLU), 5, a); }
      twinkle(ctx, bx, by, 16 * e * a + 4, CHALK, a, p * 3);
    }
  }
}

// ---------------------------------------------------------------- overlay shots
function stack(ctx, K, ws, cy, maxW, maxH, cap, u, u0, o) {
  const st = K.stackLayout(ctx, ws, maxW, maxH, cap, -0.03), spr = o.spring || SPRING.snappy, stag = o.stagger ?? 0.15;
  K.stackDrawAt(ctx, st, CX, cy, (ln, i, base) => {
    const k = clamp(springU(u, u0 + i * stag, spr), 0, 1.08); if (k <= 0) return;
    const kk = Math.min(1, k), last = i === st.lines.length - 1, rot = (hash01(i + 3, 8) - 0.5) * 0.04 + (1 - kk) * 0.11 * (i % 2 ? 1 : -1);
    ctext(ctx, ln.w, CX, base - (1 - kk) * 42, ln.size, last ? o.acc : o.col, { track: ln.track / ln.size, scale: 0.84 + 0.16 * k, rot, outline: Math.max(9, ln.size * 0.1) });
  });
  return st;
}

// ---------------------------------------------------------------- Viral Reel HUD (chalk style)
function seriesPill(ctx, K, cy, k) {
  if (k <= 0.01) return;
  const txt = K.BRAND, sz = fitSize(ctx, txt, 800, DISPLAY, 600, 32, 0.14), tw = layout(ctx, txt, font(sz, 800, DISPLAY), 0.14 * sz).width;
  const pw = Math.min(880, tw + 92), ph = 58;
  ctx.save(); ctx.translate(CX, cy); ctx.scale(k, k);
  rrect(ctx, -pw / 2, -ph / 2, pw, ph, ph / 2); ctx.fillStyle = 'rgba(11,23,19,0.84)'; ctx.fill();
  rrect(ctx, -pw / 2, -ph / 2, pw, ph, ph / 2); ctx.strokeStyle = hexA(CHALK, 0.85); ctx.lineWidth = 4.2; ctx.lineJoin = 'round'; ctx.stroke();
  rrect(ctx, -pw / 2 + 5, -ph / 2 + 4, pw - 10, ph - 8, (ph - 8) / 2); ctx.strokeStyle = hexA(CHALK, 0.3); ctx.lineWidth = 2.2; ctx.stroke();
  ctext(ctx, txt, 0, sz * 0.35, sz, YEL, { track: 0.14 });
  ctx.restore();
}
function ribbonBar(ctx, K, cy, k, alpha = 1, drop = 0) {
  if (k <= 0.01 || alpha <= 0.01) return;
  const txt = K.OPENER.toUpperCase(), sz = fitSize(ctx, txt, 800, DISPLAY, 750, 42, 0.05), tw = layout(ctx, txt, font(sz, 800, DISPLAY), 0.05 * sz).width;
  const pw = Math.min(920, tw + 100), ph = 70;
  ctx.save(); ctx.translate(CX, cy - drop * 30); ctx.scale(k * (1 - 0.05 * drop), k * (1 - 0.05 * drop)); ctx.globalAlpha *= clamp(alpha);
  rrect(ctx, -pw / 2, -ph / 2, pw, ph, ph / 2); ctx.fillStyle = YEL; ctx.fill();
  ctx.save(); rrect(ctx, -pw / 2, -ph / 2, pw, ph, ph / 2); ctx.clip();
  ctx.strokeStyle = '#FFF6BE'; ctx.lineWidth = 3; ctx.globalAlpha *= 0.4; ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) { const yy = -ph / 2 + 12 + i * 10 + (i % 2) * 3, xx = -pw / 2 + 24 + ((i * 67) % 160); ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(Math.min(pw / 2 - 24, xx + 150 + i * 70), yy + 1.5); ctx.stroke(); }
  ctx.restore();
  rrect(ctx, -pw / 2, -ph / 2, pw, ph, ph / 2); ctx.strokeStyle = OUT; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.stroke();
  rrect(ctx, -pw / 2 + 4, -ph / 2 + 4, pw - 8, ph - 8, (ph - 8) / 2); ctx.strokeStyle = hexA(CHALK, 0.55); ctx.lineWidth = 2.4; ctx.stroke();
  ctext(ctx, txt, 0, sz * 0.35, sz, '#1b2c25', { track: 0.05 });
  ctx.restore();
}
function hud(ctx, u, K) {
  if (u < 4.0) { seriesPill(ctx, K, 296, clamp(springU(u, 0.14, SPRING.bouncy), 0, 1.08)); return; }
  seriesPill(ctx, K, 296, 1);
  if (u >= 25.4) { const exit = E.inCubic(prog(u, 25.4, 26)); if (exit < 1) ribbonBar(ctx, K, 366, 1 + 0.14 * exit, 1 - exit, exit); return; }
  const rk = springU(u, 4.12, SPRING.bouncy); if (rk <= 0) return;
  let pop = 1; for (const c of [10, 14, 16, 18, 20]) { if (u >= c) pop += 0.085 * (springU(u, c, SPRING.bouncy) - 1); }
  ribbonBar(ctx, K, 366, Math.max(0.2, rk) * pop, 1);
}

// ---------------------------------------------------------------- camera: one shot per story section, hard cuts, slow push inside each shot
const SHOTS = [
  { u0: 0, u1: 4, s0: 1.035, s1: 1.08, x0: 554, x1: 532, y0: 962, y1: 946 },       // opener: wide establishing push
  { u0: 4, u1: 10, s0: 1.07, s1: 1.22, x0: 548, x1: 552, y0: 958, y1: 1005 },     // problem: push in on the closed shop
  { u0: 10, u1: 14, s0: 1.035, s1: 1.11, x0: 540, x1: 522, y0: 984, y1: 950 },    // turn: punchy wide push
  { u0: 14, u1: 16, s0: 1.66, s1: 1.78, x0: 552, x1: 566, y0: 1338, y1: 1374 },    // benefit 1: close-up, hero + right window
  { u0: 16, u1: 18, s0: 1.9, s1: 2.02, x0: 286, x1: 296, y0: 1410, y1: 1442 },     // benefit 2: close-up, neighbours + hero
  { u0: 18, u1: 20, s0: 1.08, s1: 1.14, x0: 535, x1: 558, y0: 1000, y1: 962 },     // benefit 3: wide celebration
  { u0: 20, u1: 26, s0: 1.12, s1: 1.26, x0: 520, x1: 506, y0: 990, y1: 934 },      // stat: slow push on the count-up
  { u0: 26, u1: 32, s0: 1.26, s1: 1.32, x0: 506, x1: 506, y0: 934, y1: 928 },      // transition: settle while the slate clears
];
function camAt(u) {
  let k = 0; for (let i = 0; i < SHOTS.length; i++) if (u >= SHOTS[i].u0) k = i;
  const sh = SHOTS[k], p = clamp((u - sh.u0) / (sh.u1 - sh.u0));
  const s = lerp(sh.s0, sh.s1, p), cx = clamp(lerp(sh.x0, sh.x1, p), 540 / s, 1080 - 540 / s), cy = clamp(lerp(sh.y0, sh.y1, p), 960 / s, 1920 - 960 / s);
  return { s, cx, cy };
}
function drawWorld(ctx, s, K, im, worldU) {
  const cam = camAt(s.u), wu = worldU ?? s.u, ws = { ...s, u: wu, turn: wu - 10, gold: s.gold };
  ctx.save(); ctx.translate(540, 960); ctx.scale(cam.s, cam.s); ctx.translate(-cam.cx, -cam.cy);
  K.shake(ctx, s.u, 10, 9, 5, 0.16);
  scene(ctx, ws, K, im || {}, false);
  ctx.restore();
}
const drawVig = (ctx, K) => { if (VIG) ctx.drawImage(VIG, 0, 0, K.W, K.H); };

function opener(ctx, u, K) {
  const ws = lowWords(K.CF.opener, ['in', 'this', 'town…']);
  const st = K.stackLayout(ctx, ws, 850, 460, 244, -0.03), cy = 770, exit = E.inCubic(prog(u, 3.55, 4));
  ctx.save(); ctx.translate(CX, cy); ctx.scale(1 + 0.03 * prog(u, 0, 4) + 5 * exit, 1 + 0.03 * prog(u, 0, 4) + 5 * exit); ctx.translate(-CX, -cy); ctx.globalAlpha = 1 - exit;
  scrim(ctx, CX, cy, 650, 340, '#0c1814', 0.5);
  stack(ctx, K, ws, cy, 850, 460, 244, u, 0.1, { col: CHALK, acc: YEL });
  const by = Math.min(1380, cy + st.total / 2 + 48), p = E.outCubic(prog(u, 1.1, 1.8));
  cstroke(ctx, wl(CX - 250, by, CX + 240, by - 4, 201, 5, 16), p, YEL, 11, 0.95);
  cstroke(ctx, wl(CX - 205, by + 20, CX + 170, by + 16, 202, 4, 14), p * 0.9, CHALK, 7, 0.85);
  for (const [sx, sy, sd] of [[CX - 290, by - 46, 1], [CX + 282, by - 36, 2]]) { const k = clamp(springU(u, 1.35 + sd * 0.12, SPRING.bouncy), 0, 1.1); if (k > 0) cstroke(ctx, poly([wl(sx - 14 * k, sy, sx + 14 * k, sy, sd, 2, 4), wl(sx, sy - 14 * k, sx, sy + 14 * k, sd + 1, 2, 4)]), 1, YEL, 6, 0.9); }
  ctx.restore();
}

function problem(ctx, u, K) {
  const cap = K.capAt(u); if (!cap) return;
  const kin = springU(u, cap.t0 + 0.02, SPRING.snappy), kout = E.inCubic(prog(u, cap.t1 - 0.2, cap.t1)); if (kin <= 0.01 || kout >= 1) return;
  const words = cap.ws.map((w) => w.toLowerCase());
  const blk = K.fitBlockC(ctx, words, 850, 250, 130, 66, 2), cy = 1225, top = cy - blk.total / 2;
  scrim(ctx, CX, cy, 690, 300, '#0c1814', 0.66 * (1 - kout));
  ctx.save(); ctx.translate(0, -kout * 80); ctx.globalAlpha = 1 - kout;
  let wi = 0;
  blk.lines.forEach((ln, li) => ln.words.forEach((w) => {
    const idx = wi++, hi = idx === cap.hi, k = clamp(springU(u, cap.t0 + 0.02 + idx * 0.04, SPRING.snappy), 0, 1.06); if (k <= 0) return;
    const wx = CX - ln.width / 2 + w.x + w.wd / 2, wy = top + li * blk.pitch + blk.asc;
    ctext(ctx, w.w, wx, wy, blk.size, hi ? YEL : CHALK, { track: blk.track / blk.size, scale: 0.84 + 0.16 * k, rot: (hash01(idx, 4) - 0.5) * 0.03, outline: Math.max(8, blk.size * 0.1) });
    if (hi) cstroke(ctx, wl(wx - w.wd / 2 - 6, wy + blk.size * 0.14, wx + w.wd / 2 + 8, wy + blk.size * 0.12, cap.i * 7 + 3, 4, 10), E.outCubic(prog(u, cap.t0 + 0.16, cap.t0 + 0.55)), YEL, 9, 0.95 * (1 - kout));
  }));
  ctx.restore();
}

function hook(ctx, u, K) {
  const { W, H } = K, ws = lowWords(K.CF.hook, ['one', 'door']);
  const st = K.stackLayout(ctx, ws, 850, 460, 250, -0.03), cy = 770, exit = E.inCubic(prog(u, 13.55, 14)), bp = prog(u, 10, 10.8);
  scrim(ctx, CX, cy, 690, 360, '#0c1814', 0.58);
  if (bp > 0 && bp < 1) { for (let i = 0; i < 16; i++) { const a = i / 16 * TAU + 0.1, r0 = 290 + 60 * E.outExpo(bp), r1 = r0 + (i % 2 ? 150 : 90); cstroke(ctx, wl(CX + Math.cos(a) * r0, cy + Math.sin(a) * r0 * 0.92, CX + Math.cos(a) * r1, cy + Math.sin(a) * r1 * 0.92, i + 5, 3, 5), 1 - bp, i % 2 ? YEL : CHALK, 9, 0.85); } }
  ctx.save(); ctx.translate(0, -exit * 760); ctx.globalAlpha = 1 - exit * 0.95;
  K.shake(ctx, u, 10, 12, 5, 0.16);
  if (u < 10.3) { ctx.fillStyle = hexA('#FFF8DC', 0.4 * (1 - prog(u, 10, 10.3))); ctx.fillRect(0, 0, W, H); }
  stack(ctx, K, ws, cy, 850, 460, 250, u, 9.95, { col: CHALK, acc: YEL });
  const by = Math.min(1400, cy + st.total / 2 + 46), p = E.outCubic(prog(u, 10.35, 11.0));
  cstroke(ctx, wl(CX - 230, by, CX + 225, by - 4, 301, 5, 16), p, YEL, 11, 0.95);
  cstroke(ctx, wl(CX - 180, by + 20, CX + 160, by + 15, 302, 4, 14), p * 0.9, CHALK, 7, 0.85);
  ctx.restore();
}

function benefit(ctx, u, K, wI) {
  const a = 14 + wI * 2, b = a + 2, exit = E.inCubic(prog(u, b - 0.16, b)); if (exit >= 1) return;
  const ws = lowWords(K.CF.benefits?.[wI], ['benefit']);
  const st = K.stackLayout(ctx, ws, 850, 300, 200, -0.03), cy = 1445 - st.total / 2;
  scrim(ctx, CX, cy, 700, st.total / 2 + 220, '#0d1a16', 0.6 * (1 - exit));
  ctx.save(); ctx.translate(0, -exit * 70); ctx.globalAlpha = 1 - exit;
  const kin = clamp(springU(u, a + 0.02, SPRING.snappy), 0, 1.06);
  cstroke(ctx, wcirc(CX, cy - st.total / 2 - 50, 42, 34, 320 + wI, 24), kin, YEL, 7, 0.95 * (1 - exit));
  ctext(ctx, `0${wI + 1}`, CX, cy - st.total / 2 - 34, 32, YEL, { fam: DISPLAY, weight: 800, track: 0.02, scale: kin, outline: 7 });
  stack(ctx, K, ws, cy, 850, 300, 200, u, a + 0.1, { col: CHALK, acc: YEL, spring: SPRING.bouncy, stagger: 0.18 });
  ctx.restore();
}

function stat(ctx, u, K, im) {
  const val = K.STAT, hasImg = !!im.image, cy = hasImg ? 1050 : 930, exitZ = E.inCubic(prog(u, 25.2, 26));
  scrim(ctx, CX, cy + (hasImg ? 20 : 40), 760, 490, '#0b1713', 0.68 * (1 - exitZ));
  { const by = Math.min(1440, cy + 60); cstroke(ctx, wl(CX - 300, by, CX + 295, by - 4, 401, 5, 16), 1, YEL, 9, 0.9 * (1 - exitZ)); }
  for (const [u0, col] of [[22.5, YEL], [23.5, CHALK], [24.5, YEL]]) { const p = prog(u, u0, u0 + 1.35); if (p > 0 && p < 1) cstroke(ctx, wcirc(CX, cy, 210 + E.outCubic(p) * 380, (210 + E.outCubic(p) * 380) * 0.72, 410 + Math.round(u0), 40), 1 - p * 0.6, col, 9, 0.6 * (1 - p)); }
  if (hasImg) {
    const k = springU(u, 19.95, SPRING.gentle), yy = 600 - (1 - clamp(k, 0, 1.04)) * 640;
    ctx.save(); ctx.translate(CX, yy); ctx.rotate(-0.04);
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 14; ctx.fillStyle = '#F3EFE2'; ctx.fillRect(-280, -190, 560, 380); ctx.restore();
    cover(ctx, im.image, -260, -170, 520, 340, { zoom: 1.04 + 0.02 * (u - 20) });
    cstroke(ctx, wl(-262, -198, -150, -196, 420, 3, 6), 1, YEL, 10, 0.9); cstroke(ctx, wl(150, -196, 262, -198, 421, 3, 6), 1, YEL, 10, 0.9);
    ctx.restore();
  }
  ctx.save(); ctx.translate(CX, cy); ctx.scale(1 + 0.28 * exitZ, 1 + 0.28 * exitZ); ctx.translate(-CX, -cy); ctx.globalAlpha = 1 - 0.9 * exitZ;
  const size = fitSize(ctx, val, 800, DISPLAY, 820, 440, -0.03), f = font(size, 800, DISPLAY), L = layout(ctx, val, f, -0.03 * size), x0 = CX - L.width / 2, base = cy + L.asc / 2, tr = -0.03, pitch = L.asc * 1.16, outl = Math.max(11, size * 0.075);
  const wob = springU(u, 21.8, SPRING.wobbly) - 1; ctx.translate(CX, base); ctx.scale(1 + 0.035 * wob, 1 - 0.045 * wob); ctx.translate(-CX, -base);
  L.glyphs.forEach((g, i) => {
    const gx = x0 + g.cx, col = /[0-9]/.test(g.ch) ? YEL : CHALK, dg = (m) => String(((m % 10) + 10) % 10);
    if (/[0-9]/.test(g.ch)) {
      const d = +g.ch, e = E.outExpo(prog(u, 20.0 + i * 0.1, 21.8)), pos = d - 10 * (2 + (i % 3)) * (1 - e), n = Math.floor(pos), fr = pos - n;
      ctx.save(); ctx.beginPath(); ctx.rect(x0 + g.x - 26, base - L.asc - 54, g.adv + 52, L.asc + 92); ctx.clip();
      for (const [mm, yy] of [[n, base - fr * pitch], [n + 1, base + (1 - fr) * pitch]]) { const T = chalkTex(dg(mm), size, col, DISPLAY, 800, tr, outl); ctx.drawImage(T.c, Math.round(gx - T.w / 2), Math.round(yy - T.pad - size * 0.92)); }
      ctx.restore();
    } else {
      const k = clamp(springU(u, 21.55 + i * 0.05, SPRING.bouncy), 0, 1.06); if (k <= 0) return;
      ctext(ctx, g.ch, gx, base, size, col, { track: tr, scale: k, outline: outl });
    }
  });
  ctx.restore();
  const lab = K.LABEL.toLowerCase(), lsz = fitSize(ctx, lab, 600, UI, 800, 70, 0.035), lk = springU(u, 22.1, SPRING.snappy);
  if (lk > 0) ctext(ctx, lab, CX, base + lsz * 1.55 + 14 + (1 - clamp(lk, 0, 1.04)) * 28, lsz, CHALK, { fam: UI, weight: 600, track: 0.035, rot: -0.006, outline: Math.max(7, lsz * 0.12) });
}

function wipe(ctx, u, K, s, im) {
  const { W, H } = K;
  drawWorld(ctx, s, K, im, 38);
  drawVig(ctx, K);
  ctx.fillStyle = hexA('#FFF8DC', 0.2 * (1 - prog(u, 26, 28))); ctx.fillRect(0, 0, W, H);
  const p = E.inOutCubic(prog(u, 26.05, 27.45));
  if (p > 0) {
    const edge = -140 + p * (W + 280), pts = [];
    for (let y = -30; y <= H + 30; y += 60) pts.push([edge + (hash01(Math.floor(y / 60) + 9, 3) - 0.5) * 70, y]);
    ctx.save(); ctx.beginPath(); ctx.moveTo(-40, -40); ctx.lineTo(pts[0][0], -40); pts.forEach((q) => ctx.lineTo(q[0], q[1])); ctx.lineTo(pts[pts.length - 1][0], H + 40); ctx.lineTo(-40, H + 40); ctx.closePath(); ctx.clip();
    ctx.drawImage(BOARD, 0, 0);
    for (let i = 0; i < 5; i++) { ctx.save(); ctx.strokeStyle = '#cfe0d6'; ctx.globalAlpha = 0.07 + i * 0.015; ctx.lineWidth = 42 - i * 5; ctx.lineCap = 'round'; ctx.beginPath(); const yy = 200 + i * 360; ctx.moveTo(edge - 80, yy); ctx.quadraticCurveTo(edge - 20, yy + 40, edge + 60, yy - 10); ctx.stroke(); ctx.restore(); }
    ctx.restore();
    cstroke(ctx, pts.map((q) => [q[0] - 6, q[1]]), 1, hexA('#d7e8dd', 0.35), 16, 0.5);
  }
}

function endCard(ctx, u, K, im) {
  const { W, H } = K;
  // zoomed board backdrop + warm lamp glow
  { const z = 1 + 0.03 * E.inOutSine(prog(u, 28, 32)); ctx.save(); ctx.translate(540, 960); ctx.scale(z, z); ctx.translate(-540, -960); ctx.drawImage(BOARD, 0, 0); ctx.restore(); }
  { const gg = ctx.createRadialGradient(540, 900, 80, 540, 960, 900); gg.addColorStop(0, hexA(YEL, 0.11)); gg.addColorStop(1, hexA(YEL, 0)); ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = gg; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  drawVig(ctx, K);
  scrim(ctx, CX, 800, 760, 760, '#0c1814', 0.34);
  seriesPill(ctx, K, 296, clamp(springU(u, 28.08, SPRING.bouncy), 0, 1.08));
  ribbonBar(ctx, K, 366, clamp(springU(u, 28.16, SPRING.bouncy), 0, 1.08), 1);
  const ws = lowWords(K.CF.cta, ['learn', 'more']);
  const st = K.stackLayout(ctx, ws, 850, 430, 280, -0.03), cy = 810;
  scrim(ctx, CX, cy + 20, 700, 500, '#0c1814', 0.4);
  ctx.save(); K.shake(ctx, u, 28.28, 12, 6, 0.14);
  stack(ctx, K, ws, cy, 850, 430, 280, u, 28.22, { col: CHALK, acc: YEL });
  ctx.restore();
  const hk = springU(u, 28.85, SPRING.bouncy);
  if (hk > 0) {
    const hs = fitSize(ctx, K.HANDLE, 600, UI, 700, 56, 0.02), hw = layout(ctx, K.HANDLE, font(hs, 600, UI), 0.02 * hs).width + 104, hh = 98, hy = Math.min(1338, cy + st.total / 2 + 140);
    ctx.save(); ctx.translate(CX, hy); ctx.scale(hk, hk);
    rrect(ctx, -hw / 2, -hh / 2, hw, hh, hh / 2); ctx.fillStyle = 'rgba(11,23,19,0.72)'; ctx.fill();
    rrect(ctx, -hw / 2, -hh / 2, hw, hh, hh / 2); ctx.strokeStyle = CHALK; ctx.lineWidth = 7; ctx.lineJoin = 'round'; ctx.stroke();
    rrect(ctx, -hw / 2 + 5, -hh / 2 + 5, hw - 10, hh - 10, (hh - 10) / 2); ctx.strokeStyle = hexA(CHALK, 0.35); ctx.lineWidth = 3; ctx.stroke();
    ctext(ctx, K.HANDLE, 0, hs * 0.35, hs, CHALK, { fam: UI, weight: 600, track: 0.02 });
    ctx.restore();
  }
  const lk = springU(u, 29.2, SPRING.snappy);
  if (lk > 0) {
    const lyc = 1432, kl = clamp(lk, 0, 1);
    let lw = 0, lh = 80; if (im.logo) { lw = Math.min(180, im.logo.width * (lh / im.logo.height)); lh = im.logo.height * lw / im.logo.width; }
    const bs = fitSize(ctx, K.BRAND, 600, UI, 680 - (im.logo ? lw + 26 : 46), 64, 0.06), tw = layout(ctx, K.BRAND, font(bs, 600, UI), 0.06 * bs).width, tot = (im.logo ? lw + 26 : 46) + tw, x = Math.max(84, CX - tot / 2), y = lyc + (1 - kl) * 22 + bs * 0.36;
    ctx.save(); ctx.globalAlpha = kl;
    if (im.logo) ctx.drawImage(im.logo, x, lyc - lh / 2, lw, lh); else cstroke(ctx, wcirc(x + 16, lyc - 2, 15, 15, 521, 14), 1, YEL, 6);
    ctext(ctx, K.BRAND, x + (im.logo ? lw + 26 : 46), y, bs, CHALK, { align: 'left', fam: UI, weight: 600, track: 0.06, outline: 6 });
    ctx.restore();
    cstroke(ctx, wl(x + 4, lyc + 22, x + tot - 4, lyc + 20, 522, 4, 12), E.outCubic(prog(u, 29.4, 29.95)), YEL, 8, 0.9);
  }
}

export function init() { ensure(); }
export default function draw(ctx, s, K, im) {
  ensure(); im = im || {};
  const { u } = s;
  if (u >= 28) { endCard(ctx, u, K, im); return; }
  if (u >= 26) { wipe(ctx, u, K, s, im); return; }
  drawWorld(ctx, s, K, im);
  drawVig(ctx, K);
  if (u < 4) opener(ctx, u, K);
  else if (u < 10) problem(ctx, u, K);
  else if (u < 14) hook(ctx, u, K);
  else if (u < 16) benefit(ctx, u, K, 0);
  else if (u < 18) benefit(ctx, u, K, 1);
  else if (u < 20) benefit(ctx, u, K, 2);
  else stat(ctx, u, K, im);
  hud(ctx, u, K);
}
