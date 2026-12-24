// Reel Template (9:16 and 16:9). Pure function of time: window.seek(t) paints frame t.
// Timing is in beats on the measured grid (beats.json). Plan: docs/shotlist.md.
// ALL copy and colours come from config.js (window.CONFIG / window.THEMES).
import * as M from './lib/motion.js';

const { W, H, TAU, E, prog, lerp, clamp, springU, SPRING, wobble, font, layout, fitSize, glyph, text,
  fill, rrect, cover, shake, mix, zoomAbout, hash01, mulberry32 } = M;
const LAND = M.FORMAT.landscape;

const DISPLAY = 'Display', UI = 'UI';

// ------------------------------------------------------------------ config
const DEFAULTS = {
  brand: 'BRAND', hook: 'YOUR HOOK GOES HERE', subline: 'One line that says what this is',
  benefits: ['Benefit one', 'Benefit two', 'Benefit three'], statValue: '100+', statLabel: 'reasons to care',
  cta: 'Learn more', handle: 'yourbrand.com', logo: null, image: null, theme: 'signal',
};
const CF = Object.assign({}, DEFAULTS, window.CONFIG || {});
CF.benefits = [0, 1, 2].map((i) => String((CF.benefits || [])[i] ?? DEFAULTS.benefits[i]));

const LIMITS = { brand: 18, hook: 28, subline: 50, statValue: 6, statLabel: 28, cta: 24, handle: 28 };
for (const [k, max] of Object.entries(LIMITS)) {
  if (String(CF[k]).length > max) console.warn(`config.${k} is ${String(CF[k]).length} chars (max ${max}): shrunk to fit`);
}
CF.benefits.forEach((b, i) => { if (b.length > 24) console.warn(`config.benefits[${i}] is ${b.length} chars (max 24): shrunk to fit`); });

const TH = typeof CF.theme === 'object' && CF.theme ? CF.theme : ((window.THEMES || {})[CF.theme] || window.THEMES?.signal || { bg: '#07130F', ink: '#F2F5EC', accent: '#C8FF2E' });
const BG = TH.bg, INK = TH.ink, ACC = TH.accent;
const lum = (h) => { const [r, g, b] = M.hexRgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const A = lum(a), B = lum(b); return (Math.max(A, B) + 0.05) / (Math.min(A, B) + 0.05); };
const ONACC = contrast(BG, ACC) >= contrast(INK, ACC) ? BG : INK;   // readable text colour on the accent

const up = (s) => String(s ?? '').toUpperCase();
const words = (s) => up(s).trim().split(/\s+/).filter(Boolean);
const HW = words(CF.hook).length ? words(CF.hook) : ['HELLO'];
const KSPLIT = Math.ceil(HW.length / 2);
const G1 = HW.slice(0, Math.max(1, KSPLIT));
const G2 = HW.length > 1 ? HW.slice(KSPLIT) : HW.slice();
const BRAND = up(CF.brand) || 'BRAND';

// ------------------------------------------------------------------ layout constants
const X0 = LAND ? 150 : 48, TW = W - X0 * 2;       // full-bleed type band
const SX = LAND ? 150 : 72, SW = LAND ? W - 300 : W - 72 - 150;   // safe x / width (vertical: clear of the Reels UI)
const SAFE_Y = LAND ? 70 : 250, SAFE_H = LAND ? 940 : 1240, CY = SAFE_Y + SAFE_H / 2;
const BODY_X = LAND ? 170 : 60, BODY_W = LAND ? W - 340 : 940;     // benefit headlines

// ------------------------------------------------------------------ sound: every accent, on the grid
const HITS = [
  [0, 'hook 1 lands', 'impact'],
  [1, 'hook 1 rise', 'click'],
  [1.85, 'punch-in', 'whoosh', { len: 0.25, from: 500, to: 2400 }],
  [2, 'hook 2 slam', 'thud'],
  [3.9, 'whip', 'whoosh', { len: 0.4, from: 500, to: 2600 }],
  [4.1, 'brand pill', 'pop', { pitch: 'D6' }],
  [4.5, 'word', 'tick'], [5, 'word', 'tick'], [5.5, 'word', 'tick'], [6, 'word', 'tick'], [6.5, 'word', 'tick'], [7, 'word', 'tick'],
  [8, 'riser into drop', 'riser', { len: 1.6 }],
  [8, 'THE DROP', 'impact'],
  [9, 'ring', 'pop', { pitch: 'A5' }],
  [10, 'benefit 2', 'click'],
  [10.6, 'slab', 'pop', { pitch: 'D6' }],
  [11.9, 'whip', 'whoosh', { len: 0.4, from: 600, to: 2800 }],
  [12, 'benefit 3', 'thud'],
  [12.5, 'word 2', 'pop', { pitch: 'F6' }],
  [13, 'word 3', 'pop', { pitch: 'A6' }],
  [14, 'stack drop', 'sub', { len: 0.4 }],
  [14, 'stack 1', 'click'], [14.5, 'stack 2', 'click'], [15, 'stack 3', 'click'], [15.5, 'stack 4', 'click'],
  [15.7, 'collapse', 'whoosh', { len: 0.4, from: 2400, to: 500 }],
  [16, 'count', 'tick'], [16.5, 'count', 'tick'], [17, 'count', 'tick'], [17.5, 'count', 'tick'],
  [18, 'stat lands', 'thud'],
  [18.5, 'label', 'bell', { pitch: 'D6' }],
  [20, 'ring', 'pop', { pitch: 'G5' }],
  [21.5, 'flood', 'whoosh', { len: 0.5, from: 600, to: 2800 }],
  [22, 'chip 1', 'blip', { pitch: 'D6' }], [22.5, 'chip 2', 'blip', { pitch: 'F6' }],
  [23, 'chip 3', 'blip', { pitch: 'A6' }], [23.5, 'chip 4', 'blip', { pitch: 'D7' }],
  [24, 'colour shift', 'click'],
  [25.8, 'drain', 'whoosh', { len: 0.4, from: 2200, to: 500 }],
  [26, 'dot', 'pop', { pitch: 'G5' }],
  [28, 'riser into end', 'riser', { len: 1.8 }],
  [28, 'END CARD', 'impact'],
  [29, 'handle', 'pop', { pitch: 'D6', gain: 0.9 }],
  [29.5, 'tail', 'crash', { len: 1.4 }],
];

// ------------------------------------------------------------------ text helpers
// Landscape is short and wide: a long phrase reads as two or three lines of words, not a tower of single ones.
function groupWords(ws) {
  if (!LAND || ws.length < 3) return ws;
  const rows = ws.length > 4 ? 3 : 2, per = ws.join(' ').length / rows, out = [];
  ws.forEach((w) => {
    const last = out[out.length - 1];
    if (last && (last.length + w.length / 2 < per || out.length === rows)) out[out.length - 1] = `${last} ${w}`; else out.push(w);
  });
  return out;
}
const _stack = new Map();
// Justified stack: each word sized to fill maxW (capped), whole block scaled to fit maxH.
function stackLayout(ctx, phrase, maxW, maxH, cap = 380, trackEm = -0.03, group = true) {
  const ws = group ? groupWords(phrase) : phrase;
  const key = ws.join('|') + '|' + maxW + '|' + maxH + '|' + cap;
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
function stackDraw(ctx, st, cy, fn) {
  let y = cy - st.total / 2;
  st.lines.forEach((ln, i) => { fn(ln, i, y + ln.asc, X0 + (TW - ln.L.width) / 2); y += ln.asc + st.gap; });
}

// Wrap words into lines at one common size (largest that fits).
function wrapWords(ctx, ws, size, trackEm, maxW) {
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
const _blk = new Map();
function fitBlock(ctx, str, maxW, maxH, cap, min, maxLines = 3, trackEm = -0.02) {
  const key = [str, maxW, maxH, cap, min, maxLines].join('|');
  if (_blk.has(key)) return _blk.get(key);
  const ws = String(str).trim().split(/\s+/).filter(Boolean);
  const mk = (size, lines) => ({ size, lines, pitch: size * 0.98, asc: size * 0.72, track: trackEm * size,
    total: (lines.length - 1) * size * 0.98 + size * 0.72 });
  let res = null;
  for (let size = cap; size >= min; size -= 4) {
    const lines = wrapWords(ctx, ws, size, trackEm, maxW);
    const wide = Math.max(...lines.map((l) => l.width));
    if (lines.length <= maxLines && wide <= maxW && lines.length * size * 0.98 <= maxH) { res = mk(size, lines); break; }
  }
  if (!res) {
    let lines = wrapWords(ctx, ws, min, trackEm, maxW);
    const wide = Math.max(...lines.map((l) => l.width));
    const size = wide > maxW ? Math.floor(min * maxW / wide) : min;
    lines = wrapWords(ctx, ws, size, trackEm, maxW);
    res = mk(size, lines);
  }
  _blk.set(key, res);
  return res;
}
// Text that rises through a mask: k 0..1(+overshoot).
function riseText(ctx, str, x, base, size, color, k, { asc = size * 0.74, fam = DISPLAY, weight = 800, track = 0, align = 'left' } = {}) {
  if (k <= 0) return;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, base - asc * 1.3, W, asc * 1.3 + size * 0.28); ctx.clip();
  text(ctx, str, x, base + (1 - k) * (asc * 1.3 + size * 0.3), font(size, weight, fam), color, align, track);
  ctx.restore();
}
const disc = (ctx, x, y, r, color) => { if (r <= 0) return; ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); };

// Outlined echoes of a stack above and below it: fills the tall frame with type texture.
function echo(ctx, st, cy, color, alpha, drift) {
  const pitch = st.total + st.gap * 3;
  for (const m of [-3, -2, -1, 1, 2, 3]) {
    ctx.save(); ctx.globalAlpha = alpha / Math.abs(m); ctx.lineWidth = 3; ctx.strokeStyle = color;
    let y = cy + m * pitch - st.total / 2 + drift;
    st.lines.forEach((ln) => {
      ctx.font = font(ln.size, 800, DISPLAY); ctx.letterSpacing = `${ln.track}px`;
      ctx.strokeText(ln.w, X0 + (TW - ln.L.width) / 2, y + ln.asc); y += ln.asc + st.gap;
    });
    ctx.restore();
  }
  ctx.letterSpacing = '0px';
}

// ------------------------------------------------------------------ S1 hook line(s) 1   (u 0..2)
function S1(ctx, u) {
  fill(ctx, BG);
  const st = stackLayout(ctx, G1, TW, SAFE_H * 0.9, 400);
  const push = 1 + 0.06 * prog(u, 0, 2), zm = 5 ** E.inCubic(prog(u, 1.55, 2.0));
  ctx.save(); zoomAbout(ctx, push * zm, W / 2, CY);
  echo(ctx, st, CY, INK, 0.34, -u * 26);
  stackDraw(ctx, st, CY, (ln, i, base, x0) => {
    const f = font(ln.size, 800, DISPLAY);
    const u0 = (i === 0 ? -0.25 : 0) + i * 0.16;
    ln.L.glyphs.forEach((g, j) => {
      const k = springU(u, u0 + j * 0.03, SPRING.bouncy);
      if (k <= 0) return;
      ctx.save(); ctx.beginPath(); ctx.rect(0, base - ln.asc * 1.35, W, ln.asc * 1.35 + ln.size * 0.25); ctx.clip();
      glyph(ctx, g.ch, x0 + g.cx, base + (1 - k) * (ln.asc * 1.2), f, INK);
      ctx.restore();
    });
  });
  ctx.fillStyle = ACC;
  ctx.fillRect(X0, CY + st.total / 2 + 44, TW * E.outExpo(prog(u, 0.3, 1.1)), 28);
  ctx.restore();
}

// ------------------------------------------------------------------ S2 hook line(s) 2   (u 2..4)
function S2(ctx, u) {
  fill(ctx, ACC);
  const st = stackLayout(ctx, G2, TW, SAFE_H * 0.9, 400);
  ctx.save(); shake(ctx, u, 2.0, 16, 3, 0.14);
  echo(ctx, st, CY, ONACC, 0.3, u * 22);
  stackDraw(ctx, st, CY, (ln, i, base, x0) => {
    const k = springU(u, 1.72 + i * 0.2, SPRING.snappy), kk = clamp(k, 0, 1);
    const last = i === st.lines.length - 1;
    ctx.save(); ctx.translate(x0 + (1 - k) * W * 1.15, base); ctx.scale(1 + 0.18 * (1 - kk), 1 - 0.04 * (1 - kk));
    if (last) {   // cut-out slab on the last word
      const pad = 28; ctx.fillStyle = ONACC;
      rrect(ctx, -pad, -ln.asc - pad, ln.L.width + pad * 2, ln.asc + pad * 2 + ln.size * 0.02, 22); ctx.fill();
    }
    text(ctx, ln.w, 0, 0, font(ln.size, 800, DISPLAY), last ? ACC : ONACC, 'left', ln.track);
    ctx.restore();
  });
  ctx.restore();
}

// ------------------------------------------------------------------ S3 subline + brand   (u 4..8)
const SLOTS = [4.5, 5, 5.5, 6, 6.5, 7];
function S3(ctx, u) {
  fill(ctx, BG);
  // marquee rows of the brand name, accelerating toward the drop
  const msz = 300, mf = font(msz, 800, DISPLAY), mtr = -0.03 * msz;
  const unit = BRAND + '  \u2014  ';
  const uw = layout(ctx, unit, mf, mtr).width;
  const d = u - 4, s = 170 * d + 90 * d * d;
  (LAND ? [[250, -1, 'ghost'], [1050, 1, 'outline']] : [[420, -1, 'ghost'], [1300, 1, 'outline'], [1580, -1, 'ghost']]).forEach(([base, dir, mode]) => {
    const off = (((dir * s) % uw) + uw) % uw;
    for (let x = off - uw; x < W + uw; x += uw) {
      if (mode === 'ghost') text(ctx, unit, x, base, mf, mix(BG, INK, 0.11), 'left', mtr);
      else { ctx.save(); ctx.font = mf; ctx.letterSpacing = `${mtr}px`; ctx.lineWidth = 4; ctx.strokeStyle = ACC; ctx.strokeText(unit, x, base); ctx.restore(); }
    }
  });
  // subline block
  const blk = fitBlock(ctx, CF.subline, SW, LAND ? 420 : 640, LAND ? 150 : 140, 52, LAND ? 3 : 4);
  const top = CY - blk.total / 2 + 50;
  const all = blk.lines.flatMap((l, li) => l.words.map((w) => ({ ...w, li })));
  const n = all.length;
  all.forEach((w, i) => {
    const t0 = SLOTS[Math.round(i * 5 / Math.max(1, n - 1))] ?? SLOTS[0];
    const k = springU(u, t0, SPRING.snappy);
    const base = top + w.li * blk.pitch + blk.asc;
    riseText(ctx, w.w, SX + w.x, base, blk.size, i === n - 1 ? ACC : INK, k, { track: blk.track });
  });
  // brand pill (small, confident)
  const pf = font(54, 600, UI), ptr = 7.6;
  const pw = layout(ctx, BRAND, pf, ptr).width + 84, ph = 116;
  const pk = springU(u, 4.1, SPRING.bouncy), py = top - 176;
  if (pk > 0) {
    ctx.save(); ctx.translate(SX + pw / 2, py + ph / 2); ctx.scale(pk, pk);
    rrect(ctx, -pw / 2, -ph / 2, pw, ph, ph / 2); ctx.lineWidth = 4; ctx.strokeStyle = ACC; ctx.stroke();
    text(ctx, BRAND, -pw / 2 + 42, 19, pf, ACC, 'left', ptr);
    ctx.restore();
  }
  // accent rises from the bottom: the drop
  const yTop = H * (1 - E.inExpo(prog(u, 7.5, 8.0)));
  if (yTop < H) { ctx.fillStyle = ACC; ctx.fillRect(0, yTop, W, H - yTop); }
}

// ------------------------------------------------------------------ S4 benefit 1 (the drop)   (u 8..10)
function S4(ctx, u) {
  fill(ctx, ACC);
  const rr = lerp(120, 560, E.outExpo(prog(u, 8, 9.2)));
  ctx.save(); ctx.strokeStyle = ONACC; ctx.lineWidth = 14; ctx.beginPath(); ctx.arc(W / 2, CY, rr, 0, TAU); ctx.stroke(); ctx.restore();
  const st = stackLayout(ctx, words(CF.benefits[0]), TW, SAFE_H * 0.8, 340);
  ctx.save(); shake(ctx, u, 8, 12, 4, 0.12);
  stackDraw(ctx, st, CY, (ln, i, base, x0) => {
    const k = springU(u, 7.7 + i * 0.12, SPRING.snappy);
    text(ctx, ln.w, x0 - (1 - k) * W * 1.1, base, font(ln.size, 800, DISPLAY), ONACC, 'left', ln.track);
  });
  ctx.restore();
  disc(ctx, W / 2, CY, 1500 * E.inExpo(prog(u, 9.45, 10)), BG);
}

// ------------------------------------------------------------------ S5 benefit 2   (u 10..12)
function S5(ctx, u) {
  fill(ctx, BG);
  const blk = fitBlock(ctx, up(CF.benefits[1]), BODY_W, LAND ? 780 : 900, 280, 80, 3);
  const top = CY - blk.total / 2;
  const lastI = blk.lines.length - 1, last = blk.lines[lastI];
  const lb = top + lastI * blk.pitch + blk.asc;
  const sp = E.outExpo(prog(u, 10.35, 10.95));
  if (sp > 0) {
    ctx.fillStyle = ACC;
    ctx.fillRect(BODY_X - 20, lb - blk.asc - blk.size * 0.1, (last.width + 40) * sp, blk.asc + blk.size * 0.22);
  }
  blk.lines.forEach((ln, li) => {
    const base = top + li * blk.pitch + blk.asc;
    const k = springU(u, 9.7 + li * 0.35, SPRING.bouncy);
    ln.words.forEach((w) => riseText(ctx, w.w, BODY_X + w.x, base, blk.size, li === lastI ? ONACC : INK, k, { track: blk.track }));
  });
}

// ------------------------------------------------------------------ S6 benefit 3   (u 12..14)
function S6(ctx, u) {
  fill(ctx, INK);
  const ck = springU(u, 11.5, SPRING.bouncy);
  const cx = W * 0.72, cy = LAND ? CY : CY - 120;
  disc(ctx, cx, cy, 340 * ck + 1360 * E.inExpo(prog(u, 13.45, 14)), ACC);
  const blk = fitBlock(ctx, up(CF.benefits[2]), BODY_W, LAND ? 780 : 900, 260, 80, 3);
  const top = CY - blk.total / 2;
  let wi = 0;
  blk.lines.forEach((ln, li) => {
    const base = top + li * blk.pitch + blk.asc;
    ln.words.forEach((w) => {
      const k = springU(u, Math.min(11.6 + 0.5 * wi, 13.2), SPRING.snappy); wi++;
      if (k <= 0) return;
      ctx.save(); ctx.translate(BODY_X + w.x + (1 - k) * W * 0.9, base);
      ctx.scale(1 + 0.12 * (1 - clamp(k, 0, 1)), 1);
      text(ctx, w.w, 0, 0, font(blk.size, 800, DISPLAY), BG, 'left', blk.track);
      ctx.restore();
    });
  });
}

// ------------------------------------------------------------------ S7 rhythm stack   (u 14..16)
const TOK = (() => { const t = HW.slice(0, 4); while (t.length < 4) t.push(BRAND); return t; })();
function S7(ctx, u) {
  fill(ctx, BG);
  const R = 1500 * (1 - E.inExpo(prog(u, 15.5, 16.0)));
  if (R <= 0) return;
  ctx.save(); ctx.beginPath(); ctx.arc(W / 2, H / 2, R, 0, TAU); ctx.clip();
  fill(ctx, ACC);
  const st = stackLayout(ctx, TOK, TW, H * 0.8, 360, -0.03, false);
  const gap = Math.max(st.gap, (H * 0.8 - st.lines.reduce((a, l) => a + l.asc, 0)) / (st.lines.length - 1));
  const tot = st.lines.reduce((a, l) => a + l.asc, 0) + gap * (st.lines.length - 1);
  const sc = 1 - 0.5 * E.inCubic(prog(u, 15.5, 16.0));
  zoomAbout(ctx, sc, W / 2, H / 2);
  let y = H / 2 - tot / 2;
  st.lines.forEach((ln, i) => {
    const base = y + ln.asc; y += ln.asc + gap;
    const k = springU(u, 13.65 + 0.5 * i, SPRING.bouncy);
    if (k <= 0) return;
    const x0 = X0 + (TW - ln.L.width) / 2, dir = i % 2 ? 1 : -1;
    ctx.save(); ctx.translate(x0 + dir * (1 - k) * W * 0.8, base + (1 - k) * 120);
    ctx.scale(1 + 0.1 * (1 - clamp(k, 0, 1)), 1);
    if (i % 2) { ctx.font = font(ln.size, 800, DISPLAY); ctx.letterSpacing = `${ln.track}px`; ctx.lineWidth = 5; ctx.strokeStyle = ONACC; ctx.strokeText(ln.w, 0, 0); }
    else text(ctx, ln.w, 0, 0, font(ln.size, 800, DISPLAY), ONACC, 'left', ln.track);
    ctx.restore();
  });
  ctx.restore();
}

// ------------------------------------------------------------------ S8 proof stat   (u 16..22)
function S8(ctx, u, IMG) {
  fill(ctx, BG);
  const hasImg = !!IMG.image;
  // vertical: image above the number. landscape: image on the left, number on the right.
  const side = LAND && hasImg, nx = side ? W * 0.735 : W / 2, nw = side ? 780 : TW * 0.9;
  const cy = LAND ? CY - 40 : hasImg ? CY + 250 : CY - 40;
  ctx.save(); shake(ctx, u, 18, 20, 5, 0.16);
  // sunburst + beat rings (type-only texture)
  const sb = E.outExpo(prog(u, 16, 17));
  ctx.save(); ctx.translate(nx, cy); ctx.rotate(u * 0.04); ctx.strokeStyle = mix(BG, INK, 0.08); ctx.lineWidth = 3;
  for (let i = 0; i < 36; i++) { ctx.rotate(TAU / 36); ctx.beginPath(); ctx.moveTo(180, 0); ctx.lineTo(180 + 1320 * sb, 0); ctx.stroke(); }
  ctx.restore();
  [18, 19, 20, 21].forEach((b) => {
    const p = (u - b) / 1.6;
    if (p > 0 && p < 1) { ctx.save(); ctx.globalAlpha = 0.55 * (1 - p); ctx.strokeStyle = ACC; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(nx, cy, 120 + p * 900, 0, TAU); ctx.stroke(); ctx.restore(); }
  });
  // optional image panel (user's own file only)
  if (hasImg) {
    const k = springU(u, 16.0, SPRING.gentle);
    const ph = LAND ? 780 : 560, pw = LAND ? 820 : SW, py = (LAND ? 150 : 300) - (1 - k) * (LAND ? 1000 : 700);
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 40; rrect(ctx, SX, py, pw, ph, 36); ctx.fillStyle = BG; ctx.fill(); ctx.restore();
    cover(ctx, IMG.image, SX, py, pw, ph, { fx: 0.5 + 0.12 * Math.sin((u - 16) * 0.4), fy: 0.5, zoom: 1.12 + 0.025 * (u - 16), radius: 36 });
  }
  // the number
  const val = up(CF.statValue);
  ctx.save(); zoomAbout(ctx, 1 + 0.5 * E.inCubic(prog(u, 21.4, 22)), nx, cy);
  const size = fitSize(ctx, val, 800, DISPLAY, nw, 520, -0.04);
  const f = font(size, 800, DISPLAY), L = layout(ctx, val, f, -0.04 * size);
  const x0 = nx - L.width / 2, base = cy + L.asc / 2;
  const wob = wobble(u - 18, 2.2, 5);
  ctx.translate(nx, base); ctx.scale(1 + 0.03 * wob, 1 - 0.06 * wob); ctx.translate(-nx, -base);
  L.glyphs.forEach((g, i) => {
    const gx = x0 + g.cx;
    if (/[0-9]/.test(g.ch)) {
      const d = +g.ch, e = E.outExpo(prog(u, 16.0 + i * 0.12, 18.0));
      const pos = d - 10 * (2 + (i % 3)) * (1 - e), n = Math.floor(pos), fr = pos - n;
      const pitch = L.asc * 1.2, dg = (m) => String(((m % 10) + 10) % 10);
      ctx.save(); ctx.beginPath(); ctx.rect(x0 + g.x - 8, base - L.asc - 18, g.adv + 16, L.asc + 36); ctx.clip();
      glyph(ctx, dg(n), gx, base - fr * pitch, f, ACC);
      glyph(ctx, dg(n + 1), gx, base + (1 - fr) * pitch, f, ACC);
      ctx.restore();
    } else {
      const k = springU(u, 17.8 + i * 0.05, SPRING.bouncy);
      glyph(ctx, g.ch, gx, base, f, ACC, k, k);
    }
  });
  ctx.restore();
  // label
  const lsz = fitSize(ctx, up(CF.statLabel), 600, UI, side ? nw : SW * 0.98, 96, 0.05);
  riseText(ctx, up(CF.statLabel), nx, base + 140, lsz, INK, springU(u, 18.5, SPRING.snappy),
    { fam: UI, weight: 600, track: 0.05 * lsz, align: 'center' });
  ctx.restore();
  disc(ctx, nx, cy, 1900 * E.inExpo(prog(u, 21.45, 22.0)), ACC);
}

// ------------------------------------------------------------------ S9 recap chips   (u 22..26)
function S9(ctx, u, IMG) {
  const toBG = E.inOutCubic(prog(u, 24, 24.45));
  if (IMG.image) {
    cover(ctx, IMG.image, 0, 0, W, H, { fx: 0.5 + 0.1 * Math.sin((u - 22) * 0.3), fy: 0.5, zoom: 1.1 + 0.02 * (u - 22) });
    ctx.save(); ctx.globalAlpha = 0.62; fill(ctx, mix(ACC, BG, toBG)); ctx.restore();
  } else {
    fill(ctx, ACC);
    if (toBG > 0) { ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H * toBG); }
  }
  const items = [...CF.benefits.map(up), BRAND];
  const f0 = 98; let maxText = 0;
  items.forEach((s) => { maxText = Math.max(maxText, layout(ctx, s, font(f0, 800, DISPLAY), -0.02 * f0).width); });
  const size = Math.min(f0, Math.floor(f0 * (W - 2 * SX - 130) / maxText));
  const ch = size * 1.8, gap = 34, tot = items.length * ch + (items.length - 1) * gap;
  items.forEach((s, i) => {
    const tw = layout(ctx, s, font(size, 800, DISPLAY), -0.02 * size).width, cw = tw + 130;
    const inset = LAND ? 300 : SX, x = i % 2 === 0 ? inset : W - inset - cw, y = CY - tot / 2 + i * (ch + gap);
    const k = springU(u, 21.6 + 0.5 * i, SPRING.bouncy);
    const drain = E.inCubic(prog(u, 25.5 + 0.1 * i, 26.0)) * W * (i % 2 === 0 ? -1.2 : 1.2);
    if (k <= 0) return;
    ctx.save(); ctx.translate(x + cw / 2 + drain, y + ch / 2); ctx.rotate((i % 2 ? -1 : 1) * 0.035 * (1 - clamp(k, 0, 1))); ctx.scale(k, k);
    rrect(ctx, -cw / 2, -ch / 2, cw, ch, ch / 2); ctx.fillStyle = INK; ctx.fill();
    disc(ctx, -cw / 2 + 52, 0, 14, i === items.length - 1 ? BG : ACC);
    text(ctx, s, -cw / 2 + 84, size * 0.36, font(size, 800, DISPLAY), BG, 'left', -0.02 * size);
    ctx.restore();
  });
}

// ------------------------------------------------------------------ S10 anticipation   (u 26..28)
function S10(ctx, u) {
  fill(ctx, BG);
  const k = springU(u, 26, SPRING.bouncy);
  let r = 26 * k * (1 + 0.14 * Math.sin((u - 26) * TAU / 1.0));
  const g = E.inExpo(prog(u, 27.3, 28));
  if (g > 0) r = 26 * (1700 / 26) ** g;
  disc(ctx, W / 2, CY, r, ACC);
  const rp = (u - 26) / 1.2;
  if (rp > 0 && rp < 1) { ctx.save(); ctx.globalAlpha = 0.5 * (1 - rp); ctx.strokeStyle = ACC; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(W / 2, CY, 30 + rp * 240, 0, TAU); ctx.stroke(); ctx.restore(); }
}

// ------------------------------------------------------------------ S11 end card   (u 28..)
function S11(ctx, u, IMG) {
  fill(ctx, ACC);
  const st = stackLayout(ctx, words(CF.cta).length ? words(CF.cta) : ['GO'], TW, LAND ? 470 : 800, 330);
  const cy = LAND ? 380 : CY - 110;
  ctx.save(); shake(ctx, u, 28, 20, 6, 0.14);
  stackDraw(ctx, st, cy, (ln, i, base, x0) => {
    const k = springU(u, 27.65 + i * 0.12, SPRING.snappy), kk = clamp(k, 0, 1);
    ctx.save(); ctx.translate(LAND ? SX : x0, base - (1 - k) * H * 0.35); ctx.scale(1 - 0.06 * (1 - kk), 1 + 0.16 * (1 - kk));
    text(ctx, ln.w, 0, 0, font(ln.size, 800, DISPLAY), ONACC, 'left', ln.track);
    ctx.restore();
  });
  ctx.restore();
  // handle
  const hs = fitSize(ctx, String(CF.handle), 600, UI, SW * 0.98, 96, 0.01);
  const hb = cy + st.total / 2 + 140;
  riseText(ctx, String(CF.handle), SX, hb, hs, ONACC, springU(u, 28.7, SPRING.snappy), { fam: UI, weight: 600, track: 0.01 * hs });
  const rule = E.outExpo(prog(u, 28.9, 29.5));
  ctx.fillStyle = ONACC; ctx.fillRect(SX, hb + 34, SW * rule, 6);
  // brand lockup
  const by = LAND ? 980 : 1420, lk = springU(u, 29.0, SPRING.snappy);
  if (lk > 0) {
    ctx.save(); ctx.globalAlpha = clamp(lk, 0, 1);
    let x = SX;
    if (IMG.logo) { const lh = 96, lw = IMG.logo.width * lh / IMG.logo.height; ctx.drawImage(IMG.logo, x, by - lh + 20, lw, lh); x += lw + 28; }
    else { disc(ctx, x + 14, by - 12, 14, ONACC); x += 44; }
    const bs = fitSize(ctx, BRAND, 600, UI, SW - (x - SX), 72, 0.12);
    text(ctx, BRAND, x, by, font(bs, 600, UI), ONACC, 'left', 0.12 * bs);
    ctx.restore();
  }
}

// ------------------------------------------------------------------ transitions + film
function whip(ctx, u, b, prev, next, IMG, dir = -1) {
  const p = E.inOutCubic(prog(u, b - 0.38, b));
  const clip = () => { ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip(); };   // a panel never leaks past its own edges
  ctx.save(); ctx.translate(dir * p * W, 0); clip(); prev(ctx, u, IMG); ctx.restore();
  ctx.save(); ctx.translate(-dir * (1 - p) * W, 0); clip(); next(ctx, u, IMG); ctx.restore();
}

let PAT = null;
const imgs = {};
if (CF.logo) imgs.logo = CF.logo;
if (CF.image) imgs.image = CF.image;

M.film({
  fonts: [font(100, 800, DISPLAY), font(40, 600, UI)],
  images: imgs,
  hits: HITS,
  samples: () => 10,
  init(ctx) {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const x = c.getContext('2d'), id = x.createImageData(256, 256), r = mulberry32(7);
    for (let i = 0; i < id.data.length; i += 4) { const v = Math.floor(r() * 255); id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; }
    x.putImageData(id, 0, 0);
    PAT = ctx.createPattern(c, 'repeat');
  },
  draw(ctx, u, t, IMG) {
    if (u < 2) S1(ctx, u, IMG);
    else if (u < 3.62) S2(ctx, u, IMG);
    else if (u < 4) whip(ctx, u, 4, S2, S3, IMG);
    else if (u < 8) S3(ctx, u, IMG);
    else if (u < 10) S4(ctx, u, IMG);
    else if (u < 11.62) S5(ctx, u, IMG);
    else if (u < 12) whip(ctx, u, 12, S5, S6, IMG);
    else if (u < 14) S6(ctx, u, IMG);
    else if (u < 16) S7(ctx, u, IMG);
    else if (u < 22) S8(ctx, u, IMG);
    else if (u < 26) S9(ctx, u, IMG);
    else if (u < 28) S10(ctx, u, IMG);
    else S11(ctx, u, IMG);
  },
  post(ctx, u, t) {   // grain after motion blur, so it is not averaged away
    if (!PAT) return;
    const f = Math.floor(t * 24), ox = Math.floor(hash01(f, 1) * 256), oy = Math.floor(hash01(f, 2) * 256);
    ctx.save(); ctx.globalAlpha = 0.06; ctx.globalCompositeOperation = 'overlay';
    ctx.translate(-ox, -oy); ctx.fillStyle = PAT; ctx.fillRect(ox, oy, W, H);
    ctx.restore();
  },
});
