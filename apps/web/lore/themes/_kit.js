// Shared toolkit for lore theme modules (themes/<id>.js).
// The core (film.js) builds one kit with makeKit() and passes it to the active theme:
//   export default function draw(ctx, s, K, im)   // s = { u, t, turn, gold }
// u is in BEATS (0..32, 1 beat = 0.5 s). t is in SECONDS (0..16).
import * as M from '../lib/motion.js';

export const { W, H, TAU, E, prog, lerp, clamp, bump, springU, SPRING, wobble, ring, kf, shake,
  font, layout, fitSize, glyph, text, fill, rrect, cover, crop, mix, hexRgb, zoomAbout, hash01, mulberry32, noise1 } = M;

export const DISPLAY = 'Display', UI = 'UI';
export const BEAT = 0.5;                                  // seconds per beat (120 bpm)
export const STORY = { S1: [0, 4], S2: [4, 10], S3: [10, 14], S4: [14, 16], S5: [16, 18], S6: [18, 20], S7: [20, 26], S8: [26, 28], S9: [28, 32] };
// Keep ALL text and critical content inside this box: the social UI covers the top, bottom and right edge.
export const SAFE = { x0: 80, x1: 930, y0: 260, y1: 1480 };

export const up = (s) => String(s ?? '').toUpperCase();
export const words = (s) => up(s).trim().split(/\s+/).filter(Boolean);

export function hexA(hex, a = 1) { const [r, g, b] = M.hexRgb(hex); return `rgba(${r},${g},${b},${clamp(a)})`; }
export const lum = (h) => { const [r, g, b] = M.hexRgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a, b) => { const A = lum(a), B = lum(b); return (Math.max(A, B) + 0.05) / (Math.min(A, B) + 0.05); };
export const disc = (ctx, x, y, r, color) => { if (r <= 0) return; ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); };

// Soft elliptical vignette in one colour, behind a text block.
export function scrim(ctx, cx, cy, rx, ry, color, a = 0.7) {
  if (a <= 0.01) return;
  ctx.save(); ctx.translate(cx, cy); ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, rx * 0.14, 0, 0, rx);
  g.addColorStop(0, hexA(color, a)); g.addColorStop(0.62, hexA(color, a * 0.66)); g.addColorStop(1, hexA(color, 0));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rx, 0, TAU); ctx.fill(); ctx.restore();
}

export function outGlyph(ctx, ch, x, y, f, fillC, outline, lw, sx = 1, sy = 1) {
  if (Math.abs(sx) < 0.01 || Math.abs(sy) < 0.01) return;
  ctx.save(); ctx.translate(x, y); ctx.scale(sx, sy);
  ctx.font = f; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.lineWidth = lw; ctx.strokeStyle = outline; ctx.strokeText(ch, 0, 0);
  ctx.fillStyle = fillC; ctx.fillText(ch, 0, 0);
  ctx.restore();
}

export function outText(ctx, str, x, y, f, fillC, outline, lw, track = 0, align = 'left') {
  ctx.save(); ctx.font = f; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  ctx.letterSpacing = `${track}px`; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (outline && lw > 0) { ctx.lineWidth = lw; ctx.strokeStyle = outline; ctx.strokeText(str, x, y); }
  ctx.fillStyle = fillC; ctx.fillText(str, x, y);
  ctx.restore();
}

// One line of text rising through a clip mask: k 0..1(+overshoot).
export function riseOut(ctx, str, x, base, size, fillC, k, o = {}) {
  if (k <= 0) return;
  const { fam = DISPLAY, weight = 800, track = 0, align = 'center', outline = null, lw = size * 0.1 } = o;
  const asc = size * 0.74;
  ctx.save(); ctx.beginPath(); ctx.rect(0, base - asc * 1.38, W, asc * 1.38 + size * 0.32); ctx.clip();
  const yy = base + (1 - clamp(k, 0, 1.04)) * (asc * 1.3 + size * 0.32), f = font(size, weight, fam);
  if (outline) outText(ctx, str, x, yy, f, fillC, outline, lw, track, align);
  else text(ctx, str, x, yy, f, fillC, align, track);
  ctx.restore();
}

export function spark(ctx, x, y, r, color, alpha, rot = 0) {
  if (alpha <= 0 || r <= 0) return;
  ctx.save(); ctx.globalAlpha = ctx.globalAlpha * clamp(alpha); ctx.translate(x, y); ctx.rotate(rot); ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) { const rr = i % 2 ? r * 0.24 : r, a = i * Math.PI / 4; if (i) ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  ctx.closePath(); ctx.fill(); ctx.restore();
}

// A streak whose head travels from (x0,y0) to (x1,y1) as p goes 0..1, with a fading tail.
export function shoot(ctx, x0, y0, x1, y1, p, col, w = 7) {
  if (p <= 0 || p >= 1) return;
  const k = E.outCubic(p), tx = lerp(x0, x1, E.outCubic(Math.max(0, p - 0.42))), ty = lerp(y0, y1, E.outCubic(Math.max(0, p - 0.42)));
  const hx = lerp(x0, x1, k), hy = lerp(y0, y1, k), a = Math.sin(Math.PI * p);
  const g = ctx.createLinearGradient(tx, ty, hx, hy);
  g.addColorStop(0, hexA(col, 0)); g.addColorStop(1, hexA(col, 0.95 * a));
  ctx.save(); ctx.strokeStyle = g; ctx.lineWidth = w; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(hx, hy); ctx.stroke();
  disc(ctx, hx, hy, w * 1.35, hexA('#FFFFFF', a));
  ctx.restore();
}

// ------------------------------------------------------------------ type blocks
const _stack = new Map();
// Justified stack: each word sized to fill maxW (capped), whole block scaled to fit maxH.
export function stackLayout(ctx, ws, maxW, maxH, cap = 330, trackEm = -0.03) {
  const key = ws.join('|') + '|' + maxW + '|' + maxH + '|' + cap + '|' + trackEm;
  if (_stack.has(key)) return _stack.get(key);
  const sizes = ws.map((w) => fitSize(ctx, w, 800, DISPLAY, maxW, cap, trackEm));
  const build = (f) => sizes.map((s, i) => {
    const sz = Math.max(24, Math.floor(s * f));
    const L = layout(ctx, ws[i], font(sz, 800, DISPLAY), trackEm * sz);
    return { w: ws[i], size: sz, L, asc: L.asc, track: trackEm * sz };
  });
  const gapOf = (ls) => 0.12 * (ls.reduce((a, l) => a + l.size, 0) / ls.length);
  const totalOf = (ls) => ls.reduce((a, l) => a + l.asc, 0) + gapOf(ls) * (ls.length - 1);
  let lines = build(1);
  if (totalOf(lines) > maxH) lines = build(maxH / totalOf(lines));
  const out = { lines, gap: gapOf(lines), total: totalOf(lines) };
  _stack.set(key, out);
  return out;
}
export function stackDrawAt(ctx, st, cx, cy, fn) {
  let y = cy - st.total / 2;
  st.lines.forEach((ln, i) => { fn(ln, i, y + ln.asc, cx - ln.L.width / 2); y += ln.asc + st.gap; });
}

// Wrap words into lines at one common size, centred per line.
export function wrapWordsC(ctx, ws, size, trackEm, maxW) {
  const f = font(size, 800, DISPLAY), tr = trackEm * size, sp = size * 0.26;
  const lines = []; let cur = { words: [], width: 0 };
  for (const w of ws) {
    const wd = layout(ctx, w, f, tr).width;
    if (cur.words.length && cur.width + sp + wd > maxW) { lines.push(cur); cur = { words: [], width: 0 }; }
    const x = cur.words.length ? cur.width + sp : 0;
    cur.words.push({ w, x, wd }); cur.width = x + wd;
  }
  lines.push(cur);
  return lines;
}
const _blkC = new Map();
// Largest size (cap..min) at which ws fits maxW / maxH in <= maxLines lines.
export function fitBlockC(ctx, ws, maxW, maxH, cap, min, maxLines = 2, trackEm = -0.01) {
  const key = [ws.join('|'), maxW, maxH, cap, min, maxLines, trackEm].join('#');
  if (_blkC.has(key)) return _blkC.get(key);
  const mk = (size, lines) => ({ size, lines, pitch: size * 1.02, asc: size * 0.74, track: trackEm * size, total: (lines.length - 1) * size * 1.02 + size * 0.74 });
  let res = null;
  for (let size = cap; size >= min; size -= 4) {
    const lines = wrapWordsC(ctx, ws, size, trackEm, maxW);
    const wide = Math.max(...lines.map((l) => l.width));
    if (lines.length <= maxLines && wide <= maxW && lines.length * size * 1.02 <= maxH) { res = mk(size, lines); break; }
  }
  if (!res) {
    let lines = wrapWordsC(ctx, ws, min, trackEm, maxW);
    const wide = Math.max(...lines.map((l) => l.width));
    const size = wide > maxW ? Math.floor(min * maxW / wide) : min;
    lines = wrapWordsC(ctx, ws, size, trackEm, maxW);
    res = mk(size, lines);
  }
  _blkC.set(key, res);
  return res;
}

// ------------------------------------------------------------------ narration captions
// Split a sentence into 1-3 word captions.
export function chunkText(textStr, maxWords = 3, maxLen = 15) {
  const ws = String(textStr ?? '').trim().split(/\s+/).filter(Boolean);
  const out = []; let cur = [];
  const flush = () => { if (cur.length) { out.push(cur); cur = []; } };
  for (const w of ws) {
    const next = [...cur, w];
    if (cur.length && (next.join(' ').length > maxLen || cur.length >= maxWords)) flush();
    cur.push(w);
    if (/[,.;:!?…]$/.test(w)) flush();
  }
  flush();
  return out;
}
export function pickHi(ws) {
  let best = 0, len = -1;
  ws.forEach((w, i) => { const n = w.replace(/[^\p{L}\p{N}]/gu, '').length; if (n >= len) { len = n; best = i; } });
  return best;
}

// ------------------------------------------------------------------ the kit
export function makeKit(cf, palette) {
  const BG = palette.bg, INK = palette.ink, ACC = palette.accent;
  const light = lum(BG) > 0.45;
  const OUT = light ? mix(INK, '#0B0714', 0.35) : mix(BG, '#0B0714', 0.74);
  const ONACC = contrast(BG, ACC) >= contrast(INK, ACC) ? BG : INK;
  const benefits = [0, 1, 2].map((i) => String((cf.benefits || [])[i] ?? ''));
  const rawChunks = chunkText(cf.subline);
  const chunks = rawChunks.length ? rawChunks : [['…']];
  const a = 4.2, b = 9.72, step = (b - a) / chunks.length;
  const CAPS = chunks.map((ws, i) => ({ ws, hi: pickHi(ws), t0: a + i * step, t1: a + (i + 1) * step, i, n: chunks.length }));
  const OPENER = String(cf.opener ?? '').trim() || 'In this town…';
  return {
    // copy
    CF: cf, BRAND: up(cf.brand) || 'BRAND', OPENER, OPENER_W: words(OPENER), HOOK_W: words(cf.hook),
    CTA_W: words(cf.cta).length ? words(cf.cta) : ['GO'], BENE_W: benefits.map((x) => (words(x).length ? words(x) : ['BENEFIT'])),
    BENEFITS: benefits, STAT: up(cf.statValue) || '100+', LABEL: up(cf.statLabel) || 'REASONS TO CARE',
    HANDLE: String(cf.handle ?? '').trim() || 'yourbrand.com', CTA: String(cf.cta ?? '').trim() || 'Learn more',
    CAPS, capAt: (u) => CAPS.find((c) => u >= c.t0 && u < c.t1) || null,
    // palette
    BG, INK, ACC, OUT, ONACC, light,
    // helpers
    up, words, hexA, contrast, disc, spark, shoot, scrim, outGlyph, outText, riseOut,
    stackLayout: (ctx, ws, maxW, maxH, cap = 330, trackEm = -0.03) => stackLayout(ctx, ws, maxW, maxH, cap, trackEm),
    stackDrawAt, wrapWordsC: (ctx, ws, size, trackEm, maxW) => wrapWordsC(ctx, ws, size, trackEm, maxW),
    fitBlockC: (ctx, ws, maxW, maxH, cap, min, maxLines = 2, trackEm = -0.01) => fitBlockC(ctx, ws, maxW, maxH, cap, min, maxLines, trackEm),
    chunkText, pickHi,
    // motion + drawing pass-through
    W, H, TAU, E, prog, lerp, clamp, bump, springU, SPRING, wobble, ring, kf, shake,
    font, layout, fitSize, glyph, text, fill, rrect, cover, crop, mix, hexRgb, zoomAbout, hash01, mulberry32, noise1,
    DISPLAY, UI, BEAT, STORY, SAFE,
  };
}
