// cine: a pure function of time. window.seek(t) paints frame t. Reads ONLY from window.CONFIG (config.js).
// Timing is in beats (u) on the measured grid; docs/shotlist.md is the plan this file follows.
import * as M from './lib/motion.js';
import * as K from './lib/kit.js';
const { W, H, E, TAU, prog, lerp, clamp, springU, SPRING, hash01, mix, T_, S, CX, FPS, F, T, fitOne, fitWrap, smooth, disc, glow, zoomLog,
  push, clipRect, BG, INK, ACC, BGD, INKD, ACCD, ACCL, rgba, SERIF, SERIFI, BLACK, SCRIPT, MONO, USER, PATHS } = K;
const { springKeys, wobble, shake, rrect, zoomAbout } = M;
const LAND = M.FORMAT.landscape;

// ---------------------------------------------------------------- hits: [beat, label, sfx, opts]
const HITS = [
  [0, 'hook word 1 + light leak', 'thud'], [1, 'hook word 2', 'pop', { pitch: 'D5' }], [2, 'hook word 3', 'pop', { pitch: 'F5' }],
  [3, 'hook word 4 + stickers', 'pop', { pitch: 'A5' }], [4, 'DROP: golden hour', 'impact'],
  [4.5, 'lower third in', 'click'], [6.5, 'REC on', 'blip', { pitch: 'A5' }], [7, 'focus brackets snap', 'click'],
  [8, 'slate claps', 'thud'], [8, 'slate clapper snap', 'click'], [9, 'timecode tick', 'tick'], [10, 'whip: polaroid 1', 'click'],
  [10.5, 'polaroid 2', 'click'], [10.5, 'sticker 1 pop', 'pop', { pitch: 'D6' }], [11, 'polaroid 3', 'click'],
  [11, 'sticker 2 pop', 'pop', { pitch: 'F6' }], [11.5, 'sticker 3 pop', 'pop', { pitch: 'A6' }],
  [12, 'push to proof', 'whoosh', { len: 0.4 }], [13, 'counter lands', 'impact'], [13, 'confetti', 'crash', { len: 0.5 }],
  [13.5, 'label in', 'tick'], [14.5, 'flare carries to bokeh', 'whoosh', { len: 0.45 }], [15, 'stickers float', 'pop', { pitch: 'A5' }],
  [15.5, 'flare sweep', 'whoosh', { len: 0.5, from: 2400, to: 600 }], [15.5, 'sticker', 'pop', { pitch: 'D6' }],
  [16, 'riser into modal', 'riser', { len: 1.25 }], [16, 'polaroid modal lands', 'thud'], [18.5, 'tap', 'tick'], [18.5, 'tap blip', 'blip', { pitch: 'D6' }],
  [19.5, 'leak wash', 'whoosh', { len: 0.5 }], [20, 'riser into end card', 'riser', { len: 1.25 }], [20, 'END CARD', 'impact'],
  [20.5, 'credit', 'bell', { pitch: 'D6' }], [21, 'cta', 'bell', { pitch: 'A6' }], [21.5, 'handle', 'blip', { pitch: 'D6' }],
];

// ---------------------------------------------------------------- helpers
const pad2 = (n) => String(n).padStart(2, '0');
const tcs = (t) => `00:${pad2(Math.floor(t / 60))}:${pad2(Math.floor(t) % 60)}:${pad2(Math.floor((t % 1) * 30))}`;
const lastWord = T_.hookWords[T_.hookWords.length - 1];
const styleOf = (i, n) => (i === n - 1 || i % 2 === 1 ? SERIFI : SERIF);
const warmBg = (ctx, cx, cy, a = 0.28, r = 1500) => {
  ctx.fillStyle = BGD; ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  g.addColorStop(0, rgba(mix(BG, ACC, 0.32), Math.min(1, a * 2.2))); g.addColorStop(0.5, rgba(BG, 0.9)); g.addColorStop(1, rgba(BGD, 0));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
};

// ---------------------------------------------------------------- hook lockup (flush-left, each word fitted to the safe width)
let HOOK = null;
function hookLayout(ctx) {
  if (HOOK) return HOOK;
  const words = T_.hookWords, n = words.length, cap = n === 1 ? 330 : 250;
  let lines = words.map((w, i) => ({ w, fam: styleOf(i, n), size: Math.min(cap, fitOne(ctx, w, styleOf(i, n), S.w, 400)) }));
  const total = (ls) => ls.reduce((a, l) => a + l.size * 0.96, 0);
  const k = Math.min(1, 1000 / total(lines));
  lines = lines.map((l) => ({ ...l, size: Math.floor(l.size * k) }));
  if (LAND) {   // two words to a line, each line fitted to the wide safe area
    const rows = []; for (let i = 0; i < n; i += 2) rows.push(words.slice(i, i + 2).map((w, j) => ({ w, fam: styleOf(i + j, n) })));
    const wide = (row, sz) => row.reduce((a, l) => { ctx.font = F(sz, l.fam); return a + ctx.measureText(l.w).width; }, 0) + (row.length - 1) * sz * 0.26;
    const size = Math.floor(Math.min(rows.length > 1 ? 340 : 400, ...rows.map((row) => (100 * S.w * 0.86) / wide(row, 100))));
    let ry = H / 2 - (rows.length * size * 0.96) / 2; const out = [];
    for (const row of rows) {
      let x = S.x + 40;
      for (const l of row) { ctx.font = F(size, l.fam); const width = ctx.measureText(l.w).width; out.push({ ...l, size, x, width, top: ry, base: ry + size * 0.76 }); x += width + size * 0.26; }
      ry += size * 0.96;
    }
    return (HOOK = out);
  }
  let y = S.y + (S.h - total(lines)) / 2 + 20;
  lines.forEach((l) => { l.x = S.x; l.top = y; l.base = y + l.size * 0.76; y += l.size * 0.96; ctx.font = F(l.size, l.fam); l.width = ctx.measureText(l.w).width; });
  return (HOOK = lines);
}

// ---------------------------------------------------------------- S1 cold open   (u 0..4)
function sCold(ctx, u) {
  warmBg(ctx, CX, H * 0.52, 0.3);
  ctx.save(); push(ctx, zoomLog(1, 1.05, prog(u, -0.5, 4)));
  K.dust(ctx, u, 26, 5, 0.45);
  K.bokeh(ctx, u, 6, 3, { alpha: 0.22, speed: 10 });
  const L = hookLayout(ctx), n = L.length, hb = [0, 1, 2, 3], last = L[n - 1];
  glow(ctx, last.x + last.width / 2, last.top + last.size * 0.45, 620, ACC, 0.34 * smooth(u, 2.6, 3.9) + 0.25 * smooth(u, 3.5, 4));
  L.forEach((l, i) => {
    const ts = hb[i] - (i === 0 ? 0.3 : 0.12), p = E.outCubic(prog(u, ts, ts + 0.6)), a = E.outQuad(prog(u, ts, ts + 0.3));
    if (a <= 0) return;
    const bl = 22 * (1 - p), cx = l.x + l.width / 2, cy = l.top + l.size * 0.5;
    ctx.save(); ctx.globalAlpha *= a; if (bl > 0.4) ctx.filter = `blur(${bl.toFixed(1)}px)`;
    ctx.translate(cx, cy + 40 * (1 - p)); ctx.scale(1.1 - 0.1 * p, 1.1 - 0.1 * p); ctx.translate(-cx, -cy);
    T(ctx, l.w, l.x, l.base, l.size, l.fam, i === n - 1 ? ACC : INK);
    ctx.restore();
  });
  const topY = Math.max(S.y + 90, L[0].top - 70), botY = Math.min(S.y + S.h - (LAND ? 110 : 80), last.top + last.size + 100);   // stickers sit around the lockup, never on a word
  [[S.x + S.w - 80, topY, 170, 0.2], [S.x + 90, botY, 150, -0.25], [S.x + S.w - 110, botY + 10, 130, 0.3]].forEach(([x, y, sz, r], i) =>
    K.popSticker(ctx, u, 3 + i * 0.25, T_.stickers[i % T_.stickers.length], x, y, sz, r, 6));
  ctx.restore();
}

// ---------------------------------------------------------------- viewfinder HUD (lives on shots 2 and 3, same keys)
const SUN_Y = (u) => lerp(LAND ? 610 : 1030, LAND ? 490 : 930, E.outQuad(prog(u, 3.4, 8)));
function hud(ctx, u, t) {
  const a = smooth(u, 6.5, 6.8, E.outQuad);
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= a;
  const x0 = S.x + 10, x1 = S.x + S.w - 10, yT = S.y + 14, yB = S.y + S.h - 20;
  const on = u < 7.5 || Math.floor(u * 2) % 2 === 0;
  disc(ctx, x0 + 16, yT + 24, 14, on ? ACC : rgba(ACC, 0.25));
  T(ctx, 'REC', x0 + 44, yT + 38, 38, MONO, INK, 'left', 0.1);
  const bx = x1 - 92, by = yT + 6;
  ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.strokeRect(bx, by, 76, 34); ctx.fillStyle = INK; ctx.fillRect(bx + 78, by + 9, 7, 16);
  ctx.fillStyle = ACC; for (let i = 0; i < 3; i++) ctx.fillRect(bx + 7 + i * 22, by + 7, 17, 20);
  T(ctx, tcs(t), x0, yB, 40, MONO, INK, 'left', 0.06);
  T(ctx, 'f/2.8  ISO 800', x1, yB, 26, MONO, INKD, 'right', 0.06);
  const [bcx, bcy, bh] = springKeys(u, [[6.5, [CX, LAND ? 520 : 880, LAND ? 360 : 430]], [7, [CX, SUN_Y(7), 175]], [8, [CX, LAND ? 540 : 905, LAND ? 390 : 400]]], SPRING.snappy);
  const jit = u > 7.3 && u < 8 ? 0 : 3 * Math.sin(u * 9);
  ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.lineCap = 'round'; const L = 52;
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const px = bcx + sx * bh + jit, py = bcy + sy * bh;
    ctx.beginPath(); ctx.moveTo(px - sx * L, py); ctx.lineTo(px, py); ctx.lineTo(px, py - sy * L); ctx.stroke();
  }
  ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(bcx - 16 + jit, bcy); ctx.lineTo(bcx + 16 + jit, bcy); ctx.moveTo(bcx + jit, bcy - 16); ctx.lineTo(bcx + jit, bcy + 16); ctx.stroke();
  if (u > 7.05) T(ctx, 'AF', bcx + bh + jit, bcy - bh - 18, 24, MONO, ACC, 'right', 0.1);
  ctx.restore();
}

// ---------------------------------------------------------------- S2 golden hour   (u 4..8)
function sGolden(ctx, u, IMG, t) {
  const p = prog(u, 3.4, 8), hz = LAND ? 760 : 1200, sx = CX, sy = SUN_Y(u);
  const g = ctx.createLinearGradient(0, 0, 0, hz + 60);
  g.addColorStop(0, BGD); g.addColorStop(0.35, mix(BG, ACC, 0.22)); g.addColorStop(0.7, mix(ACC, BG, 0.45)); g.addColorStop(1, mix(ACC, INK, 0.4));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, hz + 60); ctx.fillStyle = BGD; ctx.fillRect(0, hz, W, H - hz);
  glow(ctx, sx, sy, 1000, ACC, 0.7); glow(ctx, sx, sy, 440, ACCL, 0.75);
  disc(ctx, sx, sy, 178, mix(ACCL, INK, 0.5));
  ctx.save(); ctx.globalCompositeOperation = 'screen';
  for (let j = 0; j < 3; j++) {   // drifting haze
    ctx.save(); ctx.translate(((u * 38 * (1 + j * 0.4) + j * 400) % (W + 1200)) - 600, hz - 140 + j * 60); ctx.scale(5, 0.5); glow(ctx, 0, 0, 220, j % 2 ? ACCL : ACC, 0.3); ctx.restore();
  }
  ctx.restore();
  const layers = [[PATHS.far, mix(BG, ACC, 0.42), hz - 30, 0.15], [PATHS.mid, mix(BG, ACC, 0.28), hz + 15, 0.35],
    [PATHS.near, mix(BG, ACC, 0.12), hz + 95, 0.7], [PATHS.fore, BGD, hz + (LAND ? 170 : 195), 1.3]];
  for (const [path, col, base, k] of layers) {
    ctx.save(); zoomAbout(ctx, Math.exp(Math.log(1.24) * k * p), sx, hz); ctx.translate(-60 - 26 * k * p, base);
    ctx.fillStyle = col; ctx.fill(path); ctx.restore();
  }
  K.dust(ctx, u, 46, 9, 0.6);
  K.bokeh(ctx, u, 7, 14, { alpha: 0.35, speed: 10 });
  K.lowerThird(ctx, u, 4.5, LAND ? 920 : 1410, T_.subline, T_.tagline, { size1: 60, w: LAND ? 980 : S.w });
  hud(ctx, u, t);
}

// ---------------------------------------------------------------- S3 slate   (u 8..10)
const stripes = (ctx, x, y, w, h, alt, phase) => {
  ctx.save(); rrect(ctx, x, y, w, h, 6); ctx.fillStyle = BGD; ctx.fill(); ctx.clip(); ctx.fillStyle = alt;
  const sw = 64;
  for (let sx = -h + phase * sw; sx < w; sx += sw * 2) { ctx.beginPath(); ctx.moveTo(x + sx, y + h); ctx.lineTo(x + sx + sw, y + h); ctx.lineTo(x + sx + sw + h, y); ctx.lineTo(x + sx + h, y); ctx.closePath(); ctx.fill(); }
  ctx.restore(); rrect(ctx, x, y, w, h, 6); ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.stroke();
};
function sSlate(ctx, u, IMG, t) {
  warmBg(ctx, CX, LAND ? 540 : 900, 0.34);
  K.bokeh(ctx, u, 9, 23, { alpha: 0.32, speed: 12 }); K.dust(ctx, u, 22, 4, 0.4);
  ctx.save(); push(ctx, zoomLog(1, 1.06, prog(u, 7.8, 10)), CX, LAND ? 540 : 900); shake(ctx, u, 8, 14);
  const bw = 780, bh = 450, bt = LAND ? 380 : 740, x = CX - bw / 2, st = 70;
  const drop = (1 - springU(u, 7.72, SPRING.bouncy)) * -700, rot = -0.03 + 0.05 * wobble(u - 8, 1.6, 4);
  ctx.translate(CX, bt + 200); ctx.rotate(rot); ctx.translate(-CX, -(bt + 200) + drop);
  ctx.fillStyle = rgba('#000000', 0.3); rrect(ctx, x + 10, bt + 20, bw, bh, 14); ctx.fill();
  const open = -0.5, th = u < 7.82 ? open : u < 8 ? lerp(open, 0, E.inCubic(prog(u, 7.82, 8))) : -0.1 * Math.exp(-(u - 8) * 7) * Math.abs(Math.cos((u - 8) * 14));
  rrect(ctx, x, bt, bw, bh, 12); ctx.fillStyle = BGD; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 8; ctx.stroke();
  stripes(ctx, x, bt - st - 8, bw, st, ACC, 0);
  ctx.save(); ctx.translate(x, bt - st - 14); ctx.rotate(th); stripes(ctx, 0, -st, bw, st, INK, 1); ctx.restore();
  ctx.strokeStyle = INKD; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x, bt + 165); ctx.lineTo(x + bw, bt + 165); ctx.moveTo(x, bt + 305); ctx.lineTo(x + bw, bt + 305); ctx.moveTo(x + bw * 0.5, bt + 165); ctx.lineTo(x + bw * 0.5, bt + 305); ctx.stroke();
  T(ctx, 'PROD.', x + 28, bt + 46, 26, MONO, INKD, 'left', 0.12);
  let lw = 0;
  if (USER.logo) { const lh = 108, lw0 = lh * (USER.logo.width / USER.logo.height), k = Math.min(1, 200 / lw0); lw = lw0 * k + 20; ctx.drawImage(USER.logo, x + bw - 28 - lw0 * k, bt + 24, lw0 * k, lh * k); }
  const bs = fitOne(ctx, T_.brand, SCRIPT, bw - 56 - lw, 135); T(ctx, T_.brand, x + 28, bt + 140, bs, SCRIPT, INK);
  T(ctx, 'SCENE', x + 28, bt + 200, 24, MONO, INKD, 'left', 0.12); T(ctx, '01', x + 28, bt + 285, 92, SCRIPT, INK);
  T(ctx, 'TAKE', x + bw * 0.5 + 28, bt + 200, 24, MONO, INKD, 'left', 0.12); T(ctx, '1', x + bw * 0.5 + 28, bt + 292, 112, SCRIPT, ACC);
  T(ctx, 'NOTE', x + 28, bt + 342, 24, MONO, INKD, 'left', 0.12);
  const ts = fitOne(ctx, T_.tagline, SCRIPT, bw - 56, 80); T(ctx, T_.tagline, x + 28, bt + 420, ts, SCRIPT, INK);
  ctx.restore();
  hud(ctx, u, t);
}

// ---------------------------------------------------------------- S4 benefit polaroids   (u 10..12)
function sPolaroids(ctx, u) {
  warmBg(ctx, 760, 700, 0.3);
  ctx.save(); ctx.globalAlpha = 0.9; ctx.translate(CX, H / 2); ctx.scale(1.25, 1.25); ctx.translate(-CX - 20 * prog(u, 9.5, 12), -H / 2); ctx.drawImage(BD.mid, 0, 0); ctx.restore();
  ctx.fillStyle = rgba(BGD, 0.3); ctx.fillRect(0, 0, W, H);
  K.bokeh(ctx, u, 10, 31, { alpha: 0.3, speed: 14 }); K.dust(ctx, u, 18, 12, 0.35);
  const FL = { stiffness: 250, damping: 19 };
  const cards = LAND ? [[370, 510, -0.07, 9.8, 0], [960, 580, 0.05, 10.5, 1], [1550, 510, -0.04, 11, 2]] : [[282, 480, -0.09, 9.8, 0], [725, 800, 0.08, 10.5, 1], [285, 1135, -0.05, 11, 2]];
  const stk = LAND ? [[610, 250], [1200, 320], [1790, 250]] : [[470, 290], [545, 640], [470, 1300]];
  cards.forEach(([x0, y0, r0, s, i]) => {
    const k = springU(u, s - 0.45, FL);
    if (k <= 0) return;
    const x = lerp(x0 + 900, x0, k) + Math.sin(u * 0.7 + i) * 4, y = lerp(y0 - 260, y0, k), rot = lerp(r0 + 0.8, r0, k) + 0.02 * wobble(u - s, 1.5, 3);
    K.polaroid(ctx, { x, y, w: LAND ? 520 : 390, rot, kind: i, caption: T_.benefits[i], u, push: prog(u, s, s + 2.5), capH: 80, photoRatio: 0.9, capMax: 64 });
  });
  cards.forEach(([x0, y0, r0, s, i]) => K.popSticker(ctx, u, s + 0.5, T_.stickers[(i + 1) % T_.stickers.length], stk[i][0], stk[i][1], 132, r0 * 2 + 0.2, 4));
}

// ---------------------------------------------------------------- S5 proof   (u 12..14.5)
const NUM_Y = LAND ? 450 : 830;
function filmStrip(ctx, u, cy, h, rot) {
  const pitch = 372, off = u * 330, n = 7, span = n * pitch, sprSpan = 62 * 36;
  ctx.save(); ctx.translate(CX, cy); ctx.rotate(rot);
  ctx.fillStyle = mix(BGD, '#000000', 0.55); ctx.fillRect(-1100, -h / 2, 2200, h);
  ctx.fillStyle = rgba(ACCD, 0.6); ctx.fillRect(-1100, -h / 2, 2200, 4); ctx.fillRect(-1100, h / 2 - 4, 2200, 4);
  for (let i = 0; i < n; i++) {
    const fx = -1100 + ((((i * pitch - off) % span) + span) % span), fw = 322, fh = h - 130;
    K.scenePhoto(ctx, i % 3, fx, -fh / 2, fw, fh, u, 0.4);
    ctx.fillStyle = rgba(BGD, 0.25 + 0.3 * hash01(Math.floor(u * 6) + i, 7)); ctx.fillRect(fx, -fh / 2, fw, fh);
  }
  ctx.fillStyle = rgba(mix(INK, BG, 0.12), 0.85);
  for (let k = 0; k < 36; k++) {
    const x = -1100 + ((((k * 62 - off) % sprSpan) + sprSpan) % sprSpan);
    rrect(ctx, x, -h / 2 + 22, 34, 24, 5); ctx.fill(); rrect(ctx, x, h / 2 - 46, 34, 24, 5); ctx.fill();
  }
  ctx.restore();
}
function statNumeral(ctx, u) {
  const s = T_.statValue; if (!s) return;
  const chars = [...s]; ctx.font = F(100, BLACK);
  const dw = ctx.measureText('0').width, cw = chars.map((c) => (/\d/.test(c) ? dw : ctx.measureText(c).width));
  const total100 = cw.reduce((a, b) => a + b, 0), size = Math.min(430, Math.floor((100 * S.w * 0.96) / total100)), sc = size / 100;
  const total = total100 * sc, x0 = CX - total / 2 - 10, base = NUM_Y + size * 0.36, lh = size * 1.1;
  const q = 0.07 * wobble(u - 13, 2.4, 5);
  ctx.save(); ctx.translate(CX, base); ctx.scale(1 + q * 0.5, 1 - q); ctx.translate(-CX, -base);
  glow(ctx, CX, base - size * 0.3, 700, ACC, 0.32 + (u > 13 ? 0.3 * Math.exp(-(u - 13) * 4) : 0));
  const nd = chars.filter((c) => /\d/.test(c)).length; let di = 0, cx = x0;
  chars.forEach((ch, i) => {
    const w = cw[i] * sc, mid = cx + w / 2; cx += w;
    if (/\d/.test(ch)) {
      const k = di++, d = +ch, land = 13 - 0.12 * (nd - 1 - k), pr = E.outCubic(prog(u, 11.4, land)), v = pr * (10 * (k + 2) + d);
      const fl = Math.floor(v), fr = v - fl, flash = 1 - prog(u, land, land + 0.5);
      ctx.save(); clipRect(ctx, mid - w / 2 - 6, base - size * 0.95, w + 12, size * 1.25);
      for (const j of [0, 1]) T(ctx, String((fl + j) % 10), mid, base + (j - fr) * lh, size, BLACK, u > land && flash > 0 ? mix(INK, ACCL, flash) : INK, 'center');
      ctx.restore();
    } else {
      const k = u < 12.9 ? 0.25 : springU(u, 12.9, SPRING.bouncy);
      ctx.save(); ctx.translate(mid, base - size * 0.3); ctx.scale(Math.max(0, k), Math.max(0, k)); T(ctx, ch, 0, size * 0.3, size, BLACK, ACC, 'center'); ctx.restore();
    }
  });
  ctx.restore();
}
function sProof(ctx, u) {
  warmBg(ctx, CX, NUM_Y, 0.22);
  ctx.save(); push(ctx, zoomLog(1, 1.04, prog(u, 11.5, 14.5)), CX, NUM_Y); shake(ctx, u, 13, 10);
  ctx.save(); ctx.globalAlpha *= 0.55; filmStrip(ctx, u, NUM_Y, 560, -0.06); ctx.restore();
  ctx.fillStyle = rgba(BGD, 0.35); ctx.fillRect(0, 0, W, H);
  K.dust(ctx, u, 30, 17, 0.5);
  statNumeral(ctx, u);
  K.confetti(ctx, u, 13, CX, NUM_Y, 80, 21);
  K.flare(ctx, u, 12.9, 0.8, NUM_Y, 1, 1);
  ctx.restore();
  K.flare(ctx, u, 14.0, 0.9, LAND ? 420 : 760, 0.9, 1);
  K.lowerThird(ctx, u, 13.5, LAND ? 930 : 1300, T_.statLabel, '', { size1: 70, w: LAND ? 980 : S.w });
}

// ---------------------------------------------------------------- backdrop for shots 6-7 (user image, or a generated sunset), pre-rendered at 3 focus levels
const BD = {};
function sunset(c) {
  const hz = LAND ? 740 : 1230, g = c.createLinearGradient(0, 0, 0, hz);
  g.addColorStop(0, BGD); g.addColorStop(0.4, mix(BG, ACC, 0.26)); g.addColorStop(0.8, mix(ACC, BG, 0.4)); g.addColorStop(1, ACC);
  c.fillStyle = g; c.fillRect(0, 0, W, hz);
  const sg = c.createLinearGradient(0, hz, 0, H); sg.addColorStop(0, mix(ACC, BG, 0.45)); sg.addColorStop(1, BGD); c.fillStyle = sg; c.fillRect(0, hz, W, H - hz);
  glow(c, CX, hz - 20, 900, ACCL, 0.7); disc(c, CX, hz - 30, 130, mix(ACCL, INK, 0.45));
  for (let i = 0; i < 40; i++) { const y = hz + 10 + i * i * 0.28 + 4, w = 60 + i * 12 * (0.6 + hash01(i, 3)); c.fillStyle = rgba(ACCL, Math.max(0, 0.55 - i * 0.012)); c.fillRect(CX - w / 2 + (hash01(i, 4) - 0.5) * 60, y, w, 2 + i * 0.22); }
  for (let i = 0; i < 7; i++) { c.save(); c.translate(hash01(i, 8) * W, (300 + i * 120) * (LAND ? 0.58 : 1)); c.scale(6, 0.4); glow(c, 0, 0, 120, i % 2 ? INK : ACCL, 0.14); c.restore(); }
}
function buildBackdrop(IMG) {
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const sharp = mk(), sx = sharp.getContext('2d'); sx.fillStyle = BGD; sx.fillRect(0, 0, W, H);
  if (IMG.image) M.cover(sx, IMG.image, 0, 0, W, H, { fx: 0.5, fy: 0.5, zoom: 1 }); else sunset(sx);
  const lvl = (px) => { const c = mk(), x = c.getContext('2d'); x.fillStyle = BGD; x.fillRect(0, 0, W, H); x.filter = `blur(${px}px)`; x.save(); zoomAbout(x, 1.08, CX, H / 2); x.drawImage(sharp, 0, 0); x.restore(); return c; };
  BD.sharp = sharp; BD.mid = lvl(14); BD.soft = lvl(38);
}
function backdrop(ctx, u, dim) {
  const p = prog(u, 14, 20), b = 1 - E.outCubic(prog(u, 14.2, 15.5));
  ctx.save(); zoomAbout(ctx, 1.1 + 0.08 * p, CX - 30 * p, H * 0.55); ctx.translate(-20 * p, 0);
  ctx.drawImage(BD.sharp, 0, 0);
  ctx.globalAlpha = clamp(b * 2); ctx.drawImage(BD.mid, 0, 0);
  ctx.globalAlpha = clamp(b * 2 - 1); ctx.drawImage(BD.soft, 0, 0);
  ctx.restore();
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, rgba(BGD, Math.min(1, 0.45 + dim))); g.addColorStop(1, rgba(BGD, Math.min(1, 0.75 + dim * 0.4)));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}
function stickersFloat(ctx, u, layer, am = 1) {
  for (let i = 0; i < 9; i++) {
    const z = i % 3;                                            // 0 far, 1 mid (in focus), 2 near
    if (layer === 'back' ? z === 2 : z !== 2) continue;
    const lvl = z === 0 ? 1 : z === 1 ? 0 : 2, size = [110, 170, 270][z];
    const r1 = hash01(i, 51), r2 = hash01(i, 52), margin = size * 0.5 + 8;
    const x = S.x + margin + r1 * (S.w - 2 * margin) + Math.sin(u * 1.3 + i) * 24;
    let ty = z === 2 ? (i % 2 ? 380 + r2 * 200 : 1180 + r2 * 240) : 340 + r2 * 1050;
    if (ty > 700 && ty < 1060) ty = ty < 880 ? ty - 330 : ty + 280;
    if (LAND) ty *= 0.6;   // keep the hook word's band clear
    const st = 13.9 + hash01(i, 53) * 0.35, y = lerp(H + 260, ty, E.outCubic(prog(u, st, st + 1.9))) - 18 * Math.max(0, u - 15.5) * hash01(i, 54);
    K.drawSprite(ctx, T_.stickers[i % T_.stickers.length], lvl, x, y, size, Math.sin(u * 0.9 + i) * 0.3, am * (z === 2 ? 0.85 : 1));
  }
}

// ---------------------------------------------------------------- S6 bokeh burst   (u 14.5..15.75)
function sBokeh(ctx, u) {
  backdrop(ctx, u, 0);
  K.bokeh(ctx, u, 22, 41, { alpha: 0.7, speed: 30 });
  stickersFloat(ctx, u, 'back');
  const word = lastWord, fam = SERIFI, size = fitOne(ctx, word, fam, S.w, LAND ? 440 : 400), p = E.outCubic(prog(u, 14.3, 15.2));
  const cx = S.x + S.w / 2, cy = LAND ? 500 : 880;
  K.ticket(ctx, lerp(LAND ? 1800 : 900, LAND ? 1530 : 700, E.outCubic(prog(u, 14.2, 15.4))), lerp(LAND ? 1250 : 1700, LAND ? 850 : 1320, E.outCubic(prog(u, 14.2, 15.6))), 440, -0.14, 'ADMIT ONE', T_.brand);
  glow(ctx, cx, cy, 700, ACC, 0.3);
  ctx.save(); ctx.translate(cx, cy); ctx.scale(1, 0.32); glow(ctx, 0, 0, 640, BGD, 0.8 * p); ctx.restore();
  ctx.save(); ctx.translate(cx, cy); ctx.scale(1.3 - 0.3 * p, 1.3 - 0.3 * p); ctx.translate(-cx, -cy);
  if (p < 0.98) ctx.filter = `blur(${(26 * (1 - p)).toFixed(1)}px)`;
  T(ctx, word, cx, cy + size * 0.3, size, fam, ACC, 'center'); ctx.restore();
  stickersFloat(ctx, u, 'front');
  K.flare(ctx, u, 14.0, 0.9, LAND ? 420 : 760, 0.9, 1);
  K.flare(ctx, u, 15.45, 0.75, LAND ? 600 : 1000, 1, -1);
}

// ---------------------------------------------------------------- S7 polaroid modal   (u 15.75..20)
function modalLayout(ctx) {
  const w = LAND ? 760 : 700, m = w * 0.055, pw = w - 2 * m, ph = pw * 0.88, capH = 140, ch = m + ph + capH;
  const body = fitWrap(ctx, T_.modalBody, SERIFI, 780, LAND ? 260 : 165, LAND ? 60 : 44, { lineH: 1.22, maxLines: 3 });
  const bh = body.lines.length * body.size * body.lineH;
  const chipTxt = fitOne(ctx, T_.modalButton, SERIF, 560, 46);
  ctx.font = F(chipTxt, SERIF); const chipW = Math.min(700, ctx.measureText(T_.modalButton).width + 120), chipH = 100;
  if (LAND) {   // polaroid on the left, words and button on the right
    const block = bh + 50 + chipH + 22 + 40, ty = H / 2 - block / 2;
    return { w, ch, px: 560, tx: 1360, cy: H / 2, body, bodyY: ty, chipTxt, chipW, chipH, chipCy: ty + bh + 50 + chipH / 2, dismissY: ty + bh + 50 + chipH + 22 + 34 };
  }
  const GAP = 70, total = ch + GAP + bh + 40 + chipH + 22 + 40, top = S.y + Math.max(0, (S.h - total) / 2) + 10;
  return { w, ch, px: CX, tx: CX, cy: top + ch / 2, body, bodyY: top + ch + GAP, chipTxt, chipW, chipH, chipCy: top + ch + GAP + bh + 40 + chipH / 2, dismissY: top + ch + GAP + bh + 40 + chipH + 22 + 34 };
}
function sModal(ctx, u) {
  const L = modalLayout(ctx);
  backdrop(ctx, u, 0.12);
  K.bokeh(ctx, u, 14, 44, { alpha: 0.4, speed: 22 }); stickersFloat(ctx, u, 'back', 0.3);
  K.flare(ctx, u, 15.45, 0.75, LAND ? 600 : 1000, 1, -1);
  ctx.save(); push(ctx, zoomLog(1, 1.04, prog(u, 16, 20)), CX, H * 0.48);
  const drop = (1 - springU(u, 15.7, SPRING.bouncy)) * -1500, rot = -0.035 + 0.05 * wobble(u - 16, 1.8, 3.2);
  ctx.save(); ctx.translate(0, drop);
  K.polaroid(ctx, { x: L.px, y: L.cy, w: L.w, rot, kind: 1, caption: T_.modalTitle, u, push: prog(u, 15.7, 20), capH: 140, photoRatio: 0.88, capMax: 96 });
  ctx.restore();
  const bp = smooth(u, 16.4, 16.9, E.outQuint);
  if (bp > 0) {
    ctx.save(); ctx.globalAlpha *= bp; ctx.translate(0, (1 - bp) * 30);
    let y = L.bodyY + L.body.size * 0.9;
    for (const ln of L.body.lines) { T(ctx, ln, L.tx, y, L.body.size, SERIFI, INK, 'center'); y += L.body.size * L.body.lineH; }
    ctx.restore();
  }
  const press = u > 18.5 ? Math.exp(-(u - 18.5) * 6) : 0, ck = springU(u, 17, SPRING.bouncy);
  if (ck > 0) {
    const sc = ck * (1 - 0.08 * Math.min(1, press * 1.6));
    ctx.save(); ctx.translate(L.tx, L.chipCy); ctx.scale(sc, sc);
    glow(ctx, 0, 0, 380, ACC, 0.22 + 0.4 * press);
    rrect(ctx, -L.chipW / 2, -L.chipH / 2, L.chipW, L.chipH, L.chipH / 2); ctx.fillStyle = mix(ACC, INK, 0.55 * press); ctx.fill();
    T(ctx, T_.modalButton, 0, L.chipTxt * 0.32, L.chipTxt, SERIF, BGD, 'center'); ctx.restore();
  }
  const dk = smooth(u, 17.4, 17.9, E.outQuad);
  if (dk > 0 && T_.modalDismiss) {
    ctx.save(); ctx.globalAlpha *= dk; const ds = fitOne(ctx, T_.modalDismiss, MONO, 400, 34, 0.06);
    T(ctx, T_.modalDismiss, L.tx, L.dismissY, ds, MONO, INKD, 'center', 0.06);
    ctx.font = F(ds, MONO); const dw = ctx.measureText(T_.modalDismiss).width; ctx.fillStyle = INKD; ctx.fillRect(L.tx - dw / 2, L.dismissY + 8, dw, 2); ctx.restore();
  }
  // touch: arcs in, presses at 18.5, ripple
  const tp = E.inOutCubic(prog(u, 17.85, 18.45)), tx0 = S.x + S.w - 20, ty0 = LAND ? 1030 : 1450, tx1 = L.tx + L.chipW * 0.18, ty1 = L.chipCy + 14, cxq = LAND ? 1720 : 930, cyq = LAND ? 900 : 1330;
  const bx = (1 - tp) ** 2 * tx0 + 2 * (1 - tp) * tp * cxq + tp * tp * tx1, by = (1 - tp) ** 2 * ty0 + 2 * (1 - tp) * tp * cyq + tp * tp * ty1;
  const ta = smooth(u, 17.8, 18.0) * (1 - smooth(u, 19.1, 19.5));
  if (ta > 0) {
    const ts = u >= 18.5 ? 1 - 0.22 * Math.min(1, press * 1.4) : 1;
    ctx.save(); ctx.globalAlpha *= ta; ctx.translate(bx, by); ctx.scale(ts, ts);
    disc(ctx, 0, 0, 54, rgba(INK, 0.28)); ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, 54, 0, TAU); ctx.stroke(); disc(ctx, 0, 0, 20, INK); ctx.restore();
  }
  for (const [dl, R, col, lw] of [[0, 280, ACCL, 6], [0.18, 200, INK, 4]]) {
    const rp = prog(u, 18.5 + dl, 19.4 + dl);
    if (rp > 0 && rp < 1) { ctx.save(); ctx.globalAlpha *= (1 - rp) ** 1.4; ctx.strokeStyle = col; ctx.lineWidth = lw * (1 - rp) + 1; ctx.beginPath(); ctx.arc(tx1, ty1, R * E.outCubic(rp), 0, TAU); ctx.stroke(); ctx.restore(); }
  }
  ctx.restore();
}

// ---------------------------------------------------------------- S8 end title card   (u 20..24)
function sEnd(ctx, u) {
  warmBg(ctx, CX, LAND ? 580 : 1050, 0.3, 1700);
  glow(ctx, CX, LAND ? 560 : 1000, 800, ACC, 0.28);   K.bokeh(ctx, u, 8, 61, { alpha: 0.16, speed: 5 }); K.dust(ctx, u, 16, 8, 0.3);
  ctx.save(); push(ctx, zoomLog(1, 1.05, prog(u, 19.8, 24)), CX, H * 0.5);
  let y = LAND ? 110 : 340;
  if (USER.logo) {
    const lh = 104, lw = lh * (USER.logo.width / USER.logo.height), k = Math.min(1, 380 / lw), a = smooth(u, 19.7, 20.2);
    ctx.save(); ctx.globalAlpha *= a; ctx.drawImage(USER.logo, S.x, y, lw * k, lh * k); ctx.restore(); y += lh * k + 40;
  } else y += 70;
  const ca = smooth(u, 19.85, 20.45, E.outQuint);
  if (ca > 0) {
    const cs = fitOne(ctx, T_.credit, MONO, S.w, 34, 0.16);
    ctx.save(); ctx.globalAlpha *= ca; ctx.translate((1 - ca) * -50, 0); T(ctx, T_.credit, S.x, y + 40, cs, MONO, ACC, 'left', 0.16);
    ctx.fillStyle = INK; ctx.fillRect(S.x, y + 66, S.w * smooth(u, 20.0, 20.8, E.outExpo), 3); ctx.restore();
  }
  y += 110;
  const fit = fitWrap(ctx, T_.cta, SERIF, S.w, LAND ? 440 : 520, LAND ? 220 : 200, { lineH: 1.0, maxLines: LAND ? 2 : 4 }), nw = T_.cta.split(' ').length, ly0 = y; let wi = 0;
  fit.lines.forEach((ln, li) => {
    let x = S.x; const by = ly0 + fit.size * 0.82 + li * fit.size * fit.lineH;
    ln.split(' ').forEach((w) => {
      const fam = styleOf(wi, nw), col = wi === nw - 1 ? ACC : INK, st = 21 + wi * 0.18, k = E.outQuint(prog(u, st - 0.1, st + 0.55));
      wi++;
      ctx.font = F(fit.size, fam); const ww = ctx.measureText(w).width, sp = ctx.measureText(' ').width;
      if (k > 0) { ctx.save(); ctx.globalAlpha *= clamp(k * 1.5); if (k < 0.97) ctx.filter = `blur(${(12 * (1 - k)).toFixed(1)}px)`; ctx.translate(0, (1 - k) * 50); T(ctx, w, x, by, fit.size, fam, col); ctx.restore(); }
      x += ww + sp;
    });
  });
  y = ly0 + fit.lines.length * fit.size * fit.lineH + 70;
  const ha = smooth(u, 21.4, 21.9, E.outQuint), hs = fitOne(ctx, T_.handle, MONO, S.w, 46, 0.04);
  if (ha > 0 && T_.handle) {
    ctx.save(); ctx.globalAlpha *= ha; ctx.translate(0, (1 - ha) * 24); T(ctx, T_.handle, S.x, y + hs, hs, MONO, INK, 'left', 0.04);
    ctx.font = F(hs, MONO); ctx.fillStyle = ACC; ctx.fillRect(S.x, y + hs + 14, ctx.measureText(T_.handle).width * smooth(u, 21.6, 22.4, E.outExpo), 4); ctx.restore();
  }
  y += hs + 60;
  const tk = springU(u, 21.6, SPRING.bouncy), ty = LAND ? 830 : Math.min(1370, Math.max(y + 130, 1250));
  if (tk > 0) K.ticket(ctx, LAND ? W - 440 : CX + 20, ty, 520, -0.07, 'ADMIT ONE', T_.brand, tk, tk);
  ctx.restore();
  if (u < 20.45) { ctx.save(); ctx.globalAlpha *= 0.55 * (1 - prog(u, 20, 20.45)); sModal(ctx, u); ctx.restore(); }
}

// ---------------------------------------------------------------- shots + transitions
const SHOTS = [
  { a: 0, fn: sCold }, { a: 4, fn: sGolden }, { a: 8, fn: sSlate },
  { a: 10, fn: sPolaroids, enter: { kind: 'whip', dir: 'L', d: 0.3 } },
  { a: 12, fn: sProof, enter: { kind: 'whip', dir: 'U', d: 0.3 } },
  { a: 14.5, fn: sBokeh }, { a: 15.75, fn: sModal }, { a: 20, fn: sEnd },
];
const startOf = (s) => s.a - (s.enter ? s.enter.d : 0);
function draw(ctx, u, t, IMG) {
  let cur = 0;
  SHOTS.forEach((s, i) => { if (u >= startOf(s)) cur = i; });
  const s = SHOTS[cur], one = (sh, dx, dy) => { ctx.save(); ctx.beginPath(); ctx.rect(dx, dy, W, H); ctx.clip(); ctx.translate(dx, dy); sh.fn(ctx, u, IMG, t); ctx.restore(); };
  if (s.enter && s.enter.kind === 'whip' && u < s.a) {
    const p = E.inOutCubic(prog(u, startOf(s), s.a)), prev = SHOTS[cur - 1];
    if (s.enter.dir === 'L') { one(prev, -p * W, 0); one(s, (1 - p) * W, 0); } else { one(prev, 0, -p * H); one(s, 0, (1 - p) * H); }
  } else one(s, 0, 0);
}

// ---------------------------------------------------------------- post: gate flicker, light leaks, vignette, grain, dust + scratches, letterbox
const LEAKS = [[0, 0.5, 0.6, W, H * 0.12, 1500], [4, 0.6, 0.5, 0, H * 0.45, 1600], [8, 0.3, 0.35, W, H * 0.8, 1200], [10, 0.28, 0.3, 0, H * 0.3, 1200],
  [12, 0.3, 0.3, W, H * 0.6, 1200], [14.5, 0.42, 0.4, 0, H * 0.55, 1400], [16, 0.36, 0.4, W, H * 0.4, 1300], [20, 0.45, 0.6, W / 2, H * 0.5, 2000, 18.9]];
let GRAIN = null, VIG = null;
function initPost() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'), id = x.createImageData(512, 512), r = M.mulberry32(77);
  for (let i = 0; i < 512 * 512; i++) { const v = r(), o = i * 4, light = v < 0.5; id.data[o] = id.data[o + 1] = id.data[o + 2] = light ? 255 : 0; id.data[o + 3] = Math.abs(v - 0.5) * 2 * 46; }
  x.putImageData(id, 0, 0); GRAIN = c;
  const v = document.createElement('canvas'); v.width = W; v.height = H; const vx = v.getContext('2d'), g = vx.createRadialGradient(W / 2, H / 2, (LAND ? W : H) * 0.28, W / 2, H / 2, (LAND ? W : H) * (LAND ? 0.68 : 0.78));
  g.addColorStop(0, rgba(BGD, 0)); g.addColorStop(1, rgba(BGD, 0.72)); vx.fillStyle = g; vx.fillRect(0, 0, W, H); VIG = v;
}
function post(ctx, u, t) {
  const fi = Math.round(t * FPS);
  ctx.fillStyle = rgba('#000000', 0.045 * Math.max(0, M.noise1(fi * 0.8, 4) + 0.15)); ctx.fillRect(0, 0, W, H);
  if (hash01(fi, 31) < 0.06) { ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = rgba(ACCL, 0.05); ctx.fillRect(0, 0, W, H); ctx.restore(); }
  ctx.save(); ctx.globalCompositeOperation = 'screen';
  for (const [b, pk, dc, x, y, R, rs] of LEAKS) {
    let a; if (u < b) { if (rs === undefined) continue; a = pk * E.inQuad(prog(u, rs, b)); } else a = pk * Math.exp(-(u - b) / dc);
    if (a < 0.01) continue;
    const g = ctx.createRadialGradient(x, y, 0, x, y, R);
    g.addColorStop(0, rgba(ACCL, a)); g.addColorStop(0.3, rgba(ACC, a * 0.75)); g.addColorStop(0.65, rgba(ACCD, a * 0.35)); g.addColorStop(1, rgba(ACCD, 0));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
  ctx.drawImage(VIG, 0, 0);
  const ox = Math.floor(hash01(fi, 3) * 512), oy = Math.floor(hash01(fi, 4) * 512), gs = 1.7, tw = 512 * gs;
  for (let y = -oy * gs; y < H; y += tw) for (let x = -ox * gs; x < W; x += tw) ctx.drawImage(GRAIN, x, y, tw, tw);
  for (let k = 0; k < 7; k++) if (hash01(fi, 10 + k) < 0.4) {
    const x = hash01(fi, 40 + k) * W, y = hash01(fi, 50 + k) * H, r = 1.5 + hash01(fi, 60 + k) * 4.5;
    ctx.fillStyle = k % 2 ? rgba(INK, 0.4) : rgba('#000000', 0.5); ctx.beginPath(); ctx.ellipse(x, y, r, r * (0.5 + hash01(fi, 70 + k)), hash01(fi, 80 + k) * 3, 0, TAU); ctx.fill();
  }
  if (hash01(Math.floor(fi / 2), 77) < 0.07) { ctx.fillStyle = rgba(INK, 0.2); ctx.fillRect(hash01(fi, 78) * W, hash01(fi, 79) * H * 0.5, 2, 400 + hash01(fi, 81) * 1000); }
  const bar = (LAND ? 40 : 46) + 170 * (1 - E.outCubic(prog(u, -0.6, 1.2)));
  ctx.fillStyle = BGD; ctx.fillRect(0, 0, W, bar); ctx.fillRect(0, H - bar, W, bar);
}

// ---------------------------------------------------------------- go
const images = {};
if (T_.logo) images.logo = T_.logo;
if (T_.image) images.image = T_.image;
M.film({
  draw, post, hits: HITS, images, shutter: 0.5,
  fonts: [F(100, SERIF), F(100, SERIFI), F(100, BLACK), F(100, SCRIPT), F(100, MONO)],
  init: async (ctx, IMG) => { K.setUser(IMG); initPost(); buildBackdrop(IMG); },
  samples: (t) => (M.U(t) > 21.7 ? 3 : 6),
});
