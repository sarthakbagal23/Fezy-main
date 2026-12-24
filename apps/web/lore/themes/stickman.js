// STICKMAN — "Stickman Set" ("In this world…").
// A film-lit night set with flat, inked stickmen casting real shadows inside it.
// 9 shots: each has its own camera (hard cuts at beats 10/14/16/18/20) with a slow push inside the shot.
import { DISPLAY, UI, TAU, E, prog, lerp, clamp, bump, springU, SPRING, font, layout, fitSize, rrect, cover, mix, hexA, mulberry32, outText, text, scrim, spark } from './_kit.js';

export const meta = {
  id: 'stickman', name: 'Stickman Set', opener: 'In this world…',
  palette: { bg: '#0A0D16', ink: '#F5F7FF', accent: '#FF6B35' },
  blurb: 'Flat inked stickmen cast real shadows in a film-lit set.',
};

const CX = 505, OL = '#1f1715', BLACK = '#080b13', DARK = '#0b0e17', VW = 1080, VH = 1920;
let WORLD = null, WCTX = null, GRAIN = null;
function ensure() {
  if (WORLD) return;
  WORLD = document.createElement('canvas'); WORLD.width = VW; WORLD.height = VH;
  WCTX = WORLD.getContext('2d', { alpha: false });
}
const low = (s) => String(s ?? '').toLowerCase();
const lowWords = (ws) => ws.map((w) => low(w));

// The real reels' caption grammar: huge lower-case Display 800, thick dark round outline, white fill.
function wText(ctx, K, str, x, y, size, color, o = {}) {
  const { align = 'center', fam = DISPLAY, weight = 800, track = -0.02 * size, lw = size * 0.13 } = o;
  const f = font(size, weight, fam);
  ctx.save(); ctx.globalAlpha *= 0.55; text(ctx, str, x + size * 0.035, y + size * 0.055, f, '#03050b', align, track); ctx.restore();
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  outText(ctx, str, x, y, f, color, DARK, lw, track, align);
  ctx.restore();
}

// ---------------------------------------------------------------- Viral Reel HUD (series pill + chapter ribbon)
function seriesPill(ctx, u, K, y = 294) {
  const txt = K.up(K.BRAND);
  const f = fitSize(ctx, txt, 600, UI, 700, 32, 0.1), tr = 0.1 * f;
  const tw = layout(ctx, txt, font(f, 600, UI), tr).width, pw = tw + 76, ph = 54;
  const k = clamp(springU(u, 0.06, SPRING.bouncy), 0, 1.08);
  if (k <= 0) return;
  ctx.save(); ctx.translate(CX, y); ctx.scale(k, k);
  ctx.save(); ctx.shadowColor = hexA(K.ACC, 0.45); ctx.shadowBlur = 26;
  rrect(ctx, -pw / 2, -ph / 2, pw, ph, ph / 2); ctx.fillStyle = 'rgba(6,8,15,0.82)'; ctx.fill(); ctx.restore();
  rrect(ctx, -pw / 2, -ph / 2, pw, ph, ph / 2); ctx.strokeStyle = hexA(K.ACC, 0.9); ctx.lineWidth = 3; ctx.stroke();
  text(ctx, txt, 0, f * 0.36, font(f, 600, UI), K.ACC, 'center', tr);
  ctx.restore();
}
function ribbonBar(ctx, K, str, y, k, alpha = 1) {
  if (k <= 0 || alpha <= 0) return;
  const txt = K.up(str);
  const f = fitSize(ctx, txt, 800, DISPLAY, 720, 38, 0.05), tr = 0.05 * f;
  const tw = layout(ctx, txt, font(f, 800, DISPLAY), tr).width, rw = Math.min(880, Math.max(360, tw + 92)), rh = 68;
  ctx.save(); ctx.translate(CX, y); ctx.scale(k, k); ctx.globalAlpha *= alpha;
  ctx.save(); ctx.shadowColor = hexA(K.ACC, 0.5); ctx.shadowBlur = 28;
  rrect(ctx, -rw / 2, -rh / 2, rw, rh, rh / 2); ctx.fillStyle = K.ACC; ctx.fill(); ctx.restore();
  rrect(ctx, -rw / 2, -rh / 2, rw, rh, rh / 2); ctx.fillStyle = K.ACC; ctx.fill(); ctx.strokeStyle = DARK; ctx.lineWidth = 6; ctx.stroke();
  ctx.save(); ctx.shadowColor = DARK; ctx.shadowBlur = 0; text(ctx, txt, 0, f * 0.36, font(f, 800, DISPLAY), K.ONACC, 'center', tr); ctx.restore();
  ctx.restore();
}
function ribbon(ctx, u, K) {
  if (u < 4.1 || u >= 26) return;
  const kin = clamp(springU(u, 4.1, SPRING.bouncy), 0, 1.08);
  if (kin <= 0) return;
  let pulse = 1; for (const u0 of [10, 14, 16, 18, 20]) pulse += 0.05 * bump(u, u0 + 0.03, 0.32);
  const out = E.inCubic(prog(u, 25.7, 26));
  ctx.save(); ctx.translate(0, -out * 60);
  ribbonBar(ctx, K, K.OPENER, 362, kin * pulse * (1 - 0.15 * out), 1 - out);
  ctx.restore();
}

// ---------------------------------------------------------------- shot cameras (world coords 1080x1920: [centreX, centreY, zoom])
const SHOTS = {
  s1: { a: [540, 995, 1.04], b: [526, 950, 1.12] },     // wide establishing: the closed town at dusk
  s2: { a: [550, 1080, 1.22], b: [556, 1150, 1.48] },   // push in on the closed door and the sad hero
  s3: { a: [432, 1185, 1.32], b: [470, 1140, 1.22] },   // low hero shot as the lights flood on
  s4: { a: [362, 1265, 1.48], b: [382, 1250, 1.56] },   // benefit 1: close two-shot on hero + shop door
  s5: { a: [672, 1115, 1.34], b: [640, 1085, 1.42] },   // benefit 2: shopfront angle, windows + neighbours
  s6: { a: [540, 1085, 1.16], b: [540, 1020, 1.08] },   // benefit 3: wide street celebration
  s7: { a: [562, 1055, 1.26], b: [540, 930, 1.09] },    // stat: slow pull-back over the lit set
  s8: { a: [540, 930, 1.09], b: [540, 922, 1.07] },
};
function camAt(u) {
  const pick = (s2, u0, u1) => { const p = E.inOutSine(prog(u, u0, u1)); return [lerp(s2.a[0], s2.b[0], p), lerp(s2.a[1], s2.b[1], p), lerp(s2.a[2], s2.b[2], p)]; };
  if (u < 4) return pick(SHOTS.s1, 0, 4);
  if (u < 10) return pick(SHOTS.s2, 4, 10);
  if (u < 14) return pick(SHOTS.s3, 10, 14);
  if (u < 16) return pick(SHOTS.s4, 14, 16);
  if (u < 18) return pick(SHOTS.s5, 16, 18);
  if (u < 20) return pick(SHOTS.s6, 18, 20);
  if (u < 26) return pick(SHOTS.s7, 20, 26);
  return pick(SHOTS.s8, 26, 28);
}
function blitCam(ctx, c, u, K) {
  const z = clamp(c[2], 1.01, 2.4);
  const cx = clamp(c[0], 540 / z, 1080 - 540 / z), cy = clamp(c[1], 960 / z, 1920 - 960 / z);
  ctx.save();
  K.shake(ctx, u, 10, 12, 3, 0.06);
  ctx.translate(540, 960); ctx.scale(z, z); ctx.translate(-cx, -cy); ctx.drawImage(WORLD, 0, 0);
  ctx.restore();
}

// ---------------------------------------------------------------- scene
function scene(ctx, s, K, im) {
  const { u, t, turn } = s, { W, H, ACC } = K;
  const lit = clamp(E.outCubic(prog(turn, 0, 0.85)));
  const WL = (d) => clamp(E.outCubic(prog(turn, d, d + 0.36)));
  // gentle hand-held drift inside the world (the shot camera does the big moves)
  const z = 1.04 + 0.015 * E.inOutSine(prog(u, 0, 26)) + 0.008 * Math.sin(u * 0.33);
  const dx = 8 * Math.sin(u * 0.31 + 0.2), dy = 4 * Math.cos(u * 0.27);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#04060d'); g.addColorStop(0.5, mix('#0a1120', '#2a1a22', lit * 0.55)); g.addColorStop(1, mix('#10182a', '#3a231f', lit * 0.6));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.translate(540, 980); ctx.scale(z, z); ctx.translate(-540 + dx, -980 + dy);
  // stars + moon
  const r = mulberry32(17);
  for (let i = 0; i < 46; i++) { const x = -60 + r() * 1200, y = 100 + r() * 470, rr = 1.6 + r() * 2.2, tw = 0.5 + 0.5 * Math.sin(t * 1.8 + i * 1.7); ctx.globalAlpha = (0.25 + 0.6 * tw) * (1 - 0.5 * lit); ctx.fillStyle = '#DCE6FF'; ctx.beginPath(); ctx.arc(x, y, rr, 0, TAU); ctx.fill(); }
  ctx.globalAlpha = 1;
  { const mx = 842, my = 360; const mg = ctx.createRadialGradient(mx, my, 20, mx, my, 210); mg.addColorStop(0, hexA('#BFD0FF', 0.3 * (1 - 0.4 * lit))); mg.addColorStop(1, hexA('#BFD0FF', 0)); ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(mx, my, 210, 0, TAU); ctx.fill(); ctx.fillStyle = '#DDE6FF'; ctx.beginPath(); ctx.arc(mx, my, 58, 0, TAU); ctx.fill(); ctx.fillStyle = hexA('#9FAEDC', 0.7); for (const [cx, cy, cr] of [[-16, -12, 12], [20, 14, 9], [4, -26, 7]]) { ctx.beginPath(); ctx.arc(mx + cx, my + cy, cr, 0, TAU); ctx.fill(); } }
  // telephone wire + birds (they scatter when the lights come on)
  { const wy0 = 408, wy1 = 452, sag = 78, pt = (k) => [lerp(-30, 1110, k), lerp(wy0, wy1, k) + Math.sin(k * Math.PI) * sag];
    ctx.save(); ctx.strokeStyle = 'rgba(5,7,13,0.85)'; ctx.lineWidth = 4; ctx.beginPath(); for (let i = 0; i <= 28; i++) { const p = pt(i / 28); if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); } ctx.stroke(); ctx.restore();
    const fly = E.outCubic(prog(turn, 0.0, 0.85));
    [[0.26, 9, 0], [0.4, 8, 1], [0.55, 9, 2]].forEach(([k, s2, i]) => {
      const p = pt(k), bx = p[0] - fly * (150 + i * 90), by2 = p[1] - 10 - fly * (170 + i * 45) - Math.sin(t * 9 + i) * 6 * fly;
      const flap = fly > 0.02 ? Math.sin(t * 16 + i * 2) * 7 * fly : 0;
      ctx.save(); ctx.strokeStyle = '#05070d'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(bx - s2, by2 - flap); ctx.quadraticCurveTo(bx - s2 * 0.4, by2 - 3, bx, by2); ctx.quadraticCurveTo(bx + s2 * 0.4, by2 - 3, bx + s2, by2 - flap); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(bx, by2 + 1, s2 * 0.42, s2 * 0.34, 0.2, 0, TAU); ctx.fillStyle = '#05070d'; ctx.fill(); ctx.restore();
    });
  }
  // dawn glow + sun rising behind the roof once the shop opens
  { const hg = ctx.createRadialGradient(700, 1150, 40, 700, 1150, 720); hg.addColorStop(0, hexA('#FFE2B0', 0.42 * lit)); hg.addColorStop(0.5, hexA(ACC, 0.2 * lit)); hg.addColorStop(1, hexA(ACC, 0)); ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(700, 1150, 720, 0, TAU); ctx.fill();
    const sp = E.outCubic(prog(turn, 0.03, 0.95)), sx = 786, sy = lerp(1040, 672, sp);
    if (sp > 0.01) { const gg = ctx.createRadialGradient(sx, sy, 10, sx, sy, 200); gg.addColorStop(0, hexA('#FFF3D6', 0.95 * sp)); gg.addColorStop(0.4, hexA('#FFD9A0', 0.5 * sp)); gg.addColorStop(1, hexA('#FFD9A0', 0)); ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(sx, sy, 200, 0, TAU); ctx.fill(); ctx.fillStyle = hexA('#FFF6E0', 0.96 * sp); ctx.beginPath(); ctx.arc(sx, sy, 52, 0, TAU); ctx.fill(); } }
  // far skyline
  { const bld = [[-40, 300, 150], [230, 150, 230], [360, 190, 180], [900, 170, 210], [1040, 160, 140]];
    for (const [bx, bw, bh] of bld) { ctx.fillStyle = '#0b111e'; ctx.fillRect(bx, 1180 - bh, bw, bh + 200); }
    for (let i = 0; i < 16; i++) { const x = -20 + r() * 1120, y = 990 + r() * 130, on = r() < 0.45 + 0.5 * lit; ctx.fillStyle = hexA(on ? '#FFC98A' : '#1c2740', 0.75); ctx.fillRect(x, y, 12, 16); } }
  // floor plane
  { const fg = ctx.createLinearGradient(0, 1310, 0, 1980); fg.addColorStop(0, mix('#0a101d', '#4a2a22', lit * 0.75)); fg.addColorStop(1, mix('#151d30', '#5c3426', lit * 0.6)); ctx.fillStyle = fg; ctx.fillRect(-140, 1310, 1360, 760);
    ctx.save(); ctx.strokeStyle = hexA('#9FB4FF', 0.1 + 0.05 * lit); ctx.lineWidth = 3;
    for (let i = -5; i <= 5; i++) { ctx.beginPath(); ctx.moveTo(540 + i * 46, 1310); ctx.lineTo(540 + i * 260, 1980); ctx.stroke(); }
    for (const yy of [1380, 1470, 1590, 1750]) { ctx.beginPath(); ctx.moveTo(-140, yy); ctx.lineTo(1220, yy); ctx.stroke(); }
    ctx.restore();
    // warm light pools spill onto the pavement once the door opens
    if (lit > 0.02) { for (const [px, rx, a] of [[540, 310, 0.5], [356, 155, 0.26], [716, 155, 0.26]]) { const pg = ctx.createRadialGradient(px, 1440, 10, px, 1440, rx); pg.addColorStop(0, hexA('#FFE2B0', a * lit)); pg.addColorStop(0.5, hexA(ACC, a * 0.45 * lit)); pg.addColorStop(1, hexA(ACC, 0)); ctx.save(); ctx.translate(px, 1440); ctx.scale(1, 0.42); ctx.translate(-px, -1440); ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(px, 1440, rx, 0, TAU); ctx.fill(); ctx.restore(); } }
  }
  // facade
  { const fx = 248, fw = 604, ft = 660, fb = 1310, kf = 0.3 + 0.7 * lit;
    const wg = ctx.createLinearGradient(0, ft, 0, fb); wg.addColorStop(0, mix('#141b2e', '#3c2a2a', kf)); wg.addColorStop(1, mix('#1c2440', '#5a3628', kf)); ctx.fillStyle = wg; rrect(ctx, fx, ft, fw, fb - ft, 10); ctx.fill();
    // brick joints
    ctx.save(); ctx.globalAlpha = 0.15; ctx.strokeStyle = '#05070d'; ctx.lineWidth = 3;
    for (let yy = ft + 52; yy < fb - 8; yy += 56) { ctx.beginPath(); ctx.moveTo(fx + 6, yy); ctx.lineTo(fx + fw - 6, yy); ctx.stroke(); const off = ((yy / 56) | 0) % 2 ? 34 : 0; for (let xx = fx + 34 + off; xx < fx + fw - 10; xx += 68) { ctx.beginPath(); ctx.moveTo(xx, yy - 56); ctx.lineTo(xx, yy); ctx.stroke(); } }
    ctx.restore();
    ctx.fillStyle = hexA('#000000', 0.28); rrect(ctx, fx + fw - 26, ft + 10, 20, fb - ft - 16, 6); ctx.fill();
    // roof lip
    rrect(ctx, fx - 24, ft - 22, fw + 48, 34, 10); ctx.fillStyle = mix('#111827', '#33262a', kf); ctx.fill();
    // awning
    ctx.beginPath(); ctx.moveTo(fx + 24, 902); ctx.lineTo(fx + fw - 24, 902); ctx.lineTo(fx + fw + 8, 950); ctx.lineTo(fx - 8, 950); ctx.closePath(); ctx.fillStyle = mix('#1a2236', '#7a3a26', kf); ctx.fill();
    ctx.fillStyle = hexA('#000000', 0.25); for (let i = 1; i < 8; i++) { const xx = fx + 24 + (fw - 48) * i / 8; ctx.fillRect(xx - 2, 902, 4, 48); }
    // sign
    const hot = clamp(E.outCubic(prog(turn, 0.02, 0.45))), sx = 306, sy = 742, sw = 488, sh = 96;
    ctx.save(); ctx.translate(540, sy + sh / 2); ctx.rotate(Math.sin(t * 1.05) * 0.009); ctx.translate(-540, -(sy + sh / 2));
    ctx.strokeStyle = mix('#263250', '#3a2a26', kf); ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(352, sy - 12); ctx.lineTo(338, 662); ctx.moveTo(728, sy - 12); ctx.lineTo(742, 662); ctx.stroke();
    if (hot > 0.02) { const gg = ctx.createRadialGradient(540, sy + sh / 2, 20, 540, sy + sh / 2, 460); gg.addColorStop(0, hexA(ACC, 0.5 * hot)); gg.addColorStop(1, hexA(ACC, 0)); ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(540, sy + sh / 2, 460, 0, TAU); ctx.fill(); }
    rrect(ctx, sx, sy, sw, sh, 14); ctx.fillStyle = mix('#0f1628', ACC, hot * 0.92); ctx.fill(); ctx.strokeStyle = mix('#263250', '#0b0e17', hot); ctx.lineWidth = 5; ctx.stroke();
    rrect(ctx, sx + 8, sy + 8, sw - 16, sh - 16, 9); ctx.strokeStyle = hexA(hot > 0.5 ? DARK : '#3a4a70', 0.5); ctx.lineWidth = 2; ctx.stroke();
    if (im.logo) { try { const dw = Math.min(220, im.logo.width * (64 / im.logo.height)), dh = im.logo.height * dw / im.logo.width; ctx.drawImage(im.logo, 540 - dw / 2, sy + sh / 2 - dh / 2, dw, dh); } catch (e) { /* bad logo: keep the board */ } }
    else { const ts = fitSize(ctx, K.BRAND, 800, DISPLAY, sw - 60, 46, 0.06); text(ctx, K.BRAND, 540, sy + sh / 2 + ts * 0.36, font(ts, 800, DISPLAY), mix('#8c9cc4', K.ONACC, hot), 'center', 0.06 * ts); }
    ctx.restore();
    // windows
    const win = (wx, wy, ww, wh, delay) => { const ll = clamp(E.outCubic(prog(turn, delay, delay + 0.35)));
      const gl = ctx.createLinearGradient(wx, wy, wx + ww, wy + wh); gl.addColorStop(0, mix('#0d1930', '#FFD98F', ll)); gl.addColorStop(1, mix('#16223e', '#FF9A4E', ll));
      rrect(ctx, wx, wy, ww, wh, 8); ctx.fillStyle = gl; ctx.fill();
      ctx.save(); ctx.globalAlpha = 0.22; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(wx + 18, wy + wh - 14); ctx.lineTo(wx + ww - 18, wy + 14); ctx.stroke(); ctx.restore();
      ctx.fillStyle = mix('#0f1628', '#3a2a26', kf); ctx.fillRect(wx + ww / 2 - 5, wy, 10, wh); ctx.fillRect(wx, wy + wh * 0.42 - 5, ww, 10);
      if (ll > 0.05) { const gg = ctx.createRadialGradient(wx + ww / 2, wy + wh / 2, 8, wx + ww / 2, wy + wh / 2, ww * 1.6); gg.addColorStop(0, hexA(ACC, 0.42 * ll)); gg.addColorStop(1, hexA(ACC, 0)); ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(wx + ww / 2, wy + wh / 2, ww * 1.6, 0, TAU); ctx.fill(); }
    };
    win(288, 1040, 136, 150, 0.14); win(648, 1040, 136, 150, 0.2);
    // window boxes with little plants
    for (const wx of [280, 640]) { rrect(ctx, wx, 1198, 152, 20, 6); ctx.fillStyle = mix('#16203a', '#6a3a26', kf); ctx.fill(); ctx.strokeStyle = hexA('#05070d', 0.5); ctx.lineWidth = 3; ctx.stroke();
      const lw2 = WL(0.22); ctx.strokeStyle = mix('#26324e', '#6fbf7a', lw2); ctx.lineWidth = 4; ctx.lineCap = 'round';
      for (let i = 0; i < 5; i++) { const lx = wx + 18 + i * 29; ctx.beginPath(); ctx.moveTo(lx, 1198); ctx.quadraticCurveTo(lx + (i - 2) * 7, 1176, lx + (i - 2) * 10, 1162 - (i % 2) * 6); ctx.stroke(); } }
    // door with warm glow
    const dl = clamp(E.outCubic(prog(turn, 0.03, 0.5))), dx0 = 462, dw = 134, dy0 = 1016;
    if (dl > 0.02) { const gg = ctx.createRadialGradient(540, 1220, 20, 540, 1220, 520); gg.addColorStop(0, hexA('#FFD9A0', 0.62 * dl)); gg.addColorStop(0.45, hexA(ACC, 0.34 * dl)); gg.addColorStop(1, hexA(ACC, 0)); ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(540, 1220, 520, 0, TAU); ctx.fill(); }
    rrect(ctx, dx0 - 10, dy0 - 10, dw + 20, 1310 - dy0 + 10, [56, 56, 0, 0]); ctx.fillStyle = mix('#1a2236', '#FFD08A', dl); ctx.fill();
    rrect(ctx, dx0, dy0, dw, 1310 - dy0, [48, 48, 0, 0]); const dg = ctx.createLinearGradient(0, dy0, 0, 1310); dg.addColorStop(0, mix('#0c1424', '#FFE4B4', dl)); dg.addColorStop(1, mix('#131c30', '#FF8C42', dl)); ctx.fillStyle = dg; ctx.fill();
    ctx.fillStyle = hexA('#120d0c', 0.55); ctx.beginPath(); ctx.arc(dx0 + dw - 26, 1170, 6, 0, TAU); ctx.fill();
    // light cone from the door once lit
    if (dl > 0.02) { const cg = ctx.createLinearGradient(0, 1310, 0, 1780); cg.addColorStop(0, hexA('#FFD9A0', 0.5 * dl)); cg.addColorStop(1, hexA(ACC, 0)); ctx.fillStyle = cg; ctx.beginPath(); ctx.moveTo(dx0, 1310); ctx.lineTo(dx0 + dw, 1310); ctx.lineTo(dx0 + dw + 250, 1800); ctx.lineTo(dx0 - 250, 1800); ctx.closePath(); ctx.fill(); }
    // door sign: CLOSED before the turn, then it flips to a glowing OPEN
    { const flip = prog(turn, 0.06, 0.42), open = flip >= 0.5, sxk = Math.max(0.06, Math.abs(Math.cos(flip * Math.PI)));
      ctx.save(); ctx.translate(540, 1128); ctx.rotate(Math.sin(t * 1.8) * 0.1 * (1 - flip)); ctx.scale(sxk, 1);
      ctx.strokeStyle = '#2a2f45'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-26, -44); ctx.lineTo(0, -22); ctx.moveTo(26, -44); ctx.lineTo(0, -22); ctx.stroke();
      if (open) { const og = ctx.createRadialGradient(0, 0, 4, 0, 0, 96); og.addColorStop(0, hexA(ACC, 0.55)); og.addColorStop(1, hexA(ACC, 0)); ctx.fillStyle = og; ctx.beginPath(); ctx.arc(0, 0, 96, 0, TAU); ctx.fill(); }
      rrect(ctx, -58, -22, 116, 44, 10); ctx.fillStyle = open ? ACC : '#EDE3D2'; ctx.fill(); ctx.strokeStyle = open ? DARK : '#141018'; ctx.lineWidth = 4; ctx.stroke();
      text(ctx, open ? 'OPEN' : 'CLOSED', 0, 8, font(open ? 27 : 24, 600, UI), open ? K.ONACC : '#1a1520', 'center', open ? 4 : 2);
      ctx.restore(); }
  }
  // street lamp
  { const lx = 150, ll = clamp(E.outCubic(prog(turn, 0.12, 0.55)));
    ctx.strokeStyle = '#0b0f1b'; ctx.lineWidth = 16; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(lx, 1470); ctx.lineTo(lx, 720); ctx.quadraticCurveTo(lx + 4, 660, lx + 74, 664); ctx.stroke();
    ctx.fillStyle = '#0e1322'; rrect(ctx, lx - 24, 1456, 48, 26, 8); ctx.fill();
    if (ll > 0.02) { const cg = ctx.createLinearGradient(0, 690, 0, 1520); cg.addColorStop(0, hexA('#FFD9A0', 0.5 * ll)); cg.addColorStop(1, hexA(ACC, 0)); ctx.fillStyle = cg; ctx.beginPath(); ctx.moveTo(lx + 52, 694); ctx.lineTo(lx + 96, 694); ctx.lineTo(lx + 330, 1540); ctx.lineTo(lx - 220, 1540); ctx.closePath(); ctx.fill();
      const gg = ctx.createRadialGradient(lx + 74, 700, 4, lx + 74, 700, 150); gg.addColorStop(0, hexA('#FFE2B0', 0.8 * ll)); gg.addColorStop(1, hexA(ACC, 0)); ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(lx + 74, 700, 150, 0, TAU); ctx.fill(); }
    rrect(ctx, lx + 42, 676, 64, 30, 10); ctx.fillStyle = mix('#1a2236', '#FFE2B0', ll); ctx.fill(); ctx.strokeStyle = '#0b0f1b'; ctx.lineWidth = 6; ctx.stroke();
  }
  // string lights strung across the street and along the awning — the set wakes up
  { const strand = (x0, y0, x1, y1, sag, n, s0, size) => {
      const sway = Math.sin(t * 1.4 + x0 * 0.01) * 3, pt = (k) => [lerp(x0, x1, k) + sway * Math.sin(k * Math.PI), lerp(y0, y1, k) + Math.sin(k * Math.PI) * sag];
      ctx.save(); ctx.strokeStyle = '#05070d'; ctx.lineWidth = size > 9 ? 4 : 3; ctx.beginPath();
      for (let i = 0; i <= 30; i++) { const p = pt(i / 30); if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); } ctx.stroke(); ctx.restore();
      const cols = ['#FFE2B0', ACC, '#FFD98F', '#F593B5', '#82C8F2'];
      for (let i = 0; i < n; i++) {
        const p = pt((i + 0.5) / n), bx = p[0], by = p[1] + size * 1.25 + Math.sin(t * 2 + i) * 1.5, ll = WL(s0 + i * 0.03), col = cols[i % cols.length];
        ctx.fillStyle = '#0b0f1b'; rrect(ctx, bx - 5, p[1] - 2, 10, 12, 3); ctx.fill();
        ctx.strokeStyle = '#0b0f1b'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(bx, p[1] + 9); ctx.lineTo(bx, by - size * 0.8); ctx.stroke();
        ctx.fillStyle = mix('#111a2c', col, 0.15 + 0.85 * ll); ctx.beginPath(); ctx.ellipse(bx, by, size * 0.72, size, 0, 0, TAU); ctx.fill();
        if (ll > 0.02) {
          const g2 = ctx.createRadialGradient(bx, by, 2, bx, by, size * 4.2); g2.addColorStop(0, hexA(col, 0.55 * ll)); g2.addColorStop(0.45, hexA(col, 0.2 * ll)); g2.addColorStop(1, hexA(col, 0));
          ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(bx, by, size * 4.2, 0, TAU); ctx.fill();
          ctx.fillStyle = hexA('#FFFFFF', 0.85 * ll); ctx.beginPath(); ctx.arc(bx - size * 0.2, by - size * 0.25, size * 0.34, 0, TAU); ctx.fill();
        } else { ctx.fillStyle = hexA('#9FB4FF', 0.22); ctx.beginPath(); ctx.ellipse(bx - size * 0.22, by - size * 0.3, size * 0.25, size * 0.35, 0, 0, TAU); ctx.fill(); }
      }
    };
    strand(-30, 560, 1110, 548, 128, 15, 0.02, 11);
    strand(276, 950, 804, 950, 10, 11, 0.12, 8);
  }
  // potted plants at the door + the shop cat on the step
  for (const [px, col] of [[436, '#6fbf7a'], [626, '#FF9A6C']]) {
    const ll = WL(0.2);
    ctx.fillStyle = mix('#141d30', '#7a4326', 0.3 + 0.7 * lit); ctx.beginPath(); ctx.moveTo(px - 17, 1312); ctx.lineTo(px + 17, 1312); ctx.lineTo(px + 12, 1276); ctx.lineTo(px - 12, 1276); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#05070d'; ctx.lineWidth = 4; ctx.stroke();
    ctx.strokeStyle = mix('#26324e', col, 0.25 + 0.75 * ll); ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(px + (i - 1.5) * 5, 1276); ctx.quadraticCurveTo(px + (i - 1.5) * 15, 1248, px + (i - 1.5) * 20, 1232 - (i % 2) * 10); ctx.stroke(); }
  }
  cat(ctx, 420, 1344, 0.92, t, lit);
  // stickmen
  const rim = lit * 0.8;
  if (turn < 0.05) {
    // before the turn: the baker walks up to the closed shop, then looks down at the CLOSED sign
    const p = u >= 4 ? E.inOutSine(prog(u, 4, 9.0)) : 0, hx = lerp(236, 388, p), walking = u >= 4 && u < 9.0 ? 1 : 0.18;
    stick(ctx, hx, 1552, 1.0, { shirt: '#3B5FA8', t, phase: 0, walk: walking, mood: -1, rim: 0, bob: -Math.abs(Math.sin(t * 5)) * 5 * walking });
  } else {
    // after the turn: celebrate — the pose changes with each shot (turn / benefits / stat)
    const jump = 34 * Math.exp(-1.5 * turn) * Math.abs(Math.sin(turn * 5.6));
    const party = u >= 18, close = u >= 14 && u < 18;
    const hop = jump + Math.abs(Math.sin(Math.max(0, turn) * 3.0)) * (party ? 20 : close ? 7 : 4);
    const wave = u < 14 ? 1 : close ? 0.55 : 1;
    const armsUp = party ? 0.62 + 0.38 * Math.sin(t * 6) : (u >= 11 && u < 14 ? 0.35 : 0);
    stick(ctx, 392, 1552, 1.02, { shirt: ACC, t, phase: 0, walk: 0.22, mood: 1, wave, bob: -hop, rim: 1, armsUp });
    const crowd = [[150, '#3B5FA8', 0.28], [252, '#4FA98E', 0.38], [858, '#E0B24A', 0.3], [952, '#9268C8', 0.44], [712, '#D9605A', 0.36]];
    crowd.forEach(([nx, shirt, d], i) => {
      const k = clamp(springU(turn, d, SPRING.bouncy), 0, 1.1); if (k <= 0) return;
      const cbob = Math.sin(t * 2.2 + i * 1.4) * 3 - Math.abs(Math.sin(t * (3.0 + i * 0.3) + i)) * (party ? 16 : 5) * k - jump * 0.35;
      ctx.save(); ctx.translate(nx, 1548); ctx.scale(k, k); ctx.translate(-nx, -1548);
      stick(ctx, nx, 1548, 0.9, { shirt, t, phase: i * 1.3, walk: 0.25, mood: 1, wave: party ? 1 : 0.7, bob: cbob, rim, armsUp: party ? 0.6 + 0.4 * Math.sin(t * 5 + i) : (u >= 14 ? 0.3 : 0) });
      ctx.restore();
    });
  }
  // warm sparks rising off the shop at the turn, and again on each stat beat
  for (const [u0, n] of [[10, 22], [20.5, 10], [22.5, 8], [23.5, 8], [24.5, 8]]) {
    const p = prog(u, u0, u0 + 1.5); if (p <= 0 || p >= 1) continue;
    const rr = mulberry32(u0 * 100 + 5);
    for (let i = 0; i < n; i++) { const x = 250 + rr() * 580, sp = 0.4 + rr() * 0.6; spark(ctx, x + Math.sin(p * 6 + i) * 26, 1280 - p * (190 + rr() * 260) * sp, (8 + rr() * 9) * (1 - 0.5 * p), i % 3 ? (i % 2 ? '#FFD98F' : ACC) : K.INK, 1 - p, p * 3 + i); }
  }
  // dust motes + light shafts
  const motes = mulberry32(29);
  for (let i = 0; i < 22; i++) { const x = 120 + motes() * 840, sp = 0.25 + motes() * 0.5, ph = motes() * 6, yy = 1500 - ((t * 34 * sp + ph * 60) % 620); ctx.globalAlpha = (0.12 + 0.5 * lit) * (0.35 + 0.5 * Math.sin(t * 1.7 + i)); ctx.fillStyle = '#FFE2B0'; ctx.beginPath(); ctx.arc(x + Math.sin(t * 0.7 + ph) * 18, yy, 2.2 + (i % 3), 0, TAU); ctx.fill(); }
  ctx.globalAlpha = 1;
  if (turn >= 0 && turn < 0.3) { ctx.fillStyle = hexA('#FFE3B8', 0.42 * (1 - turn / 0.3)); ctx.fillRect(-200, -100, 1500, 2200); }
  ctx.restore();
  // fog drift
  ctx.save(); ctx.globalAlpha = 0.14 + 0.06 * lit; ctx.fillStyle = '#9FB4FF'; for (const [fx, fy, frx, sp] of [[240, 1240, 420, 10], [820, 1180, 380, -8], [520, 1660, 520, 6]]) { const xx = ((fx + t * sp) % 1500 + 500) % 1500 - 220; ctx.beginPath(); ctx.ellipse(xx, fy, frx, 60, 0, 0, TAU); ctx.fill(); } ctx.restore();
}

function stick(ctx, x, feet, sc, o) {
  const sw = Math.sin((o.t || 0) * 6 + (o.phase || 0)) * (o.walk || 0);
  ctx.save(); ctx.translate(x, feet + (o.bob || 0)); ctx.scale(sc, sc);
  ctx.fillStyle = 'rgba(2,4,10,0.55)'; ctx.beginPath(); ctx.ellipse(o.rim ? 26 : 0, 2, 48, 11, 0, 0, TAU); ctx.fill();
  if (o.rim) { ctx.fillStyle = 'rgba(2,4,10,0.3)'; ctx.beginPath(); ctx.ellipse(-46, 8, 100, 16, -0.08, 0, TAU); ctx.fill(); }
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = OL; ctx.lineWidth = 7;
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(s * 8, -62); ctx.quadraticCurveTo(s * 14 + s * sw * 14, -30, s * 13 + s * sw * 24, -5); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(s * 13 + s * sw * 24 - 2, -5); ctx.lineTo(s * 13 + s * sw * 24 + s * 12, -4); ctx.stroke();
  }
  ctx.fillStyle = o.shirt; rrect(ctx, -22, -112, 44, 56, 16); ctx.fill(); ctx.stroke();
  for (const s of [-1, 1]) {
    const raise = (s > 0 ? (o.wave || 0) : 0) * 1.85 + (o.armsUp || 0) * 1.4, hx = s * (46 + raise * 14) + s * sw * 10, hy = -70 - raise * 46 - Math.abs(sw) * 4;
    ctx.beginPath(); ctx.moveTo(s * 20, -100); ctx.quadraticCurveTo(s * 40, -88 - raise * 16, hx, hy); ctx.stroke();
  }
  ctx.fillStyle = '#FBFBF9'; ctx.beginPath(); ctx.arc(0, -142, 27, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.fillStyle = OL; ctx.beginPath(); ctx.arc(-9, -145, 3.4, 0, TAU); ctx.arc(9, -145, 3.4, 0, TAU); ctx.fill();
  ctx.lineWidth = 3.2; ctx.beginPath();
  if (o.mood >= 0) ctx.arc(0, -136, 8, 0.2, Math.PI - 0.2); else ctx.arc(0, -127, 8, Math.PI + 0.25, TAU - 0.25);
  ctx.stroke();
  if (o.rim) { ctx.strokeStyle = hexA('#FF9A5C', 0.75 * o.rim); ctx.lineWidth = 3.5; ctx.beginPath(); ctx.arc(0, -142, 27, -0.9, 0.5); ctx.stroke(); rrect(ctx, -22, -112, 44, 56, 16); ctx.stroke(); }
  ctx.restore();
}

// the shop cat on the doorstep: tail curls up and eyes brighten when the shop opens
function cat(ctx, x, y, sc, t, lit) {
  ctx.save(); ctx.translate(x, y); ctx.scale(sc, sc);
  const sw = Math.sin(t * 2.4) * 22 * (1 - 0.5 * lit);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.fillStyle = '#101827'; ctx.strokeStyle = lit > 0.4 ? '#F5F7FF' : '#C9D3F0'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-22, -18); ctx.quadraticCurveTo(-58, -22, -52, -54 - lit * 22 + sw); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0, -24, 30, 24, 0, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(18, -56, 19, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(4, -68); ctx.lineTo(8, -88); ctx.lineTo(20, -73); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(22, -74); ctx.lineTo(33, -88); ctx.lineTo(36, -67); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#F5F7FF'; ctx.beginPath(); ctx.arc(13, -58, 2.6, 0, TAU); ctx.arc(25, -58, 2.6, 0, TAU); ctx.fill();
  ctx.restore();
}

// ---------------------------------------------------------------- overlay shots
function opener(ctx, u, K) {
  const { W, H } = K, st = K.stackLayout(ctx, lowWords(K.OPENER_W), 850, 440, 262), cy = 790;
  const p = prog(u, 0, 4), exit = E.inCubic(prog(u, 3.55, 4));
  scrim(ctx, CX, cy, 740, 520, '#04060d', 0.5 * (1 - 0.6 * exit));
  ctx.save(); ctx.translate(CX, cy); ctx.scale(1 + 0.03 * p + 6 * exit, 1 + 0.03 * p + 6 * exit); ctx.translate(-CX, -cy);
  ctx.globalAlpha = 1 - 0.9 * exit;
  K.stackDrawAt(ctx, st, CX, cy, (ln, i, base) => {
    const k = springU(u, 0.1 + i * 0.15, SPRING.snappy), kk = clamp(k, 0, 1.08), last = i === st.lines.length - 1; if (k <= 0) return;
    ctx.save(); ctx.translate(0, (1 - Math.min(1.07, k)) * 54); ctx.scale(1 + 0.1 * (1 - kk), 1 + 0.1 * (1 - kk));
    wText(ctx, K, ln.w, CX, base, ln.size, last ? K.ACC : K.INK, { track: ln.track }); ctx.restore();
  });
  const ul = E.outExpo(prog(u, 1.05, 1.8));
  if (ul > 0.01) { const bw = 420 * ul, by = Math.min(1440, cy + st.total / 2 + 44); rrect(ctx, CX - bw / 2, by, bw, 20, 10); ctx.fillStyle = K.ACC; ctx.fill(); if (ul > 0.7) { ctx.fillStyle = K.INK; ctx.beginPath(); ctx.arc(CX - bw / 2, by + 10, 12, 0, TAU); ctx.arc(CX + bw / 2, by + 10, 12, 0, TAU); ctx.fill(); } }
  ctx.restore();
}

function problem(ctx, u, K) {
  const cap = K.capAt(u); if (!cap) return;
  const kin = springU(u, cap.t0 + 0.02, SPRING.snappy), kout = E.inCubic(prog(u, cap.t1 - 0.2, cap.t1));
  if (kin <= 0 || kout >= 1) return;
  const blk = K.fitBlockC(ctx, cap.ws.map((w) => low(w)), 850, 250, 130, 64, 2), cy = 1225, top = cy - blk.total / 2;
  scrim(ctx, CX, cy, 660, 280, '#04060d', 0.62 * (1 - kout));
  ctx.save(); ctx.translate(0, -kout * 90); ctx.globalAlpha = 1 - kout;
  let wi = 0;
  blk.lines.forEach((ln, li) => ln.words.forEach((w) => {
    const idx = wi++, k = clamp(springU(u, cap.t0 + 0.02 + idx * 0.04, SPRING.snappy), 0, 1.06); if (k <= 0) return;
    ctx.save(); ctx.translate(0, (1 - k) * 40);
    wText(ctx, K, w.w, CX - ln.width / 2 + w.x + w.wd / 2, top + li * blk.pitch + blk.asc, blk.size, idx === cap.hi ? K.ACC : K.INK, { track: blk.track });
    ctx.restore();
  }));
  ctx.restore();
}

function hook(ctx, u, K) {
  const { W, H } = K, st = K.stackLayout(ctx, lowWords(K.HOOK_W), 850, 430, 280), cy = 760, exit = E.inCubic(prog(u, 13.55, 14)), bp = prog(u, 10, 10.8);
  scrim(ctx, CX, cy, 720, 460, '#04060d', 0.58);
  if (bp > 0 && bp < 1) {
    ctx.save(); ctx.translate(CX, cy); ctx.globalAlpha = 0.8 * (1 - bp); ctx.strokeStyle = K.ACC; ctx.lineWidth = 12; ctx.lineCap = 'round';
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU + 0.1, r0 = 280 + 70 * E.outExpo(bp), r1 = r0 + (i % 2 ? 170 : 110); ctx.beginPath(); ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0 * 0.92); ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1 * 0.92); ctx.stroke(); }
    ctx.restore();
  }
  ctx.save(); ctx.translate(0, -exit * 760); ctx.globalAlpha = 1 - 0.9 * exit;
  K.shake(ctx, u, 10, 18, 5, 0.16);
  if (u < 10.3) { ctx.fillStyle = hexA('#FFE3B8', 0.42 * (1 - prog(u, 10, 10.3))); ctx.fillRect(0, 0, W, H); }
  K.stackDrawAt(ctx, st, CX, cy, (ln, i, base) => {
    const k = springU(u, 9.95 + i * 0.12, SPRING.snappy), kk = clamp(k, 0, 1), last = i === st.lines.length - 1; if (k <= 0) return;
    ctx.save(); ctx.translate(CX, base - ln.asc / 2 + (1 - kk) * 180); ctx.scale(1 + 0.3 * (1 - kk), 1 + 0.3 * (1 - kk));
    wText(ctx, K, ln.w, 0, ln.asc / 2, ln.size, last ? K.ACC : K.INK, { track: ln.track }); ctx.restore();
  });
  ctx.restore();
}

function benefit(ctx, u, K, wI) {
  const a = 14 + wI * 2, b = a + 2, exit = E.inCubic(prog(u, b - 0.16, b)); if (exit >= 1) return;
  const st = K.stackLayout(ctx, lowWords(K.BENE_W[wI]), 850, 300, 200), cy = 1445 - st.total / 2;
  scrim(ctx, CX, cy, 700, st.total / 2 + 230, '#04060d', 0.58 * (1 - exit));
  ctx.save(); ctx.translate(0, -exit * 70); ctx.globalAlpha = 1 - exit;
  const bp = springU(u, a + 0.02, SPRING.bouncy);
  if (bp > 0) { ctx.save(); ctx.translate(CX, cy - st.total / 2 - 62); ctx.scale(bp, bp); rrect(ctx, -52, -28, 104, 56, 28); ctx.fillStyle = K.ACC; ctx.fill(); ctx.strokeStyle = '#0b0e17'; ctx.lineWidth = 6; ctx.stroke(); text(ctx, `0${wI + 1}`, 0, 12, font(32, 600, UI), K.ONACC, 'center', 2); ctx.restore(); }
  K.stackDrawAt(ctx, st, CX, cy, (ln, i, base) => {
    const k = clamp(springU(u, a + 0.1 + i * 0.18, SPRING.snappy), 0, 1.12); if (k <= 0) return;
    ctx.save(); ctx.beginPath(); ctx.rect(0, base - ln.asc * 1.42, K.W, ln.asc * 1.42 + ln.size * 0.34); ctx.clip();
    ctx.translate(CX, base + (1 - Math.min(1, k)) * (ln.asc * 1.2));
    wText(ctx, K, ln.w, 0, 0, ln.size, i === st.lines.length - 1 ? K.ACC : K.INK, { track: ln.track }); ctx.restore();
  });
  ctx.restore();
}

function stat(ctx, u, K, im) {
  const val = K.STAT, hasImg = !!im.image, cy = hasImg ? 1030 : 930, exitZ = E.inCubic(prog(u, 25.2, 26));
  scrim(ctx, CX, cy + 60, 740, 460, '#04060d', 0.56);
  for (const u0 of [22.5, 23.5, 24.5]) { const p = prog(u, u0, u0 + 1.35); if (p > 0 && p < 1) { const rr = 180 + E.outCubic(p) * 450; ctx.save(); ctx.globalAlpha = 0.6 * (1 - p); ctx.strokeStyle = K.ACC; ctx.lineWidth = 12; ctx.beginPath(); ctx.arc(CX, cy, rr, 0, TAU); ctx.stroke(); ctx.restore(); } }
  if (hasImg) {
    const k = springU(u, 19.95, SPRING.gentle), yy = 425 - (1 - clamp(k, 0, 1.04)) * 580;
    ctx.save(); ctx.translate(CX, yy); ctx.rotate(-0.04);
    ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 36; ctx.shadowOffsetY = 16;
    rrect(ctx, -280, -186, 560, 372, 18); ctx.fillStyle = '#F7F2E8'; ctx.fill(); ctx.shadowColor = 'transparent';
    cover(ctx, im.image, -254, -160, 508, 320, { radius: 8, zoom: 1.04 + 0.02 * (u - 20) });
    ctx.fillStyle = K.ACC; for (const [px, py, rot] of [[-250, -176, -0.6], [250, -176, 0.6]]) { ctx.save(); ctx.translate(px, py); ctx.rotate(rot); ctx.fillRect(-44, -12, 88, 24); ctx.restore(); }
    ctx.restore();
  }
  ctx.save(); ctx.translate(CX, cy); ctx.scale(1 + 0.3 * exitZ, 1 + 0.3 * exitZ); ctx.translate(-CX, -cy); ctx.globalAlpha = 1 - 0.9 * exitZ;
  const size = fitSize(ctx, val, 800, DISPLAY, 820, 450, -0.03), f = font(size, 800, DISPLAY), L = layout(ctx, val, f, -0.03 * size), x0 = CX - L.width / 2, base = cy + L.asc / 2, tr = -0.03 * size;
  const wob = springU(u, 21.8, SPRING.wobbly) - 1; ctx.translate(CX, base); ctx.scale(1 + 0.035 * wob, 1 - 0.045 * wob); ctx.translate(-CX, -base);
  L.glyphs.forEach((g, i) => {
    const gx = x0 + g.cx, lw = Math.max(10, size * 0.075), sh = size * 0.07;
    if (/[0-9]/.test(g.ch)) {
      const d = +g.ch, e = E.outExpo(prog(u, 20.0 + i * 0.1, 21.8)), pos = d - 10 * (2 + (i % 3)) * (1 - e), n = Math.floor(pos), fr = pos - n, pitch = L.asc * 1.18, dg = (m) => String(((m % 10) + 10) % 10);
      ctx.save(); ctx.beginPath(); ctx.rect(x0 + g.x - 16, base - L.asc - 34, g.adv + 32, L.asc + 64); ctx.clip();
      for (const [mm, yy] of [[n, base - fr * pitch], [n + 1, base + (1 - fr) * pitch]]) { text(ctx, dg(mm), gx + sh, yy + sh, f, '#03050b', 'center', tr); outText(ctx, dg(mm), gx, yy, f, K.ACC, '#0b0e17', lw, tr, 'center'); }
      ctx.restore();
    } else {
      const k = clamp(springU(u, 21.55 + i * 0.05, SPRING.bouncy), 0, 1.06); if (k <= 0) return;
      ctx.save(); ctx.translate(gx, base); ctx.scale(k, k); text(ctx, g.ch, sh, sh, f, '#03050b', 'center', tr); outText(ctx, g.ch, 0, 0, f, K.ACC, '#0b0e17', lw, tr, 'center'); ctx.restore();
    }
  });
  ctx.restore();
  const lab = low(K.LABEL), lsz = fitSize(ctx, lab, 600, UI, 800, 72, 0.04);
  K.riseOut(ctx, lab, CX, base + lsz * 1.55 + 12, lsz, K.INK, springU(u, 22.1, SPRING.snappy), { fam: UI, weight: 600, track: 0.04 * lsz, align: 'center', outline: DARK, lw: Math.max(9, lsz * 0.14) });
}

function flood(ctx, u, K) {
  const { W, H } = K;
  const p = E.inExpo(prog(u, 26.0, 26.9)), R = 2300 * p, cx = 540, cy = 1120;
  ctx.fillStyle = '#0A0D16'; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, Math.max(1, R), 0, TAU); ctx.clip();
  const g = ctx.createRadialGradient(cx, cy, 20, cx, cy, 900); g.addColorStop(0, '#FFE9C4'); g.addColorStop(0.55, K.ACC); g.addColorStop(1, '#7A2E18');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.restore();
  if (R < 1300) { ctx.save(); ctx.strokeStyle = K.ACC; ctx.lineWidth = 18; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.stroke(); ctx.restore(); }
  for (let i = 0; i < 18; i++) { const a = i / 18 * TAU + 0.2, rad = 200 + E.outCubic(prog(u, 26.15, 27.05)) * (420 + (i % 3) * 90), sz = (46 + (i % 4) * 14) * (1 - 0.8 * prog(u, 26.95, 28)), al = clamp(1 - prog(u, 27.1, 27.95)); spark(ctx, cx + Math.cos(a) * rad, cy + Math.sin(a) * rad * 1.05, sz, i % 3 ? K.INK : K.ACC, al, (i % 2 ? 1 : -1) * (u - 26.1) * 0.18); }
}

function endCard(ctx, u, K, im) {
  const { W, H } = K;
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#05070f'); g.addColorStop(0.6, '#121a2c'); g.addColorStop(1, '#3a221c');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const gg = ctx.createRadialGradient(540, 1750, 40, 540, 1750, 760); gg.addColorStop(0, hexA(K.ACC, 0.4)); gg.addColorStop(1, hexA(K.ACC, 0)); ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(540, 1750, 760, 0, TAU); ctx.fill();
  // soft string-light bokeh in the top corners for continuity
  for (const s2 of [-1, 1]) for (let i = 0; i < 5; i++) { const bx = 540 + s2 * (300 + i * 60), by = 492 + i * i * 7, pl = 0.5 + 0.5 * Math.sin(u * 1.8 + i * 1.3 + s2); ctx.fillStyle = hexA(i % 2 ? K.ACC : '#FFE2B0', 0.3 + 0.4 * pl); ctx.beginPath(); ctx.arc(bx, by, 6 + pl * 2, 0, TAU); ctx.fill(); }
  seriesPill(ctx, u, K, 294);
  const ck = clamp(springU(u, 28.08, SPRING.bouncy), 0, 1.08);
  ribbonBar(ctx, K, K.OPENER, 368, ck);
  const st = K.stackLayout(ctx, lowWords(K.CTA_W), 850, 430, 280), cy = 810;
  scrim(ctx, CX, cy + 20, 720, 500, '#04060d', 0.42);
  ctx.save(); K.shake(ctx, u, 28.28, 14, 6, 0.14);
  K.stackDrawAt(ctx, st, CX, cy, (ln, i, base) => {
    const k = springU(u, 28.22 + i * 0.11, SPRING.snappy), kk = clamp(k, 0, 1), last = i === st.lines.length - 1; if (k <= 0) return;
    ctx.save(); ctx.translate(CX, base - ln.asc / 2 + (1 - kk) * 220); ctx.scale(1 + 0.22 * (1 - kk), 1 + 0.22 * (1 - kk));
    wText(ctx, K, ln.w, 0, ln.asc / 2, ln.size, last ? K.ACC : K.INK, { track: ln.track }); ctx.restore();
  });
  ctx.restore();
  const hk = springU(u, 28.85, SPRING.bouncy);
  if (hk > 0) {
    const hs = fitSize(ctx, K.HANDLE, 600, UI, 720, 60, 0.01), hw = layout(ctx, K.HANDLE, font(hs, 600, UI), 0.01 * hs).width + 104, hh = 100, hy = Math.min(1340, cy + st.total / 2 + 140);
    ctx.save(); ctx.translate(CX, hy); ctx.scale(hk, hk);
    rrect(ctx, -hw / 2, -hh / 2, hw, hh, hh / 2); ctx.fillStyle = K.INK; ctx.fill(); ctx.strokeStyle = '#0b0e17'; ctx.lineWidth = 7; ctx.stroke();
    text(ctx, K.HANDLE, 0, hs * 0.36, font(hs, 600, UI), '#0A0D16', 'center', 0.01 * hs); ctx.restore();
  }
  const lk = springU(u, 29.2, SPRING.snappy);
  if (lk > 0) {
    const lyc = 1432, kl = clamp(lk, 0, 1);
    let lw = 0, lh = 84; if (im.logo) { lw = Math.min(180, im.logo.width * (lh / im.logo.height)); lh = im.logo.height * lw / im.logo.width; }
    const bs = fitSize(ctx, K.BRAND, 600, UI, 680 - (im.logo ? lw + 26 : 50), 68, 0.08), tw = layout(ctx, K.BRAND, font(bs, 600, UI), 0.08 * bs).width, tot = (im.logo ? lw + 26 : 50) + tw, x = Math.max(80, CX - tot / 2), y = lyc + (1 - kl) * 24 + bs * 0.36;
    ctx.save(); ctx.globalAlpha = kl;
    if (im.logo) ctx.drawImage(im.logo, x, lyc - lh / 2, lw, lh); else { ctx.fillStyle = K.ACC; ctx.beginPath(); ctx.arc(x + 16, lyc, 16, 0, TAU); ctx.fill(); }
    outText(ctx, K.BRAND, x + (im.logo ? lw + 26 : 50), y, font(bs, 600, UI), K.INK, '#0b0e17', Math.max(8, bs * 0.13), 0.08 * bs, 'left');
    ctx.restore();
  }
}

export function init(ctx) {
  ensure();
  const c = document.createElement('canvas'); c.width = c.height = 160;
  const x = c.getContext('2d'), id = x.createImageData(160, 160), r = mulberry32(41);
  for (let i = 0; i < id.data.length; i += 4) { const v = r() * 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 14; }
  x.putImageData(id, 0, 0); GRAIN = ctx.createPattern(c, 'repeat');
}
// screen-space film pass: soft vignette + faint grain over everything
export function post(ctx, s, K) {
  const g = ctx.createRadialGradient(K.W / 2, K.H * 0.46, K.H * 0.22, K.W / 2, K.H * 0.5, K.H * 0.72);
  g.addColorStop(0, 'rgba(2,4,10,0)'); g.addColorStop(0.72, 'rgba(2,4,10,0.2)'); g.addColorStop(1, 'rgba(2,4,10,0.6)');
  ctx.save(); ctx.fillStyle = g; ctx.fillRect(0, 0, K.W, K.H);
  if (GRAIN) { ctx.globalAlpha = 0.32; ctx.fillStyle = GRAIN; ctx.fillRect(0, 0, K.W, K.H); }
  ctx.restore();
}

export default function draw(ctx, s, K, im) {
  ensure();
  const { u } = s; im = im || {};
  if (u >= 28) { endCard(ctx, u, K, im); return; }
  if (u >= 26) { flood(ctx, u, K); seriesPill(ctx, u, K, 294); return; }
  // render the world offscreen, then blit it through this shot's camera (hard cuts at 4, 10, 14, 16, 18, 20)
  const w = WCTX; w.save(); w.setTransform(1, 0, 0, 1, 0, 0); w.globalAlpha = 1; w.fillStyle = BLACK; w.fillRect(0, 0, VW, VH);
  scene(w, s, K, im);
  w.restore();
  blitCam(ctx, camAt(u), u, K);
  if (u < 4) opener(ctx, u, K);
  else if (u < 10) problem(ctx, u, K);
  else if (u < 14) hook(ctx, u, K);
  else if (u < 16) benefit(ctx, u, K, 0);
  else if (u < 18) benefit(ctx, u, K, 1);
  else if (u < 20) benefit(ctx, u, K, 2);
  else stat(ctx, u, K, im);
  ribbon(ctx, u, K);
  seriesPill(ctx, u, K, 294);
}
