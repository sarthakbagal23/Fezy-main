// kit.js: everything film.js draws with. Reads window.CONFIG / window.THEMES (config.js) only.
import * as M from './motion.js';
const { W, H, FORMAT, E, TAU, prog, lerp, clamp, springU, SPRING, hash01, mulberry32, noise1, mix, font, layout } = M;
export { W, H, FORMAT, E, TAU, prog, lerp, clamp, springU, SPRING, hash01, mulberry32, noise1, mix };

// ------------------------------------------------------------------ config + limits
const CFG0 = window.CONFIG || {};
const THEMES = window.THEMES || {};
export const LIMITS = { brand: 18, hook: 28, subline: 50, benefit: 24, statValue: 6, statLabel: 28, credit: 28, tagline: 32,
  modalTitle: 24, modalBody: 80, modalButton: 20, modalDismiss: 14, cta: 24, handle: 28 };
export const WARNINGS = [];
window.WARNINGS = WARNINGS;
const warn = (m) => { WARNINGS.push(m); console.warn(`[cine] ${m}`); };
const str = (key, lim, v = CFG0[key]) => {
  v = (v == null ? '' : String(v)).replace(/\s+/g, ' ').trim();
  if (v.length > lim) warn(`${key} is ${v.length} chars (limit ${lim}): shrunk to fit`);
  return v;
};
export const STICKER_KINDS = ['fire', 'heart', 'sparkle', 'star', 'clapper', 'camera', 'popcorn', 'film-reel'];
const benefitsIn = Array.isArray(CFG0.benefits) ? CFG0.benefits : [];
if (benefitsIn.length !== 3) warn(`benefits needs exactly 3 entries (got ${benefitsIn.length})`);
let stk = (Array.isArray(CFG0.stickers) ? CFG0.stickers : []).filter((k) => STICKER_KINDS.includes(k));
if (!stk.length) { warn(`stickers needs at least one of: ${STICKER_KINDS.join(', ')}; using sparkle`); stk = ['sparkle']; }
const hookWords = str('hook', LIMITS.hook).split(' ').filter(Boolean);
if (hookWords.length > 4) warn(`hook has ${hookWords.length} words (max 4): extra words dropped`);
if (!hookWords.length) hookWords.push('Hello');
export const T_ = {
  brand: str('brand', LIMITS.brand), hookWords: hookWords.slice(0, 4), subline: str('subline', LIMITS.subline),
  benefits: [0, 1, 2].map((i) => str(`benefit ${i + 1}`, LIMITS.benefit, benefitsIn[i])),
  statValue: str('statValue', LIMITS.statValue), statLabel: str('statLabel', LIMITS.statLabel),
  credit: str('credit', LIMITS.credit), tagline: str('tagline', LIMITS.tagline),
  modalTitle: str('modalTitle', LIMITS.modalTitle), modalBody: str('modalBody', LIMITS.modalBody),
  modalButton: str('modalButton', LIMITS.modalButton), modalDismiss: str('modalDismiss', LIMITS.modalDismiss),
  cta: str('cta', LIMITS.cta), handle: str('handle', LIMITS.handle), stickers: stk,
  logo: CFG0.logo || null, image: CFG0.image || null,
};

let TH = typeof CFG0.theme === 'string' ? THEMES[CFG0.theme] : CFG0.theme;
if (!TH || !/^#[0-9a-f]{6}$/i.test(TH.bg || '') || !/^#[0-9a-f]{6}$/i.test(TH.ink || '') || !/^#[0-9a-f]{6}$/i.test(TH.accent || '')) {
  warn(`theme "${typeof CFG0.theme === 'string' ? CFG0.theme : 'custom'}" not found or not #rrggbb: using noir-gold`);
  TH = THEMES['noir-gold'] || { bg: '#0C0A09', ink: '#F3E9D7', accent: '#D9A441' };
}
// One accent. Every other colour below is a mix of bg, ink and accent.
export const BG = TH.bg, INK = TH.ink, ACC = TH.accent;
export const BGD = mix(BG, '#000000', 0.45), BGL = mix(BG, ACC, 0.16), INKD = mix(INK, BG, 0.4);
export const ACCD = mix(ACC, BG, 0.5), ACCL = mix(ACC, INK, 0.5);
export const rgba = (hex, a) => { const [r, g, b] = M.hexRgb(hex); return `rgba(${r},${g},${b},${a})`; };

// ------------------------------------------------------------------ type
export const SERIF = 'Serif', SERIFI = 'SerifItalic', BLACK = 'SerifBlack', SCRIPT = 'Script', MONO = 'Mono';
export const F = (size, fam) => font(size, 700, fam);
export const S = FORMAT.safe;              // { x: 72, y: 250, w: 858, h: 1240 }
export const CX = W / 2;
export const FPS = Number(new URLSearchParams(location.search).get('fps') || 30);

export function T(ctx, s, x, y, size, fam, color, align = 'left', track = 0) {
  ctx.font = F(size, fam); ctx.fillStyle = color; ctx.textAlign = align; ctx.letterSpacing = `${track * size}px`;
  ctx.fillText(s, x, y); ctx.letterSpacing = '0px';
}
// one line shrunk to maxW (never above max)
export function fitOne(ctx, s, fam, maxW, max, track = 0) {
  const w100 = layout(ctx, s, F(100, fam), track * 100).width;
  return Math.max(8, Math.min(max, Math.floor((100 * maxW) / Math.max(1, w100))));
}
const fitCache = new Map();
// wrap words into lines; largest size that fits the box
export function fitWrap(ctx, s, fam, maxW, maxH, maxSize, { lineH = 1.2, maxLines = 9 } = {}) {
  const key = [s, fam, maxW | 0, maxH | 0, maxSize, lineH, maxLines].join('|');
  if (fitCache.has(key)) return fitCache.get(key);
  const words = s.split(/\s+/).filter(Boolean);
  let res = null;
  for (let sz = maxSize; sz >= 10; sz -= 2) {
    ctx.font = F(sz, fam);
    const lines = []; let cur = '', ok = true;
    for (const w of words) {
      if (ctx.measureText(w).width > maxW) { ok = false; break; }
      const t = cur ? `${cur} ${w}` : w;
      if (ctx.measureText(t).width <= maxW) cur = t; else { lines.push(cur); cur = w; }
    }
    if (!ok) continue;
    if (cur) lines.push(cur);
    if (lines.length <= maxLines && lines.length * sz * lineH <= maxH) { res = { size: sz, lines, lineH }; break; }
  }
  res = res || { size: 10, lines: [s], lineH };
  fitCache.set(key, res);
  return res;
}

// ------------------------------------------------------------------ small drawing helpers
export const smooth = (u, a, b, ease = E.outCubic) => ease(prog(u, a, b));
export function disc(ctx, x, y, r, col) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = col; ctx.fill(); }
export function glow(ctx, x, y, r, col, a = 1) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(col, a)); g.addColorStop(0.45, rgba(col, a * 0.35)); g.addColorStop(1, rgba(col, 0));
  ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
}
export const zoomLog = (a, b, p) => a * (b / a) ** p;      // constant-rate dolly
export function push(ctx, s, x = CX, y = H / 2) { M.zoomAbout(ctx, s, x, y); }
export function clipRect(ctx, x, y, w, h) { ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); }

// ------------------------------------------------------------------ stickers (vector, die-cut outline)
const circ = (cx, cy, r) => `M${cx + r},${cy} a${r},${r} 0 1,0 ${-2 * r},0 a${r},${r} 0 1,0 ${2 * r},0Z`;
const starD = (r1, r2, cx = 0, cy = 0, n = 5) => {
  let d = '';
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? r2 : r1, a = -Math.PI / 2 + (i * Math.PI) / n;
    d += `${i ? 'L' : 'M'}${(cx + r * Math.cos(a)).toFixed(3)},${(cy + r * Math.sin(a)).toFixed(3)}`;
  }
  return d + 'Z';
};
const clapArm = () => {
  const A = [-0.95, -0.62], B = [0.88, -0.9], C = [0.95, -0.45], D = [-0.88, -0.17];
  const P = (s) => [A[0] + (B[0] - A[0]) * s, A[1] + (B[1] - A[1]) * s], Q = (s) => [D[0] + (C[0] - D[0]) * s, D[1] + (C[1] - D[1]) * s];
  const out = [[`M${A}L${B}L${C}L${D}Z`, 'bg']];
  for (let i = 0; i < 4; i++) {
    const s = 0.04 + i * 0.25, p0 = P(s), p1 = P(s + 0.12), q1 = Q(s + 0.22), q0 = Q(s + 0.1);
    out.push([`M${p0}L${p1}L${q1}L${q0}Z`, 'ink']);
  }
  return out;
};
const STK = {
  fire: [['M0,-1 C.15,-.6 .78,-.3 .78,.35 C.78,.8 .42,1 0,1 C-.42,1 -.78,.8 -.78,.35 C-.78,.02 -.58,-.22 -.42,-.32 C-.38,-.05 -.22,.08 -.1,.1 C-.22,-.4 -.1,-.75 0,-1Z', 'acc'],
    ['M.02,.2 C.28,.44 .42,.62 .4,.78 C.36,.97 .16,1 0,1 C-.2,1 -.4,.92 -.4,.72 C-.4,.5 -.14,.42 .02,.2Z', 'ink']],
  heart: [['M0,.92 C-1.15,.15 -.95,-.85 -.42,-.85 C-.16,-.85 0,-.65 0,-.5 C0,-.65 .16,-.85 .42,-.85 C.95,-.85 1.15,.15 0,.92Z', 'acc'],
    ['M-.62,-.5 C-.5,-.62 -.35,-.6 -.3,-.52 C-.45,-.52 -.55,-.4 -.58,-.25 C-.66,-.3 -.68,-.42 -.62,-.5Z', 'ink']],
  sparkle: [['M0,-1 C.08,-.32 .32,-.08 1,0 C.32,.08 .08,.32 0,1 C-.08,.32 -.32,.08 -1,0 C-.32,-.08 -.08,-.32 0,-1Z', 'ink'],
    ['M.66,-.84 C.69,-.64 .76,-.58 .96,-.55 C.76,-.52 .69,-.46 .66,-.26 C.63,-.46 .56,-.52 .36,-.55 C.56,-.58 .63,-.64 .66,-.84Z', 'acc'],
    ['M-.7,.5 C-.68,.62 -.63,.66 -.5,.68 C-.63,.7 -.68,.74 -.7,.86 C-.72,.74 -.77,.7 -.9,.68 C-.77,.66 -.72,.62 -.7,.5Z', 'acc']],
  star: [[starD(1, 0.46), 'acc'], [starD(0.52, 0.24, -0.02, 0.04), 'accl']],
  clapper: [['M-.9,-.1 L.9,-.1 L.9,.85 Q.9,.95 .8,.95 L-.8,.95 Q-.9,.95 -.9,.85Z', 'ink'], ...clapArm(),
    ['M-.65,.3 h.8 v.14 h-.8Z', 'bg'], ['M-.65,.6 h.5 v.14 h-.5Z', 'acc']],
  camera: [['M-.95,-.4 L-.5,-.4 L-.4,-.62 L.2,-.62 L.3,-.4 L.95,-.4 Q1,-.4 1,-.3 L1,.75 Q1,.85 .9,.85 L-.9,.85 Q-1,.85 -1,.75 L-1,-.3 Q-1,-.4 -.95,-.4Z', 'ink'],
    [circ(-0.05, 0.24, 0.5), 'bg'], [circ(-0.05, 0.24, 0.31), 'acc'], [circ(-0.18, 0.12, 0.08), 'ink'], ['M.55,-.28 h.28 v.18 h-.28Z', 'acc']],
  popcorn: [[circ(-0.45, -0.02, 0.3), 'ink'], [circ(-0.12, -0.3, 0.32), 'ink'], [circ(0.24, -0.28, 0.32), 'ink'], [circ(0.52, 0.0, 0.28), 'ink'], [circ(0.04, 0.0, 0.32), 'ink'],
    [circ(-0.2, -0.36, 0.1), 'accl'], [circ(0.34, -0.12, 0.09), 'accl'],
    ['M-.58,.12 L.58,.12 L.42,.98 L-.42,.98Z', 'acc'], ['M-.3,.12 L-.12,.12 L-.1,.98 L-.2,.98Z', 'ink'], ['M.12,.12 L.3,.12 L.2,.98 L.1,.98Z', 'ink']],
  'film-reel': [[circ(0, 0, 1), 'ink'], ...[0, 1, 2, 3, 4].map((i) => [circ(0.58 * Math.cos(-Math.PI / 2 + (i * TAU) / 5), 0.58 * Math.sin(-Math.PI / 2 + (i * TAU) / 5), 0.2), 'bg']),
    [circ(0, 0, 0.22), 'acc'], [circ(0, 0, 0.07), 'bg']],
};
const P2D = new Map();
const KEYCOL = () => ({ acc: ACC, ink: INK, bg: BGD, accd: ACCD, accl: ACCL });
export function drawSticker(ctx, kind, x, y, size, rot = 0, sx = 1, sy = 1) {
  if (size <= 0.5 || Math.abs(sx) < 1e-3 || Math.abs(sy) < 1e-3) return;
  const def = STK[kind] || STK.sparkle, col = KEYCOL();
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale((size * sx) / 2, (size * sy) / 2);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const paths = def.map(([d, k]) => { const key = `${kind}${d}`; if (!P2D.has(key)) P2D.set(key, new Path2D(d)); return [P2D.get(key), k]; });
  ctx.lineWidth = 0.3; ctx.strokeStyle = INK;           // die-cut border (union of all shapes)
  for (const [p] of paths) ctx.stroke(p);
  ctx.lineWidth = 0.1; ctx.strokeStyle = BGD;           // ink line just outside the fills
  for (const [p] of paths.slice(0, 1)) ctx.stroke(p);
  for (const [p, k] of paths) { ctx.fillStyle = col[k]; ctx.fill(p); }
  ctx.lineWidth = 0.05; ctx.strokeStyle = BGD;
  for (const [p] of paths) ctx.stroke(p);
  ctx.restore();
}
// pre-blurred sprites for depth-of-field (0 sharp, 1 soft, 2 very soft)
const SPR = new Map();
const BLURS = [0, 7, 18];
export function sprite(kind, level) {
  const key = `${kind}|${level}`;
  if (SPR.has(key)) return SPR.get(key);
  const c = document.createElement('canvas'); c.width = c.height = 360;
  const x = c.getContext('2d'); x.filter = BLURS[level] ? `blur(${BLURS[level]}px)` : 'none';
  drawSticker(x, kind, 180, 180, 250);
  SPR.set(key, c);
  return c;
}
export function drawSprite(ctx, kind, level, x, y, size, rot = 0, alpha = 1) {
  const c = sprite(kind, level);
  ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(x, y); ctx.rotate(rot);
  const s = size / 250; ctx.scale(s, s); ctx.drawImage(c, -180, -180); ctx.restore();
}
// bouncy pop-in at beat u0: scale + a little rotation wobble
export function popSticker(ctx, u, u0, kind, x, y, size, rot = 0, bob = 0) {
  const k = springU(u, u0, SPRING.bouncy);
  if (k <= 0) return;
  const w = M.wobble(u - u0, 1.6, 4);
  drawSticker(ctx, kind, x, y + Math.sin(u * 2.2 + x) * bob, size, rot + 0.18 * w, k, k);
}

// ------------------------------------------------------------------ procedural silhouettes + scenes
export function skylinePath(seed, w, minH, maxH, bw0, bw1, spire = 0.2) {
  const r = mulberry32(seed), p = new Path2D();
  let x = -120; p.moveTo(x, 600); p.lineTo(x, 0);
  while (x < w + 120) {
    const bw = bw0 + r() * (bw1 - bw0), h = minH + r() * (maxH - minH);
    p.lineTo(x, -h); p.lineTo(x + bw, -h);
    if (r() < spire) { const mx = x + bw * 0.5; p.lineTo(mx - 3, -h); p.lineTo(mx - 3, -h - 50 - r() * 90); p.lineTo(mx + 3, -h - 50); p.lineTo(mx + 3, -h); }
    p.lineTo(x + bw, 0); x += bw;
  }
  p.lineTo(x, 600); p.closePath();
  return p;
}
export function ridgePath(seed, w, amp, freq) {
  const p = new Path2D(); p.moveTo(-120, 600); p.lineTo(-120, 0);
  for (let x = -120; x <= w + 120; x += 12) p.lineTo(x, -amp * (0.55 + 0.45 * noise1(x * freq, seed)) - amp * 0.25 * noise1(x * freq * 2.3, seed + 5));
  p.lineTo(w + 120, 600); p.closePath();
  return p;
}
export const PATHS = {
  far: ridgePath(3, W + 240, 150, 0.006), mid: skylinePath(7, W + 240, 70, 230, 34, 70, 0.1),
  near: skylinePath(19, W + 240, 110, 400, 56, 120, 0.28), fore: skylinePath(31, W + 240, 14, 80, 40, 130, 0.5),
  p0a: skylinePath(11, 760, 40, 170, 22, 44, 0.12), p0b: skylinePath(13, 760, 70, 250, 30, 64, 0.22),
};

// drifting dust motes, depth-blurred by size
export function dust(ctx, u, n, seed, amax = 0.5) {
  for (let i = 0; i < n; i++) {
    const r1 = hash01(i, seed), r2 = hash01(i, seed + 1), z = hash01(i, seed + 2);
    const sp = 30 + z * 190, x = ((r1 * (W + 300) + u * sp) % (W + 300)) - 150, y = r2 * H + Math.sin(u * 0.8 + i) * 30 * z;
    const rad = 3 + z * z * 24;
    glow(ctx, x, y, rad, i % 3 ? INK : ACCL, amax * (0.3 + 0.7 * (1 - z * 0.6)));
  }
}
// bokeh discs at several depths: far = small + crisp rim, near = big + soft
export function bokeh(ctx, u, n, seed, { alpha = 0.5, speed = 16, tint = 0 } = {}) {
  ctx.save(); ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < n; i++) {
    const r1 = hash01(i, seed), r2 = hash01(i, seed + 1), z = hash01(i, seed + 2);
    const r = 26 + z * z * 150, x = r1 * W + Math.sin(u * 0.35 + i * 1.7) * 36 * (0.3 + z);
    const y = ((r2 * (H + 500) - u * speed * (0.4 + z)) % (H + 500) + (H + 500)) % (H + 500) - 250;
    const col = i % 4 === 0 ? INK : i % 4 === 1 ? ACCL : ACC;
    const a = alpha * (0.35 + 0.65 * (1 - z * 0.5)) * (0.7 + 0.3 * Math.sin(u * 0.9 + i));
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const soft = z;                                    // 0 crisp ... 1 soft
    g.addColorStop(0, rgba(col, a * (0.35 + 0.2 * soft)));
    g.addColorStop(0.7 - 0.2 * soft, rgba(col, a * (0.45 - 0.2 * soft)));
    g.addColorStop(0.92 - 0.25 * soft, rgba(col, a * (0.85 - 0.6 * soft)));
    g.addColorStop(1, rgba(col, 0));
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.restore();
}
export function flare(ctx, u, u0, dur, y, a = 1, dir = 1) {
  const p = prog(u, u0, u0 + dur);
  if (p <= 0 || p >= 1) return;
  const x = dir > 0 ? lerp(-500, W + 500, E.inOutSine(p)) : lerp(W + 500, -500, E.inOutSine(p));
  const fade = Math.sin(Math.PI * p) ** 0.6 * a;
  ctx.save(); ctx.globalCompositeOperation = 'screen';
  ctx.translate(x, y); ctx.scale(11, 0.07);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 260);
  g.addColorStop(0, rgba(INK, fade)); g.addColorStop(0.25, rgba(ACCL, fade * 0.7)); g.addColorStop(1, rgba(ACC, 0));
  ctx.fillStyle = g; ctx.fillRect(-260, -260, 520, 520);
  ctx.restore();
  glow(ctx, x, y, 300, ACC, 0.5 * fade);
  for (let k = 1; k <= 3; k++) glow(ctx, x - dir * k * 190, y + k * 18, 40 + k * 22, k % 2 ? ACCL : ACC, 0.32 * fade);
}
export function confetti(ctx, u, u0, ox, oy, n, seed, spread = 2.5) {
  const tau = (u - u0) * M.GRID.period;
  if (tau <= 0) return;
  const cols = [ACC, INK, ACCL, ACCD, ACC];
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (hash01(i, seed) - 0.5) * spread, sp = 520 + hash01(i, seed + 1) * 900;
    const drag = 3.2, k = (1 - Math.exp(-drag * tau)) / drag;
    const x = ox + Math.cos(a) * sp * k, y = oy + Math.sin(a) * sp * k + 0.5 * 1500 * tau * tau;
    const sz = 9 + hash01(i, seed + 2) * 18, rot = hash01(i, seed + 3) * TAU + (hash01(i, seed + 4) - 0.5) * 16 * tau;
    const al = clamp(1.6 - tau, 0, 1);
    if (al <= 0) continue;
    ctx.save(); ctx.globalAlpha *= al; ctx.translate(x, y); ctx.rotate(rot);
    ctx.scale(1, Math.abs(Math.cos(tau * (4 + hash01(i, seed + 5) * 8) + i)));   // flutter
    ctx.fillStyle = cols[i % cols.length];
    if (i % 5 === 0) { ctx.beginPath(); ctx.arc(0, 0, sz * 0.38, 0, TAU); ctx.fill(); } else ctx.fillRect(-sz / 2, -sz / 4, sz, sz / 2);
    ctx.restore();
  }
}
// lower-third title card: accent rule, plate wipe, text rise
export function lowerThird(ctx, u, u0, y, line1, line2, { w = S.w, size1 = 64, fam1 = SERIFI } = {}) {
  const pr = smooth(u, u0, u0 + 0.12), pw = smooth(u, u0 + 0.05, u0 + 0.5, E.outExpo), pt = smooth(u, u0 + 0.2, u0 + 0.6, E.outQuint);
  if (pr <= 0) return;
  const pad = 34, tw = w - pad * 2 - 14;
  const fit = fitWrap(ctx, line1, fam1, tw, 150, size1, { lineH: 1.12, maxLines: 2 });
  const l2s = line2 ? fitOne(ctx, line2, MONO, tw, 30, 0.08) : 0;
  const h = pad * 0.9 + fit.lines.length * fit.size * fit.lineH + (line2 ? l2s * 1.7 : 0) + pad * 0.5;
  ctx.save();
  ctx.fillStyle = ACC; ctx.fillRect(S.x, y - h * pr, 8, h * pr);
  ctx.save(); clipRect(ctx, S.x + 8, y - h, (w - 8) * pw, h);
  ctx.fillStyle = rgba(BGD, 0.72); ctx.fillRect(S.x + 8, y - h, w - 8, h);
  ctx.translate(0, (1 - pt) * 26); ctx.globalAlpha *= pt;
  let by = y - h + pad * 0.9 + fit.size * 0.9;
  for (const ln of fit.lines) { T(ctx, ln, S.x + 8 + pad, by, fit.size, fam1, INK); by += fit.size * fit.lineH; }
  if (line2) T(ctx, line2.toUpperCase() === line2 ? line2 : line2, S.x + 8 + pad, by - fit.size * fit.lineH + fit.size * 0.1 + l2s * 1.55, l2s, MONO, ACC, 'left', 0.08);
  ctx.restore(); ctx.restore();
  return h;
}

// ------------------------------------------------------------------ the user's image (optional) + generated scenes
export const USER = { img: null, logo: null };
export function setUser(IMG) { USER.img = IMG.image || null; USER.logo = IMG.logo || null; }
// generated photo scenes in a w x h box, design space 540 wide
export function scenePhoto(ctx, kind, x, y, w, h, u, push = 0) {
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.translate(x, y);
  if (USER.img) {
    const fx = [0.2, 0.55, 0.85][kind % 3], fy = [0.4, 0.5, 0.6][kind % 3];
    M.cover(ctx, USER.img, 0, 0, w, h, { fx, fy, zoom: 1.04 + 0.1 * push });
    ctx.fillStyle = rgba(ACC, 0.1); ctx.fillRect(0, 0, w, h);
  } else {
    const s = w / 540, H0 = h / s;
    ctx.scale(s, s); push && M.zoomAbout(ctx, 1 + 0.12 * push, 270, H0 * 0.6);
    if (kind % 3 === 0) {                              // dusk skyline
      const g = ctx.createLinearGradient(0, 0, 0, H0); g.addColorStop(0, BGD); g.addColorStop(0.55, mix(BG, ACC, 0.4)); g.addColorStop(1, ACC);
      ctx.fillStyle = g; ctx.fillRect(-40, -40, 620, H0 + 80);
      glow(ctx, 360, H0 * 0.6, 260, ACCL, 0.7); disc(ctx, 360, H0 * 0.6, 62, ACCL);
      ctx.save(); ctx.translate(-30 + 20 * push, H0 * 0.78); ctx.fillStyle = mix(BG, ACC, 0.32); ctx.fill(PATHS.p0a); ctx.restore();
      ctx.save(); ctx.translate(-60 - 30 * push, H0 * 0.92); ctx.fillStyle = BGD; ctx.fill(PATHS.p0b); ctx.restore();
    } else if (kind % 3 === 1) {                       // sea horizon
      const hz = H0 * 0.54;
      const g = ctx.createLinearGradient(0, 0, 0, hz); g.addColorStop(0, BGD); g.addColorStop(0.6, ACCD); g.addColorStop(1, ACC);
      ctx.fillStyle = g; ctx.fillRect(-40, -40, 620, hz + 40);
      const sg = ctx.createLinearGradient(0, hz, 0, H0); sg.addColorStop(0, mix(ACC, BG, 0.35)); sg.addColorStop(1, BGD);
      ctx.fillStyle = sg; ctx.fillRect(-40, hz, 620, H0);
      glow(ctx, 270, hz, 240, ACCL, 0.6); disc(ctx, 270, hz - 8, 58, ACCL);
      for (let j = 0; j < 14; j++) {
        const yy = hz + 8 + j * j * 2.1 + 4, ww = 30 + j * 11 + 20 * Math.sin(u * 2 + j * 1.3);
        ctx.fillStyle = rgba(ACCL, 0.55 - j * 0.03); ctx.fillRect(270 - ww / 2 + 14 * Math.sin(u + j), yy, ww, 2 + j * 0.35);
      }
      ctx.fillStyle = rgba(INK, 0.1); for (let j = 0; j < 6; j++) ctx.fillRect(0, hz + 40 + j * 38, 540, 1.5);
    } else {                                           // spotlight
      const g = ctx.createLinearGradient(0, 0, 0, H0); g.addColorStop(0, BG); g.addColorStop(1, BGD);
      ctx.fillStyle = g; ctx.fillRect(-40, -40, 620, H0 + 80);
      const cone = ctx.createLinearGradient(0, 0, 0, H0 * 0.9); cone.addColorStop(0, rgba(ACCL, 0.7)); cone.addColorStop(1, rgba(ACC, 0.08));
      ctx.fillStyle = cone; ctx.beginPath(); ctx.moveTo(250 + 6 * push, -10); ctx.lineTo(290 + 6 * push, -10); ctx.lineTo(480, H0 * 0.9); ctx.lineTo(60, H0 * 0.9); ctx.closePath(); ctx.fill();
      ctx.save(); ctx.translate(270, H0 * 0.9); ctx.scale(1, 0.16); disc(ctx, 0, 0, 215, rgba(ACCL, 0.35)); ctx.restore();
      ctx.fillStyle = BGD; ctx.beginPath(); ctx.arc(270, H0 * 0.52, 34, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(270, H0 * 0.52 + 118, 78, 74, 0, Math.PI, 0); ctx.lineTo(348, H0 * 0.9); ctx.lineTo(192, H0 * 0.9); ctx.fill();
      for (let i = 0; i < 16; i++) glow(ctx, 120 + hash01(i, 5) * 300 + Math.sin(u + i) * 10, ((hash01(i, 6) * H0) + u * 14 * (0.4 + hash01(i, 7))) % H0, 6 + hash01(i, 8) * 8, INK, 0.5);
    }
  }
  ctx.restore();
}

// ------------------------------------------------------------------ polaroid
export function polaroid(ctx, o) {
  const { x, y, w, rot = 0, kind = 0, caption = '', u = 0, push = 0, capH = w * 0.2, photoRatio = 0.92, capMax = 74, tape = true, sx = 1, sy = 1 } = o;
  const m = w * 0.055, pw = w - 2 * m, ph = pw * photoRatio, h = m + ph + capH;
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(sx, sy); ctx.translate(-w / 2, -h / 2);
  for (let i = 3; i >= 1; i--) { ctx.fillStyle = rgba('#000000', 0.12); M.rrect(ctx, -i * 5 + 4, 14 + i * 4 - 2, w + i * 10 - 8, h + i * 2, 10 + i * 4); ctx.fill(); }
  M.rrect(ctx, 0, 0, w, h, 6); ctx.fillStyle = INK; ctx.fill();
  const pg = ctx.createLinearGradient(0, 0, 0, h); pg.addColorStop(0, rgba(INK, 0)); pg.addColorStop(1, rgba(mix(INK, BG, 0.25), 0.7));
  ctx.fillStyle = pg; ctx.fill();
  scenePhoto(ctx, kind, m, m, pw, ph, u, push);
  ctx.strokeStyle = rgba(BGD, 0.55); ctx.lineWidth = 3; ctx.strokeRect(m, m, pw, ph);
  if (caption) {
    const sz = fitOne(ctx, caption, SCRIPT, pw * 0.92, capMax);
    ctx.save(); ctx.translate(w / 2, m + ph + capH * 0.5 + sz * 0.3); ctx.rotate(-0.018);
    T(ctx, caption, 0, 0, sz, SCRIPT, BGD, 'center'); ctx.restore();
  }
  if (tape) {
    ctx.save(); ctx.translate(w / 2 + w * 0.12, 2); ctx.rotate(0.12);
    ctx.fillStyle = rgba(ACC, 0.85); ctx.fillRect(-w * 0.14, -16, w * 0.28, 34);
    ctx.fillStyle = rgba(INK, 0.18); ctx.fillRect(-w * 0.14, -16, w * 0.28, 8); ctx.restore();
  }
  ctx.restore();
  return { h, m, pw, ph };
}

// ------------------------------------------------------------------ ticket stub
export function ticket(ctx, x, y, w, rot, label = 'ADMIT ONE', brand = '', sx = 1, sy = 1) {
  const h = w * 0.4, r = h * 0.1, nr = h * 0.11, sp = w * 0.74;
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(sx, sy); ctx.translate(-w / 2, -h / 2);
  const p = new Path2D();
  p.moveTo(r, 0); p.lineTo(w - r, 0); p.quadraticCurveTo(w, 0, w, r); p.lineTo(w, h / 2 - nr); p.arc(w, h / 2, nr, -Math.PI / 2, Math.PI / 2, true);
  p.lineTo(w, h - r); p.quadraticCurveTo(w, h, w - r, h); p.lineTo(r, h); p.quadraticCurveTo(0, h, 0, h - r); p.lineTo(0, h / 2 + nr);
  p.arc(0, h / 2, nr, Math.PI / 2, -Math.PI / 2, true); p.lineTo(0, r); p.quadraticCurveTo(0, 0, r, 0); p.closePath();
  ctx.fillStyle = rgba('#000000', 0.25); ctx.save(); ctx.translate(5, 12); ctx.fill(p); ctx.restore();
  ctx.fillStyle = ACC; ctx.fill(p); ctx.strokeStyle = BGD; ctx.lineWidth = 4; ctx.stroke(p);
  ctx.save(); ctx.clip(p); ctx.strokeStyle = rgba(BGD, 0.18); ctx.lineWidth = 2; ctx.strokeRect(14, 14, w - 28, h - 28); ctx.restore();
  ctx.setLineDash([8, 8]); ctx.strokeStyle = BGD; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(sp, 8); ctx.lineTo(sp, h - 8); ctx.stroke(); ctx.setLineDash([]);
  const s1 = fitOne(ctx, label, MONO, sp - 60, h * 0.2, 0.1);
  T(ctx, label, 30, h * 0.42, s1, MONO, BGD, 'left', 0.1);
  if (brand) { const s2 = fitOne(ctx, brand, SERIFI, sp - 60, h * 0.28); T(ctx, brand, 30, h * 0.8, s2, SERIFI, BGD); }
  ctx.save(); ctx.translate(sp + (w - sp) / 2 + 4, h / 2); ctx.rotate(Math.PI / 2);
  T(ctx, 'No. 0001', 0, 8, h * 0.17, MONO, BGD, 'center', 0.08); ctx.restore();
  ctx.restore();
}
