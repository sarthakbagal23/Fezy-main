// COLLAGE — "Paper Collage" ("Here's the thing…").
// Torn-paper documentary collage: cream stock, halftone cutouts, tape, pins, red marker and string.
import { DISPLAY, UI, TAU, E, prog, lerp, clamp, springU, SPRING, font, layout, fitSize, rrect, cover, mix, hexA, mulberry32, hash01, outText, text, disc, scrim, spark } from './_kit.js';

export const meta = {
  id: 'collage', name: 'Paper Collage', opener: "Here's the thing…",
  palette: { bg: '#EDE6D6', ink: '#1B1A17', accent: '#E23D28' },
  blurb: 'Torn paper, halftone cutouts, tape, red string and marker notes.',
};

const CX = 505, PAPER = '#FBF6EA', PAPER2 = '#F3EAD6', KRAFT = '#C9A46E', COBALT = '#2C4EA6', MUSTARD = '#F4B63A', TEAL = '#1E8B88', PINK = '#F2A7B4';
let GRAIN = null, WORLD = null, WX = null;

// ---------------------------------------------------------------- paper helpers
function tornPath(ctx, x, y, w, h, seed, amp = 7) {
  const nx = Math.max(3, Math.round(w / 38)), ny = Math.max(3, Math.round(h / 38)), pts = [];
  for (let i = 0; i < nx; i++) pts.push([x + (w * i) / nx, y + (hash01(i + seed * 13, 1) - 0.5) * 2 * amp]);
  for (let i = 0; i < ny; i++) pts.push([x + w + (hash01(i + seed * 17, 2) - 0.5) * 2 * amp, y + (h * i) / ny]);
  for (let i = 0; i < nx; i++) pts.push([x + w - (w * i) / nx, y + h + (hash01(i + seed * 19, 3) - 0.5) * 2 * amp]);
  for (let i = 0; i < ny; i++) pts.push([x + (hash01(i + seed * 23, 4) - 0.5) * 2 * amp, y + h - (h * i) / ny]);
  ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath();
}
// A torn paper piece with drop shadow and optional white scissor rim. (x,y,w,h) in current ctx space.
function piece(ctx, x, y, w, h, fill, seed, o = {}) {
  const { amp = 6, shadow = 0.26, rim = 0, blur = 16, oy = 8, rot = 0 } = o;
  ctx.save();
  if (rot) { const cx = x + w / 2, cy = y + h / 2; ctx.translate(cx, cy); ctx.rotate(rot); ctx.translate(-cx, -cy); }
  ctx.save(); ctx.shadowColor = `rgba(40,28,12,${shadow})`; ctx.shadowBlur = blur; ctx.shadowOffsetY = oy;
  if (rim) { tornPath(ctx, x - rim, y - rim, w + rim * 2, h + rim * 2, seed + 5, amp); ctx.fillStyle = '#FFFDF6'; ctx.fill(); }
  ctx.shadowColor = 'rgba(40,28,12,0)';
  tornPath(ctx, x, y, w, h, seed, amp); ctx.fillStyle = fill; ctx.fill();
  ctx.restore(); ctx.restore();
}
function dots(ctx, x, y, w, h, color, alpha, gap = 15, r = 2.8) {
  ctx.save(); ctx.globalAlpha *= alpha; ctx.fillStyle = color; ctx.beginPath();
  for (let yy = y, row = 0; yy < y + h; yy += gap, row++) for (let xx = x + (row % 2 ? gap / 2 : 0); xx < x + w; xx += gap) { ctx.moveTo(xx + r, yy); ctx.arc(xx, yy, r, 0, TAU); }
  ctx.fill(); ctx.restore();
}
function tape(ctx, cx, cy, w, h, rot = 0) {
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot); ctx.globalAlpha *= 0.82; ctx.fillStyle = '#D8BE86';
  ctx.beginPath(); ctx.moveTo(-w / 2, -h / 2); ctx.lineTo(w / 2, -h / 2);
  for (let i = 0; i < 3; i++) ctx.lineTo(w / 2 + (i % 2 ? 5 : -3), -h / 2 + h * (i + 0.5) / 3);
  ctx.lineTo(w / 2, h / 2); ctx.lineTo(-w / 2, h / 2);
  for (let i = 0; i < 3; i++) ctx.lineTo(-w / 2 + (i % 2 ? -5 : 3), h / 2 - h * (i + 0.5) / 3);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(-w / 2 + 4, -h / 2 + 3, w - 8, 4); ctx.restore();
}
function pin(ctx, x, y, color, r = 13) {
  ctx.fillStyle = 'rgba(30,20,10,0.3)'; ctx.beginPath(); ctx.ellipse(x + 4, y + 6, r, r * 0.6, 0, 0, TAU); ctx.fill();
  disc(ctx, x, y, r, color); disc(ctx, x - r * 0.3, y - r * 0.3, r * 0.3, 'rgba(255,255,255,0.5)');
}
function linePts(x1, y1, x2, y2, n = 26, wob = 4, seed = 1) {
  const a = [];
  for (let i = 0; i <= n; i++) { const p = i / n, nx = -(y2 - y1), ny = x2 - x1, len = Math.hypot(nx, ny) || 1; a.push([lerp(x1, x2, p) + (nx / len) * Math.sin(p * 9 + seed) * wob, lerp(y1, y2, p) + (ny / len) * Math.sin(p * 9 + seed) * wob]); }
  return a;
}
function ringPts(cx, cy, rx, ry, n = 34, seed = 2) {
  const a = [];
  for (let i = 0; i <= n; i++) { const t = (i / n) * TAU - 1.9, w = 1 + 0.035 * Math.sin(t * 3 + seed); a.push([cx + Math.cos(t) * rx * w, cy + Math.sin(t) * ry * w]); }
  return a;
}
function marker(ctx, pts, p, color, lw = 13) {
  if (p <= 0.01) return;
  const n = Math.max(1, Math.ceil((pts.length - 1) * clamp(p)));
  ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.globalAlpha *= 0.9;
  ctx.beginPath(); for (let i = 0; i <= n; i++) { const q = pts[i]; if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); } ctx.stroke(); ctx.restore();
}
const K_C_INK = '#1B1A17';

function person(ctx, x, feet, sc, shirt, skin, mood, bob = 0, o = {}) {
  const { raise = 0, hat = false, apron = false, tilt = 0 } = o;
  ctx.save(); ctx.translate(x, feet + bob); ctx.scale(sc, sc);
  ctx.fillStyle = 'rgba(40,28,12,0.24)'; ctx.beginPath(); ctx.ellipse(0, 2, 44, 10, 0, 0, TAU); ctx.fill();
  // legs
  ctx.fillStyle = K_C_INK; ctx.beginPath(); ctx.roundRect(-18, -36, 14, 38, 6); ctx.roundRect(4, -36, 14, 38, 6); ctx.fill();
  // arms: paper strips with scissor-cut hands; raise 0 = down, 1 = up cheering
  for (const s of [-1, 1]) {
    const ax = s * lerp(40, 46, raise), ay = lerp(-38, -142, raise) + 6 * Math.sin(raise * 8 + s);
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#FFFDF6'; ctx.lineWidth = 16; ctx.beginPath(); ctx.moveTo(s * 25, -88); ctx.lineTo(ax, ay); ctx.stroke();
    ctx.strokeStyle = shirt; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(s * 25, -88); ctx.lineTo(ax, ay); ctx.stroke();
    disc(ctx, ax, ay, 9, '#FFFDF6'); disc(ctx, ax, ay, 6.6, skin);
    ctx.strokeStyle = hexA(K_C_INK, 0.75); ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(ax, ay, 6.6, 0, TAU); ctx.stroke();
  }
  // body cut-out with a scissor rim
  ctx.save(); ctx.rotate(tilt);
  ctx.beginPath(); ctx.moveTo(-32, -2); ctx.quadraticCurveTo(-36, -88, -22, -102); ctx.lineTo(22, -102); ctx.quadraticCurveTo(36, -88, 32, -2); ctx.closePath();
  ctx.strokeStyle = '#FFFDF6'; ctx.lineWidth = 9; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.fillStyle = shirt; ctx.fill(); ctx.strokeStyle = hexA(K_C_INK, 0.8); ctx.lineWidth = 3.2; ctx.stroke();
  if (apron) {
    ctx.fillStyle = '#FFF9EC'; ctx.beginPath(); ctx.moveTo(-14, -86); ctx.lineTo(14, -86); ctx.lineTo(19, -8); ctx.lineTo(-19, -8); ctx.closePath(); ctx.fill(); ctx.strokeStyle = hexA(K_C_INK, 0.75); ctx.lineWidth = 3; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-12, -86); ctx.lineTo(-15, -98); ctx.moveTo(12, -86); ctx.lineTo(15, -98); ctx.stroke();
  }
  ctx.restore();
  // head with paper rim
  disc(ctx, 0, -128, 32, '#FFFDF6'); disc(ctx, 0, -129, 27.5, skin);
  ctx.strokeStyle = hexA(K_C_INK, 0.8); ctx.lineWidth = 3.2; ctx.beginPath(); ctx.arc(0, -129, 27.5, 0, TAU); ctx.stroke();
  if (hat === 'chef') {
    ctx.fillStyle = '#FFFDF6'; ctx.strokeStyle = K_C_INK; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.roundRect(-24, -170, 48, 26, [10, 10, 4, 4]); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(-16, -168, 13, 0, TAU); ctx.arc(0, -176, 15, 0, TAU); ctx.arc(16, -168, 13, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(-16, -168, 13, Math.PI * 0.05, Math.PI * 1.15); ctx.stroke(); ctx.beginPath(); ctx.arc(16, -168, 13, -Math.PI * 0.15, Math.PI * 0.95); ctx.stroke(); ctx.beginPath(); ctx.arc(0, -176, 15, Math.PI * 0.9, Math.PI * 2.1); ctx.stroke();
  } else {
    ctx.fillStyle = hat === true ? KRAFT : K_C_INK;
    ctx.beginPath(); ctx.ellipse(0, -146, 28, 15, 0, Math.PI, TAU); ctx.lineTo(26, -140); ctx.quadraticCurveTo(0, -150, -26, -140); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = K_C_INK; ctx.beginPath(); ctx.arc(-9, -132, 3.4, 0, TAU); ctx.arc(9, -132, 3.4, 0, TAU); ctx.fill();
  ctx.strokeStyle = K_C_INK; ctx.lineWidth = 3.2; ctx.beginPath(); if (mood > 0) ctx.arc(0, -123, 9, 0.2, Math.PI - 0.2); else ctx.arc(0, -114, 8, Math.PI + 0.25, TAU - 0.25); ctx.stroke();
  if (mood > 0) { disc(ctx, -16, -121, 4.6, 'rgba(226,61,40,0.32)'); disc(ctx, 16, -121, 4.6, 'rgba(226,61,40,0.32)'); }
  ctx.restore();
}

// ---------------------------------------------------------------- scene
function scene(ctx, s, K, im) {
  const { u, t, turn } = s, { W, H, ACC } = K;
  const lit = clamp(E.outCubic(prog(turn, 0, 0.8)));
  const WL = (d) => clamp(E.outCubic(prog(turn, d, d + 0.36)));
  // warm desk under a lamp, with wood grain
  const dg = ctx.createRadialGradient(100, 200, 30, 360, 560, 1500);
  dg.addColorStop(0, mix('#3b2c1f', '#5a3a1e', lit * 0.5)); dg.addColorStop(0.5, '#2a2119'); dg.addColorStop(1, '#15100c');
  ctx.fillStyle = dg; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.strokeStyle = hexA('#0e0a07', 0.5); ctx.lineWidth = 3;
  for (let i = 0; i < 9; i++) { const yy = 60 + i * 230 + (i % 2) * 24; ctx.beginPath(); ctx.moveTo(-20, yy); ctx.bezierCurveTo(300, yy + 16, 760, yy - 18, 1100, yy + 8); ctx.stroke(); }
  ctx.restore();
  // big cream sheet (torn), shaded and ruled like a pinboard page
  piece(ctx, 26, 120, 1028, 1700, PAPER, 3, { amp: 9, shadow: 0.24, blur: 28, oy: 14 });
  ctx.save(); tornPath(ctx, 26, 120, 1028, 1700, 3, 9); ctx.clip();
  const sg = ctx.createLinearGradient(0, 120, 0, 1820);
  sg.addColorStop(0, hexA('#FFF9EA', 0.7)); sg.addColorStop(0.42, hexA('#FFF6E4', 0.12)); sg.addColorStop(1, hexA('#7a5630', 0.16 + 0.1 * lit));
  ctx.fillStyle = sg; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = hexA('#8a6a44', 0.09); ctx.lineWidth = 2;
  for (let yy = 268; yy < 1800; yy += 74) { ctx.beginPath(); ctx.moveTo(70, yy); ctx.lineTo(1010, yy + 4); ctx.stroke(); }
  ctx.strokeStyle = hexA('#6b4a2a', 0.12); ctx.lineWidth = 12; ctx.beginPath(); ctx.arc(902, 1610, 90, 0.4, 5.4); ctx.stroke();
  if (lit > 0.02) { const wg = ctx.createRadialGradient(500, 1170, 60, 500, 1170, 820); wg.addColorStop(0, hexA('#FFD37A', 0.26 * lit)); wg.addColorStop(0.55, hexA('#FFB65A', 0.1 * lit)); wg.addColorStop(1, hexA('#FFB65A', 0)); ctx.fillStyle = wg; ctx.fillRect(0, 0, W, H); }
  ctx.restore();
  // corner scraps: kraft, teal, and a taped kraft corner top-right
  piece(ctx, -70, 1330, 420, 620, KRAFT, 8, { amp: 9, rot: 0.05, shadow: 0.22 });
  piece(ctx, 800, 1560, 340, 420, '#DCE6DF', 9, { amp: 8, rot: -0.05, shadow: 0.2 });
  piece(ctx, 878, 62, 290, 200, '#E4CFA2', 12, { amp: 7, rot: 0.07, shadow: 0.24 });
  // sun-like dotted circle behind the shop: grey before the turn, mustard after
  ctx.save(); ctx.translate(542, 1010); ctx.rotate(0.02);
  ctx.save(); ctx.beginPath(); ctx.arc(0, 0, 318, 0, TAU); ctx.clip(); ctx.fillStyle = mix('#E3DAC6', '#F6E3B4', lit); ctx.fillRect(-340, -340, 680, 680); dots(ctx, -340, -340, 680, 680, mix('#A9A290', MUSTARD, lit), 0.55 + 0.35 * lit, 18, 4.2); ctx.restore();
  ctx.restore();
  // map scrap (top left, below the HUD)
  ctx.save(); ctx.translate(150, 540); ctx.rotate(-0.06);
  piece(ctx, -88, -104, 176, 208, '#E9DDC2', 21, { amp: 5, rim: 3, shadow: 0.26 });
  ctx.strokeStyle = TEAL; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-60, 50); ctx.bezierCurveTo(-26, -8, 10, 44, 52, -34); ctx.stroke();
  ctx.setLineDash([4, 12]); ctx.strokeStyle = ACC; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(-58, 68); ctx.quadraticCurveTo(0, 104, 54, 24); ctx.stroke(); ctx.setLineDash([]);
  pin(ctx, 54, -76, ACC, 10);
  ctx.restore();
  // an index card hanging at the left edge, a sticky note at the right edge
  ctx.save(); ctx.translate(78, 892); ctx.rotate(-0.07);
  piece(ctx, -62, -86, 124, 172, '#F7EFD9', 33, { amp: 4, shadow: 0.22 });
  ctx.strokeStyle = hexA(K_C_INK, 0.35); ctx.lineWidth = 5; ctx.lineCap = 'round';
  for (const [yy, ww] of [[-44, 78], [-18, 64], [8, 82], [34, 52]]) { ctx.beginPath(); ctx.moveTo(-42, yy); ctx.lineTo(-42 + ww, yy + 2); ctx.stroke(); }
  pin(ctx, 0, -70, COBALT, 9); ctx.restore();
  ctx.save(); ctx.translate(1012, 816); ctx.rotate(0.05);
  piece(ctx, -50, -66, 100, 132, '#F9E59E', 35, { amp: 4, shadow: 0.22 });
  ctx.fillStyle = hexA(ACC, 0.85); ctx.beginPath(); ctx.roundRect(-32, -40, 64, 10, 5); ctx.fill();
  ctx.strokeStyle = hexA(K_C_INK, 0.3); ctx.lineWidth = 4; ctx.lineCap = 'round'; for (const [yy, ww] of [[-8, 56], [12, 42], [32, 50]]) { ctx.beginPath(); ctx.moveTo(-32, yy); ctx.lineTo(-32 + ww, yy + 1); ctx.stroke(); }
  tape(ctx, 0, -68, 46, 16, 0.08); ctx.restore();
  // chart clipping (top right): bars rise when the town wakes
  ctx.save(); ctx.translate(900, 548); ctx.rotate(0.06);
  piece(ctx, -104, -136, 208, 272, PAPER, 31, { amp: 5, rim: 3, shadow: 0.26 });
  ctx.fillStyle = K_C_INK; ctx.fillRect(-76, -106, 92, 12); ctx.fillStyle = hexA(K_C_INK, 0.45); ctx.fillRect(-76, -84, 130, 7);
  for (let i = 0; i < 5; i++) { const base = 100, hh = lerp(26 + i * 5, 62 + i * 19, lit) * (0.9 + 0.1 * Math.sin(t * 2 + i)); ctx.fillStyle = i === 4 ? mix('#9A8E7A', ACC, lit) : COBALT; ctx.fillRect(-72 + i * 30, base - hh, 21, hh); }
  marker(ctx, linePts(24, -34, 24, 40, 8, 2), lit > 0.6 ? 0 : clamp(lit * 2), ACC, 9);
  pin(ctx, -4, -122, ACC, 9);
  ctx.restore();
  // string between pins (droops, then pulls taut)
  { const p0 = [362, 968], p1 = [744, 996], sag = 70 * (1 - lit) + 10;
    ctx.save(); ctx.strokeStyle = ACC; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.beginPath();
    for (let i = 0; i <= 22; i++) { const q = i / 22, x = lerp(p0[0], p1[0], q), y = lerp(p0[1], p1[1], q) + Math.sin(q * Math.PI) * sag; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
    ctx.stroke(); ctx.restore(); pin(ctx, p0[0], p0[1], ACC, 10); pin(ctx, p1[0], p1[1], COBALT, 10); }
  // shop facade
  ctx.save(); ctx.translate(508, 1170); ctx.rotate(-0.012); ctx.translate(-508, -1170);
  piece(ctx, 236, 986, 552, 372, '#DDB57C', 11, { amp: 5, rim: 4 });
  ctx.save(); tornPath(ctx, 236, 986, 552, 372, 11, 5); ctx.clip();
  const fg2 = ctx.createLinearGradient(0, 986, 0, 1358); fg2.addColorStop(0, hexA('#FFF4DC', 0.16)); fg2.addColorStop(0.6, hexA('#7a4a22', 0.05 + 0.06 * lit)); fg2.addColorStop(1, hexA('#5a3416', 0.22 + 0.08 * lit));
  ctx.fillStyle = fg2; ctx.fillRect(236, 986, 552, 372);
  ctx.strokeStyle = hexA('#7a4a22', 0.16); ctx.lineWidth = 3;
  for (let ry = 1012; ry < 1358; ry += 34) { ctx.beginPath(); ctx.moveTo(240, ry); ctx.lineTo(790, ry + 1); ctx.stroke(); }
  ctx.fillStyle = hexA('#7a4a22', 0.13);
  for (let ry = 1012; ry < 1358; ry += 34) for (let bx = 258 + (Math.floor(ry / 34) % 2 ? 34 : 0); bx < 790; bx += 68) ctx.fillRect(bx, ry + 3, 3, 28);
  ctx.restore();
  // roof + awning
  ctx.save(); ctx.translate(508, 966); ctx.rotate(0.015);
  piece(ctx, -276, -40, 552, 52, COBALT, 13, { amp: 4, rim: 3 });
  ctx.restore();
  { ctx.save(); tornPath(ctx, 246, 1006, 532, 62, 15, 4); ctx.clip(); ctx.fillStyle = PAPER; ctx.fillRect(240, 1000, 560, 80);
    for (let i = 0; i < 7; i += 2) { ctx.fillStyle = ACC; ctx.beginPath(); ctx.moveTo(246 + i * 76, 1006); ctx.lineTo(246 + (i + 1) * 76, 1006); ctx.lineTo(222 + (i + 1) * 76, 1068); ctx.lineTo(222 + i * 76, 1068); ctx.closePath(); ctx.fill(); }
    ctx.restore(); }
  // signboard (a warm glow washes over the facade once the town wakes)
  { const gl = clamp(E.outCubic(prog(turn, 0.02, 0.5))); if (gl > 0.02) { const gg = ctx.createRadialGradient(508, 946, 30, 508, 946, 360); gg.addColorStop(0, hexA('#FFD98A', 0.5 * gl)); gg.addColorStop(1, hexA('#FFD98A', 0)); ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(508, 946, 360, 0, TAU); ctx.fill(); } }
  ctx.save(); ctx.translate(508, 936); ctx.rotate(0.012);
  piece(ctx, -212, -42, 424, 84, PAPER, 17, { amp: 4, rim: 3, shadow: 0.24 });
  if (im.logo) { const dw = Math.min(190, im.logo.width * (56 / im.logo.height)), dh = im.logo.height * dw / im.logo.width; ctx.drawImage(im.logo, -dw / 2, -dh / 2, dw, dh); }
  else { const ts = fitSize(ctx, K.BRAND, 800, DISPLAY, 380, 46, 0.05); text(ctx, K.BRAND, 0, ts * 0.36 - 2, font(ts, 800, DISPLAY), K_C_INK, 'center', 0.05 * ts); }
  ctx.restore();
  // windows + door cutouts: dark glass before the turn, warm lit interiors after
  const win = (wx, wy, ww, wh, d) => {
    piece(ctx, wx - 8, wy - 8, ww + 16, wh + 16, PAPER, 40 + d * 10, { amp: 3, shadow: 0.22 });
    const ll = WL(d);
    if (ll > 0.04) { const gg = ctx.createRadialGradient(wx + ww / 2, wy + wh / 2, 10, wx + ww / 2, wy + wh / 2, ww * 1.9); gg.addColorStop(0, hexA('#FFD37A', 0.5 * ll)); gg.addColorStop(1, hexA('#FFD37A', 0)); ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(wx + ww / 2, wy + wh / 2, ww * 1.9, 0, TAU); ctx.fill(); }
    ctx.save(); tornPath(ctx, wx, wy, ww, wh, 52 + d * 10, 2); ctx.clip();
    ctx.fillStyle = mix('#33425A', '#FFD86B', ll); ctx.fillRect(wx, wy, ww, wh);
    if (ll > 0.05) {
      dots(ctx, wx, wy, ww, wh, ACC, 0.5 * ll, 12, 3); ctx.fillStyle = hexA('#FFF6D8', 0.4 * ll); ctx.fillRect(wx + 8, wy + 8, ww - 16, wh * 0.36);
      ctx.fillStyle = hexA('#8a4f22', 0.8 * ll);
      for (const [bx, bw, bh] of [[wx + 16, 40, 20], [wx + 62, 34, 24], [wx + 100, 38, 18]]) { ctx.beginPath(); ctx.ellipse(bx + bw / 2, wy + wh - 12, bw / 2, bh / 2, 0, Math.PI, TAU); ctx.fill(); ctx.fillRect(bx, wy + wh - 12, bw, 8); }
      ctx.fillStyle = hexA('#FFE9B8', 0.55 * ll); ctx.beginPath(); ctx.ellipse(wx + 36, wy + wh - 18, 12, 4, -0.2, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(wx + 79, wy + wh - 20, 10, 4, 0.15, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = PAPER; ctx.fillRect(wx + ww / 2 - 5, wy, 10, wh); ctx.fillRect(wx, wy + wh * 0.46 - 5, ww, 10);
    ctx.restore();
  };
  win(268, 1108, 150, 132, 0.1); win(598, 1108, 150, 132, 0.18);
  // door with a round window and an OPEN tag once it is lit
  { const dl = WL(0.04); piece(ctx, 474, 1168, 92, 190, PAPER, 61, { amp: 3, shadow: 0.22 });
    if (dl > 0.04) { const gg = ctx.createRadialGradient(520, 1260, 10, 520, 1260, 230); gg.addColorStop(0, hexA('#FFD37A', 0.5 * dl)); gg.addColorStop(1, hexA('#FFD37A', 0)); ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(520, 1260, 230, 0, TAU); ctx.fill(); }
    ctx.save(); tornPath(ctx, 482, 1176, 76, 180, 62, 2); ctx.clip(); const g = ctx.createLinearGradient(0, 1176, 0, 1356); g.addColorStop(0, mix('#26344C', '#FFE9A8', dl)); g.addColorStop(1, mix('#1D283C', ACC, dl * 0.85)); ctx.fillStyle = g; ctx.fillRect(482, 1176, 76, 180);
    if (dl > 0.05) dots(ctx, 482, 1176, 76, 180, hexA('#FFF6D8', 0.5 * dl), 0.6, 14, 3.2); ctx.restore();
    disc(ctx, 520, 1222, 17, mix('#1d2a3c', '#FFF6D8', dl)); ctx.strokeStyle = K_C_INK; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(520, 1222, 17, 0, TAU); ctx.stroke();
    disc(ctx, 548, 1272, 5, K_C_INK);
    const op = clamp(springU(turn, 0.3, SPRING.bouncy), 0, 1.1);
    if (op > 0) { ctx.save(); ctx.translate(696, 1298); ctx.rotate(0.12 + 0.03 * Math.sin(t * 2)); ctx.scale(op, op); piece(ctx, -54, -22, 108, 44, ACC, 73, { amp: 3, shadow: 0.24 }); text(ctx, 'OPEN', 0, 9, font(25, 800, DISPLAY), PAPER, 'center', 2.5); ctx.restore(); }
  }
  // CLOSED label
  { const gone = prog(turn, 0.12, 0.55); if (gone < 1) { ctx.save(); ctx.globalAlpha = 1 - gone; ctx.translate(350, 1174 + gone * 46); ctx.rotate(-0.07 + gone * 0.4); piece(ctx, -66, -22, 132, 44, PAPER, 71, { amp: 3, blur: 10, oy: 5 }); text(ctx, 'CLOSED', 0, 8, font(25, 600, UI), K_C_INK, 'center', 2.5); ctx.restore(); } }
  // string lights sagging along the facade; they glow up one by one after the turn
  { ctx.save(); ctx.strokeStyle = hexA(K_C_INK, 0.6); ctx.lineWidth = 3.5; ctx.lineCap = 'round'; ctx.beginPath();
    for (let i = 0; i <= 28; i++) { const q = i / 28, x = lerp(258, 758, q), y = 1072 + Math.sin(q * Math.PI) * 38; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
    ctx.stroke();
    for (let i = 0; i < 13; i++) {
      const q = (i + 0.5) / 13, x = lerp(258, 758, q), y = 1072 + Math.sin(q * Math.PI) * 38 + 11, on = clamp(lit * 1.5 - (i % 5) * 0.09);
      const col = [ACC, MUSTARD, COBALT, TEAL, PINK][i % 5];
      if (on > 0.03) { const g = ctx.createRadialGradient(x, y, 2, x, y, 36); g.addColorStop(0, hexA('#FFE9A8', 0.8 * on)); g.addColorStop(1, hexA(col, 0)); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 36, 0, TAU); ctx.fill(); }
      disc(ctx, x, y, 8.5, mix('#5b5348', col, 0.25 + 0.75 * on)); disc(ctx, x - 2.4, y - 2.6, 2.6, hexA('#FFFFFF', 0.5 + 0.35 * on)); disc(ctx, x, y - 10.5, 3.4, K_C_INK);
    }
    for (const [lx, ly] of [[258, 1000], [758, 1000]]) {
      ctx.fillStyle = K_C_INK; ctx.beginPath(); ctx.roundRect(lx - 7, ly - 4, 14, 22, 4); ctx.fill();
      const on = clamp(lit * 1.4 - 0.1);
      if (on > 0.03) { const g = ctx.createRadialGradient(lx, ly - 8, 3, lx, ly - 8, 78); g.addColorStop(0, hexA('#FFE6A8', 0.85 * on)); g.addColorStop(1, hexA('#FFD37A', 0)); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(lx, ly - 8, 78, 0, TAU); ctx.fill(); }
      disc(ctx, lx, ly - 8, 10, mix('#4e463c', '#FFE9B8', on));
    }
    ctx.restore(); }
  ctx.restore();
  // street strip
  ctx.save(); ctx.translate(540, 1378); ctx.rotate(0.008);
  piece(ctx, -560, -30, 1120, 62, '#C9BCA0', 81, { amp: 4, shadow: 0.18 });
  ctx.restore();
  // street lamp on the right (switches on at the turn)
  { const ll = WL(0.22);
    ctx.strokeStyle = K_C_INK; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(982, 1366); ctx.lineTo(982, 1004); ctx.quadraticCurveTo(980, 968, 944, 972); ctx.stroke();
    piece(ctx, 958, 1352, 48, 22, '#8a7a66', 85, { amp: 3, shadow: 0.2 });
    if (ll > 0.02) { const g = ctx.createRadialGradient(940, 992, 4, 940, 992, 210); g.addColorStop(0, hexA('#FFD37A', 0.7 * ll)); g.addColorStop(0.45, hexA(ACC, 0.22 * ll)); g.addColorStop(1, hexA(ACC, 0)); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(940, 992, 210, 0, TAU); ctx.fill();
      const cg = ctx.createLinearGradient(0, 1000, 0, 1370); cg.addColorStop(0, hexA('#FFE1A0', 0.3 * ll)); cg.addColorStop(1, hexA('#FFE1A0', 0)); ctx.fillStyle = cg; ctx.beginPath(); ctx.moveTo(926, 996); ctx.lineTo(954, 996); ctx.lineTo(1040, 1370); ctx.lineTo(842, 1370); ctx.closePath(); ctx.fill(); }
    ctx.fillStyle = mix('#6a6154', '#FFE4A8', ll); ctx.beginPath(); ctx.moveTo(918, 992); ctx.lineTo(962, 992); ctx.lineTo(954, 966); ctx.lineTo(926, 966); ctx.closePath(); ctx.fill(); ctx.strokeStyle = K_C_INK; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.stroke();
  }
  // bread crate outside the shop (pops in at the turn)
  { const cg = clamp(springU(turn, 0.18, SPRING.gentle), 0, 1.05);
    if (cg > 0.01) { ctx.save(); ctx.translate(800, 1376 - (1 - cg) * 26); ctx.scale(cg, cg); ctx.rotate(0.04);
      piece(ctx, -60, -46, 120, 72, '#B98448', 83, { amp: 3, shadow: 0.24 });
      ctx.fillStyle = hexA(K_C_INK, 0.35); ctx.fillRect(-58, -18, 116, 5); ctx.fillRect(-58, 2, 116, 5);
      for (const [bx, by, r] of [[-30, -48, -0.22], [0, -54, 0.05], [30, -46, 0.24]]) { ctx.save(); ctx.translate(bx, by); ctx.rotate(r); ctx.fillStyle = '#E8B25C'; ctx.beginPath(); ctx.ellipse(0, 0, 24, 12, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = K_C_INK; ctx.lineWidth = 4; ctx.stroke(); ctx.strokeStyle = hexA('#8a5a2a', 0.7); ctx.lineWidth = 3; for (let k = -1; k <= 1; k++) { ctx.beginPath(); ctx.moveTo(k * 9 - 4, -7); ctx.lineTo(k * 9 + 4, 7); ctx.stroke(); } ctx.restore(); }
      ctx.restore(); }
  }
  // cut-paper people
  if (turn < 0.05) {
    const hx = u < 4 ? lerp(140, 250, E.inOutSine(prog(u, 0, 4))) : lerp(250, 372, E.inOutSine(prog(u, 4, 10)));
    person(ctx, hx, 1522, 0.86, '#8E99B3', '#D9C7B0', -1, -Math.abs(Math.sin(u * 3)) * 5);
  } else {
    const hop = Math.abs(Math.sin(Math.max(0, turn) * 3.1)) * 16, hr = 0.85 + 0.15 * Math.sin(turn * 6);
    person(ctx, 372, 1518, 0.9, ACC, '#F2C9A0', 1, -hop, { raise: hr, hat: 'chef', apron: true, tilt: Math.sin(turn * 3) * 0.03 });
    [[120, COBALT, '#E9BE98', 0.24, 0.82], [246, TEAL, '#C98E63', 0.34, 0.95], [856, '#E7B24A', '#F2C9A0', 0.28, 0.9], [952, '#8A64B8', '#B97F55', 0.4, 0.85], [770, PINK, '#F2C9A0', 0.46, 0.78]].forEach(([nx, sh, sk, d, rr], i) => {
      const k = clamp(springU(turn, d, SPRING.bouncy), 0, 1.1); if (k <= 0) return;
      ctx.save(); ctx.translate(nx, 1522); ctx.scale(k, k); ctx.translate(-nx, -1522);
      person(ctx, nx, 1522, 0.8, sh, sk, 1, -Math.abs(Math.sin(t + i * 0.9)) * 8, { raise: rr * (0.72 + 0.28 * Math.abs(Math.sin(t * 3 + i))), tilt: Math.sin(t * 2.2 + i) * 0.035 }); ctx.restore();
    });
  }
  // paper confetti fluttering down at the turn
  const cp = prog(turn, 0.02, 1.35);
  if (cp > 0 && cp < 1) {
    const rr = mulberry32(43);
    for (let i = 0; i < 26; i++) {
      const a = -Math.PI * (0.06 + rr() * 0.88), v = 420 + rr() * 460, x = 540 + Math.cos(a) * v * E.outCubic(cp) + Math.sin(cp * 9 + i) * 34, y = 1000 + Math.sin(a) * v * E.outCubic(cp) + 540 * cp * cp, sz = 16 + rr() * 24, rot = cp * 7 * (i % 2 ? 1 : -1) + i;
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.globalAlpha = 1 - cp * cp; ctx.fillStyle = [ACC, COBALT, MUSTARD, TEAL, PINK, PAPER][i % 6]; ctx.fillRect(-sz / 2, -sz / 4, sz, sz * 0.5); ctx.strokeStyle = hexA(K_C_INK, 0.45); ctx.lineWidth = 2; ctx.strokeRect(-sz / 2, -sz / 4, sz, sz * 0.5); ctx.restore();
    }
  }
  // warm dust motes drifting up around the lit shop
  if (lit > 0.05) { const r = mulberry32(37); for (let i = 0; i < 16; i++) { const x = 250 + r() * 560, ph = r() * 6, sp = 0.3 + r() * 0.5, yy = 1330 - ((Math.max(0, turn) * 46 * sp + ph * 70) % 520); ctx.save(); ctx.globalAlpha = lit * (0.25 + 0.35 * Math.abs(Math.sin(t * 1.8 + i))); disc(ctx, x + Math.sin(t * 0.7 + ph) * 16, yy, 2.4 + (i % 3), '#FFF1C8'); ctx.restore(); } }
  // red seal stamp once the town wakes
  { const k = springU(turn, 0.45, SPRING.snappy); if (k > 0) { ctx.save(); ctx.translate(742, 1090); ctx.rotate(-0.25); ctx.scale(k, k); ctx.globalAlpha = 0.9; ctx.strokeStyle = ACC; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(0, 0, 40, 0, TAU); ctx.stroke(); ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-17, 2); ctx.lineTo(-5, 15); ctx.lineTo(19, -13); ctx.stroke(); ctx.restore(); } }
  if (turn >= 0 && turn < 0.3) { ctx.fillStyle = hexA('#FFF6E0', 0.42 * (1 - turn / 0.3)); ctx.fillRect(0, 0, W, H); }
}

// ---------------------------------------------------------------- reel HUD, camera, captions
const lowWords = (s) => String(s ?? '').toLowerCase().trim().split(/\s+/).filter(Boolean);

// Lower-case reel captions: heavy cream letters, thick ink outline, hard ink shadow, one red word.
function capText(ctx, str, x, y, size, fillC, o = {}) {
  const { align = 'center', fam = DISPLAY, weight = 800, track = -0.02 * size, lw = Math.max(7, size * 0.115), shadow = true } = o;
  const f = font(size, weight, fam);
  if (shadow) text(ctx, str, x + size * 0.055, y + size * 0.07, f, hexA(K_C_INK, 0.8), align, track);
  outText(ctx, str, x, y, f, fillC, K_C_INK, lw, track, align);
}

// Series pill: small ink strip with the brand in cream, pinned at the top.
function drawPill(ctx, K, k = 1) {
  if (k <= 0) return;
  const txt = K.BRAND, sz = fitSize(ctx, txt, 800, DISPLAY, 660, 34, 0.1);
  const tw = layout(ctx, txt, font(sz, 800, DISPLAY), 0.1 * sz).width, w = Math.min(820, tw + 92), h = 58, y = 294;
  ctx.save(); ctx.translate(CX, y); ctx.scale(k, k); ctx.rotate(-0.008);
  rrect(ctx, -w / 2, -h / 2, w, h, 14); ctx.fillStyle = K_C_INK; ctx.fill();
  rrect(ctx, -w / 2 + 5, -h / 2 + 5, w - 10, h - 10, 10); ctx.strokeStyle = hexA(PAPER, 0.28); ctx.lineWidth = 2; ctx.stroke();
  disc(ctx, -w / 2 + 30, 0, 9, K.ACC); disc(ctx, -w / 2 + 27, -3, 3, hexA(PAPER, 0.65));
  text(ctx, txt, 14, sz * 0.36, font(sz, 800, DISPLAY), PAPER, 'center', 0.1 * sz);
  ctx.restore();
}

// Chapter ribbon: red torn strip with the opener in cream, pops in at beat 4.1 and on every new shot.
function drawRibbon(ctx, u, K) {
  if (u < 4.05) return;
  const out = E.inCubic(prog(u, 25.65, 26.05)); if (out >= 1) return;
  const k = clamp(springU(u, 4.1, SPRING.bouncy), 0, 1.08); if (k <= 0 || out >= 1) return;
  let pulse = 0;
  for (const u0 of [10, 14, 16, 18, 20]) if (u >= u0) pulse += 0.07 * Math.exp(-(u - u0) * 1.4) * Math.cos((u - u0) * 5);
  const txt = String(K.OPENER).toUpperCase(), sz = fitSize(ctx, txt, 800, DISPLAY, 690, 38, 0.06);
  const tw = layout(ctx, txt, font(sz, 800, DISPLAY), 0.06 * sz).width, w = Math.min(840, tw + 100), h = 68, y = 362;
  ctx.save(); ctx.globalAlpha *= (1 - out); ctx.translate(CX, y - out * 40); ctx.rotate(-0.01 + 0.004 * Math.sin(u * 0.6));
  const s = k * (1 + pulse); ctx.scale(s, s);
  piece(ctx, -w / 2, -h / 2, w, h, K.ACC, 210, { amp: 3, shadow: 0.28, blur: 14, oy: 8 });
  tape(ctx, -w / 2 + 16, -h / 2 + 4, 58, 20, -0.55); tape(ctx, w / 2 - 16, h / 2 - 4, 58, 20, -0.55);
  text(ctx, txt, 0, sz * 0.36 + 2, font(sz, 800, DISPLAY), hexA(K_C_INK, 0.45), 'center', 0.06 * sz);
  text(ctx, txt, 0, sz * 0.36, font(sz, 800, DISPLAY), PAPER, 'center', 0.06 * sz);
  ctx.restore();
}

// Camera: hard cuts at 10, 14, 16, 18, 20 and a slow move inside each shot. camFit keeps the world covering the frame.
const camFit = (k, cx, cy) => { const mx = 540 * (1 - 1 / k), my = 960 * (1 - 1 / k); return { k, cx: clamp(cx, 540 - mx, 540 + mx), cy: clamp(cy, 960 - my, 960 + my) }; };
function cameraAt(u) {
  if (u < 4) { const p = E.inOutSine(prog(u, 0, 4)); return camFit(1.04 + 0.05 * p, lerp(544, 528, p), lerp(942, 978, p)); }
  if (u < 10) { const p = E.inOutSine(prog(u, 4, 10)); return camFit(lerp(1.12, 1.26, p), lerp(548, 512, p), lerp(1060, 1124, p)); }
  if (u < 14) { const p = prog(u, 10, 14); return camFit(1.08 + 0.04 * p, lerp(536, 540, p), 1000 + 14 * p); }
  if (u < 16) { const p = prog(u, 14, 16); return camFit(1.31 + 0.09 * p, lerp(432, 422, p), lerp(1098, 1120, p)); }
  if (u < 18) { const p = prog(u, 16, 18); return camFit(1.32 + 0.08 * p, lerp(636, 658, p), lerp(1128, 1152, p)); }
  if (u < 20) { const p = prog(u, 18, 20); return camFit(1.07 + 0.06 * p, lerp(541, 534, p), lerp(1008, 992, p)); }
  const p = E.inOutSine(prog(u, 20, 26)); let k = 1.12 + 0.10 * p;
  for (const u0 of [22.5, 23.5, 24.5]) if (u > u0) k += 0.012 * Math.exp(-(u - u0) * 2.6) * Math.abs(Math.sin((u - u0) * 6));
  return camFit(k, lerp(530, 522, p), lerp(1018, 1004, p));
}
function blitCam(ctx, cam) { ctx.save(); ctx.translate(540, 960); ctx.scale(cam.k, cam.k); ctx.translate(-cam.cx, -cam.cy); ctx.drawImage(WORLD, 0, 0); ctx.restore(); }
function drawWorldTo(wx, s, K, im) {
  wx.save(); wx.setTransform(1, 0, 0, 1, 0, 0); wx.globalAlpha = 1; wx.globalCompositeOperation = 'source-over';
  wx.fillStyle = '#17110d'; wx.fillRect(0, 0, 1080, 1920);
  scene(wx, s, K, im);
  wx.restore();
}

// ---------------------------------------------------------------- overlay shots
function opener(ctx, u, K) {
  const { ACC } = K;
  const ws = lowWords(K.CF.opener ?? K.OPENER);
  const st = K.stackLayout(ctx, ws.length ? ws : ['…'], 850, 440, 232, -0.025), cy = 796;
  const p = prog(u, 0, 4), exit = E.inCubic(prog(u, 3.55, 4));
  scrim(ctx, CX, cy, 740, 500, '#FBF6EA', 0.62 * (1 - 0.8 * exit));
  ctx.save(); ctx.translate(CX, cy); ctx.scale(1 + 0.03 * p + 5 * exit, 1 + 0.03 * p + 5 * exit); ctx.translate(-CX, -cy);
  ctx.globalAlpha = 1 - 0.95 * exit;
  K.stackDrawAt(ctx, st, CX, cy, (ln, i, base) => {
    const k = springU(u, 0.1 + i * 0.15, SPRING.bouncy), kk = clamp(k, 0, 1.08), last = i === st.lines.length - 1; if (k <= 0) return;
    const tilt = (hash01(i + 5, 7) - 0.5) * 0.05 + (1 - clamp(k, 0, 1)) * 0.2 * (i % 2 ? 1 : -1);
    ctx.save(); ctx.translate(CX, base - ln.asc / 2 + (1 - Math.min(1.06, k)) * 64); ctx.rotate(tilt); ctx.scale(1 + 0.16 * (1 - kk), 1 + 0.16 * (1 - kk));
    capText(ctx, ln.w, 0, ln.asc / 2, ln.size, last ? ACC : PAPER, { track: ln.track });
    ctx.restore();
  });
  const by = Math.min(1400, cy + st.total / 2 + 52), mp = E.outCubic(prog(u, 1.1, 1.8));
  marker(ctx, linePts(CX - 250, by + 8, CX + 240, by + 2, 30, 7, 3), mp, ACC, 15);
  marker(ctx, linePts(CX - 200, by + 26, CX + 170, by + 22, 24, 6, 8), mp * 0.8, ACC, 9);
  for (const [sx, sy, i] of [[CX - 330, cy - 190, 1], [CX + 330, cy - 160, 2]]) { const k = clamp(springU(u, 1.3 + i * 0.12, SPRING.bouncy), 0, 1.1); if (k > 0) spark(ctx, sx, sy, 26 * k, i % 2 ? ACC : K_C_INK, 0.85, (i ? 0.2 : -0.15) + u * 0.05); }
  ctx.restore();
}

function problem(ctx, u, K) {
  const ACC = K.ACC;
  const cap = K.capAt(u); if (!cap) return;
  const kin = springU(u, cap.t0 + 0.02, SPRING.snappy), kout = E.inCubic(prog(u, cap.t1 - 0.2, cap.t1)); if (kin <= 0 || kout >= 1) return;
  const ws = cap.ws.map((w) => w.toLowerCase());
  const blk = K.fitBlockC(ctx, ws, 760, 220, 122, 62, 2, -0.02), cy = 1224, pw = Math.min(900, Math.max(...blk.lines.map((l) => l.width)) + 108), ph = blk.total + 86;
  const tilt = (cap.i % 2 ? 1 : -1) * 0.018 + (1 - clamp(kin, 0, 1)) * 0.1;
  ctx.save(); ctx.translate(CX, cy - kout * 70); ctx.rotate(tilt + kout * 0.08); ctx.globalAlpha = 1 - kout; ctx.scale(0.86 + 0.14 * clamp(kin, 0, 1.04), 0.86 + 0.14 * clamp(kin, 0, 1.04));
  piece(ctx, -pw / 2, -ph / 2, pw, ph, K_C_INK, 100 + cap.i, { amp: 5, rim: 4, blur: 20, oy: 10, shadow: 0.34 });
  tape(ctx, -pw / 2 + 14, -ph / 2 + 10, 86, 28, -0.6); tape(ctx, pw / 2 - 14, ph / 2 - 10, 86, 28, -0.6);
  marker(ctx, linePts(-pw / 2 + 30, -ph / 2 + 42, -pw / 2 + 30, -ph / 2 + 78, 6, 2, cap.i + 3), 0.65, ACC, 8);
  let wi = 0;
  blk.lines.forEach((ln, li) => {
    const base = -ph / 2 + 43 + li * blk.pitch + blk.asc;
    ln.words.forEach((w) => {
      const idx = wi++, hi = idx === cap.hi, k = clamp(springU(u, cap.t0 + 0.02 + idx * 0.05, SPRING.snappy), 0, 1.06); if (k <= 0) return;
      const wx = -ln.width / 2 + w.x + w.wd / 2, wy = base - (1 - k) * 26;
      capText(ctx, w.w, wx, wy, blk.size, hi ? ACC : PAPER, { track: blk.track, lw: Math.max(9, blk.size * 0.13), shadow: false });
    });
  });
  ctx.restore();
}

function hook(ctx, u, K) {
  const { W, H, ACC } = K;
  const ws = lowWords(K.CF.hook ?? '');
  const st = K.stackLayout(ctx, ws.length ? ws : ['…'], 850, 470, 268, -0.025), cy = 774, exit = E.inCubic(prog(u, 13.55, 14)), bp = prog(u, 10, 10.8);
  scrim(ctx, CX, cy, 760, 500, '#FBF6EA', 0.66 * (1 - 0.4 * exit));
  if (bp > 0 && bp < 1) { ctx.save(); ctx.translate(CX, cy); ctx.globalAlpha = 0.8 * (1 - bp); ctx.strokeStyle = ACC; ctx.lineWidth = 12; ctx.lineCap = 'round'; for (let i = 0; i < 16; i++) { const a = i / 16 * TAU + 0.15, r0 = 270 + 70 * E.outExpo(bp), r1 = r0 + (i % 2 ? 160 : 100); ctx.beginPath(); ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0 * 0.92); ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1 * 0.92); ctx.stroke(); } ctx.restore(); }
  ctx.save(); ctx.translate(0, -exit * 760); ctx.globalAlpha = 1 - 0.95 * exit;
  K.shake(ctx, u, 10, 14, 5, 0.16);
  if (u < 10.3) { ctx.fillStyle = hexA('#FFF6E0', 0.46 * (1 - prog(u, 10, 10.3))); ctx.fillRect(0, 0, W, H); }
  K.stackDrawAt(ctx, st, CX, cy, (ln, i, base) => {
    const k = springU(u, 9.95 + i * 0.12, SPRING.snappy), kk = clamp(k, 0, 1), last = i === st.lines.length - 1; if (k <= 0) return;
    const tilt = (hash01(i + 11, 9) - 0.5) * 0.06;
    ctx.save(); ctx.translate(CX, base - ln.asc / 2 + (1 - kk) * 190); ctx.rotate(tilt + (1 - kk) * 0.16 * (i % 2 ? 1 : -1)); ctx.scale(1 + 0.3 * (1 - kk), 1 + 0.3 * (1 - kk));
    capText(ctx, ln.w, 0, ln.asc / 2, ln.size, last ? ACC : PAPER, { track: ln.track });
    ctx.restore();
  });
  const by = Math.min(1410, cy + st.total / 2 + 44), p = E.outCubic(prog(u, 10.35, 11.0));
  marker(ctx, linePts(CX - 235, by + 8, CX + 228, by + 3, 28, 7, 4), p, ACC, 16);
  marker(ctx, linePts(CX - 180, by + 27, CX + 160, by + 22, 24, 6, 7), p * 0.85, K_C_INK, 9);
  ctx.restore();
}

function benefit(ctx, u, K, wI) {
  const { ACC } = K, a = 14 + wI * 2, b = a + 2, exit = E.inCubic(prog(u, b - 0.16, b)); if (exit >= 1) return;
  const ws = lowWords((K.CF.benefits || [])[wI] ?? K.BENEFITS[wI] ?? '');
  const st = K.stackLayout(ctx, ws.length ? ws : ['…'], 800, 300, 198, -0.025), cy = 1438 - st.total / 2;
  ctx.save(); ctx.translate(0, -exit * 70); ctx.globalAlpha = 1 - exit;
  const kin = clamp(springU(u, a + 0.02, SPRING.snappy), 0, 1.04);
  scrim(ctx, CX, cy, 720, st.total / 2 + 190, '#FBF6EA', 0.62);
  // numbered red chip
  ctx.save(); ctx.translate(CX, cy - st.total / 2 - 58 - (1 - kin) * 30); ctx.scale(kin, kin); ctx.rotate(-0.12 + (wI % 2 ? 1 : -1) * 0.05);
  disc(ctx, 4, 6, 40, hexA(K_C_INK, 0.3)); disc(ctx, 0, 0, 40, K_C_INK); disc(ctx, 0, 0, 34, ACC);
  text(ctx, `0${wI + 1}`, 0, 11, font(30, 800, DISPLAY), PAPER, 'center', 1.5);
  ctx.restore();
  K.stackDrawAt(ctx, st, CX, cy, (ln, i, base) => {
    const k = springU(u, a + 0.1 + i * 0.18, SPRING.bouncy), kk = clamp(k, 0, 1.06); if (k <= 0) return;
    ctx.save(); ctx.translate(0, (1 - Math.min(1, kk)) * -26); ctx.rotate((1 - kk) * (i % 2 ? 0.05 : -0.05) + (hash01(i + wI * 3, 6) - 0.5) * 0.04); ctx.scale(0.9 + 0.1 * k, 0.9 + 0.1 * k);
    capText(ctx, ln.w, CX, base, ln.size, i === st.lines.length - 1 ? ACC : PAPER, { track: ln.track });
    ctx.restore();
  });
  ctx.restore();
}

function stat(ctx, u, K, im) {
  const { ACC } = K, val = K.STAT, hasImg = !!im.image, cy = hasImg ? 1030 : 930, exitZ = E.inCubic(prog(u, 25.2, 26));
  for (const u0 of [22.5, 23.5, 24.5]) { const p = prog(u, u0, u0 + 1.35); if (p > 0 && p < 1) { ctx.save(); ctx.globalAlpha = 0.7 * (1 - p); ctx.strokeStyle = p < 0.5 ? ACC : K_C_INK; ctx.lineWidth = 13; ctx.lineCap = 'round'; ctx.setLineDash([2, 26]); ctx.beginPath(); ctx.arc(CX, cy, 210 + E.outCubic(p) * 380, 0, TAU); ctx.stroke(); ctx.restore(); } }
  if (hasImg) {
    const k = springU(u, 19.95, SPRING.gentle), yy = 425 - (1 - clamp(k, 0, 1.04)) * 580;
    ctx.save(); ctx.translate(CX, yy); ctx.rotate(-0.055);
    piece(ctx, -286, -200, 572, 400, '#FFFDF6', 160, { amp: 4, blur: 24, oy: 12 });
    cover(ctx, im.image, -260, -174, 520, 348, { zoom: 1.04 + 0.02 * (u - 20) });
    ctx.save(); ctx.beginPath(); ctx.rect(-260, -174, 520, 348); ctx.clip(); dots(ctx, -260, -174, 520, 348, hexA('#1B1A17', 0.5), 0.14, 13, 2.6); ctx.restore();
    tape(ctx, 0, -196, 130, 34, 0.04); tape(ctx, -230, 190, 100, 30, -0.7); tape(ctx, 230, 190, 100, 30, 0.7);
    ctx.restore();
  }
  ctx.save(); ctx.translate(CX, cy); ctx.scale(1 + 0.26 * exitZ, 1 + 0.26 * exitZ); ctx.translate(-CX, -cy); ctx.globalAlpha = 1 - 0.9 * exitZ;
  // dark torn slab with a paper rim and a red marker ring: the reel headline card
  { const blob = ringPts(CX, cy, 346, 250, 46, 9);
    ctx.save(); ctx.translate(CX, cy); ctx.rotate(-0.012); ctx.translate(-CX, -cy);
    ctx.save(); ctx.shadowColor = 'rgba(20,12,4,0.42)'; ctx.shadowBlur = 26; ctx.shadowOffsetY = 12;
    ctx.fillStyle = '#FFFDF6'; ctx.beginPath(); blob.forEach((q, i) => { const dx = (q[0] - CX) * 1.05, dy = (q[1] - cy) * 1.06; i ? ctx.lineTo(CX + dx, cy + dy) : ctx.moveTo(CX + dx, cy + dy); }); ctx.closePath(); ctx.fill(); ctx.restore();
    ctx.fillStyle = K_C_INK; ctx.beginPath(); blob.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.beginPath(); blob.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.clip(); dots(ctx, CX - 350, cy - 260, 700, 520, hexA(PAPER, 0.16), 0.4, 15, 2.6); ctx.restore();
    marker(ctx, ringPts(CX, cy, 336, 242, 44, 4), E.outCubic(prog(u, 20.2, 21.6)), ACC, 13);
    ctx.restore(); }
  const size = fitSize(ctx, val, 800, DISPLAY, 690, 420, -0.03), f = font(size, 800, DISPLAY), L = layout(ctx, val, f, -0.03 * size), x0 = CX - L.width / 2, base = cy + L.asc / 2, tr = -0.03 * size;
  const wob = springU(u, 21.8, SPRING.wobbly) - 1; ctx.translate(CX, base); ctx.scale(1 + 0.03 * wob, 1 - 0.04 * wob); ctx.translate(-CX, -base);
  L.glyphs.forEach((g, i) => {
    const gx = x0 + g.cx, isD = /[0-9]/.test(g.ch), lw = Math.max(10, size * 0.085), col = isD ? PAPER : ACC, sh = size * 0.055;
    if (isD) {
      const d = +g.ch, e = E.outExpo(prog(u, 20.0 + i * 0.1, 21.8)), pos = d - 10 * (2 + (i % 3)) * (1 - e), n = Math.floor(pos), fr = pos - n, pitch = L.asc * 1.18, dg = (m) => String(((m % 10) + 10) % 10);
      ctx.save(); ctx.beginPath(); ctx.rect(x0 + g.x - 16, base - L.asc - 34, g.adv + 32, L.asc + 64); ctx.clip();
      for (const [mm, yy] of [[n, base - fr * pitch], [n + 1, base + (1 - fr) * pitch]]) { text(ctx, dg(mm), gx + sh, yy + sh * 1.15, f, hexA(K_C_INK, 0.65), 'center', tr); outText(ctx, dg(mm), gx, yy, f, col, K_C_INK, lw, tr, 'center'); }
      ctx.restore();
    } else {
      const k = clamp(springU(u, 21.55 + i * 0.05, SPRING.bouncy), 0, 1.06); if (k <= 0) return;
      ctx.save(); ctx.translate(gx, base); ctx.scale(k, k); text(ctx, g.ch, sh, sh * 1.15, f, hexA(K_C_INK, 0.65), 'center', tr); outText(ctx, g.ch, 0, 0, f, col, K_C_INK, lw, tr, 'center'); ctx.restore();
    }
  });
  ctx.restore();
  // lower-case label on a taped paper strip: red letters, thick ink outline
  const lab = String(K.CF.statLabel ?? '').trim().toLowerCase() || K.LABEL.toLowerCase();
  const lsz = fitSize(ctx, lab, 800, DISPLAY, 730, 58, 0.04), lk = springU(u, 22.1, SPRING.snappy);
  if (lk > 0) {
    const lw = layout(ctx, lab, font(lsz, 800, DISPLAY), 0.04 * lsz).width + 92;
    ctx.save(); ctx.translate(CX, Math.min(1440, base + lsz * 1.42 + 76)); ctx.rotate(-0.012); ctx.scale(clamp(lk, 0, 1.04), clamp(lk, 0, 1.04));
    piece(ctx, -lw / 2, -39, lw, 78, PAPER, 150, { amp: 3, blur: 12, oy: 6 }); tape(ctx, -lw / 2 + 8, -24, 62, 22, -0.5); tape(ctx, lw / 2 - 8, 24, 62, 22, -0.5);
    outText(ctx, lab, 0, lsz * 0.36 - 3, font(lsz, 800, DISPLAY), ACC, K_C_INK, Math.max(6, lsz * 0.1), 0.04 * lsz, 'center');
    ctx.restore();
  }
}

function endBg(ctx, K) {
  const { W, H } = K;
  disc(ctx, 540, 700, 1400, '#E7DCC4');
  piece(ctx, 26, 110, 1028, 1720, PAPER, 3, { amp: 9, shadow: 0.2, blur: 26, oy: 12 });
  piece(ctx, -60, 1450, 520, 520, KRAFT, 8, { amp: 9, rot: 0.04, shadow: 0.2 });
  piece(ctx, 760, -60, 420, 360, '#DCE6DF', 9, { amp: 8, rot: 0.04, shadow: 0.2 });
  ctx.save(); ctx.translate(900, 1560); ctx.rotate(0.1); ctx.save(); ctx.beginPath(); ctx.arc(0, 0, 210, 0, TAU); ctx.clip(); ctx.fillStyle = '#F6E3B4'; ctx.fillRect(-220, -220, 440, 440); dots(ctx, -220, -220, 440, 440, MUSTARD, 0.85, 16, 3.8); ctx.restore(); ctx.restore();
}

function tear(ctx, u, K, im, s) {
  const { W, H } = K;
  drawWorldTo(WX, { ...s, u: 38, t: s.t }, K, im);
  blitCam(ctx, camFit(1.10, 536, 1000));
  drawPill(ctx, K, 1);
  drawRibbon(ctx, u, K);
  ctx.fillStyle = hexA('#FFF6E0', 0.3 * (1 - prog(u, 26, 28))); ctx.fillRect(0, 0, W, H);
  const p = E.inOutCubic(prog(u, 26.05, 27.65)), edge = W - p * (W + 170);
  ctx.save(); ctx.translate(0, 0); ctx.rotate(-0.015);
  // incoming sheet (end-card paper) with a torn leading edge + white rim
  ctx.save(); ctx.beginPath(); const pts = [];
  for (let y = -40; y <= H + 40; y += 46) { const j = (hash01(Math.floor(y / 46) + 7, 5) - 0.5) * 46; pts.push([edge + j, y]); }
  ctx.moveTo(W + 120, -40); pts.forEach((q) => ctx.lineTo(q[0], q[1])); ctx.lineTo(W + 120, H + 40); ctx.closePath(); ctx.clip();
  ctx.fillStyle = '#FFFDF6'; ctx.fillRect(edge - 34, -60, W + 220, H + 120);
  ctx.translate(26, 0); endBg(ctx, K); ctx.translate(-26, 0);
  ctx.restore();
  ctx.strokeStyle = hexA('#3a2c1a', 0.25); ctx.lineWidth = 3; ctx.beginPath(); pts.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1] + 6) : ctx.moveTo(q[0], q[1] + 6))); ctx.stroke();
  ctx.restore();
}

function endCard(ctx, u, K, im) {
  const { ACC } = K;
  endBg(ctx, K);
  // series pill + red opener ribbon, same HUD as the story shots
  drawPill(ctx, K, clamp(springU(u, 28.02, SPRING.snappy), 0, 1.08));
  const ck = springU(u, 28.08, SPRING.bouncy);
  if (ck > 0) {
    const txt = String(K.OPENER).toUpperCase(), sz = fitSize(ctx, txt, 800, DISPLAY, 620, 38, 0.06), pw = Math.min(840, layout(ctx, txt, font(sz, 800, DISPLAY), 0.06 * sz).width + 92), ph = 72;
    ctx.save(); ctx.translate(CX, 374); ctx.rotate(-0.012); ctx.scale(ck, ck);
    piece(ctx, -pw / 2, -ph / 2, pw, ph, ACC, 170, { amp: 3, blur: 12, oy: 6 });
    tape(ctx, -pw / 2 + 14, -ph / 2 + 6, 62, 22, -0.55); tape(ctx, pw / 2 - 14, ph / 2 - 6, 62, 22, -0.55);
    text(ctx, txt, 0, sz * 0.36 - 2, font(sz, 800, DISPLAY), PAPER, 'center', 0.06 * sz);
    ctx.restore();
  }
  // CTA in lower-case outlined caption letters
  const ws = lowWords(K.CF.cta ?? '');
  const st = K.stackLayout(ctx, ws.length ? ws : ['…'], 780, 360, 230, -0.025), cy = 806;
  scrim(ctx, CX, cy, 740, 430, '#FBF6EA', 0.62);
  ctx.save(); K.shake(ctx, u, 28.28, 12, 6, 0.14);
  K.stackDrawAt(ctx, st, CX, cy, (ln, i, base) => {
    const k = springU(u, 28.22 + i * 0.11, SPRING.snappy), kk = clamp(k, 0, 1), last = i === st.lines.length - 1; if (k <= 0) return;
    ctx.save(); ctx.translate(CX, base - ln.asc / 2 + (1 - kk) * 210); ctx.rotate((hash01(i + 21, 9) - 0.5) * 0.045 + (1 - kk) * 0.12 * (i % 2 ? 1 : -1)); ctx.scale(1 + 0.22 * (1 - kk), 1 + 0.22 * (1 - kk));
    capText(ctx, ln.w, 0, ln.asc / 2, ln.size, last ? ACC : PAPER, { track: ln.track });
    ctx.restore();
  });
  ctx.restore();
  const cby = cy + st.total / 2 + 26, mp = E.outCubic(prog(u, 29.0, 29.55));
  marker(ctx, linePts(CX - 190, cby, CX + 180, cby - 5, 24, 5, 5), mp, ACC, 12);
  // handle pill
  const hk = springU(u, 28.85, SPRING.bouncy);
  if (hk > 0) {
    const hs = fitSize(ctx, K.HANDLE, 800, DISPLAY, 660, 50, 0.01), hw = layout(ctx, K.HANDLE, font(hs, 800, DISPLAY), 0.01 * hs).width + 100, hh = 92, hy = Math.min(1338, cby + 132);
    ctx.save(); ctx.translate(CX, hy); ctx.rotate(0.012); ctx.scale(hk, hk);
    rrect(ctx, -hw / 2 + 6, -hh / 2 + 7, hw, hh, 16); ctx.fillStyle = 'rgba(40,28,12,0.28)'; ctx.fill();
    rrect(ctx, -hw / 2, -hh / 2, hw, hh, 16); ctx.fillStyle = K_C_INK; ctx.fill();
    text(ctx, K.HANDLE, 0, hs * 0.36 - 2, font(hs, 800, DISPLAY), PAPER, 'center', 0.01 * hs); ctx.restore();
  }
  // brand lockup
  const lk = springU(u, 29.2, SPRING.snappy);
  if (lk > 0) {
    const lyc = 1430, kl = clamp(lk, 0, 1);
    let lw = 0, lh = 78; if (im.logo) { lw = Math.min(170, im.logo.width * (lh / im.logo.height)); lh = im.logo.height * lw / im.logo.width; }
    const bs = fitSize(ctx, K.BRAND, 800, DISPLAY, 690 - (im.logo ? lw + 26 : 52), 58, 0.06), tw = layout(ctx, K.BRAND, font(bs, 800, DISPLAY), 0.06 * bs).width, tot = (im.logo ? lw + 26 : 52) + tw, x = Math.max(86, CX - tot / 2), y = lyc + (1 - kl) * 22 + bs * 0.36;
    ctx.save(); ctx.globalAlpha = kl;
    if (im.logo) ctx.drawImage(im.logo, x, lyc - lh / 2, lw, lh); else { disc(ctx, x + 16, lyc - 2, 15, ACC); }
    outText(ctx, K.BRAND, x + (im.logo ? lw + 26 : 52), y, font(bs, 800, DISPLAY), K_C_INK, null, 0, 0.06 * bs, 'left');
    ctx.restore();
    const mp2 = E.outCubic(prog(u, 29.4, 29.95)); marker(ctx, linePts(x + 4, lyc + 22, x + tot - 4, lyc + 20, 24, 4, 5), mp2, ACC, 10);
  }
}

function ensure(ctx) {
  if (!WORLD) { WORLD = document.createElement('canvas'); WORLD.width = 1080; WORLD.height = 1920; WX = WORLD.getContext('2d'); }
  if (GRAIN) return;
  const c = document.createElement('canvas'); c.width = c.height = 160;
  const x = c.getContext('2d'), id = x.createImageData(160, 160), r = mulberry32(61);
  for (let i = 0; i < id.data.length; i += 4) { const v = r() < 0.5 ? 20 : 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = Math.floor(r() * 34); }
  x.putImageData(id, 0, 0); GRAIN = (ctx || WX).createPattern(c, 'repeat');
}
export function init(ctx) { ensure(ctx); }
export function post(ctx, s, K) {
  const lit = clamp(E.outCubic(prog((s && s.turn) || 0, 0, 0.8)));
  ctx.save();
  // warm desk-lamp wash from the top-left, stronger once the town wakes
  const g = ctx.createRadialGradient(170, 300, 40, 170, 300, 1300);
  g.addColorStop(0, `rgba(255,198,112,${(0.10 + 0.10 * lit).toFixed(3)})`); g.addColorStop(0.5, `rgba(255,186,104,${(0.03 + 0.04 * lit).toFixed(3)})`); g.addColorStop(1, 'rgba(255,186,104,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, K.W, K.H);
  // gentle vignette to seat the sheet on the desk
  const v = ctx.createRadialGradient(540, 960, 480, 540, 960, 1180);
  v.addColorStop(0, 'rgba(30,18,8,0)'); v.addColorStop(0.72, 'rgba(30,18,8,0.05)'); v.addColorStop(1, 'rgba(24,14,6,0.34)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, K.W, K.H);
  if (GRAIN) { ctx.globalAlpha = 0.5; ctx.fillStyle = GRAIN; ctx.fillRect(0, 0, K.W, K.H); }
  ctx.restore();
}

export default function draw(ctx, s, K, im) {
  ensure();
  const { u } = s;
  if (u >= 28) { endCard(ctx, u, K, im); return; }
  if (u >= 26) { tear(ctx, u, K, im, s); return; }
  // paint the world into the offscreen buffer, then blit it through this shot's camera
  drawWorldTo(WX, s, K, im);
  ctx.save();
  K.shake(ctx, u, 10, 10, 5, 0.16);
  blitCam(ctx, cameraAt(u));
  ctx.restore();
  if (u < 4) opener(ctx, u, K);
  else if (u < 10) problem(ctx, u, K);
  else if (u < 14) hook(ctx, u, K);
  else if (u < 16) benefit(ctx, u, K, 0);
  else if (u < 18) benefit(ctx, u, K, 1);
  else if (u < 20) benefit(ctx, u, K, 2);
  else stat(ctx, u, K, im);
  // reel HUD: series pill + chapter ribbon
  drawPill(ctx, K, clamp(springU(u, 0.06, SPRING.snappy), 0, 1.08));
  if (u >= 4) drawRibbon(ctx, u, K);
}
