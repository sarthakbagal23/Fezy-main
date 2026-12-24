// RISO — "Riso Zine" ("Word on the street…").
// Risograph zine print: cream paper, flat spot inks (blue, fluoro pink, yellow) printed as misregistered multiply plates.
// Viral reel cut: one camera shot per segment, lit shopfront with glow and garlands, series pill + chapter ribbon, lowercase outlined captions.
import { DISPLAY, UI, TAU, E, prog, lerp, clamp, springU, SPRING, font, layout, fitSize, cover, hexA, hash01, mulberry32, text, rrect } from './_kit.js';

export const meta = {
  id: 'riso', name: 'Riso Zine', opener: 'Word on the street…',
  palette: { bg: '#F4EFE2', ink: '#1D2A6B', accent: '#FF4F8B' },
  blurb: 'Three flat spot inks, halftone dots and proud misregistration on warm paper.',
};

const CX = 505, PAPER = '#F4EFE2', BLUE = '#1D2A6B', PINK = '#FF4F8B', YELL = '#FFD60A';
let GRAIN = null, GRAIN_CANVAS = null, WORLD = null, WX = null;
const OFF = { [BLUE]: [0, 0], [PINK]: [5, -4], [YELL]: [-4, 4] };

const low = (x) => String(x ?? '').toLowerCase();
function copyFor(K) {
  return {
    OP: K.OPENER_W.map((w) => w.toLowerCase()),
    HOOK: K.HOOK_W.map((w) => w.toLowerCase()),
    BEN: K.BENE_W.map((ws) => ws.map((w) => w.toLowerCase())),
    CTA: K.CTA_W.map((w) => w.toLowerCase()),
  };
}

function ensure(ctx) {
  if (!WORLD) {
    WORLD = document.createElement('canvas'); WORLD.width = 1080; WORLD.height = 1920;
    WX = WORLD.getContext('2d', { alpha: false });
  }
  if (!GRAIN_CANVAS) {
    const c = document.createElement('canvas'); c.width = c.height = 180;
    const x = c.getContext('2d'), id = x.createImageData(180, 180), r = mulberry32(67);
    for (let i = 0; i < id.data.length; i += 4) { const v = r(), dark = v < 0.5; id.data[i] = dark ? 30 : 255; id.data[i + 1] = dark ? 22 : 250; id.data[i + 2] = dark ? 18 : 235; id.data[i + 3] = Math.floor(r() * 30); }
    x.putImageData(id, 0, 0); GRAIN_CANVAS = c;
  }
  if (ctx && !GRAIN) GRAIN = ctx.createPattern(GRAIN_CANVAS, 'repeat');
}

// ---------------------------------------------------------------- print helpers
function plate(ctx, color, fn, alpha = 1) {
  const o = OFF[color] || [0, 0];
  ctx.save(); ctx.translate(o[0], o[1]); ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha *= clamp(alpha); fn(ctx, color); ctx.restore();
}
function rect(ctx, color, x, y, w, h, alpha = 1) {
  if (w <= 0 || h <= 0 || alpha <= 0.004) return;
  plate(ctx, color, (c, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); }, alpha);
}
function circ(ctx, color, x, y, r, alpha = 1) {
  if (r <= 0 || alpha <= 0.004) return;
  plate(ctx, color, (c, col) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }, alpha);
}
function poly(ctx, color, pts, alpha = 1) {
  if (alpha <= 0.004) return;
  plate(ctx, color, (c, col) => { c.fillStyle = col; c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); c.fill(); }, alpha);
}
function hdots(ctx, color, x, y, w, h, alpha = 0.5, gap = 13, r = 3.2) {
  if (alpha <= 0.004 || w <= 0 || h <= 0) return;
  const o = OFF[color] || [0, 0];
  ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha *= clamp(alpha); ctx.fillStyle = color; ctx.translate(o[0], o[1]); ctx.beginPath();
  for (let yy = y, row = 0; yy < y + h; yy += gap, row++) for (let xx = x + (row % 2 ? gap / 2 : 0); xx < x + w; xx += gap) { ctx.moveTo(xx + r, yy); ctx.arc(xx, yy, r, 0, TAU); }
  ctx.fill(); ctx.restore();
}
function dotGrid(ctx, color, x0, x1, y0, y1, step, r, alpha) {
  if (alpha <= 0.004) return;
  ctx.save(); ctx.fillStyle = hexA(color, alpha); ctx.beginPath();
  for (let yy = y0, row = 0; yy < y1; yy += step, row++) for (let xx = x0 + (row % 2 ? step / 2 : 0); xx < x1; xx += step) { ctx.moveTo(xx + r, yy); ctx.arc(xx, yy, r, 0, TAU); }
  ctx.fill(); ctx.restore();
}
// overprinted stat type: two ink plates, slightly out of register
function txt(ctx, str, x, y, size, color, o = {}) {
  const { align = 'center', fam = DISPLAY, weight = 800, track = -0.02 * size, alpha = 1, scale = 1, rot = 0 } = o, f = font(size, weight, fam);
  ctx.save(); ctx.globalAlpha *= clamp(alpha); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(scale, scale);
  if (color === PAPER) { text(ctx, str, 0, 0, f, PAPER, align, track); ctx.restore(); return; }
  const layers = color === BLUE ? [PINK, BLUE] : color === PINK ? [BLUE, PINK] : [BLUE, YELL];
  for (const c of layers) { const off = OFF[c]; ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.translate(off[0], off[1]); text(ctx, str, 0, 0, f, c, align, track); ctx.restore(); }
  ctx.restore();
}
// Lower-case caption word: flat riso fill + thick blue keyline + misregistered spot-colour shadow.
function inkWord(ctx, str, x, y, size, o = {}) {
  const { fill = PAPER, outline = BLUE, lw = Math.max(8, size * 0.085), shadow = PINK, soff = [size * 0.05, size * 0.065], align = 'center', track = -0.02 * size, scale = 1, rot = 0, alpha = 1 } = o;
  if (alpha <= 0.01 || !str) return;
  ctx.save(); ctx.globalAlpha *= clamp(alpha); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(scale, scale);
  const f = font(size, 800, DISPLAY);
  ctx.font = f; ctx.textAlign = align; ctx.textBaseline = 'alphabetic'; ctx.letterSpacing = `${track}px`; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (shadow) { ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = shadow; ctx.globalAlpha *= 0.9; ctx.fillText(str, soff[0], soff[1]); ctx.restore(); }
  if (outline && lw > 0) { ctx.lineWidth = lw; ctx.strokeStyle = outline; ctx.strokeText(str, 0, 0); }
  ctx.fillStyle = fill; ctx.fillText(str, 0, 0);
  ctx.restore();
}

function heartPath(ctx) { ctx.moveTo(0, 18); ctx.bezierCurveTo(-34, -10, -26, -34, -8, -30); ctx.bezierCurveTo(-2, -29, 0, -24, 0, -22); ctx.bezierCurveTo(0, -24, 2, -29, 8, -30); ctx.bezierCurveTo(26, -34, 34, -10, 0, 18); ctx.closePath(); }
function heart(ctx, x, y, s, col, alpha = 1) {
  if (alpha <= 0.01) return;
  ctx.save(); ctx.globalAlpha *= clamp(alpha); ctx.translate(x, y); ctx.scale(s, s);
  ctx.save(); ctx.translate(4, 5); ctx.fillStyle = BLUE; ctx.beginPath(); heartPath(ctx); ctx.fill(); ctx.restore();
  ctx.fillStyle = col; ctx.beginPath(); heartPath(ctx); ctx.fill();
  ctx.restore();
}
function star4(ctx, x, y, r, col, rot = 0, alpha = 1) {
  if (alpha <= 0.01 || r <= 0) return;
  ctx.save(); ctx.globalAlpha *= clamp(alpha); ctx.translate(x, y); ctx.rotate(rot); ctx.fillStyle = col; ctx.beginPath();
  for (let i = 0; i < 8; i++) { const rr = i % 2 ? r * 0.34 : r, a = i * Math.PI / 4; if (i) ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  ctx.closePath(); ctx.fill(); ctx.restore();
}

// ---------------------------------------------------------------- camera: one shot per segment, hard cuts, slow move inside
function camAt(u) {
  let k = 0, a, b;
  if (u < 4) { k = E.inOutSine(prog(u, 0, 4)); a = [1.06, 480, 990]; b = [1.12, 600, 1030]; }
  else if (u < 10) { k = E.inOutSine(prog(u, 4, 10)); a = [1.15, 525, 1060]; b = [1.30, 470, 1140]; }
  else if (u < 14) { k = E.outCubic(prog(u, 10, 14)); a = [1.22, 520, 1140]; b = [1.10, 495, 1070]; }
  else if (u < 16) { k = E.inOutSine(prog(u, 14, 16)); a = [1.34, 360, 1220]; b = [1.27, 380, 1250]; }
  else if (u < 18) { k = E.inOutSine(prog(u, 16, 18)); a = [1.30, 560, 1250]; b = [1.24, 545, 1220]; }
  else if (u < 20) { k = E.inOutSine(prog(u, 18, 20)); a = [1.04, 540, 1120]; b = [1.10, 540, 1150]; }
  else if (u < 26) { k = E.inOutSine(prog(u, 20, 26)); a = [1.07, 525, 990]; b = [1.19, 510, 1010]; }
  else { k = E.inOutSine(prog(u, 26, 28)); a = [1.22, 520, 1000]; b = [1.30, 520, 1000]; }
  const sc = lerp(a[0], b[0], k), fx = lerp(a[1], b[1], k), fy = lerp(a[2], b[2], k);
  let ox = clamp(540 - fx * sc, 1080 - 1080 * sc, 0), oy = clamp(960 - fy * sc, 1920 - 1920 * sc, 0);
  if (u >= 9.98 && u < 10.6) { const d = u - 10, sh = 7 * Math.exp(-Math.max(0, d) / 0.12); ox = clamp(ox + Math.sin(u * 90) * sh, 1080 - 1080 * sc, 0); oy = clamp(oy + Math.cos(u * 80) * sh * 0.8, 1920 - 1920 * sc, 0); }
  return { sc, ox, oy };
}

// ---------------------------------------------------------------- the world (painted to a 1080x1920 buffer)
function person(ctx, x, feet, sc, ink, accent, o = {}) {
  const { mood = 1, jump = 0, armR = 0.12, armL = 0.12, lean = 0, alpha = 1, hat = null, bob = 0 } = o;
  if (alpha <= 0.01 || sc <= 0.01) return;
  ctx.save(); ctx.globalAlpha *= clamp(alpha); ctx.translate(x, feet + jump + bob); ctx.rotate(lean); ctx.scale(sc, sc);
  ctx.fillStyle = hexA(BLUE, 0.2); ctx.beginPath(); ctx.ellipse(0, 2, 44, 9, 0, 0, TAU); ctx.fill();
  // legs
  ctx.fillStyle = BLUE;
  ctx.beginPath(); ctx.moveTo(-20, 0); ctx.lineTo(-10, -54); ctx.lineTo(-1, -54); ctx.lineTo(-5, 0); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(3, -54); ctx.lineTo(12, -54); ctx.lineTo(24, 0); ctx.closePath(); ctx.fill();
  // coat: accent plate out of register, then ink body
  const coat = (dx, dy, fill) => { ctx.save(); ctx.translate(dx, dy); ctx.fillStyle = fill; ctx.beginPath(); ctx.moveTo(-34, -46); ctx.quadraticCurveTo(-40, -112, -22, -126); ctx.lineTo(22, -126); ctx.quadraticCurveTo(40, -112, 34, -46); ctx.closePath(); ctx.fill(); ctx.restore(); };
  coat(6, 5, accent); coat(0, 0, ink);
  // arms
  const arm = (side, up) => {
    const u01 = Math.max(0.08, clamp(up)), sx = side * 26, sy = -108, ex = side * (44 + u01 * 28), ey = -108 - u01 * 82 + (1 - u01) * 24;
    ctx.strokeStyle = ink; ctx.lineWidth = 15; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(side * (40 + u01 * 16), lerp(sy, ey, 0.5), ex, ey); ctx.stroke();
    ctx.fillStyle = PAPER; ctx.strokeStyle = BLUE; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(ex, ey, 10, 0, TAU); ctx.fill(); ctx.stroke();
  };
  arm(-1, armL); arm(1, armR);
  // collar + cut-out paper head with keyline
  ctx.fillStyle = PAPER; ctx.beginPath(); ctx.roundRect(-18, -132, 36, 14, 7); ctx.fill();
  ctx.fillStyle = PAPER; ctx.strokeStyle = BLUE; ctx.lineWidth = 5.5; ctx.beginPath(); ctx.arc(0, -160, 30, 0, TAU); ctx.fill(); ctx.stroke();
  if (hat) {
    ctx.fillStyle = hat; ctx.beginPath(); ctx.arc(0, -166, 28, Math.PI, TAU); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.roundRect(-33, -171, 66, 9, 4.5); ctx.fill();
    ctx.fillStyle = PAPER; ctx.beginPath(); ctx.arc(0, -188, 7, 0, TAU); ctx.fill();
  }
  ctx.fillStyle = BLUE; ctx.beginPath(); ctx.arc(-10, -162, 3.6, 0, TAU); ctx.arc(10, -162, 3.6, 0, TAU); ctx.fill();
  ctx.lineCap = 'round'; ctx.strokeStyle = BLUE; ctx.lineWidth = 4;
  if (mood > 0) {
    ctx.fillStyle = hexA(PINK, 0.55); ctx.beginPath(); ctx.arc(-19, -152, 5, 0, TAU); ctx.arc(19, -152, 5, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -152, 9, 0.2, Math.PI - 0.2); ctx.stroke();
  } else { ctx.beginPath(); ctx.moveTo(-8, -148); ctx.lineTo(8, -148); ctx.stroke(); }
  ctx.restore();
}

function scene(ctx, s, K, im) {
  const { u, t, turn } = s, { W, H } = K;
  const lit = clamp(E.outCubic(prog(turn, 0, 0.75)));
  const WLo = (d) => clamp(E.outCubic(prog(turn, d, d + 0.34)));
  const tq = Math.floor(t * 12) / 12;

  // paper base + warm desk-edge vignette
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);
  { const vg = ctx.createRadialGradient(540, 980, 420, 540, 980, 1320);
    vg.addColorStop(0, 'rgba(255,250,238,0)'); vg.addColorStop(0.72, 'rgba(120,96,64,0.05)'); vg.addColorStop(1, 'rgba(80,60,36,0.2)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H); }

  // sun: flat yellow disc with pink overprint; rays wake at the turn
  { const sy = lerp(700, 648, lit); circ(ctx, YELL, 540, sy, 196, 0.95); circ(ctx, PINK, 549, sy + 6, 158, 0.12 + 0.8 * lit);
    for (let i = 0; i < 26; i++) { const a = i / 26 * TAU; rect(ctx, PINK, 540 + Math.cos(a) * 226 - 7, sy + Math.sin(a) * 226 - 7, 13, 13, 0.7); }
    if (lit > 0.05) for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + 0.12 + (1 - lit) * 0.3, r0 = 258, r1 = 258 + (i % 2 ? 106 : 62) * lit; plate(ctx, i % 2 ? PINK : YELL, (c, col) => { c.strokeStyle = col; c.lineWidth = 16; c.lineCap = 'round'; c.beginPath(); c.moveTo(540 + Math.cos(a) * r0, sy + Math.sin(a) * r0 * 0.95); c.lineTo(540 + Math.cos(a) * r1, sy + Math.sin(a) * r1 * 0.95); c.stroke(); }, 0.92); } }

  // clouds (flat blue + halftone), drifting in 12 fps steps
  for (const [bx, by, bw, sp] of [[0, 420, 200, 8], [660, 330, 240, -6], [120, 620, 150, 5]]) { const xx = ((bx + tq * sp) % 1200 + 1200) % 1200 - 90; plate(ctx, BLUE, (c, col) => { c.fillStyle = col; c.beginPath(); c.roundRect(xx, by, bw, 48, 24); c.roundRect(xx + bw * 0.22, by - 26, bw * 0.36, 52, 26); c.roundRect(xx + bw * 0.5, by - 14, bw * 0.34, 46, 23); c.fill(); }, 0.9); hdots(ctx, PINK, xx, by + 30, bw, 22, 0.5 * (0.2 + 0.8 * lit), 11, 2.6); }
  if (lit > 0.4) for (let i = 0; i < 3; i++) { const bx = 250 + i * 54 + Math.sin(t * 0.8 + i) * 14, by = 520 + i * 16 + Math.cos(t * 1.1 + i * 2) * 8; ctx.strokeStyle = hexA(BLUE, 0.7 * lit); ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(bx - 14, by); ctx.quadraticCurveTo(bx - 6, by - 9, bx, by); ctx.quadraticCurveTo(bx + 6, by - 9, bx + 14, by); ctx.stroke(); }

  // distant skyline blocks
  for (const [bx, bw, bh] of [[-10, 150, 190], [250, 120, 150], [770, 110, 170], [980, 130, 200]]) rect(ctx, BLUE, bx, 1352 - bh, bw, bh, 0.15);

  const BASE = 1352;
  // side shops with own windows and doors
  const sideShop = (x, w, top, flip) => {
    rect(ctx, BLUE, x, top, w, BASE - top, 0.95);
    rect(ctx, BLUE, x - 8, top - 18, w + 16, 24, 0.95);
    ctx.fillStyle = PAPER; ctx.fillRect(x, top + 12, w, 5);
    for (let c = 0; c < 2; c++) {
      const wx = x + 30 + c * 96, wy = top + 40, ww = 62, wh = 68, ll = WLo(0.24 + (flip ? 0.1 : 0) + c * 0.07);
      ctx.fillStyle = PAPER; ctx.fillRect(wx - 5, wy - 5, ww + 10, wh + 10);
      plate(ctx, YELL, (c2, col) => { c2.fillStyle = col; c2.fillRect(wx, wy, ww, wh); }, 0.14 + 0.86 * ll);
      hdots(ctx, PINK, wx, wy, ww, wh, 0.35 * (0.2 + 0.8 * ll), 11, 2.6);
      rect(ctx, BLUE, wx + ww / 2 - 3, wy, 6, wh, 0.95); rect(ctx, BLUE, wx, wy + wh / 2 - 3, ww, 6, 0.95);
    }
    rect(ctx, flip ? YELL : PINK, x + 14, top + 130, w - 28, 22, 0.25 + 0.7 * lit);
    ctx.fillStyle = PAPER; ctx.fillRect(x + w / 2 - 34, BASE - 110, 68, 110);
    rect(ctx, BLUE, x + w / 2 - 28, BASE - 104, 56, 104, 0.9);
    hdots(ctx, YELL, x + w / 2 - 28, BASE - 104, 56, 104, 0.3 + 0.5 * lit, 11, 2.8);
  };
  sideShop(36, 226, 1082, false);
  sideShop(818, 226, 1068, true);

  // hero shop: wall + roof band + sign
  rect(ctx, BLUE, 286, 950, 508, BASE - 950, 1);
  hdots(ctx, PINK, 286, 1262, 508, 90, 0.32 + 0.3 * lit, 14, 3.2);
  rect(ctx, BLUE, 298, 878, 484, 74, 1);
  ctx.fillStyle = PAPER; ctx.fillRect(286, 1038, 508, 8);
  { const sx = 330, sy = 944, sw = 420, sh = 86;
    ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = YELL; ctx.fillRect(sx - 8, sy + 8, sw, sh); ctx.fillStyle = PINK; ctx.fillRect(sx + 8, sy - 8, sw, sh); ctx.restore();
    ctx.fillStyle = PAPER; ctx.fillRect(sx, sy, sw, sh);
    ctx.strokeStyle = BLUE; ctx.lineWidth = 5; ctx.strokeRect(sx, sy, sw, sh);
    if (im.logo) { try { const dw = Math.min(200, im.logo.width * (56 / im.logo.height)), dh = im.logo.height * dw / im.logo.width; ctx.drawImage(im.logo, 540 - dw / 2, sy + sh / 2 - dh / 2, dw, dh); } catch (e) { /* bad logo: keep the frame */ } }
    else { const bs = fitSize(ctx, K.BRAND, 800, DISPLAY, sw - 56, 44, 0.05); text(ctx, K.BRAND, 540, sy + sh / 2 + bs * 0.36, font(bs, 800, DISPLAY), BLUE, 'center', 0.05 * bs); } }

  // string of bulbs under the trim (lit after the turn)
  for (let i = 0; i < 17; i++) { const bx = 314 + i * 28.25, on = lit > 0.12; if (on) { ctx.fillStyle = hexA(i % 2 ? PINK : YELL, 0.22 * lit); ctx.beginPath(); ctx.arc(bx, 1062, 20, 0, TAU); ctx.fill(); } circ(ctx, on ? (i % 2 ? PINK : YELL) : BLUE, bx, 1062, 7, on ? 0.95 : 0.35); }

  // awning stripes (pink + yellow plate slam in at the turn)
  for (let i = 0; i < 8; i++) { poly(ctx, i % 2 ? PINK : YELL, [[304 + i * 59, 1076], [363 + i * 59, 1076], [374 + i * 59 + (i === 7 ? 10 : 0), 1128], [313 + i * 59 - (i === 0 ? 10 : 0), 1128]], 0.22 + 0.74 * lit); }

  // windows + warm halftone glow
  const win = (wx, wy, ww, wh, delay) => {
    const ll = WLo(delay);
    if (ll > 0.03) { ctx.save(); const g = ctx.createRadialGradient(wx + ww / 2, wy + wh / 2, 12, wx + ww / 2, wy + wh / 2, 210); g.addColorStop(0, hexA(YELL, 0.34 * ll)); g.addColorStop(1, hexA(YELL, 0)); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(wx + ww / 2, wy + wh / 2, 210, 0, TAU); ctx.fill(); ctx.restore(); }
    ctx.fillStyle = PAPER; ctx.fillRect(wx - 10, wy - 10, ww + 20, wh + 20);
    ctx.strokeStyle = BLUE; ctx.lineWidth = 5; ctx.strokeRect(wx - 10, wy - 10, ww + 20, wh + 20);
    rect(ctx, YELL, wx, wy, ww, wh, 0.12 + 0.86 * ll);
    rect(ctx, PINK, wx + 4, wy + 4, ww - 8, wh - 8, 0.05 + 0.72 * ll);
    hdots(ctx, BLUE, wx, wy, ww, wh, 0.4 * (0.3 + 0.7 * ll), 12, 3);
    rect(ctx, BLUE, wx + ww / 2 - 4, wy, 8, wh, 0.95); rect(ctx, BLUE, wx, wy + wh * 0.46 - 4, ww, 8, 0.95);
    if (ll > 0.5) { // little paper display pieces in the window
      const a = 1 - clamp((ll - 0.5) / 0.5);
      star4(ctx, wx + 34, wy + wh - 30, 15, PAPER, 0.2, 0.9 * (1 - a)); heart(ctx, wx + ww - 34, wy + wh - 34, 0.56, PAPER, 0.85 * (1 - a));
    }
  };
  win(318, 1142, 136, 126, 0.08); win(626, 1142, 136, 126, 0.16);

  // door (fills with warm overprint at the turn)
  { const dx = 474, dy = 1200, dw = 100, dh = 152, dl = WLo(0.04);
    if (dl > 0.03) { ctx.save(); const g = ctx.createRadialGradient(dx + dw / 2, dy + dh * 0.6, 8, dx + dw / 2, dy + dh * 0.6, 190); g.addColorStop(0, hexA(YELL, 0.38 * dl)); g.addColorStop(1, hexA(YELL, 0)); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(dx + dw / 2, dy + dh * 0.6, 190, 0, TAU); ctx.fill(); ctx.restore(); }
    ctx.fillStyle = PAPER; ctx.fillRect(dx - 10, dy - 10, dw + 20, dh + 10);
    ctx.strokeStyle = BLUE; ctx.lineWidth = 5; ctx.strokeRect(dx - 10, dy - 10, dw + 20, dh + 10);
    rect(ctx, YELL, dx, dy, dw, dh, 0.12 + 0.86 * dl);
    rect(ctx, PINK, dx, dy + dh * 0.35, dw, dh * 0.65, 0.05 + 0.82 * dl);
    hdots(ctx, BLUE, dx, dy, dw, dh, 0.5 * (0.25 + 0.75 * dl), 12, 3.2);
    circ(ctx, BLUE, dx + dw - 18, dy + dh / 2, 7, 1); }

  // CLOSED tag: swings until the town wakes
  { const gone = prog(turn, 0.1, 0.5);
    if (gone < 1) { ctx.save(); ctx.globalAlpha = 1 - gone; const tx = 386, ty = 1172 + gone * 46;
      ctx.strokeStyle = BLUE; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(tx - 22, 1128); ctx.lineTo(tx, ty - 24); ctx.moveTo(tx + 22, 1128); ctx.lineTo(tx, ty - 24); ctx.stroke();
      ctx.translate(tx, ty); ctx.rotate(-0.07 + Math.sin(t * 2) * 0.05 + gone * 0.34);
      ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = PINK; ctx.fillRect(-64, -24, 132, 52); ctx.restore();
      ctx.fillStyle = PAPER; ctx.fillRect(-70, -28, 140, 52); ctx.strokeStyle = BLUE; ctx.lineWidth = 5; ctx.strokeRect(-70, -28, 140, 52);
      text(ctx, 'CLOSED', 0, 9, font(27, 600, UI), BLUE, 'center', 3); ctx.restore(); } }

  // paper bunting across the roof (comes alive at the turn)
  { const x0 = 262, x1 = 818, y0 = 868, sag = 44, n = 11;
    ctx.strokeStyle = BLUE; ctx.lineWidth = 4; ctx.beginPath();
    for (let i = 0; i <= 30; i++) { const q = i / 30, x = lerp(x0, x1, q), y = y0 + Math.sin(q * Math.PI) * sag; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
    ctx.stroke();
    for (let i = 0; i < n; i++) { const q = (i + 0.5) / n, x = lerp(x0, x1, q), y = y0 + Math.sin(q * Math.PI) * sag, sway = Math.sin(t * 2.2 + i * 0.7) * (2 + 5 * lit), sz = 0.42 + 0.58 * lit, col = [PINK, YELL, BLUE, YELL][i % 4];
      ctx.save(); ctx.translate(x, y); ctx.rotate(sway * 0.012);
      ctx.fillStyle = hexA(col, 0.3 + 0.7 * lit); ctx.beginPath(); ctx.moveTo(-17 * sz, 0); ctx.lineTo(17 * sz, 0); ctx.lineTo(sway, 36 * sz); ctx.closePath(); ctx.fill();
      ctx.restore(); } }

  // lamp posts (glow on after the turn)
  const lamp = (lx, topY, dl) => {
    const ll = WLo(dl);
    ctx.strokeStyle = BLUE; ctx.lineWidth = 10; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(lx, BASE); ctx.lineTo(lx, topY); ctx.quadraticCurveTo(lx + 2, topY - 26, lx + 46, topY - 24); ctx.stroke();
    ctx.fillStyle = BLUE; ctx.fillRect(lx - 16, BASE - 16, 32, 16);
    if (ll > 0.03) { const g = ctx.createRadialGradient(lx + 46, topY - 6, 4, lx + 46, topY - 6, 150); g.addColorStop(0, hexA(YELL, 0.66 * ll)); g.addColorStop(0.55, hexA(YELL, 0.28 * ll)); g.addColorStop(1, hexA(YELL, 0)); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(lx + 46, topY - 6, 150, 0, TAU); ctx.fill(); }
    ctx.fillStyle = ll > 0.5 ? YELL : PAPER; ctx.strokeStyle = BLUE; ctx.lineWidth = 5; ctx.beginPath(); ctx.roundRect(lx + 28, topY - 22, 36, 30, [4, 4, 14, 14]); ctx.fill(); ctx.stroke();
    if (ll > 0.03) { circ(ctx, PINK, lx + 50, topY - 4, 12, 0.7 * ll); for (let i = 0; i < 5; i++) { const a = Math.PI + i / 4 * Math.PI; plate(ctx, YELL, (c, col) => { c.strokeStyle = col; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.moveTo(lx + 46 + Math.cos(a) * 34, topY - 6 + Math.sin(a) * 34); c.lineTo(lx + 46 + Math.cos(a) * 52 * ll, topY - 6 + Math.sin(a) * 52 * ll); c.stroke(); }, 0.85 * ll); } } };
  lamp(96, 1030, 0.14); lamp(916, 1050, 0.2);

  // street strip + dotted paper foreground
  rect(ctx, BLUE, 0, BASE, W, 74, 0.96);
  for (let i = 0; i < 7; i++) { ctx.fillStyle = PAPER; ctx.fillRect(40 + i * 160, BASE + 30, 86, 14); }
  hdots(ctx, PINK, 0, BASE + 48, W, 26, 0.35 + 0.3 * lit, 12, 2.8);
  dotGrid(ctx, BLUE, 26, W, 1466, H, 52, 2.3, 0.1 + 0.05 * lit);

  // ---- people
  const FEET = 1512;
  const heroX = u < 10 ? (u < 4 ? 232 + Math.sin(t * 1.6) * 8 : lerp(252, 402, E.inOutSine(prog(u, 4, 10)))) : 430;
  if (turn < 0.05) {
    [[150, 0.82], [262, 0.86], [742, 0.88], [872, 0.8], [975, 0.84]].forEach(([nx, ns]) => person(ctx, nx, FEET, ns, BLUE, BLUE, { alpha: 0.2, mood: -1, hat: null, bob: Math.sin(t * 1.5 + nx) * 1.5 }));
    person(ctx, heroX, FEET, 0.92, BLUE, BLUE, { alpha: 0.52, mood: -1, hat: null, armR: u >= 4 ? 0.3 : 0.12, bob: -Math.abs(Math.sin(u * 3)) * 5 - Math.sin(t * 1.8) * 2 });
  } else {
    const hop = Math.abs(Math.sin(Math.max(0, turn) * 3.0)) * 18;
    const wave = 0.55 + 0.28 * Math.sin(t * 7.5);
    const heroArm = u < 14 ? 0.9 + 0.1 * Math.sin(t * 9) : u < 16 ? 1 : u < 18 ? 0.34 : u < 20 ? wave : 0.5 + 0.2 * Math.sin(t * 5);
    person(ctx, 430, FEET, 0.92, BLUE, PINK, { mood: 1, jump: -hop, hat: YELL, armR: heroArm, armL: 0.18, lean: u >= 16 && u < 18 ? 0.05 : 0, bob: Math.sin(t * 2.3) * 2 });
    const crew = [
      { x: 150, sc: 0.82, ink: PINK, acc: YELL, hat: null, d: 0.24, arm: 0.8 },
      { x: 262, sc: 0.86, ink: BLUE, acc: YELL, hat: PINK, d: 0.32, arm: 0.55 },
      { x: 742, sc: 0.88, ink: YELL, acc: PINK, hat: BLUE, d: 0.28, arm: 0.7 },
      { x: 872, sc: 0.8, ink: PINK, acc: BLUE, hat: null, d: 0.38, arm: 0.5 },
      { x: 975, sc: 0.84, ink: BLUE, acc: PINK, hat: YELL, d: 0.44, arm: 0.85 },
    ];
    crew.forEach((c, i) => {
      const k = clamp(springU(turn, c.d, SPRING.bouncy), 0, 1.12); if (k <= 0) return;
      let px = c.x;
      if (i === 2 && u >= 16) px = u < 18 ? lerp(742, 604, E.inOutSine(prog(u, 16, 18))) : 604;
      const cheer = u >= 18 && u < 20 ? hop * 0.85 : Math.sin(t * 3 + i * 1.3) * 3;
      const arm = u >= 14 && u < 20 ? c.arm : 0.35 + 0.2 * Math.sin(t * 5 + i);
      person(ctx, px, FEET, c.sc * Math.min(1, k), c.ink, c.acc, { mood: 1, jump: -cheer, hat: c.hat, armR: arm, armL: i % 2 ? 0.5 : 0.15, bob: Math.sin(t * 2.2 + i) * 2 });
    });
    // S4: sparkles over the window the hero presents
    if (u >= 14 && u < 16) {
      const a4 = Math.min(1, Math.sin(Math.PI * prog(u, 14.02, 15.98)) * 2.2);
      star4(ctx, 356, 1120 + Math.sin(t * 4) * 6, 22, PAPER, t * 0.4, a4 * 0.95);
      star4(ctx, 420, 1086 + Math.cos(t * 3.4) * 6, 15, YELL, -t * 0.5, a4);
      star4(ctx, 700, 1110 + Math.sin(t * 3.6) * 5, 17, PAPER, t * 0.3, a4 * 0.9);
    }
    // S5: a heart floats up between the hero and the neighbour who walks over
    if (u >= 16 && u < 18) {
      const p = prog(u, 16.05, 17.95), al = Math.min(1, Math.sin(Math.PI * clamp(p)) * 1.8);
      heart(ctx, 520, 1215 - 90 * E.outCubic(p), 1.15 * clamp(springU(u, 16.05, SPRING.bouncy), 0, 1.1), PINK, al);
      star4(ctx, 392, 1100 - 56 * p, 18, YELL, t * 0.6, al * 0.9);
      star4(ctx, 668, 1070 - 48 * p, 14, YELL, -t * 0.5, al * 0.9);
    }
  }
  // drifting sparkles once the town is lit
  if (lit > 0.3) { const r = mulberry32(37); for (let i = 0; i < 9; i++) { const sx = 150 + r() * 780, sy = 760 + r() * 480 - ((t * 18 + i * 53) % 90), on = 0.35 + 0.35 * Math.sin(t * 2.6 + i * 1.4); star4(ctx, sx, sy, 9 + (i % 3) * 5, i % 3 ? YELL : PINK, t * 0.3 + i, clamp(on) * lit); } }

  // paper confetti: at the turn and again at beat 18
  const conf = (p, sd, n) => {
    if (p <= 0 || p >= 1) return;
    const r = mulberry32(sd);
    for (let i = 0; i < n; i++) {
      const a = -Math.PI * (0.1 + r() * 0.8), v = 380 + r() * 460, x = 540 + Math.cos(a) * v * E.outCubic(p), y = 1010 + Math.sin(a) * v * E.outCubic(p) + 500 * p * p, w = 16 + r() * 16, h = 8 + r() * 10, rot = p * 6 * (i % 2 ? 1 : -1) + i;
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.globalAlpha = (1 - p * p) * 0.95; ctx.fillStyle = [PINK, YELL, BLUE, PINK, YELL][i % 5]; ctx.fillRect(-w / 2, -h / 2, w, h); ctx.restore();
    }
  };
  conf(prog(turn, 0.02, 1.25), 43, 22);
  conf(prog(u, 18.02, 19.35), 57, 26);

  if (turn >= 0 && turn < 0.3) { ctx.fillStyle = hexA('#FFF8E8', 0.45 * (1 - turn / 0.3)); ctx.fillRect(0, 0, W, H); }
}

function paintWorld(s, K, im) {
  const wx = WX; if (!wx) return;
  const { t } = s, lui = s.u >= 26 ? 38 : s.u;
  const st = { u: lui, t, turn: lui - 10, gold: 0 };
  wx.save(); wx.setTransform(1, 0, 0, 1, 0, 0); wx.globalAlpha = 1; wx.globalCompositeOperation = 'source-over';
  scene(wx, st, K, im);
  wx.restore();
}
function blitWorld(ctx, s, K) {
  const { sc, ox, oy } = camAt(s.u);
  ctx.save(); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(WORLD, ox, oy, K.W * sc, K.H * sc);
  ctx.restore();
}

// ---------------------------------------------------------------- overlay shots
function stackWords(ctx, K, ws, cy, maxW, maxH, cap, u, u0, o = {}) {
  const st = K.stackLayout(ctx, ws, maxW, maxH, cap, -0.03);
  let y = cy - st.total / 2;
  st.lines.forEach((ln, i) => {
    const base = y + ln.asc, last = i === st.lines.length - 1;
    const k = springU(u, u0 + i * (o.step ?? 0.15), o.spring ?? SPRING.bouncy), kc = clamp(k, 0, 1);
    y += ln.asc + st.gap;
    if (k <= 0) return;
    const rise = o.rise ?? 60, over = o.over ?? 0.14;
    const cxw = o.x ?? CX, cyw = base - ln.asc / 2, rot = (hash01(i + 3, 8) - 0.5) * 0.035 + (1 - kc) * 0.1 * (i % 2 ? 1 : -1);
    const sc = (0.84 + 0.16 * clamp(k, 0, 1.08)) * (1 + over * (1 - kc));
    ctx.save();
    ctx.globalAlpha *= clamp(o.alpha ?? 1);
    ctx.translate(o.dx ?? 0, o.dy ?? 0);
    ctx.translate(cxw, cyw + (1 - kc) * rise); ctx.rotate(rot); ctx.scale(sc, sc); ctx.translate(-cxw, -cyw);
    inkWord(ctx, ln.w, cxw, base, ln.size, {
      fill: last ? (o.accFill ?? PINK) : (o.fill ?? PAPER),
      shadow: last ? (o.accShadow ?? YELL) : (o.shadow ?? PINK),
      track: ln.track, alpha: clamp(k * 3, 0, 1),
    });
    ctx.restore();
  });
  return st;
}

function pill(ctx, K) {
  const bs = fitSize(ctx, K.BRAND, 800, DISPLAY, 600, 26, 0.12), f = font(bs, 800, DISPLAY), tr = 0.12 * bs;
  const tw = layout(ctx, K.BRAND, f, tr).width, pw = Math.min(760, tw + 96), ph = 50;
  ctx.save(); ctx.translate(CX, 292);
  ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = PINK; rrect(ctx, -pw / 2 + 6, -ph / 2 + 5, pw, ph, 10); ctx.fill(); ctx.restore();
  ctx.fillStyle = BLUE; rrect(ctx, -pw / 2, -ph / 2, pw, ph, 10); ctx.fill();
  circ(ctx, YELL, -pw / 2 + 20, 0, 5, 1); circ(ctx, PINK, pw / 2 - 20, 0, 5, 1);
  text(ctx, K.BRAND, 0, bs * 0.36, f, PAPER, 'center', tr);
  ctx.restore();
}

function hud(ctx, u, K) {
  const pin = springU(u, 0.06, SPRING.snappy);
  if (pin > 0) { ctx.save(); ctx.translate(CX, 292); ctx.scale(clamp(pin, 0, 1.06), clamp(pin, 0, 1.06)); ctx.translate(-CX, -292); pill(ctx, K); ctx.restore(); }
  const rin = springU(u, 4.1, SPRING.bouncy), rout = E.inCubic(prog(u, 25.75, 26.05));
  if (rin <= 0 || rout >= 1) return;
  const upper = String(K.OPENER).toUpperCase(), sz = fitSize(ctx, upper, 800, DISPLAY, 700, 32, 0.08), tw = layout(ctx, upper, font(sz, 800, DISPLAY), 0.08 * sz).width;
  const rw = Math.min(836, Math.max(360, tw + 104)), rh = 58, ry = 366;
  let pulse = 0; for (const b of [10, 14, 16, 18, 20]) { const d = u - b; if (d > 0 && d < 1.4) pulse += 0.06 * Math.exp(-4.5 * d) * Math.sin(22 * d); }
  const sc = clamp(rin, 0, 1.08) * (1 + pulse);
  ctx.save(); ctx.globalAlpha = 1 - rout; ctx.translate(CX, ry); ctx.scale(sc, sc);
  ctx.save(); ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = YELL; rrect(ctx, -rw / 2 - 8, -rh / 2 - 6, rw, rh, 8); ctx.fill();
  ctx.fillStyle = PINK; rrect(ctx, -rw / 2 + 9, -rh / 2 + 6, rw, rh, 8); ctx.fill();
  ctx.restore();
  ctx.fillStyle = PAPER; rrect(ctx, -rw / 2, -rh / 2, rw, rh, 8); ctx.fill();
  ctx.strokeStyle = BLUE; ctx.lineWidth = 5; rrect(ctx, -rw / 2, -rh / 2, rw, rh, 8); ctx.stroke();
  ctx.fillStyle = PINK; ctx.fillRect(-rw / 2 + 18, -6, 12, 12); ctx.fillStyle = BLUE; ctx.fillRect(rw / 2 - 30, -6, 12, 12);
  text(ctx, upper, 0, sz * 0.36, font(sz, 800, DISPLAY), BLUE, 'center', 0.08 * sz);
  ctx.restore();
}

function opener(ctx, u, K, copy) {
  const { W } = K, exit = E.inCubic(prog(u, 3.55, 4)), p = prog(u, 0, 4), cy = 790;
  const st = K.stackLayout(ctx, copy.OP, 850, 440, 240, -0.03);
  ctx.save(); ctx.translate(CX, cy); ctx.scale(1 + 0.03 * p + 5 * exit, 1 + 0.03 * p + 5 * exit); ctx.translate(-CX, -cy);
  ctx.globalAlpha = 1 - 0.95 * exit;
  stackWords(ctx, K, copy.OP, cy, 850, 440, 240, u, 0.1, { fill: PAPER, shadow: PINK, accFill: PINK, accShadow: YELL });
  const by = Math.min(1370, cy + st.total / 2 + 50), ul = E.outExpo(prog(u, 1.1, 1.8));
  if (ul > 0.01) { rect(ctx, YELL, CX - 250 * ul, by, 500 * ul, 24, 0.95); rect(ctx, PINK, CX - 210 * ul, by + 28, 420 * ul, 12, 0.9); }
  ctx.restore();
}

function problem(ctx, u, K) {
  const cap = K.capAt(u); if (!cap) return;
  const kin = springU(u, cap.t0 + 0.02, SPRING.snappy), kout = E.inCubic(prog(u, cap.t1 - 0.2, cap.t1));
  if (kin <= 0 || kout >= 1) return;
  const ws = cap.ws.map((w) => low(w));
  const blk = K.fitBlockC(ctx, ws, 700, 208, 120, 60, 2);
  const cy = 1215, pw = Math.max(...blk.lines.map((l) => l.width)) + 96, ph = blk.total + 86;
  const kc = clamp(kin, 0, 1), dx = (1 - kc) * 76 - kout * 76, dy = -kout * 40;
  ctx.save(); ctx.globalAlpha = (0.35 + 0.65 * kc) * (1 - kout); ctx.translate(CX + dx, cy + dy); ctx.rotate((cap.i % 2 ? 1 : -1) * 0.012);
  ctx.save(); ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = YELL; ctx.fillRect(-pw / 2 + 16, -ph / 2 - 10, pw * 0.36, 15); ctx.fillStyle = PINK; ctx.fillRect(pw / 2 - pw * 0.3 - 8, ph / 2 - 7, pw * 0.3, 15);
  ctx.restore();
  ctx.fillStyle = PAPER; ctx.fillRect(-pw / 2, -ph / 2, pw, ph);
  ctx.strokeStyle = BLUE; ctx.lineWidth = 5; ctx.strokeRect(-pw / 2, -ph / 2, pw, ph);
  ctx.restore();
  let wi = 0;
  blk.lines.forEach((ln, li) => ln.words.forEach((w) => {
    const idx = wi++, hi = idx === cap.hi, k = clamp(springU(u, cap.t0 + 0.04 + idx * 0.06, SPRING.snappy), 0, 1.06); if (k <= 0) return;
    const wx = CX + dx - ln.width / 2 + w.x + w.wd / 2, wy = cy + dy - ph / 2 + 43 + li * blk.pitch + blk.asc;
    inkWord(ctx, w.w, wx, wy, blk.size, { fill: hi ? PINK : PAPER, shadow: hi ? YELL : PINK, track: blk.track, scale: 0.88 + 0.12 * k, alpha: (0.35 + 0.65 * kc) * (1 - kout) });
  }));
}

function hook(ctx, u, K, copy) {
  const { W, H } = K, exit = E.inCubic(prog(u, 13.55, 14)), bp = prog(u, 10, 10.8), cy = 775;
  const st = K.stackLayout(ctx, copy.HOOK, 850, 430, 250, -0.03);
  if (bp > 0 && bp < 1) for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + 0.15, r0 = 280 + 70 * E.outExpo(bp), r1 = r0 + (i % 2 ? 150 : 96); plate(ctx, i % 2 ? PINK : YELL, (c, col) => { c.strokeStyle = col; c.lineWidth = 16; c.lineCap = 'round'; c.beginPath(); c.moveTo(CX + Math.cos(a) * r0, cy + Math.sin(a) * r0 * 0.92); c.lineTo(CX + Math.cos(a) * r1, cy + Math.sin(a) * r1 * 0.92); c.stroke(); }, (1 - bp) * 0.9); }
  ctx.save(); ctx.translate(0, -exit * 760); ctx.globalAlpha = 1 - exit * 0.95;
  K.shake(ctx, u, 10, 14, 5, 0.16);
  if (u < 10.3) { ctx.fillStyle = hexA('#FFF8E8', 0.45 * (1 - prog(u, 10, 10.3))); ctx.fillRect(0, 0, W, H); }
  stackWords(ctx, K, copy.HOOK, cy, 850, 430, 250, u, 9.95, { fill: PAPER, shadow: PINK, accFill: PINK, accShadow: YELL, step: 0.12, spring: SPRING.snappy, rise: 170, over: 0.26 });
  const by = Math.min(1390, cy + st.total / 2 + 48), p = E.outCubic(prog(u, 10.35, 11.0));
  if (p > 0.01) { rect(ctx, YELL, CX - 230 * p, by, 460 * p, 22, 0.95); rect(ctx, PINK, CX - 180 * p, by + 26, 360 * p, 12, 0.9); }
  ctx.restore();
}

function benefit(ctx, u, K, wI, copy) {
  const a = 14 + wI * 2, b = a + 2, exit = E.inCubic(prog(u, b - 0.16, b)); if (exit >= 1) return;
  const st = K.stackLayout(ctx, copy.BEN[wI], 780, 286, 200, -0.03), cy = 1415 - st.total / 2;
  const pw = Math.min(846, Math.max(...st.lines.map((l) => l.L.width)) + 100), ph = st.total + 74;
  const kin = clamp(springU(u, a + 0.02, SPRING.snappy), 0, 1.06), kc = clamp(kin, 0, 1);
  const dx = (1 - kc) * 90, dy = -exit * 70, ga = (0.35 + 0.65 * kc) * (1 - exit);
  ctx.save(); ctx.globalAlpha = ga; ctx.translate(dx, dy);
  ctx.save(); ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = YELL; ctx.fillRect(CX - pw / 2 + 16, cy - ph / 2 - 10, pw * 0.36, 15); ctx.fillStyle = PINK; ctx.fillRect(CX + pw / 2 - pw * 0.3 - 10, cy + ph / 2 - 7, pw * 0.3, 15);
  ctx.restore();
  ctx.fillStyle = PAPER; ctx.fillRect(CX - pw / 2, cy - ph / 2, pw, ph);
  ctx.strokeStyle = BLUE; ctx.lineWidth = 5; ctx.strokeRect(CX - pw / 2, cy - ph / 2, pw, ph);
  // numbered chip (blue box, paper digits)
  ctx.save(); ctx.translate(CX, cy - ph / 2 - 2); ctx.rotate(-0.035); ctx.scale(kin, kin);
  ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = YELL; ctx.fillRect(-46, -22, 108, 52); ctx.restore();
  ctx.fillStyle = BLUE; ctx.fillRect(-56, -27, 114, 54);
  text(ctx, `0${wI + 1}`, 0, 12, font(32, 600, UI), PAPER, 'center', 2);
  ctx.restore();
  ctx.restore();
  stackWords(ctx, K, copy.BEN[wI], cy, 780, 286, 200, u, a + 0.06, { dx, dy, alpha: ga, step: 0.2, spring: SPRING.bouncy, fill: PAPER, shadow: PINK, accFill: PINK, accShadow: YELL, rise: 30, over: 0.12 });
}

function stat(ctx, u, K, im) {
  const { W, H } = K, val = K.STAT, hasImg = !!im.image, cy = hasImg ? 1010 : 930, exitZ = E.inCubic(prog(u, 25.2, 26));
  for (const [u0, col] of [[22.5, PINK], [23.5, YELL], [24.5, PINK]]) {
    const p = prog(u, u0, u0 + 1.3);
    if (p > 0 && p < 1) { const rr2 = 200 + E.outCubic(p) * 350, a = 0.9 * (1 - p); for (let i = 0; i < 44; i++) { const ang = i / 44 * TAU, xx = CX + Math.cos(ang) * rr2, yy = cy + Math.sin(ang) * rr2 * 0.72; rect(ctx, col, Math.round(xx - 5), Math.round(yy - 5), 10, 10, a); } }
  }
  if (hasImg) {
    const k = clamp(springU(u, 19.95, SPRING.gentle), 0, 1.04), yy = 590 - (1 - k) * 320;
    ctx.save(); ctx.translate(CX, yy); ctx.rotate(-0.035);
    rect(ctx, BLUE, -216, -156, 432, 312, 0.92);
    ctx.save(); ctx.fillStyle = PAPER; ctx.fillRect(-204, -144, 408, 288); ctx.beginPath(); ctx.rect(-204, -144, 408, 288); ctx.clip(); cover(ctx, im.image, -204, -144, 408, 288, { zoom: 1.04 + 0.02 * (u - 20) }); ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = 0.3; ctx.fillStyle = PINK; ctx.fillRect(-204, -144, 408, 288); ctx.globalAlpha = 0.16; ctx.fillStyle = BLUE; ctx.fillRect(-204, -144, 408, 144); ctx.restore();
    rect(ctx, YELL, -120, -164, 240, 24, 0.95); rect(ctx, PINK, 116, 138, 100, 22, 0.9);
    ctx.restore();
  }
  let base = cy + 150;
  ctx.save(); ctx.translate(CX, cy); ctx.scale(1 + 0.26 * exitZ, 1 + 0.26 * exitZ); ctx.translate(-CX, -cy); ctx.globalAlpha = clamp(1 - 0.95 * exitZ);
  // paper knockout so the shop does not fight the number
  ctx.save(); ctx.fillStyle = hexA(PAPER, 0.93); ctx.beginPath(); ctx.ellipse(CX, cy, 400, 250, 0, 0, TAU); ctx.fill(); ctx.restore();
  const size = fitSize(ctx, val, 800, DISPLAY, 780, 440, -0.03), f = font(size, 800, DISPLAY), L = layout(ctx, val, f, -0.03 * size), x0 = CX - L.width / 2, tr = -0.03 * size;
  base = cy + L.asc / 2;
  const wob = springU(u, 21.8, SPRING.wobbly) - 1; ctx.translate(CX, base); ctx.scale(1 + 0.035 * wob, 1 - 0.045 * wob); ctx.translate(-CX, -base);
  L.glyphs.forEach((g, i) => {
    const gx = x0 + g.cx, isD = /[0-9]/.test(g.ch), col = isD ? PINK : BLUE, dg = (m) => String(((m % 10) + 10) % 10);
    if (isD) {
      const d = +g.ch, e = E.outExpo(prog(u, 20.0 + i * 0.1, 21.8)), pos = d - 10 * (2 + (i % 3)) * (1 - e), n = Math.floor(pos), fr = pos - n, pitch = L.asc * 1.18;
      ctx.save(); ctx.beginPath(); ctx.rect(x0 + g.x - 16, base - L.asc - 34, g.adv + 32, L.asc + 64); ctx.clip();
      for (const [mm, yy] of [[n, base - fr * pitch], [n + 1, base + (1 - fr) * pitch]]) txt(ctx, dg(mm), gx, yy, size, col, { track: tr });
      ctx.restore();
    } else {
      const k = clamp(springU(u, 21.55 + i * 0.05, SPRING.bouncy), 0, 1.06); if (k <= 0) return;
      ctx.save(); ctx.translate(gx, base); ctx.scale(k, k); txt(ctx, g.ch, 0, 0, size, col, { track: tr }); ctx.restore();
    }
  });
  ctx.restore();
  // label strip
  const lab = low(K.LABEL), lsz = fitSize(ctx, lab, 800, DISPLAY, 720, 52, 0.03), lk = clamp(springU(u, 22.1, SPRING.snappy), 0, 1.05);
  if (lk > 0) {
    const lw = layout(ctx, lab, font(lsz, 800, DISPLAY), 0.03 * lsz).width + 88, ly = base + lsz * 1.55 + 46 + (1 - lk) * 24;
    ctx.save(); ctx.translate(CX, ly); ctx.scale(lk, lk);
    ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = YELL; ctx.fillRect(-lw / 2 + 6, -lsz * 0.95 + 7, lw, lsz * 1.5); ctx.restore();
    ctx.fillStyle = PAPER; ctx.fillRect(-lw / 2, -lsz * 0.95, lw, lsz * 1.5); ctx.strokeStyle = BLUE; ctx.lineWidth = 4; ctx.strokeRect(-lw / 2, -lsz * 0.95, lw, lsz * 1.5);
    text(ctx, lab, 0, lsz * 0.36, font(lsz, 800, DISPLAY), BLUE, 'center', 0.03 * lsz);
    ctx.restore();
  }
}

function feed(ctx, u, K) {
  const { W, H } = K;
  ctx.fillStyle = hexA('#FFF8E8', 0.25 * (1 - prog(u, 26, 28))); ctx.fillRect(0, 0, W, H);
  const p = E.inOutCubic(prog(u, 26.05, 27.5)), edge = H + 120 - p * (H + 260);
  ctx.save(); ctx.fillStyle = hexA('#3a3226', 0.22); ctx.fillRect(0, edge - 8, W, 110); ctx.restore();
  ctx.fillStyle = PAPER; ctx.fillRect(0, edge, W, H - edge + 80);
  rect(ctx, BLUE, 0, edge, W, 22, 0.95); rect(ctx, PINK, 18, edge + 22, W - 36, 12, 0.85);
  for (const cx0 of [96, 984]) plate(ctx, BLUE, (c, col) => { c.strokeStyle = col; c.lineWidth = 5; c.beginPath(); c.arc(cx0, edge + 96, 18, 0, TAU); c.moveTo(cx0 - 28, edge + 96); c.lineTo(cx0 + 28, edge + 96); c.moveTo(cx0, edge + 68); c.lineTo(cx0, edge + 124); c.stroke(); }, 0.85);
  const hy = Math.max(0, edge + 150), hh = H - hy;
  if (p > 0.35 && hh > 20) hdots(ctx, PINK, 0, hy, W, hh, 0.5 * clamp((p - 0.35) / 0.4), 16, 4.6);
}

function endCard(ctx, u, K, im) {
  const { W, H } = K, copy = copyFor(K);
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);
  circ(ctx, YELL, 540, 760, 330, 0.9); circ(ctx, PINK, 560, 790, 250, 0.75); hdots(ctx, BLUE, 50, 1180, 420, 300, 0.45, 15, 4.2); hdots(ctx, PINK, 640, 60, 380, 240, 0.5, 15, 4.2);
  rect(ctx, BLUE, 0, 1700, W, 34, 0.95); for (let i = 0; i < 12; i++) { ctx.fillStyle = PAPER; ctx.fillRect(40 + i * 92, 1708, 52, 18); }
  for (const cx0 of [96, 984]) plate(ctx, BLUE, (c, col) => { c.strokeStyle = col; c.lineWidth = 5; c.beginPath(); c.arc(cx0, 1660, 18, 0, TAU); c.moveTo(cx0 - 28, 1660); c.lineTo(cx0 + 28, 1660); c.moveTo(cx0, 1632); c.lineTo(cx0, 1688); c.stroke(); }, 0.8);
  pill(ctx, K);
  // opener chip: riso paper label between yellow and pink plates
  const ck = springU(u, 28.08, SPRING.bouncy);
  if (ck > 0) {
    const upper = String(K.OPENER).toUpperCase(), sz = fitSize(ctx, upper, 800, DISPLAY, 640, 30, 0.08), tw = layout(ctx, upper, font(sz, 800, DISPLAY), 0.08 * sz).width, pw = Math.min(840, tw + 100), ph = 58;
    ctx.save(); ctx.translate(CX, 366); ctx.scale(clamp(ck, 0, 1.06), clamp(ck, 0, 1.06));
    ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = YELL; rrect(ctx, -pw / 2 - 8, -ph / 2 - 6, pw, ph, 8); ctx.fill(); ctx.fillStyle = PINK; rrect(ctx, -pw / 2 + 9, -ph / 2 + 6, pw, ph, 8); ctx.fill(); ctx.restore();
    ctx.fillStyle = PAPER; rrect(ctx, -pw / 2, -ph / 2, pw, ph, 8); ctx.fill(); ctx.strokeStyle = BLUE; ctx.lineWidth = 5; rrect(ctx, -pw / 2, -ph / 2, pw, ph, 8); ctx.stroke();
    text(ctx, upper, 0, sz * 0.36, font(sz, 800, DISPLAY), BLUE, 'center', 0.08 * sz);
    ctx.restore();
  }
  // CTA on a blue poster panel so the outlined cream letters read like the reel captions
  const st = K.stackLayout(ctx, copy.CTA, 760, 350, 250, -0.03), cy = 850;
  const pw = Math.min(870, Math.max(...st.lines.map((l) => l.L.width)) + 150), ph = st.total + 150;
  const pin = clamp(springU(u, 28.14, SPRING.snappy), 0, 1.06);
  ctx.save(); K.shake(ctx, u, 28.28, 12, 6, 0.14);
  if (pin > 0) {
    ctx.save(); ctx.translate(CX, cy); ctx.rotate(-0.012); ctx.scale(pin, pin); ctx.translate(-CX, -cy);
    ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = YELL; ctx.fillRect(CX - pw / 2 - 12, cy - ph / 2 + 10, pw, ph); ctx.fillStyle = PINK; ctx.fillRect(CX - pw / 2 + 12, cy - ph / 2 - 10, pw, ph); ctx.restore();
    ctx.fillStyle = BLUE; ctx.fillRect(CX - pw / 2, cy - ph / 2, pw, ph);
    ctx.restore();
  }
  stackWords(ctx, K, copy.CTA, cy, 760, 350, 250, u, 28.22, { x: CX, step: 0.11, spring: SPRING.snappy, fill: PAPER, shadow: YELL, accFill: PINK, accShadow: YELL, rise: 150, over: 0.22 });
  ctx.restore();
  // handle pill
  const hk = springU(u, 28.85, SPRING.bouncy);
  if (hk > 0) {
    const hs = fitSize(ctx, K.HANDLE, 600, UI, 690, 54, 0.02), hw = layout(ctx, K.HANDLE, font(hs, 600, UI), 0.02 * hs).width + 100, hh = 92, hy = Math.min(1310, cy + st.total / 2 + 134);
    ctx.save(); ctx.translate(CX, hy); ctx.scale(clamp(hk, 0, 1.06), clamp(hk, 0, 1.06));
    ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = PINK; rrect(ctx, -hw / 2 + 8, -hh / 2 + 7, hw, hh, 12); ctx.fill(); ctx.restore();
    ctx.fillStyle = BLUE; rrect(ctx, -hw / 2, -hh / 2, hw, hh, 12); ctx.fill();
    text(ctx, K.HANDLE, 0, hs * 0.36 - 2, font(hs, 600, UI), PAPER, 'center', 0.02 * hs);
    ctx.restore();
  }
  // brand lockup
  const lk = springU(u, 29.2, SPRING.snappy);
  if (lk > 0) {
    const lyc = 1432, kl = clamp(lk, 0, 1);
    let lw = 0, lh = 80; if (im.logo) { lw = Math.min(180, im.logo.width * (lh / im.logo.height)); lh = im.logo.height * lw / im.logo.width; }
    const bs = fitSize(ctx, K.BRAND, 800, DISPLAY, 680 - (im.logo ? lw + 26 : 58), 56, 0.06), tw = layout(ctx, K.BRAND, font(bs, 800, DISPLAY), 0.06 * bs).width, tot = (im.logo ? lw + 26 : 58) + tw, x = Math.max(84, CX - tot / 2), y = lyc + (1 - kl) * 22 + bs * 0.36;
    ctx.save(); ctx.globalAlpha = kl;
    if (im.logo) ctx.drawImage(im.logo, x, lyc - lh / 2, lw, lh); else { circ(ctx, PINK, x + 18, lyc, 17, 1); circ(ctx, BLUE, x + 22, lyc + 2, 17, 0.9); }
    ctx.restore();
    text(ctx, K.BRAND, x + (im.logo ? lw + 26 : 58), y, font(bs, 800, DISPLAY), hexA(BLUE, kl), 'left', 0.06 * bs);
    const mp = E.outCubic(prog(u, 29.4, 29.95)); rect(ctx, PINK, x + 4, lyc + 20, (tot - 8) * mp, 10, 0.9 * kl);
  }
}

export function init(ctx) { ensure(ctx); }
export function post(ctx, s, K) {
  ensure(ctx);
  if (GRAIN) { ctx.save(); ctx.globalAlpha = 0.55; ctx.fillStyle = GRAIN; ctx.fillRect(0, 0, K.W, K.H); ctx.restore(); }
  const r = mulberry32(71); ctx.save(); ctx.fillStyle = 'rgba(244,239,226,0.55)'; for (let i = 0; i < 26; i++) { ctx.beginPath(); ctx.arc(r() * K.W, r() * K.H, 1 + r() * 2, 0, TAU); ctx.fill(); } ctx.restore();
}

export default function draw(ctx, s, K, im) {
  ensure();
  const { u } = s, W = K.W, H = K.H;
  if (u >= 28) { endCard(ctx, u, K, im); return; }
  paintWorld(s, K, im);
  blitWorld(ctx, s, K);
  if (u < 26) hud(ctx, u, K);
  if (u < 4) opener(ctx, u, K, copyFor(K));
  else if (u < 10) problem(ctx, u, K);
  else if (u < 14) hook(ctx, u, K, copyFor(K));
  else if (u < 16) benefit(ctx, u, K, 0, copyFor(K));
  else if (u < 18) benefit(ctx, u, K, 1, copyFor(K));
  else if (u < 20) benefit(ctx, u, K, 2, copyFor(K));
  else if (u < 26) stat(ctx, u, K, im);
  else feed(ctx, u, K);
}
