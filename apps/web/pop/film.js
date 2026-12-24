// Pop Template (9:16 and 16:9). Pure function of time: window.seek(t) paints frame t.
// Timing is in beats on the measured grid (beats.json): 120 bpm, 1 beat = 0.5 s. Plan: docs/shotlist.md.
// ALL copy and colours come from config.js (window.CONFIG / window.THEMES). All graphics are vector, drawn here.
import * as M from './lib/motion.js';

const { W, H, TAU, E, prog, lerp, clamp, springU, SPRING, wobble, font, layout, fitSize, glyph, text,
  fill, rrect, cover, shake, mix, zoomAbout, hash01, mulberry32 } = M;
const LAND = M.FORMAT.landscape;

const DISPLAY = 'Display', UI = 'UI';

// ------------------------------------------------------------------ config
const DEFAULTS = {
  brand: 'BRAND', hook: 'YOUR HOOK GOES HERE', subline: 'One line that says what this is',
  benefits: ['Benefit one', 'Benefit two', 'Benefit three'], listTitle: 'What you get', listDone: 'All set',
  statValue: '100+', statLabel: 'reasons to care', badge: 'NEW',
  modalTitle: "You're invited", modalBody: 'Spots are limited. Reserve yours today.', modalButton: 'Reserve my spot', modalDismiss: 'Not now',
  cta: 'Learn more', handle: 'yourbrand.com', stickers: ['fire', 'heart', 'sparkle', 'star'], logo: null, image: null, theme: 'cobalt',
};
const CF = Object.assign({}, DEFAULTS, window.CONFIG || {});
CF.benefits = [0, 1, 2].map((i) => String((CF.benefits || [])[i] ?? DEFAULTS.benefits[i]));
const STK = (CF.stickers || []).filter((k) => ['fire', 'heart', 'sparkle', 'star'].includes(k));
if (!STK.length) STK.push('fire', 'heart', 'sparkle', 'star');

const LIMITS = { brand: 18, hook: 28, subline: 50, listTitle: 18, listDone: 12, statValue: 6, statLabel: 28, badge: 10,
  modalTitle: 24, modalBody: 80, modalButton: 20, modalDismiss: 14, cta: 24, handle: 28 };
for (const [k, max] of Object.entries(LIMITS)) {
  if (String(CF[k]).length > max) console.warn(`config.${k} is ${String(CF[k]).length} chars (max ${max}): shrunk to fit`);
}
CF.benefits.forEach((b, i) => { if (b.length > 24) console.warn(`config.benefits[${i}] is ${b.length} chars (max 24): shrunk to fit`); });

const TH = typeof CF.theme === 'object' && CF.theme ? CF.theme : ((window.THEMES || {})[CF.theme] || window.THEMES?.cobalt || { bg: '#1B2BFF', ink: '#FFF8EE', accent: '#FF7A1A' });
const BG = TH.bg, INK = TH.ink, ACC = TH.accent;
const DARK = '#0E0E1A', PAPER = '#FFFFFF', GREY = '#55556A';
const lum = (h) => { const [r, g, b] = M.hexRgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const A = lum(a), B = lum(b); return (Math.max(A, B) + 0.05) / (Math.min(A, B) + 0.05); };
const ONACC = [BG, INK, DARK, PAPER].reduce((best, c) => (contrast(c, ACC) > contrast(best, ACC) ? c : best));
const FIRE = ['#FF4D1A', '#FF9A1A', '#FFD23F'], HEART = '#FF3B5C', GOLD = '#FFD23F';
let OUT = INK;   // sticker outline colour, set per scene so it always contrasts with the background

const up = (s) => String(s ?? '').toUpperCase();
const words = (s) => up(s).trim().split(/\s+/).filter(Boolean);
const HW = words(CF.hook).length ? words(CF.hook) : ['HELLO'];
const KSPLIT = Math.ceil(HW.length / 2);
const G1 = HW.slice(0, Math.max(1, KSPLIT));
const G2 = HW.length > 1 ? HW.slice(KSPLIT) : HW.slice();
const BRAND = up(CF.brand) || 'BRAND';

// ------------------------------------------------------------------ layout constants
const X0 = LAND ? 300 : 48, TW = W - X0 * 2;       // landscape leaves both sides free for stickers
const SX = LAND ? 140 : 72, SW = LAND ? W - 280 : W - 72 - 150;
const SAFE_Y = LAND ? 70 : 250, SAFE_H = LAND ? 940 : 1240, CY = SAFE_Y + SAFE_H / 2;
const STACK_H = LAND ? 620 : SAFE_H * 0.8;

// ------------------------------------------------------------------ sound
const HITS = [
  [0, 'hook A', 'impact'], [0.5, 'flame', 'pop', { pitch: 'A5' }], [1, 'flame', 'pop', { pitch: 'D6' }],
  [2, 'hook B slam', 'thud'], [2.5, 'burst', 'tick'],
  [3.8, 'whip', 'whoosh', { len: 0.4, from: 500, to: 2600 }],
  [4.1, 'phone rises', 'thud'],
  [5, 'banner 1', 'pop', { pitch: 'D6' }], [6, 'banner 2', 'pop', { pitch: 'F#6' }],
  [8, 'riser into drop', 'riser', { len: 1.6 }], [8, 'THE DROP', 'impact'],
  [8.5, 'toggle 1', 'pop', { pitch: 'A5' }], [9.5, 'toggle 2', 'pop', { pitch: 'D6' }], [10.5, 'toggle 3', 'pop', { pitch: 'F#6' }],
  [10.7, 'all set', 'bell', { pitch: 'D6' }],
  [12, 'rain', 'blip', { pitch: 'D6' }], [12.5, 'rain', 'blip', { pitch: 'F#6' }], [13, 'rain', 'blip', { pitch: 'A6' }], [13.5, 'rain', 'blip', { pitch: 'D7' }],
  [14, 'count', 'tick'], [14.5, 'count', 'tick'], [15, 'count', 'tick'], [15.5, 'count', 'tick'],
  [16, 'stat lands', 'thud'], [16, 'confetti', 'crash', { len: 0.9 }],
  [16.5, 'label', 'bell', { pitch: 'D6' }], [18, 'pulse', 'pop', { pitch: 'G5' }],
  [18.5, 'flood', 'whoosh', { len: 0.5, from: 600, to: 2800 }],
  [19, 'card 1', 'click'], [19.5, 'card 2', 'click'], [20, 'card 3', 'click'], [20.5, 'badge', 'pop', { pitch: 'A6' }],
  [21.7, 'fan', 'whoosh', { len: 0.4, from: 2200, to: 500 }],
  [22, 'sheet up', 'whoosh', { len: 0.45, from: 400, to: 2000 }],
  [22.5, 'icon', 'pop', { pitch: 'D6' }], [23, 'button', 'pop', { pitch: 'G5' }],
  [25, 'tap', 'thud'],
  [26, 'riser end', 'riser', { len: 1.0 }], [26, 'END CARD', 'impact'],
  [27, 'handle', 'pop', { pitch: 'D6' }], [27.5, 'tail', 'crash', { len: 1.4 }],
];

// ------------------------------------------------------------------ vector stickers
function flamePath(ctx) {
  ctx.beginPath(); ctx.moveTo(0, -0.5);
  ctx.bezierCurveTo(0.10, -0.30, 0.34, -0.18, 0.34, 0.10);
  ctx.bezierCurveTo(0.34, 0.34, 0.18, 0.5, 0, 0.5);
  ctx.bezierCurveTo(-0.18, 0.5, -0.34, 0.34, -0.34, 0.12);
  ctx.bezierCurveTo(-0.34, -0.04, -0.26, -0.14, -0.2, -0.22);
  ctx.bezierCurveTo(-0.17, -0.10, -0.12, -0.04, -0.05, -0.04);
  ctx.bezierCurveTo(-0.11, -0.22, -0.06, -0.38, 0, -0.5);
  ctx.closePath();
}
function heartPath(ctx) {
  ctx.beginPath(); ctx.moveTo(0, 0.44);
  ctx.bezierCurveTo(-0.58, 0.04, -0.52, -0.46, -0.2, -0.46);
  ctx.bezierCurveTo(-0.08, -0.46, 0, -0.38, 0, -0.3);
  ctx.bezierCurveTo(0, -0.38, 0.08, -0.46, 0.2, -0.46);
  ctx.bezierCurveTo(0.52, -0.46, 0.58, 0.04, 0, 0.44);
  ctx.closePath();
}
function sparklePath(ctx) {
  ctx.beginPath(); ctx.moveTo(0, -0.5);
  ctx.quadraticCurveTo(0.07, -0.07, 0.5, 0); ctx.quadraticCurveTo(0.07, 0.07, 0, 0.5);
  ctx.quadraticCurveTo(-0.07, 0.07, -0.5, 0); ctx.quadraticCurveTo(-0.07, -0.07, 0, -0.5);
  ctx.closePath();
}
function starPath(ctx, spikes = 5, ro = 0.5, ri = 0.22) {
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 ? ri : ro, a = -Math.PI / 2 + i * Math.PI / spikes;
    i ? ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r) : ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
}
// kind: fire | heart | sparkle | star.  size = height in px.  k = pop scale (spring), flick = flicker phase.
function sticker(ctx, kind, x, y, size, rot = 0, k = 1, flick = 0) {
  if (k <= 0.001 || size <= 0) return;
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  const f = Math.sin(flick * 9);
  ctx.scale(size * k * (1 + 0.035 * f), size * k * (1 - 0.035 * f));
  ctx.lineJoin = 'round'; ctx.lineWidth = 0.1; ctx.strokeStyle = OUT;
  if (kind === 'fire') {
    flamePath(ctx); ctx.stroke(); ctx.fillStyle = FIRE[0]; ctx.fill();
    ctx.save(); ctx.translate(0, 0.14); ctx.scale(0.64, 0.64); flamePath(ctx); ctx.fillStyle = FIRE[1]; ctx.fill(); ctx.restore();
    ctx.save(); ctx.translate(0, 0.27); ctx.scale(0.34, 0.34); flamePath(ctx); ctx.fillStyle = FIRE[2]; ctx.fill(); ctx.restore();
  } else if (kind === 'heart') {
    heartPath(ctx); ctx.stroke(); ctx.fillStyle = HEART; ctx.fill();
    ctx.beginPath(); ctx.ellipse(-0.24, -0.22, 0.09, 0.05, -0.6, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fill();
  } else if (kind === 'sparkle') {
    ctx.save(); ctx.scale(1.15, 1.15); sparklePath(ctx); ctx.stroke(); ctx.fillStyle = GOLD; ctx.fill(); ctx.restore();
  } else {
    ctx.save(); ctx.scale(1.1, 1.1); starPath(ctx); ctx.stroke(); ctx.fillStyle = GOLD; ctx.fill(); ctx.restore();
  }
  ctx.restore();
}
const disc = (ctx, x, y, r, color) => { if (r <= 0) return; ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); };

// confetti: a pure function of time since the burst (beats)
function confetti(ctx, u, u0, cx, cy, n, seed, power = 1) {
  const tt = (u - u0) * 0.5;                    // seconds (120 bpm)
  if (tt <= 0 || tt > 2.2) return;
  const cols = [ACC, INK, GOLD, HEART, PAPER];
  for (let i = 0; i < n; i++) {
    const r = mulberry32(seed + i * 7919), a = -Math.PI / 2 + (r() - 0.5) * Math.PI * 1.5, sp = (500 + r() * 1100) * power;
    const x = cx + Math.cos(a) * sp * tt, y = cy + Math.sin(a) * sp * tt + 0.5 * 2400 * tt * tt;
    const life = 1.2 + r() * 0.9; if (tt > life) continue;
    const s = 16 + r() * 22, rot = r() * TAU + (r() - 0.5) * 14 * tt, col = cols[i % cols.length], shape = i % 3;
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.globalAlpha = clamp((life - tt) / 0.35, 0, 1); ctx.fillStyle = col;
    if (shape === 0) ctx.fillRect(-s / 2, -s / 4, s, s / 2);
    else if (shape === 1) { ctx.beginPath(); ctx.arc(0, 0, s / 3, 0, TAU); ctx.fill(); }
    else { ctx.lineWidth = 6; ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-s / 2, 0); ctx.quadraticCurveTo(-s / 4, -s / 2, 0, 0); ctx.quadraticCurveTo(s / 4, s / 2, s / 2, 0); ctx.stroke(); }
    ctx.restore();
  }
}
// radial burst of stickers from a point
function burst(ctx, u, u0, cx, cy, kinds, n, dist, size) {
  const p = prog(u, u0, u0 + 1.1); if (p <= 0 || p >= 1) return;
  const e = E.outExpo(p);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + 0.4;
    sticker(ctx, kinds[i % kinds.length], cx + Math.cos(a) * dist * e, cy + Math.sin(a) * dist * e, size * (1 - p * 0.6), a * 0.5, 1, u + i);
  }
}

// small stickers popping in around the type, in the empty bands above and below it
function scatter(ctx, u, u0, n, seed, kinds, top, bot) {
  for (let i = 0; i < n; i++) {
    const upper = i % 2 === 0, x = LAND ? (upper ? 70 + hash01(seed + i, 1) * 190 : W - 260 + hash01(seed + i, 1) * 190) : 90 + hash01(seed + i, 1) * (W - 180);
    const y = LAND ? 110 + ((Math.floor(i / 2) + hash01(seed + i, 2) * 0.7) / Math.ceil(n / 2)) * (H - 180) : upper ? lerp(300, top - 60, hash01(seed + i, 2)) : lerp(bot + 110, 1500, hash01(seed + i, 3));
    const k = springU(u, u0 + i * 0.22, SPRING.bouncy);
    sticker(ctx, kinds[i % kinds.length], x, y + Math.sin(u * 2 + i) * 10, 70 + hash01(seed + i, 4) * 50, (hash01(seed + i, 5) - 0.5) * 0.8, k, u + i);
  }
}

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
  const gapOf = (ls) => 0.14 * (ls.reduce((a, l) => a + l.size, 0) / ls.length);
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
// wrap a string into lines for any font; returns array of strings
function wrapStr(ctx, str, f, track, maxW) {
  const ws = String(str).trim().split(/\s+/).filter(Boolean), lines = []; let cur = '';
  for (const w of ws) {
    const t = cur ? cur + ' ' + w : w;
    if (cur && layout(ctx, t, f, track).width > maxW) { lines.push(cur); cur = w; } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines;
}
function riseText(ctx, str, x, base, size, color, k, { asc = size * 0.74, fam = DISPLAY, weight = 800, track = 0, align = 'left' } = {}) {
  if (k <= 0) return;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, base - asc * 1.3, W, asc * 1.3 + size * 0.3); ctx.clip();
  text(ctx, str, x, base + (1 - k) * (asc * 1.3 + size * 0.3), font(size, weight, fam), color, align, track);
  ctx.restore();
}
const fitTo = (ctx, str, weight, fam, maxW, cap, trackEm = 0) => fitSize(ctx, str, weight, fam, maxW, cap, trackEm);

// ------------------------------------------------------------------ S1 hook A   (u 0..2)
function S1(ctx, u) {
  OUT = INK; fill(ctx, BG);
  const st = stackLayout(ctx, G1, TW, STACK_H, 380);
  const top = CY - st.total / 2, bot = CY + st.total / 2;
  ctx.save(); shake(ctx, u, 0, 14, 3, 0.16);
  zoomAbout(ctx, 1 + 0.05 * prog(u, 0, 2), W / 2, CY);
  stackDraw(ctx, st, CY, (ln, i, base, x0) => {
    const k = springU(u, -0.2 + i * 0.2, SPRING.bouncy);
    if (k <= 0) return;
    ctx.save(); ctx.translate(x0 + ln.L.width / 2, base - ln.asc / 2); ctx.scale(k, k);
    text(ctx, ln.w, -ln.L.width / 2, ln.asc / 2, font(ln.size, 800, DISPLAY), INK, 'left', ln.track);
    ctx.restore();
  });
  ctx.fillStyle = ACC; ctx.fillRect(X0, bot + 46, TW * E.outExpo(prog(u, 0.3, 1.1)), 30);
  sticker(ctx, 'fire', LAND ? X0 + 40 : W * 0.17, LAND ? Math.max(130, top - 90) : top - 120, 230, -0.2, springU(u, -0.15, SPRING.bouncy), u);
  sticker(ctx, 'fire', LAND ? W - X0 - 60 : W * 0.84, LAND ? Math.min(H - 130, bot + 130) : bot + 175, 270, 0.18, springU(u, 0.5, SPRING.bouncy), u + 1);
  sticker(ctx, 'fire', W * 0.82, top - 70, 150, 0.25, springU(u, 1.0, SPRING.bouncy), u + 2);
  scatter(ctx, u, 0.15, 8, 11, ['sparkle', 'star', 'heart', 'sparkle'], top, bot);
  ctx.restore();
}

// ------------------------------------------------------------------ S2 hook B   (u 2..4)
function S2(ctx, u) {
  OUT = BG; fill(ctx, INK);
  const st = stackLayout(ctx, G2, TW, STACK_H, 380);
  ctx.save(); shake(ctx, u, 2.0, 16, 3, 0.14);
  let slabX = W / 2, slabY = CY;
  stackDraw(ctx, st, CY, (ln, i, base, x0) => {
    const k = springU(u, 1.72 + i * 0.2, SPRING.snappy), kk = clamp(k, 0, 1);
    const last = i === st.lines.length - 1;
    if (last) { slabX = x0 + ln.L.width / 2; slabY = base - ln.asc / 2; }
    ctx.save(); ctx.translate(x0 + (1 - k) * W * 1.15, base); ctx.scale(1 + 0.16 * (1 - kk), 1 - 0.04 * (1 - kk));
    if (last) {
      const pad = 30; ctx.fillStyle = ACC;
      rrect(ctx, -pad, -ln.asc - pad, ln.L.width + pad * 2, ln.asc + pad * 2 + ln.size * 0.02, 28); ctx.fill();
    }
    text(ctx, ln.w, 0, 0, font(ln.size, 800, DISPLAY), last ? ONACC : BG, 'left', ln.track);
    ctx.restore();
  });
  burst(ctx, u, 2.05, slabX, slabY, ['sparkle', 'heart', 'sparkle', 'star'], 8, 520, 120);
  sticker(ctx, 'heart', LAND ? X0 + 20 : W * 0.14, Math.max(LAND ? 110 : 0, CY - st.total / 2 - 110), 150, -0.25, springU(u, 2.3, SPRING.bouncy), u);
  scatter(ctx, u, 2.3, 8, 31, ['star', 'fire', 'sparkle', 'heart'], CY - st.total / 2 - 40, CY + st.total / 2 + 40);
  ctx.restore();
}

// ------------------------------------------------------------------ phone + screens
const PW = 600, PH = 1240, SCW = 572, SCH = 1212;
function phone(ctx, cx, cy, sc, rot, drawScreen) {
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot); ctx.scale(sc, sc);
  rrect(ctx, -PW / 2, -PH / 2, PW, PH, 96); ctx.fillStyle = DARK; ctx.fill();
  ctx.lineWidth = 6; ctx.strokeStyle = mix(DARK, INK, 0.4); ctx.stroke();
  ctx.save(); rrect(ctx, -SCW / 2, -SCH / 2, SCW, SCH, 82); ctx.clip(); ctx.translate(-SCW / 2, -SCH / 2); drawScreen(ctx); ctx.restore();
  rrect(ctx, -72, -PH / 2 + 30, 144, 42, 21); ctx.fillStyle = '#000'; ctx.fill();
  ctx.restore();
}
function wallpaper(ctx, IMG) {
  if (IMG.image) { cover(ctx, IMG.image, 0, 0, SCW, SCH, { fx: 0.5, fy: 0.5, zoom: 1.05 }); ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(0, 0, SCW, SCH); }
  else {
    const g = ctx.createLinearGradient(0, 0, SCW * 0.5, SCH);
    g.addColorStop(0, mix(BG, INK, 0.18)); g.addColorStop(0.55, BG); g.addColorStop(1, mix(BG, '#000000', 0.35));
    ctx.fillStyle = g; ctx.fillRect(0, 0, SCW, SCH);
  }
}
function appIcon(ctx, IMG, x, y, s) {
  ctx.save(); rrect(ctx, x, y, s, s, s * 0.26); ctx.clip();
  if (IMG.logo) { ctx.fillStyle = PAPER; ctx.fillRect(x, y, s, s); const r = Math.min((s * 0.8) / IMG.logo.width, (s * 0.8) / IMG.logo.height); ctx.drawImage(IMG.logo, x + (s - IMG.logo.width * r) / 2, y + (s - IMG.logo.height * r) / 2, IMG.logo.width * r, IMG.logo.height * r); }
  else { ctx.fillStyle = ACC; ctx.fillRect(x, y, s, s); text(ctx, BRAND[0] || 'B', x + s / 2, y + s * 0.68, font(s * 0.52, 800, DISPLAY), ONACC, 'center'); }
  ctx.restore();
}
function banner(ctx, IMG, x, y, w, title, body, k = 1) {
  if (k <= 0) return;
  const h = 150;
  ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.scale(0.8 + 0.2 * clamp(k, 0, 1.1), 0.8 + 0.2 * clamp(k, 0, 1.1)); ctx.translate(-(x + w / 2), -(y + h / 2));
  rrect(ctx, x, y, w, h, 40); ctx.fillStyle = 'rgba(255,255,255,0.96)'; ctx.fill();
  appIcon(ctx, IMG, x + 22, y + 31, 88);
  const tx = x + 128, maxW = w - 128 - 24;
  text(ctx, title, tx, y + 54, font(28, 600, UI), DARK, 'left', 0.5);
  text(ctx, 'now', x + w - 24, y + 54, font(24, 600, UI), '#8A8A99', 'right');
  const f = font(26, 600, UI), lines = wrapStr(ctx, body, f, 0, maxW).slice(0, 2);
  lines.forEach((l, i) => text(ctx, l, tx, y + 92 + i * 34, f, '#3A3A48', 'left'));
  ctx.restore();
}

// ------------------------------------------------------------------ S3 phone + notifications   (u 4..8)
function S3(ctx, u, IMG) {
  OUT = INK; fill(ctx, BG);
  const PSC = LAND ? 0.86 : 1.03, cx = LAND ? W * 0.72 : W / 2, cy0 = LAND ? 600 : 1000;
  const e = E.inOutCubic(prog(u, 6.3, 8.0)), zs = 2.35 ** e;
  const tx = cx, ty = cy0 + (499 - 606) * PSC;
  ctx.save();
  ctx.translate(W / 2, H / 2); ctx.scale(zs, zs); ctx.translate(-lerp(W / 2, tx, e), -lerp(H / 2, ty, e));
  // ghost brand marquee behind the phone
  const mf = font(260, 800, DISPLAY), mtr = -0.03 * 260, unit = BRAND + '  \u2014  ', uw = layout(ctx, unit, mf, mtr).width, d = u - 4;
  (LAND ? [[250, -1], [1040, 1]] : [[330, -1], [1790, 1]]).forEach(([base, dir]) => {
    const off = (((dir * (150 * d + 60 * d * d)) % uw) + uw) % uw;
    for (let x = off - uw; x < W + uw; x += uw) text(ctx, unit, x, base, mf, mix(BG, INK, 0.1), 'left', mtr);
  });
  // landscape: the line itself beside the phone, so the wide frame isn't a phone in a void
  if (LAND) {
    const maxW = 860; let ss = 116, ls;
    do { ls = wrapStr(ctx, CF.subline, font(ss, 800, DISPLAY), -0.02 * ss, maxW); ss -= 4; } while ((ls.length > 4 || ls.some((l) => layout(ctx, l, font(ss + 4, 800, DISPLAY), -0.02 * (ss + 4)).width > maxW)) && ss > 48);
    ss += 4;
    const y0 = CY - ((ls.length - 1) * ss * 1.04) / 2 + ss * 0.36;
    riseText(ctx, BRAND, SX, y0 - ss * 1.05, 52, ACC, springU(u, 4.1, SPRING.snappy), { track: 2 });
    ls.forEach((l, i) => riseText(ctx, l, SX, y0 + i * ss * 1.04, ss, INK, springU(u, 4.3 + i * 0.25, SPRING.snappy), { track: -0.02 * ss }));
  }
  const k = springU(u, 3.7, SPRING.gentle), kc = clamp(k, 0, 1.05);
  phone(ctx, cx, cy0 + (1 - kc) * 1150, PSC, -0.07 * (1 - clamp(k, 0, 1)) + 0.012 * wobble(u - 4.4, 2, 3), (s) => {
    wallpaper(s, IMG);
    text(s, '9:41', 58, 78, font(30, 600, UI), PAPER, 'left');
    rrect(s, SCW - 108, 52, 52, 26, 8); s.strokeStyle = PAPER; s.lineWidth = 3; s.stroke(); s.fillStyle = PAPER; s.fillRect(SCW - 104, 56, 38, 18);
    text(s, '9:41', SCW / 2, 270, font(170, 800, DISPLAY), PAPER, 'center', -6);
    const k1 = springU(u, 4.9, SPRING.snappy), k2 = springU(u, 5.9, SPRING.snappy);
    banner(s, IMG, 22, lerp(-190, 340, clamp(k1, 0, 1.06)), SCW - 44, BRAND, CF.subline, 1);
    banner(s, IMG, 22 + (1 - clamp(k2, 0, 1)) * 640, 508, SCW - 44, BRAND, `${up(CF.statValue)} ${CF.statLabel}`, k2 > 0 ? 1 : 0);
    [[70, SCH - 90], [SCW - 70, SCH - 90]].forEach(([x, y]) => { disc(s, x, y, 40, 'rgba(0,0,0,0.38)'); });
  });
  ctx.restore();
}

// ------------------------------------------------------------------ S4 settings list (the drop)   (u 8..12)
function checkMark(ctx, x, y, s, color, k) {
  if (k <= 0) return;
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.lineWidth = 0.16; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = color;
  ctx.beginPath(); ctx.moveTo(-0.32, 0.02); ctx.lineTo(-0.1, 0.24); ctx.lineTo(0.34, -0.26); ctx.setLineDash([1.2, 2]); ctx.lineDashOffset = -(1 - clamp(k, 0, 1)) * 1.2; ctx.stroke(); ctx.restore();
}
function S4(ctx, u, IMG) {
  OUT = INK; fill(ctx, BG);
  const shove = E.inCubic(prog(u, 11.55, 12)) * H;
  ctx.save(); ctx.translate(0, -shove);
  // vertical: title above the rows. landscape: title on the left, rows on the right.
  const rx = LAND ? 780 : 0, ry = LAND ? 158 : 580, ty = LAND ? 500 : 470;
  const hs = fitTo(ctx, up(CF.listTitle), 800, DISPLAY, LAND ? 620 : TW * 0.64, 120, -0.02);
  riseText(ctx, up(CF.listTitle), SX, ty, hs, INK, springU(u, 7.9, SPRING.snappy), { track: -0.02 * hs });
  ctx.fillStyle = ACC; ctx.fillRect(SX, ty + 35, 240 * E.outExpo(prog(u, 8.1, 8.7)), 16);
  const kinds = ['fire', 'star', 'heart'];
  const rowSize = Math.min(...CF.benefits.map((b) => fitTo(ctx, b, 800, DISPLAY, 500, 58, -0.01)));
  CF.benefits.forEach((b, i) => {
    const y = ry + i * 265, k = springU(u, 7.95 + i * 0.12, SPRING.snappy), xo = (1 - k) * W + rx;
    ctx.save(); ctx.translate(xo, 0);
    rrect(ctx, 60, y, 960, 230, 58); ctx.fillStyle = PAPER; ctx.fill();
    rrect(ctx, 100, y + 45, 140, 140, 38); ctx.fillStyle = ACC; ctx.fill();
    const prev = OUT; OUT = DARK; sticker(ctx, kinds[i], 170, y + 115, 98, 0, 1, u + i); OUT = prev;
    const bs = rowSize;
    text(ctx, b, 272, y + 115 + bs * 0.34, font(bs, 800, DISPLAY), DARK, 'left', -0.01 * bs);
    const tk = springU(u, 8.5 + i, SPRING.snappy), tkc = clamp(tk, 0, 1);
    rrect(ctx, 852, y + 77, 128, 76, 38); ctx.fillStyle = mix('#D1D1D6', ACC, tkc); ctx.fill();
    disc(ctx, lerp(891, 941, tk), y + 115, 31, PAPER);
    ctx.restore();
    const fp = prog(u, 8.5 + i, 9.6);
    if (fp > 0 && fp < 1) {
      ctx.save(); ctx.globalAlpha = 0.7 * (1 - fp); ctx.strokeStyle = ACC; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(916 + rx, y + 115, 40 + fp * 120, 0, TAU); ctx.stroke(); ctx.restore();
      const oo = OUT; OUT = DARK;
      for (let j = 0; j < 4; j++) { const a = j * TAU / 4 + 0.5; sticker(ctx, 'sparkle', 916 + rx + Math.cos(a) * fp * 190, y + 115 + Math.sin(a) * fp * 190, 54 * (1 - fp), 0, 1, u); }
      OUT = oo;
    }
  });
  sticker(ctx, 'fire', LAND ? SX + 90 : W - 130, LAND ? 270 : 400, 200, 0.2, springU(u, 10.5, SPRING.bouncy), u);
  // all set pill
  const dk = springU(u, 10.7, SPRING.bouncy);
  if (dk > 0) {
    const ds = fitTo(ctx, up(CF.listDone), 800, DISPLAY, 380, 46, 0), dw = layout(ctx, up(CF.listDone), font(ds, 800, DISPLAY), 0).width + 190;
    ctx.save(); ctx.translate(LAND ? SX + dw / 2 : W / 2, LAND ? 690 : 1425); ctx.scale(dk, dk);
    rrect(ctx, -dw / 2, -66, dw, 132, 66); ctx.fillStyle = ACC; ctx.fill();
    checkMark(ctx, -dw / 2 + 84, 0, 62, ONACC, E.outExpo(prog(u, 10.75, 11.1)));
    text(ctx, up(CF.listDone), -dw / 2 + 140, ds * 0.35, font(ds, 800, DISPLAY), ONACC, 'left');
    ctx.restore();
  }
  confetti(ctx, u, 10.5, 916 + rx, ry + 2 * 265 + 115, 36, 11, 0.6);
  ctx.restore();
}

// ------------------------------------------------------------------ S5 reaction rain   (u 12..14)
function S5(ctx, u) {
  OUT = INK; fill(ctx, ACC);
  const word = HW[HW.length - 1];
  const sz = fitTo(ctx, word, 800, DISPLAY, TW, 440, -0.03);
  const pulse = 1 + 0.07 * Math.max(E.outExpo(prog(u, 12, 12.5)) * (1 - prog(u, 12.2, 12.6)), 0) + 0.07 * (1 - prog(u, 13, 13.5)) * prog(u, 13, 13.05);
  const L = layout(ctx, word, font(sz, 800, DISPLAY), -0.03 * sz);
  const rain = (back) => {
    for (let i = 0; i < (LAND ? 40 : 24); i++) {
      const isBack = i % 2 === 0; if (isBack !== back) continue;
      const u0 = 11.25 + i * (LAND ? 0.054 : 0.09), sp = 0.85 + hash01(i, 5) * 0.4, t = u - u0; if (t < 0) continue;
      const x = 90 + hash01(i, 3) * (W - 180) + Math.sin(t * 5 + i) * 34, y = H + 140 - t * H * 0.62 * sp;
      sticker(ctx, STK[i % STK.length], x, y, 120 + hash01(i, 4) * 120, Math.sin(t * 3 + i) * 0.35, 1, u + i);
    }
  };
  ctx.save(); shake(ctx, u, 12, 10, 3, 0.2);
  rain(true);
  ctx.save(); ctx.translate(W / 2, CY); ctx.scale(pulse, pulse);
  const k = springU(u, 11.75, SPRING.bouncy);
  ctx.scale(clamp(k, 0, 1.08), clamp(k, 0, 1.08));
  text(ctx, word, -L.width / 2, L.asc / 2, font(sz, 800, DISPLAY), ONACC, 'left', -0.03 * sz);
  ctx.restore();
  rain(false);
  ctx.restore();
}

// ------------------------------------------------------------------ S6 proof stat   (u 14..19)
function S6(ctx, u, IMG) {
  OUT = INK; fill(ctx, BG);
  const hasImg = !!IMG.image, side = LAND && hasImg, nx = side ? W * 0.68 : W / 2;
  const cy = LAND ? CY - 60 : hasImg ? CY + 170 : CY - 60;
  ctx.save(); shake(ctx, u, 16, 20, 5, 0.16);
  // beat rings
  [16, 17, 18].forEach((b) => {
    const p = (u - b) / 1.6;
    if (p > 0 && p < 1) { ctx.save(); ctx.globalAlpha = 0.6 * (1 - p); ctx.strokeStyle = ACC; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(nx, cy, 140 + p * 800, 0, TAU); ctx.stroke(); ctx.restore(); }
  });
  // polaroid (user's own image only)
  if (hasImg) {
    const k = springU(u, 14.2, SPRING.bouncy);
    ctx.save(); ctx.translate(LAND ? 470 : W / 2, (LAND ? 510 : 520) - (1 - clamp(k, 0, 1)) * (LAND ? 1000 : 800)); ctx.rotate(-0.07 + 0.02 * Math.sin(u * 0.8));
    rrect(ctx, -320, -250, 640, 560, 28); ctx.fillStyle = PAPER; ctx.fill();
    cover(ctx, IMG.image, -290, -220, 580, 440, { fx: 0.5, fy: 0.5, zoom: 1.05 + 0.02 * (u - 14), radius: 12 });
    ctx.restore();
  }
  // orbiting flames: behind the number (back) and in front (front)
  const orbit = (front) => {
    for (let i = 0; i < 3; i++) {
      const a = u * 1.4 + i * TAU / 3, depth = Math.sin(a); if ((depth >= 0) !== front) continue;
      const k = springU(u, 15.9 + i * 0.1, SPRING.bouncy);
      sticker(ctx, i === 1 ? STK[1 % STK.length] : 'fire', nx + Math.cos(a) * 400, cy - 20 + depth * 170, 170 * (0.88 + 0.12 * depth), Math.cos(a) * 0.3, k, u + i);
    }
  };
  orbit(false);
  // the number, with a hard offset shadow
  const val = up(CF.statValue), size = fitTo(ctx, val, 800, DISPLAY, side ? 860 : TW * 0.82, 470, -0.03);
  const f = font(size, 800, DISPLAY), L = layout(ctx, val, f, -0.03 * size), x0 = nx - L.width / 2, base = cy + L.asc / 2;
  const wob = wobble(u - 16, 2.2, 5);
  ctx.save(); ctx.translate(nx, base); ctx.scale(1 + 0.03 * wob, 1 - 0.06 * wob); ctx.translate(-nx, -base);
  const drawVal = (dx, dy, color) => {
    L.glyphs.forEach((g, i) => {
      const gx = x0 + g.cx + dx, by = base + dy;
      if (/[0-9]/.test(g.ch)) {
        const d = +g.ch, e = E.outExpo(prog(u, 14.0 + i * 0.12, 16.0));
        const pos = d - 10 * (2 + (i % 3)) * (1 - e), n = Math.floor(pos), fr = pos - n, pitch = L.asc * 1.2, dg = (m) => String(((m % 10) + 10) % 10);
        ctx.save(); ctx.beginPath(); ctx.rect(x0 + g.x + dx - 8, by - L.asc - 18, g.adv + 16, L.asc + 36); ctx.clip();
        glyph(ctx, dg(n), gx, by - fr * pitch, f, color); glyph(ctx, dg(n + 1), gx, by + (1 - fr) * pitch, f, color);
        ctx.restore();
      } else { const k = springU(u, 15.8 + i * 0.05, SPRING.bouncy); glyph(ctx, g.ch, gx, by, f, color, k, k); }
    });
  };
  drawVal(Math.min(16, size * 0.045), Math.min(16, size * 0.045), ACC);
  drawVal(0, 0, INK);
  ctx.restore();
  orbit(true);
  // label pill with a heart
  const ls = fitTo(ctx, up(CF.statLabel), 800, DISPLAY, LAND ? 860 : SW - 230, LAND ? 58 : 50, 0.01), lw = layout(ctx, up(CF.statLabel), font(ls, 800, DISPLAY), 0.01 * ls).width + 210;
  const pk = springU(u, 16.5, SPRING.bouncy), py = base + 190;
  if (pk > 0) {
    ctx.save(); ctx.translate(nx, py); ctx.scale(pk, pk);
    rrect(ctx, -lw / 2, -70, lw, 140, 70); ctx.fillStyle = PAPER; ctx.fill();
    const o = OUT; OUT = DARK; sticker(ctx, 'heart', -lw / 2 + 84, 0, 84, -0.15, springU(u, 16.7, SPRING.bouncy), u); OUT = o;
    text(ctx, up(CF.statLabel), -lw / 2 + 150, ls * 0.35, font(ls, 800, DISPLAY), DARK, 'left', 0.01 * ls);
    ctx.restore();
  }
  confetti(ctx, u, 16, nx, cy, 70, 42, 1);
  ctx.restore();
  disc(ctx, nx, cy, 1900 * E.inExpo(prog(u, 18.45, 19.0)), INK);
}

// ------------------------------------------------------------------ S7 sticker recap   (u 19..22)
function starburst(ctx, x, y, r, rot, label, k) {
  if (k <= 0) return;
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(k, k);
  const n = 16; ctx.beginPath();
  for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n, rr = i % 2 ? r * 0.82 : r; i ? ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  ctx.closePath(); ctx.lineJoin = 'round'; ctx.lineWidth = 10; ctx.strokeStyle = DARK; ctx.stroke(); ctx.fillStyle = GOLD; ctx.fill();
  const s = fitTo(ctx, label, 800, DISPLAY, r * 1.3, r * 0.55, 0);
  text(ctx, label, 0, s * 0.35, font(s, 800, DISPLAY), DARK, 'center');
  ctx.restore();
}
function S7(ctx, u, IMG) {
  OUT = BG; fill(ctx, INK);
  const cols = [[ACC, ONACC], [BG, INK], [PAPER, DARK]], rots = [-0.06, 0.04, -0.03];
  CF.benefits.forEach((b, i) => {
    const y = (LAND ? 250 : 560) + i * 290, k = springU(u, 18.9 + i * 0.5, SPRING.bouncy), fan = E.inCubic(prog(u, 21.55 + i * 0.06, 22));
    if (k <= 0) return;
    ctx.save(); ctx.translate(W / 2 + fan * W * 1.3 * (i % 2 ? 1 : -1), y); ctx.rotate(rots[i] + (1 - clamp(k, 0, 1)) * 0.3 + fan * 0.5 * (i % 2 ? 1 : -1)); ctx.scale(1 + 0.5 * (1 - clamp(k, 0, 1.1)), 1 + 0.5 * (1 - clamp(k, 0, 1.1)));
    rrect(ctx, -440 + 16, -115 + 16, 880, 230, 56); ctx.fillStyle = DARK; ctx.fill();
    rrect(ctx, -440, -115, 880, 230, 56); ctx.fillStyle = cols[i][0]; ctx.fill(); ctx.lineWidth = 8; ctx.strokeStyle = DARK; ctx.stroke();
    const s = fitTo(ctx, b, 800, DISPLAY, 740, 66, -0.01);
    text(ctx, b, 0, s * 0.35, font(s, 800, DISPLAY), cols[i][1], 'center', -0.01 * s);
    const o = OUT; OUT = DARK; sticker(ctx, ['fire', 'star', 'heart'][i], i % 2 ? 400 : -400, -105, 110, i % 2 ? 0.3 : -0.3, springU(u, 19.2 + i * 0.5, SPRING.bouncy), u + i); OUT = o;
    ctx.restore();
  });
  const sbx = LAND ? W - 300 : W - 215, sby = LAND ? 300 : 360;
  const bk = springU(u, 20.5, SPRING.bouncy), bfan = E.inCubic(prog(u, 21.55, 22));
  starburst(ctx, sbx + bfan * 600, sby, 190, -0.2 + (1 - clamp(bk, 0, 1)) * 2.4 + 0.04 * wobble(u - 20.8, 2, 4), up(CF.badge), bk);
  burst(ctx, u, 20.55, sbx, sby, ['sparkle', 'star', 'sparkle', 'heart'], 6, 340, 90);
}

// ------------------------------------------------------------------ S8 modal CTA   (u 22..26)
function S8(ctx, u, IMG) {
  OUT = INK; fill(ctx, mix(BG, '#000000', 0.5));
  for (let i = 0; i < 7; i++) {
    const x = 100 + hash01(i, 9) * (W - 200), y = ((hash01(i, 8) * H + u * 40 * (0.6 + hash01(i, 7))) % (H + 200)) - 100;
    ctx.save(); ctx.globalAlpha = 0.22; sticker(ctx, STK[i % STK.length], x, y, 150, Math.sin(u + i) * 0.3, 1, u + i); ctx.restore();
  }
  // vertical: a sheet from the bottom edge. landscape: the same sheet as a centred dialog.
  const ms = LAND ? 0.86 : 1, shw = LAND ? 1060 : W - 60, top = LAND ? 80 : 520, k = springU(u, 21.35, SPRING.gentle), sy = top + (1 - clamp(k, 0, 1.04)) * (H - top + 60);
  ctx.save(); ctx.translate(W / 2, sy); ctx.scale(ms, ms); ctx.translate(-W / 2, 0);
  rrect(ctx, W / 2 - shw / 2, 0, shw, 1070, 64); ctx.fillStyle = PAPER; ctx.fill();
  rrect(ctx, W / 2 - 60, 22, 120, 12, 6); ctx.fillStyle = '#D1D1D6'; ctx.fill();
  const ik = springU(u, 22.15, SPRING.bouncy);
  if (ik > 0) {
    ctx.save(); ctx.translate(W / 2, 170); ctx.scale(ik, ik);
    disc(ctx, 0, 0, 104, ACC);
    if (IMG.logo) { const r = Math.min(120 / IMG.logo.width, 120 / IMG.logo.height); ctx.drawImage(IMG.logo, -IMG.logo.width * r / 2, -IMG.logo.height * r / 2, IMG.logo.width * r, IMG.logo.height * r); }
    else { const o = OUT; OUT = DARK; sticker(ctx, 'fire', 0, 6, 130, 0, 1, u); OUT = o; }
    ctx.restore();
  }
  const ts = fitTo(ctx, CF.modalTitle, 800, DISPLAY, 900, 80, -0.01);
  riseText(ctx, CF.modalTitle, W / 2, 365, ts, DARK, springU(u, 22.35, SPRING.snappy), { align: 'center', track: -0.01 * ts });
  const bf = font(42, 600, UI), bl = wrapStr(ctx, CF.modalBody, bf, 0, 860).slice(0, 3);
  bl.forEach((l, i) => riseText(ctx, l, W / 2, 455 + i * 60, 42, GREY, springU(u, 22.55 + i * 0.08, SPRING.snappy), { fam: UI, weight: 600, align: 'center', asc: 33 }));
  // primary button, squashes on the tap
  const bk = springU(u, 22.7, SPRING.bouncy), press = 1 - 0.06 * Math.max(0, 1 - Math.abs(u - 25.1) / 0.18);
  const bs = fitTo(ctx, CF.modalButton, 800, DISPLAY, 740, 64, 0);
  if (bk > 0) {
    ctx.save(); ctx.translate(W / 2, 810); ctx.scale(clamp(bk, 0, 1.08) * press, clamp(bk, 0, 1.08) * press);
    rrect(ctx, -440, -78, 880, 156, 78); ctx.fillStyle = ACC; ctx.fill();
    text(ctx, CF.modalButton, 0, bs * 0.35, font(bs, 800, DISPLAY), ONACC, 'center');
    ctx.restore();
  }
  const ds = fitTo(ctx, CF.modalDismiss, 600, UI, 500, 42, 0);
  riseText(ctx, CF.modalDismiss, W / 2, 985, ds, '#8A8A99', springU(u, 23.7, SPRING.snappy), { fam: UI, weight: 600, align: 'center', asc: ds * 0.74 });
  ctx.restore();
  // touch: finger arrives, taps, ripple
  const bx = W / 2, by = sy + 810 * ms;
  /* sheet top is `top`; button centre is 810 below it */
  const mv = E.inOutCubic(prog(u, 24.2, 25.0)), fx = lerp(W * 0.86, bx + 90, mv), fy = lerp(H * 0.9, by + 30, mv);
  if (u > 24.1 && u < 25.9) {
    const a = clamp(prog(u, 24.1, 24.4), 0, 1) * (1 - prog(u, 25.5, 25.9)), sc = 1 - 0.14 * Math.max(0, 1 - Math.abs(u - 25.05) / 0.15);
    ctx.save(); ctx.globalAlpha = a; ctx.translate(fx, fy); ctx.scale(sc, sc); disc(ctx, 0, 0, 62, 'rgba(14,14,26,0.35)'); ctx.lineWidth = 6; ctx.strokeStyle = PAPER; ctx.beginPath(); ctx.arc(0, 0, 62, 0, TAU); ctx.stroke(); ctx.restore();
  }
  const rp = prog(u, 25.0, 25.7);
  if (rp > 0 && rp < 1) { ctx.save(); ctx.globalAlpha = 0.6 * (1 - rp); ctx.strokeStyle = PAPER; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(bx + 90, by + 30, 40 + rp * 260, 0, TAU); ctx.stroke(); ctx.restore(); }
  disc(ctx, bx, by, 1900 * E.inExpo(prog(u, 25.5, 26.0)), ACC);
}

// ------------------------------------------------------------------ S9 end card   (u 26..)
function S9(ctx, u, IMG) {
  OUT = INK; fill(ctx, ACC);
  const st = stackLayout(ctx, words(CF.cta).length ? words(CF.cta) : ['GO'], LAND ? SW : TW, LAND ? 460 : 760, 300);
  const cy = LAND ? 390 : CY - 90;
  ctx.save(); shake(ctx, u, 26, 20, 6, 0.14);
  stackDraw(ctx, st, cy, (ln, i, base, x0) => {
    const k = springU(u, 25.5 + i * 0.22, SPRING.snappy), kk = clamp(k, 0, 1);
    ctx.save(); ctx.translate(LAND ? SX : x0, base - (1 - k) * H * 0.35); ctx.scale(1 - 0.06 * (1 - kk), 1 + 0.16 * (1 - kk));
    text(ctx, ln.w, 0, 0, font(ln.size, 800, DISPLAY), ONACC, 'left', ln.track);
    ctx.restore();
  });
  ctx.restore();
  const fk = springU(u, 26.3, SPRING.bouncy), fy = LAND ? 780 : cy - st.total / 2 - 150;
  if (fk > 0) { const o = OUT; OUT = DARK; disc(ctx, W - 230, fy, 150 * clamp(fk, 0, 1), PAPER); sticker(ctx, 'fire', W - 230, fy + 6, 190, 0.12 * Math.sin(u * 2), fk, u); OUT = o; }
  const hs = fitTo(ctx, String(CF.handle), 800, DISPLAY, LAND ? 1240 : SW * 0.96, 78, 0), hb = cy + st.total / 2 + 140;
  riseText(ctx, String(CF.handle), SX, hb, hs, ONACC, springU(u, 26.7, SPRING.snappy), { track: 0 });
  ctx.fillStyle = ONACC; ctx.fillRect(SX, hb + 34, (LAND ? 1240 : SW) * E.outExpo(prog(u, 26.9, 27.5)), 7);
  const by = LAND ? 980 : 1420, lk = springU(u, 27, SPRING.snappy);
  if (lk > 0) {
    ctx.save(); ctx.globalAlpha = clamp(lk, 0, 1);
    let x = SX;
    if (IMG.logo) { const lh = 96, lw = IMG.logo.width * lh / IMG.logo.height; ctx.drawImage(IMG.logo, x, by - lh + 20, lw, lh); x += lw + 28; }
    else { disc(ctx, x + 16, by - 14, 16, ONACC); x += 48; }
    const bs = fitTo(ctx, BRAND, 800, DISPLAY, SW - (x - SX), 60, 0.08);
    text(ctx, BRAND, x, by, font(bs, 800, DISPLAY), ONACC, 'left', 0.08 * bs);
    ctx.restore();
  }
  confetti(ctx, u, 26, W / 2, LAND ? 620 : 1100, 60, 77, 0.9);
}

// ------------------------------------------------------------------ transitions + film
function whip(ctx, u, b, prev, next, IMG, dir = -1) {
  const p = E.inOutCubic(prog(u, b - 0.38, b));
  const clip = () => { ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip(); };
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
  samples: () => 8,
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
    else if (u < 12) S4(ctx, u, IMG);
    else if (u < 14) S5(ctx, u, IMG);
    else if (u < 19) S6(ctx, u, IMG);
    else if (u < 22) S7(ctx, u, IMG);
    else if (u < 26) S8(ctx, u, IMG);
    else S9(ctx, u, IMG);
  },
  post(ctx, u, t) {
    if (!PAT) return;
    const f = Math.floor(t * 24), ox = Math.floor(hash01(f, 1) * 256), oy = Math.floor(hash01(f, 2) * 256);
    ctx.save(); ctx.globalAlpha = 0.05; ctx.globalCompositeOperation = 'overlay';
    ctx.translate(-ox, -oy); ctx.fillStyle = PAT; ctx.fillRect(ox, oy, W, H);
    ctx.restore();
  },
});
