// TOWN — "Blocky Game Town" ("In this town…").
// A real three.js reel: golden-hour blocky town, lit shop, glowing string lights,
// blocky avatars with faces, one camera shot per story beat, and the Viral Reel HUD
// (series pill + chapter ribbon + huge lower-case captions with one accent word).
// three.js look kit adapted from the MIT-licensed claude-animation-skills Roblox kit (see _threekit.js).
import { DISPLAY, UI, TAU, E, prog, lerp, clamp, springU, SPRING, font, layout, fitSize, rrect, cover, hexA, hash01, mulberry32, outText, text, scrim, spark } from './_kit.js';
import { THREE, D, smooth, easeOut, back, wobble as wob3, rng, makeStage, group, once, shaded, block, ball, tube, plastic, add, paint, makeKid, pose, mix as blendPose, POSES, PROPS } from './_threekit.js';

export const meta = {
  id: 'town', name: 'Blocky Game Town', opener: 'In this town…',
  palette: { bg: '#2B3A67', ink: '#FFFFFF', accent: '#FFC53D' },
  blurb: 'Golden-hour 3D blocky town: lit shop, string lights, faces that act, real camera shots.',
};

const CX = 505, RW = 810, RH = 1440;
const CREAM = '#fff6e0';
const SHOT_AT = [0, 4, 10, 14, 16, 18, 20, 26];              // hard camera cuts (beats)
let ST = null;
let WARM = null;                                             // cached sky textures

const low = (s) => String(s ?? '').trim().toLowerCase().split(/\s+/).filter(Boolean);
const shotOf = (u) => { let i = 0; while (i < SHOT_AT.length && u >= SHOT_AT[i]) i++; return Math.max(0, i - 1); };

// ---------------------------------------------------------------- 3D build
function makeSky(warm) {
  return paint(512, 400, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 400);
    if (warm) { gr.addColorStop(0, '#1a2860'); gr.addColorStop(0.42, '#5a3f8c'); gr.addColorStop(0.68, '#ff8a4e'); gr.addColorStop(0.86, '#ffc56e'); gr.addColorStop(1, '#ffe0a0'); }
    else { gr.addColorStop(0, '#0a1030'); gr.addColorStop(0.45, '#1d2a5c'); gr.addColorStop(0.75, '#3c3f80'); gr.addColorStop(1, '#6a5a94'); }
    g.fillStyle = gr; g.fillRect(0, 0, 512, 400);
    const r = rng(warm ? 31 : 17);
    if (!warm) for (let i = 0; i < 70; i++) { const x = r() * 512, y = r() * 250, s = r() < 0.2 ? 2 : 1; g.fillStyle = `rgba(255,244,214,${0.25 + r() * 0.55})`; g.fillRect(x, y, s, s); }
    else { const gl = g.createRadialGradient(410, 290, 10, 410, 290, 190); gl.addColorStop(0, 'rgba(255,224,150,.85)'); gl.addColorStop(0.5, 'rgba(255,150,80,.35)'); gl.addColorStop(1, 'rgba(255,150,80,0)'); g.fillStyle = gl; g.fillRect(0, 0, 512, 400); }
    for (let i = 0; i < 7; i++) { const x = r() * 512, y = 70 + r() * 160, w = 60 + r() * 90; g.fillStyle = warm ? 'rgba(255,214,180,.22)' : 'rgba(150,160,220,.16)'; for (let j = 0; j < 4; j++) { g.beginPath(); g.ellipse(x + (j - 1.5) * w * 0.22, y + (j % 2) * 8, w * 0.3, 13 + (j % 2) * 5, 0, 0, TAU); g.fill(); } }
  });
}

function makeWindowTex() {
  return paint(512, 360, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 360); gr.addColorStop(0, '#4a2a12'); gr.addColorStop(0.5, '#c9762f'); gr.addColorStop(1, '#ffd483');
    g.fillStyle = gr; g.fillRect(0, 0, 512, 360);
    const gl = g.createRadialGradient(256, 80, 10, 256, 80, 240); gl.addColorStop(0, 'rgba(255,240,190,.95)'); gl.addColorStop(0.4, 'rgba(255,200,110,.45)'); gl.addColorStop(1, 'rgba(255,200,110,0)'); g.fillStyle = gl; g.fillRect(0, 0, 512, 360);
    // shelves with loaves and jars
    for (const y of [206, 292]) { g.fillStyle = '#6b3d1c'; g.fillRect(26, y, 460, 14); g.fillStyle = '#8a5327'; g.fillRect(26, y, 460, 4); }
    const r = rng(9);
    for (const y of [206, 292]) for (let x = 50; x < 470; x += 46 + r() * 22) {
      const w = 26 + r() * 18, h = 26 + r() * 20; g.fillStyle = ['#f0b25e', '#e08d3a', '#ffd48a', '#c96f2c', '#8a2f2f'][Math.floor(r() * 5)];
      g.beginPath(); g.roundRect(x, y - h, w, h, 11); g.fill(); g.fillStyle = 'rgba(255,240,210,.35)'; g.fillRect(x + 5, y - h + 4, w - 10, 5);
    }
    // hanging lamps
    for (const x of [150, 360]) { g.strokeStyle = '#3a2210'; g.lineWidth = 4; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 46); g.stroke(); g.fillStyle = '#ffe6a8'; g.beginPath(); g.arc(x, 52, 15, 0, TAU); g.fill(); }
    // mullions
    g.fillStyle = '#4a2a14'; g.fillRect(252, 0, 8, 360); g.fillRect(0, 172, 512, 8);
  });
}

function makeAwningTex() {
  return paint(256, 64, (g) => {
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#fff1d6' : '#2f9d94'; g.fillRect(i * 32, 0, 32, 64); }
    g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, 46, 256, 18);
  });
}

const signText = (g, str, maxW, size, weight) => {
  let s = size; g.font = `${weight} ${s}px Display, Montserrat, sans-serif`;
  while (s > 20 && g.measureText(str).width > maxW) { s -= 4; g.font = `${weight} ${s}px Display, Montserrat, sans-serif`; }
  return s;
};

function makeSign(im, brand) {
  return paint(1024, 200, (g) => {
    g.fillStyle = '#fff3d6'; g.fillRect(0, 0, 1024, 200);
    g.strokeStyle = '#b8713f'; g.lineWidth = 16; g.strokeRect(8, 8, 1008, 184);
    g.fillStyle = 'rgba(255,214,140,.4)'; g.fillRect(16, 16, 992, 22);
    if (im && im.logo) {
      const lh = 120, lw = Math.min(360, im.logo.width * (lh / im.logo.height));
      g.drawImage(im.logo, 512 - lw / 2, 44, lw, lh);
    } else {
      g.fillStyle = '#2a2350'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      const s = signText(g, brand, 860, 112, 800);
      g.fillText(brand, 512, 100 + s * 0.36);
    }
  });
}

// A window that is dark and cool before the turn and floods warm after it.
function litWindow(parent, x, y, z, w, h, tex, delay, frame = '#fff3d6', trim = '#8a4a2a') {
  const mat = new THREE.MeshStandardMaterial({ map: tex, color: '#3a4568', roughness: .5, emissive: new THREE.Color('#ffc878'), emissiveMap: tex, emissiveIntensity: 0.04 });
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); pane.position.set(x, y, z); parent.add(pane);
  for (const [bw, bh, bx, by] of [[w + .5, .3, 0, h / 2 + .15], [w + .6, .34, 0, -h / 2 - .17], [.3, h + .4, -w / 2 - .15, 0], [.3, h + .4, w / 2 + .15, 0]]) add(parent, block(bw, bh, .3, { r: .05 }), frame, x + bx, y + by, z + .06);
  add(parent, block(w + .8, .28, .55, { r: .06 }), trim, x, y - h / 2 - .38, z + .14);
  if (ST) ST.windows.push({ mat, delay });
  return mat;
}

// Small house for the neighbours (front faces +z).
function house(parent, x, z, { w = 9, h = 8.4, d = 7, wall = '#f4c95d', roof = '#8c3b3b', yaw = 0, wins = [], door = true, tex, delay = 0.2 } = {}) {
  const g = group(parent, x, 0, z); g.rotation.y = yaw * D; const white = '#fffaf0';
  add(g, block(w, h, d, { r: .08 }), wall, 0, h / 2, 0);
  add(g, block(w + .5, .6, d + .5, { r: .06 }), '#cfc7b8', 0, .3, 0);
  const gable = once('gable' + w + d, () => { const q = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, w * 0.42)]), { depth: d, bevelEnabled: false }); q.translate(0, 0, -d / 2); return shaded(q, .05); });
  add(g, gable, wall, 0, h, 0);
  for (const s of [-1, 1]) {
    add(g, block(w * 0.72, .3, d + 1.3, { r: .08 }), roof, s * w * 0.265, h + w * 0.2, 0, 0, 0, s * -41);
    add(g, block(w * 0.72, .28, .3, { r: .05 }), white, s * w * 0.26, h + w * 0.2 - .1, d / 2 + 0.42, 0, 0, s * -41);
  }
  add(g, block(1.3, 2.6, 1.3, { r: .08 }), '#a55a45', w * 0.26, h + w * 0.26, -d * 0.12);
  add(g, block(1.6, .3, 1.6, { r: .06 }), '#8a4636', w * 0.26, h + w * 0.26 + 1.4, -d * 0.12);
  add(g, block(4.6, .7, 2.2, { r: .08 }), '#d9d6ce', 0, .34, d / 2 + .6);
  add(g, block(4.8, .28, 2.5, { r: .08 }), roof, 0, 2.4, d / 2 + .6, 10);
  for (const s of [-1, 1]) add(g, block(.26, 2.1, .26, { r: .05 }), white, s * 2.3, 1.4, d / 2 + 1.55);
  for (const [wx, wy, ww, wh] of wins) litWindow(g, wx, wy, d / 2 + .06, ww, wh, tex, delay + Math.abs(wx) * 0.012);
  if (door) {
    add(g, block(2.3, 4.4, .26, { r: .06 }), white, 0, 2.3, d / 2 + .08);
    add(g, block(1.8, 3.9, .3, { r: .05 }), '#2f6f7a', 0, 2.1, d / 2 + .14);
    litWindow(g, 0, 2.5, d / 2 + .32, 1.1, 1.7, tex, delay + 0.1, '#fff3d6', '#2f6f7a');
    add(g, ball(.14), '#ffd667', .62, 2.1, d / 2 + .38);
  }
  return g;
}

function init3D(K, im) {
  const canvas = document.createElement('canvas');
  const stage = makeStage({ canvas, cw: RW, ch: RH, sky: '#0c1330', sunFrom: [-9, 20, 16], sun: .55, hemi: .42, ground: '#28305a', shadow: [-26, 26, 34, -28], glow: .42, env: .24, samples: 2 });
  const scene = stage.scene, camera = stage.camera;
  const S = {
    stage, camera, canvas, windows: [], bulbs: [], lamps: [], points: [], clouds: [], kids: {}, confetti: null,
  };
  ST = S;
  scene.fog = new THREE.Fog('#121a3a', 42, 115);
  WARM = { dusk: makeSky(false), warm: makeSky(true) };

  // ---- sky: dusk plane + warm plane cross-fading, sun disc, hills, drifting clouds
  const skyGeo = new THREE.PlaneGeometry(130, 86);
  const skyDusk = new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ map: WARM.dusk, fog: false, depthWrite: false }));
  skyDusk.position.set(0, 27, -31); scene.add(skyDusk);
  const skyWarmMat = new THREE.MeshBasicMaterial({ map: WARM.warm, fog: false, depthWrite: false, transparent: true, opacity: 0 });
  const skyWarm = new THREE.Mesh(skyGeo, skyWarmMat); skyWarm.position.set(0, 27, -30.8); scene.add(skyWarm);
  S.skyWarmMat = skyWarmMat;
  const sunMesh = new THREE.Mesh(new THREE.CircleGeometry(4.6, 44), new THREE.MeshBasicMaterial({ color: new THREE.Color(4.2, 2.2, .8), fog: false }));
  sunMesh.position.set(21, 15.4, -29.5); scene.add(sunMesh); S.sunMesh = sunMesh;
  const hillA = add(scene, ball(1, { shade: .25 }), '#2f5a4c', -25, -7, -25); hillA.scale.set(26, 14, 10); hillA.castShadow = false; hillA.receiveShadow = false;
  const hillB = add(scene, ball(1, { shade: .25 }), '#274a4c', 22, -8, -26); hillB.scale.set(30, 16, 10); hillB.castShadow = false;
  const hillC = add(scene, ball(1, { shade: .25 }), '#31705a', 2, -9.5, -27); hillC.scale.set(22, 10, 8); hillC.castShadow = false;
  S.cloudMat = new THREE.MeshBasicMaterial({ color: '#7f88bd', fog: false });
  for (const [cx, cy, cz, sc] of [[-16, 22, -22, 1.6], [10, 24, -23, 1.9], [26, 20, -21, 1.3], [-30, 18, -20, 1.2]]) {
    const cg = group(scene, cx, cy, cz); cg.scale.set(sc, sc * .72, sc);
    for (const [a, b, r] of [[0, .3, 2], [-2.1, -.2, 1.4], [2.2, -.1, 1.6], [4.2, -.4, 1.1]]) { const m = new THREE.Mesh(ball(r, { shade: .12 }), S.cloudMat); m.position.set(a, b, 0); cg.add(m); }
    S.clouds.push({ g: cg, x: cx, sp: 0.35 + S.clouds.length * 0.12 });
  }
  for (const [tx, tz, ts, tc] of [[-19, -14, 1.7, '#2f6a46'], [17, -15, 1.9, '#2c6448'], [25, -10, 1.5, '#327452'], [-27, -9, 1.5, '#2b6047']]) PROPS.tree(scene, tx, tz, ts, tc);

  // ---- ground: grass, sidewalk, curb, road
  const grass = add(scene, block(96, 1, 84, { r: .02, shade: 0 }), '#5aa04c', 0, -.5, 0); grass.castShadow = false;
  add(scene, block(36, .24, 4.6, { r: .05, shade: .05 }), '#cfc8b9', 0, .12, 2.5).castShadow = false;
  for (let x = -16; x <= 16; x += 4) add(scene, block(.14, .25, 4.6, { r: .02, shade: 0 }), '#b3ac9e', x, .125, 2.5).castShadow = false;
  add(scene, block(36, .16, .34, { r: .05, shade: .05 }), '#b8b1a3', 0, .08, 4.86).castShadow = false;
  const road = add(scene, block(96, .2, 9.4, { r: .02, shade: 0 }), '#454956', 0, -.06, 9.7); road.castShadow = false;
  for (let x = -44; x <= 44; x += 6) add(scene, block(2.6, .03, .34, { r: .01, shade: 0 }), '#ffe9b8', x, .045, 9.7).castShadow = false;
  add(scene, block(96, .24, 3.6, { r: .05, shade: .05 }), '#cfc8b9', 0, .12, 16.1).castShadow = false;
  add(scene, block(96, .16, .34, { r: .05, shade: .05 }), '#b8b1a3', 0, .08, 14.4).castShadow = false;

  const tex = makeWindowTex(), brand = K.BRAND || 'BRAND', SHX = -1.6;

  // ---- hero shop: two-storey storefront, gable roof, sign, striped awning, glowing windows
  add(scene, block(13.4, 11.6, 7.4, { r: .1, shade: .05 }), '#f0c478', SHX, 5.8, -3.7);
  add(scene, block(13.8, .9, 7.8, { r: .06 }), '#b87a4a', SHX, .45, -3.7);
  for (const sx of [-1, 1]) add(scene, block(.5, 11.4, .4, { r: .06 }), '#8a4a2a', SHX + sx * 6.52, 5.8, 0.04);
  add(scene, block(13.6, .34, 7.6, { r: .05 }), '#fff3d6', SHX, 8.72, -3.7);
  add(scene, block(13.6, .34, 7.6, { r: .05 }), '#8a4a2a', SHX, 11.6, -3.7);
  add(scene, block(12.9, 6.4, .26, { r: .05 }), '#b8713f', SHX, 3.2, .14);
  add(scene, block(12.9, .95, .34, { r: .05 }), '#8f5529', SHX, .72, .18);
  // gable roof + slabs + trim
  const gable = once('shopGable', () => { const q = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-6.7, 0), new THREE.Vector2(6.7, 0), new THREE.Vector2(0, 3.3)]), { depth: 7.6, bevelEnabled: false }); q.translate(0, 0, -3.8); return shaded(q, .05); });
  add(scene, gable, '#9c3f36', SHX, 11.6, -3.7);
  for (const s of [-1, 1]) {
    add(scene, block(7.7, .42, 8.5, { r: .08 }), '#8c3630', SHX + s * 3.36, 13.2, -3.8, 0, 0, s * -26.5);
    add(scene, block(7.7, .34, .34, { r: .05 }), '#fff6e0', SHX + s * 3.36, 13.08, 0.34, 0, 0, s * -26.5);
  }
  add(scene, block(1.5, 3.4, 1.5, { r: .08 }), '#a55a45', SHX + 4.2, 13.4, -4.9);
  add(scene, block(1.8, .32, 1.8, { r: .06 }), '#8a4636', SHX + 4.2, 15.2, -4.9);
  // shop sign (brand text or logo) — glows when the shop wakes up
  const signMat = new THREE.MeshStandardMaterial({ map: makeSign(im, brand), roughness: .5, emissive: new THREE.Color('#ffc878'), emissiveMap: null, emissiveIntensity: 0 });
  signMat.emissiveMap = signMat.map;
  const signBoard = new THREE.Mesh(new THREE.PlaneGeometry(10.6, 1.95), signMat); signBoard.position.set(SHX, 7.62, .16); scene.add(signBoard); S.signMat = signMat;
  for (const [bw, bh, bx, by] of [[11.2, .26, 0, 1.1], [11.2, .26, 0, -1.1], [.28, 2.3, -5.38, 0], [.28, 2.3, 5.38, 0]]) add(scene, block(bw, bh, .38, { r: .05 }), '#8a4a2a', SHX + bx, 7.62 + by, .2);
  // upper floor: two lit windows + clock
  litWindow(scene, SHX - 3.5, 9.95, 0.05, 2.3, 2.0, tex, 0.3, '#fff3d6', '#8a4a2a');
  litWindow(scene, SHX + 3.5, 9.95, 0.05, 2.3, 2.0, tex, 0.38, '#fff3d6', '#8a4a2a');
  const clockG = PROPS.clock(scene, SHX, 9.95, 0.1, 7, 55); clockG.scale.setScalar(1.15);
  for (const s of [-1, 1]) { add(scene, block(2.5, .34, .5, { r: .05 }), '#8a4a2a', SHX + s * 3.5, 8.82, .32); for (let j = -1; j <= 1; j++) { add(scene, ball(.26, { shade: .2 }), '#4fae4a', SHX + s * 3.5 + j * .75, 9.06, .36); add(scene, ball(.12, { shade: .1 }), j === 0 ? '#ff8fb0' : '#ffe066', SHX + s * 3.5 + j * .75, 9.3, .42); } }
  // awning: sloped teal/cream stripes + valance
  for (let i = 0; i < 10; i++) add(scene, block(1.36, .2, 2.7, { r: .05 }), i % 2 ? '#fff1d6' : '#2f9d94', SHX - 6.1 + i * 1.355, 6.36, 1.25, 20);
  for (let i = 0; i < 10; i++) add(scene, block(1.3, .48, .16, { r: .05 }), i % 2 ? '#fff1d6' : '#2f9d94', SHX - 6.1 + i * 1.355, 5.9, 2.58);
  // storefront: big display window, door, small window
  litWindow(scene, -4.9, 3.8, 0.3, 5.0, 3.0, tex, 0.02, '#fff3d6', '#7a3f1e');
  add(scene, block(5.8, .3, .7, { r: .06 }), '#7a3f1e', -4.9, 2.14, .42);
  litWindow(scene, 3.3, 4.15, 0.3, 2.0, 2.3, tex, 0.14, '#fff3d6', '#7a3f1e');
  litWindow(scene, SHX, 12.55, 0.05, 1.15, .95, tex, 0.42, '#fff3d6', '#8a4a2a');
  // door + step + swing sign
  add(scene, block(3.3, 5.5, .32, { r: .07 }), '#fff3d6', 0.4, 2.9, .22);
  add(scene, block(2.75, 4.95, .3, { r: .06 }), '#2f7f7a', 0.4, 2.75, .28);
  litWindow(scene, 0.4, 3.85, 0.45, 1.65, 2.3, tex, 0.02, '#fff3d6', '#2f7f7a');
  add(scene, ball(.17), '#ffd667', 1.42, 2.3, .5);
  add(scene, block(4.0, .22, 1.5, { r: .07 }), '#cfc7b8', 0.4, .33, .95);
  const closedTex = paint(256, 128, (g) => { g.fillStyle = '#fff6e6'; g.fillRect(0, 0, 256, 128); g.strokeStyle = '#1b1a20'; g.lineWidth = 10; g.strokeRect(6, 6, 244, 116); g.fillStyle = '#1b1a20'; g.font = '800 50px Display, Montserrat, sans-serif'; g.textAlign = 'center'; g.fillText('CLOSED', 128, 84); });
  const openTex = paint(256, 128, (g) => { g.fillStyle = '#ffd84a'; g.fillRect(0, 0, 256, 128); g.strokeStyle = '#1b1a20'; g.lineWidth = 10; g.strokeRect(6, 6, 244, 116); g.fillStyle = '#241540'; g.font = '800 62px Display, Montserrat, sans-serif'; g.textAlign = 'center'; g.fillText('OPEN', 128, 94); });
  const swingMat = new THREE.MeshBasicMaterial({ map: closedTex, transparent: true });
  const swing = new THREE.Mesh(new THREE.PlaneGeometry(1.9, .95), swingMat); swing.position.set(0.4, 4.85, .52); scene.add(swing); S.swing = { mesh: swing, mat: swingMat, closedTex, openTex };
  // sidewalk dressing: barrel, bread crate, plant pots
  add(scene, tube(.62, 1.25, { top: .66 }), '#a5643a', -8.1, .9, 1.15); for (const yy of [.55, 1.25]) add(scene, tube(.66, .14, { top: .66 }), '#6a4128', -8.1, yy, 1.15);
  add(scene, block(1.6, .9, 1.0, { r: .08 }), '#c98d4a', -2.75, .75, 1.3); for (let i = 0; i < 3; i++) add(scene, ball(.24, { shade: .2 }), '#f0b25e', -3.1 + i * .34, 1.32, 1.3).scale.set(1.3, .8, 1);
  for (const px of [-7.3, 4.3]) { add(scene, tube(.36, .7, { top: .44 }), '#d9744a', px, .55, .95); add(scene, ball(.42, { shade: .25 }), '#4fae4a', px, 1.22, .95); add(scene, ball(.17, { shade: .1 }), '#ff8fb0', px + .16, 1.56, 1.08); }

  // ---- neighbours' houses, trees, fence
  house(scene, -14.6, -4.4, { w: 9, h: 8.2, d: 6.8, wall: '#8fa8d8', roof: '#5a3f8a', yaw: 9, wins: [[-2.3, 5.2, 1.7, 1.7], [2.3, 5.2, 1.7, 1.7]], tex, delay: 0.36 });
  house(scene, 12.0, -4.8, { w: 8.6, h: 7.8, d: 6.6, wall: '#cfe0a8', roof: '#3f6a4a', yaw: -11, wins: [[-2.1, 4.9, 1.6, 1.6], [2.1, 4.9, 1.6, 1.6]], tex, delay: 0.44 });
  PROPS.tree(scene, -11.9, 1.7, 1.28, '#54a848');
  PROPS.tree(scene, 7.9, 1.2, 1.08, '#4fa845');
  PROPS.bush(scene, -9.1, 1.5, 0.95, '#4aa83e');
  PROPS.bush(scene, 6.3, 1.55, 0.95, '#4aa83e');
  const fence = group(scene, 0, 0, 0);
  for (let x = -17.4; x <= -11.2; x += .95) { add(fence, block(.3, 1.5, .2, { r: .07 }), '#fff6e0', x, .95, 3.6); }
  for (const yy of [.58, 1.18]) add(fence, block(6.8, .17, .15, { r: .04 }), '#f2ead8', -14.3, yy, 3.6);

  // ---- lamp posts with glowing bulbs + warm point lights
  const lampPost = (x, z, delay) => {
    const mGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd08a').multiplyScalar(0.16) });
    const g = group(scene, x, .24, z);
    add(g, tube(.24, 6.2, { top: .17 }), '#1f2638', 0, 3.1, 0);
    add(g, block(1.0, .3, 1.0, { r: .08 }), '#1f2638', 0, .15, 0);
    add(g, block(.28, .28, 1.7, { r: .08 }), '#1f2638', 0, 6.25, .7);
    add(g, block(1.0, .4, 1.0, { r: .12 }), '#1f2638', 0, 6.28, 1.62);
    const bulb = new THREE.Mesh(ball(.42, { shade: 0 }), mGlow); bulb.position.set(0, 5.96, 1.62); bulb.castShadow = false; g.add(bulb);
    const pl = new THREE.PointLight('#ffc27a', 0, 24, 2); pl.position.set(0, 6.0, 1.62); g.add(pl);
    S.lamps.push({ mat: mGlow, base: new THREE.Color('#ffd08a'), delay });
    S.points.push({ l: pl, max: 15, delay });
  };
  lampPost(-9.5, 4.1, 0.16); lampPost(6.7, 4.1, 0.22);

  // ---- string lights across the street (glow on in sequence at the turn)
  const strCols = ['#ffd45a', '#ff7a59', '#5fe0c0', '#ff8fb0'];
  const stringLights = (ax, ay, az, bx, by, bz, n, sag) => {
    const pts = []; for (let i = 0; i <= 28; i++) { const k = i / 28; pts.push(new THREE.Vector3(lerp(ax, bx, k), lerp(ay, by, k) - sag * 4 * k * (1 - k), lerp(az, bz, k))); }
    const curve = new THREE.CatmullRomCurve3(pts);
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#1c1a28' })));
    for (let i = 1; i < n; i++) {
      const k = i / n, p = curve.getPoint(k), col = strCols[i % strCols.length];
      const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(0.2) });
      const b = new THREE.Mesh(ball(.2, { shade: 0 }), mat); b.position.set(p.x, p.y - .28, p.z); b.castShadow = false; scene.add(b);
      S.bulbs.push({ mat, base: new THREE.Color(col), delay: 0.03 + k * 0.42 });
    }
  };
  stringLights(-9.5, 6.5, 5.72, 6.7, 6.5, 5.72, 24, 1.15);
  stringLights(-8.2, 11.3, 0.7, 6.7, 6.5, 5.6, 18, 1.5);
  stringLights(5.2, 8.4, 0.6, 11.4, 8.7, -0.6, 10, 0.7);

  // ---- warm point lights at the shop
  const shopLight = new THREE.PointLight('#ffb86a', 0, 28, 2); shopLight.position.set(SHX, 6.4, 4.2); scene.add(shopLight);
  S.points.push({ l: shopLight, max: 28, delay: 0.02 });
  const doorLight = new THREE.PointLight('#ffc27a', 0, 18, 2); doorLight.position.set(0.4, 3.4, 2.4); scene.add(doorLight);
  S.points.push({ l: doorLight, max: 11, delay: 0.05 });

  // ---- blocky cast
  const FLOOR = 0.24, mk = (spec, x, z, yaw = 0) => { const k = makeKid(spec); k.root.position.set(x, FLOOR, z); k.root.rotation.y = yaw * D; scene.add(k.root); return k; };
  S.kids.hero = mk({ shirt: '#e0553f', collar: '#fff1d6', dungarees: '#fff1d6', pants: '#3a4a7a', shoes: '#f4f4f4', hair: ['swoop', '#5a3520'], skin: '#f5c79f', face: { blush: true } }, -6.6, 3.8, 26);
  S.kids.n = [
    mk({ shirt: '#3f7fd0', stripe: '#fff1d6', sleeveBand: '#2a5aa8', pants: '#2a3550', shoes: '#f4f4f4', hair: ['bob', '#e0b23a'], skin: '#f2c49a', face: { freckles: true } }, -4.6, 4.5, 10),
    mk({ shirt: '#f0c23a', pants: '#3f5f9f', shoes: '#8a5a35', hair: ['curly', '#3a2418'], skin: '#a56b46' }, 3.1, 4.4, -12),
    mk({ shirt: '#9b6ad6', skirt: '#3a3560', pants: '#3a3560', shoes: '#fff1d6', hair: ['long', '#3a2418'], skin: '#f5c79f', face: { blush: true } }, 5.0, 4.9, -20),
    mk({ shirt: '#4fb08a', pants: '#5a4028', shoes: '#8a2f2f', hair: ['short', '#2a1d1a'], hat: ['beanie', '#e8553f', '#fff1d6'], skin: '#e8b58a' }, -7.9, 4.9, 24),
  ];

  // ---- confetti (two bursts: the turn, and the last benefit)
  const N = 108, cmat = new THREE.MeshBasicMaterial({});
  const cim = new THREE.InstancedMesh(new THREE.BoxGeometry(.36, .36, .09), cmat, N); cim.frustumCulled = false; cim.castShadow = false; scene.add(cim);
  const cc = ['#ffd84a', '#ff7a59', '#4dd6c1', '#6fa8ff', '#ff8fb0', '#fff1d6'], r = rng(77), cparts = [];
  for (let i = 0; i < N; i++) {
    const t0 = i < 64 ? r() * 0.12 : 8 + r() * 0.1, a = r() * TAU, sp = 2.2 + r() * 5.2;
    cparts.push({ t0, x: -0.8 + (r() - .5) * 5, y: 7.6 + r() * 2, z: 2.6 + (r() - .5) * 2, vx: Math.cos(a) * sp, vy: 4.5 + r() * 5.5, vz: Math.sin(a) * sp * .55, w: [(r() - .5) * 12, (r() - .5) * 12, (r() - .5) * 12], p: r() * 6, s: .8 + r() * .5 });
    cim.setColorAt(i, new THREE.Color(cc[i % cc.length]).multiplyScalar(1.25));
  }
  cim.instanceColor.needsUpdate = true;
  S.confetti = { im: cim, parts: cparts };

  return S;
}

// ---------------------------------------------------------------- camera, acting, light
const FLOOR = 0.24;
const SHOTS = [
  { u0: 0, u1: 4, a: [[12.5, 6.8, 41.0], [-0.8, 5.6, 0.0], 46], b: [[7.0, 6.4, 31.0], [-1.0, 6.0, 0.0], 44] },
  { u0: 4, u1: 10, a: [[-6.8, 5.0, 25.5], [-1.4, 4.6, 0.4], 43], b: [[-3.4, 4.2, 20.5], [-1.2, 4.6, 1.0], 41] },
  { u0: 10, u1: 14, a: [[3.2, 4.0, 25.0], [-1.0, 4.6, 0.6], 45], b: [[1.8, 4.6, 22.8], [-1.1, 4.8, 0.4], 43] },
  { u0: 14, u1: 16, a: [[-10.6, 4.6, 21.8], [-2.6, 4.7, 0.8], 43], b: [[-8.0, 4.4, 19.2], [-2.0, 4.7, 0.8], 41] },
  { u0: 16, u1: 18, a: [[10.2, 4.2, 22.8], [1.0, 4.6, 2.0], 45], b: [[8.0, 4.4, 20.2], [0.9, 4.7, 2.0], 43] },
  { u0: 18, u1: 20, a: [[0.8, 5.2, 26.5], [-0.8, 4.4, 1.0], 46], b: [[1.0, 4.8, 23.6], [-0.8, 4.4, 0.8], 44] },
  { u0: 20, u1: 26, a: [[-11.6, 6.0, 24.6], [-2.0, 5.8, 0.0], 45], b: [[5.4, 6.0, 22.0], [-1.2, 5.8, 0.0], 45] },
  { u0: 26, u1: 28, a: [[-1.6, 5.6, 21.6], [-1.2, 5.8, -0.2], 46], b: [[-0.6, 5.8, 19.8], [-1.2, 5.8, -0.2], 47] },
];

function camAt(u, t) {
  const sh = SHOTS[Math.min(SHOTS.length - 1, shotOf(u))];
  const k = smooth(0, 1, prog(u, sh.u0, sh.u1)), A = sh.a, B = sh.b;
  const pos = [0, 1, 2].map((j) => lerp(A[0][j], B[0][j], k)), look = [0, 1, 2].map((j) => lerp(A[1][j], B[1][j], k));
  const shk = wob3(u - 10, 20, 4.5) * 0.36 + wob3(u - 14, 26, 7) * 0.06 + wob3(u - 16, 26, 7) * 0.06 + wob3(u - 18, 26, 7) * 0.06 + wob3(u - 20, 26, 7) * 0.05 + wob3(u - 4, 24, 8) * 0.05;
  pos[0] += Math.sin(t * 0.63) * 0.14 + shk; pos[1] += Math.sin(t * 0.81 + 1.3) * 0.09 + Math.abs(shk) * 0.45;
  look[0] += Math.sin(t * 0.47 + 0.5) * 0.08; look[1] += Math.sin(t * 0.59) * 0.06;
  return { pos, look, fov: lerp(A[2], B[2], k) };
}

const NEIGH = {
  2: [[-4.0, 4.6, 14], [0.9, 4.3, -8], [3.1, 5.2, -22], [-5.2, 5.0, 24]],
  3: [[-4.0, 4.6, 10], [1.6, 4.7, -10], [4.0, 5.1, -20], [-6.0, 5.0, 24]],
  4: [[2.1, 3.7, -24], [-2.2, 4.3, 4], [4.6, 4.8, -18], [-5.0, 4.6, 16]],
  5: [[1.9, 4.0, -8], [-3.6, 4.3, 12], [4.2, 4.7, -18], [-5.6, 4.8, 20]],
  6: [[1.9, 4.0, -8], [-3.6, 4.3, 12], [4.2, 4.7, -18], [-5.6, 4.8, 20]],
  7: [[1.9, 4.0, -8], [-3.6, 4.3, 12], [4.2, 4.7, -18], [-5.6, 4.8, 20]],
};

function actCast(S, u, t) {
  const turn = u - 10, sh = shotOf(u), K = S.kids;
  const put = (kid, x, z, yaw, p) => pose(kid, { ...p, x, y: FLOOR, z, yaw });
  const hopK = (a0, d = 0.62) => prog(turn, a0, a0 + d);
  // hero
  let hx = -0.9, hz = 3.55, hyaw = 6, hp;
  if (u < 4.2) {
    const m = prog(u, 0.8, 3.8), k = smooth(0, 1, m), w = m > 0 && m < 1 ? Math.min(1, Math.sin(Math.PI * m) * 2.4) : 0;
    hx = lerp(-7.4, -1.3, k); hz = 3.9; hyaw = lerp(34, 8, k);
    hp = w > 0.02 ? blendPose(POSES.stand(t, 0), POSES.run(t * 8.2), w) : POSES.stand(t, 0);
  } else if (u < 10) {
    hyaw = 6 + 8 * smooth(8.6, 10, u);
    hp = blendPose(POSES.sad(t, 0), POSES.look(t, 0), 0.3 + 0.3 * Math.sin(t * 0.9));
  } else {
    hp = blendPose(POSES.cheer(t, 0), POSES.yell(t, 0), 0.5 + 0.5 * Math.sin(t * 2.2));
    if (sh === 2) { hx = -1.8; hz = 3.3; hyaw = 10; }
    else if (sh === 3) { hx = -2.0; hz = 3.3; hyaw = 12; hp = u < 15.2 ? POSES.point(t * 0.7, 0) : POSES.talk(t, 0); }
    else if (sh === 4) { hx = -0.1; hz = 3.35; hyaw = 24; hp = blendPose(POSES.yell(t, 0), POSES.cheer(t, 0), 0.35); }
    else if (sh === 5) { hx = -0.9; hz = 3.2; hyaw = 4; hp = blendPose(POSES.yell(t, 0), POSES.cheer(t, 0), 0.4); }
    else if (sh === 6) { hx = 0.1; hz = 3.25; hyaw = -4; hp = u < 21.4 ? POSES.point(t, 0) : u < 23.2 ? POSES.talk(t, 0) : POSES.cheer(t, 0.4); }
    else if (sh === 7) { hx = 0.1; hz = 3.25; hyaw = -4; hp = POSES.cheer(t, 0.4); }
    for (const a0 of [0, 6, 8.05]) { const hk = hopK(a0); if (hk > 0 && hk < 1) hp = POSES.hop(hk, 1); }
  }
  put(K.hero, hx, hz, hyaw, hp);
  // neighbours: pop in at the turn, then cheer in every shot
  K.n.forEach((k, i) => {
    const d = i * 0.07;
    if (turn <= d) { k.root.visible = false; return; }
    k.root.visible = true;
    const pk = back(clamp((turn - d) / 0.42));
    const pos = (NEIGH[sh] || NEIGH[7])[i], ph = i * 1.3;
    let p = blendPose(POSES.cheer(t, ph), POSES.yell(t, ph), 0.5 + 0.5 * Math.sin(t * 2.1 + i * 1.1));
    if (sh === 3) p = i === 0 ? POSES.talk(t, 1.1) : p;
    const hk = sh === 5 ? prog(turn, 8 + i * 0.07, 8.66 + i * 0.07) : sh === 4 ? prog(turn, 6 + i * 0.05, 6.6 + i * 0.05) : -1;
    if (hk > 0 && hk < 1) p = POSES.hop(hk, 1);
    put(k, pos[0] + 0.08 * Math.sin(t * 1.4 + i), pos[1], pos[2], p);
    k.root.scale.setScalar(Math.max(0.0001, pk));
  });
}

const _DC = { bgD: new THREE.Color('#0c1330'), bgW: new THREE.Color('#3a2c5e'), fogD: new THREE.Color('#121a3a'), fogW: new THREE.Color('#5e3c52'), hemiD: new THREE.Color('#7a8cd6'), hemiW: new THREE.Color('#ffe2bd'), grD: new THREE.Color('#28305a'), grW: new THREE.Color('#8a5a3a'), sunD: new THREE.Color('#8fa6f2'), sunW: new THREE.Color('#ffcf94'), cloudD: new THREE.Color('#7f88bd'), cloudW: new THREE.Color('#ffcdae'), winD: new THREE.Color('#3a4568'), white: new THREE.Color('#ffffff'), sunPosD: new THREE.Vector3(-12.6, 28, 22.4), sunPosW: new THREE.Vector3(21, 16.8, 14) };
const _dummy = new THREE.Object3D();

function render3D(u, t) {
  const S = ST, turn = u - 10, lit = easeOut(prog(turn, 0, 0.95)), litS = easeOut(prog(turn, 0.1, 1.9));
  // camera
  const c = camAt(u, t);
  S.camera.position.set(c.pos[0], c.pos[1], c.pos[2]); S.camera.lookAt(c.look[0], c.look[1], c.look[2]);
  S.camera.fov = c.fov; S.camera.updateProjectionMatrix();
  // sky, fog, sun, hemisphere
  S.skyWarmMat.opacity = clamp(litS);
  S.stage.scene.background.copy(_DC.bgD).lerp(_DC.bgW, litS);
  S.stage.scene.fog.color.copy(_DC.fogD).lerp(_DC.fogW, litS);
  S.stage.hemi.intensity = lerp(0.44, 0.98, litS); S.stage.hemi.color.copy(_DC.hemiD).lerp(_DC.hemiW, litS); S.stage.hemi.groundColor.copy(_DC.grD).lerp(_DC.grW, litS);
  S.stage.sun.intensity = lerp(0.58, 1.42, litS); S.stage.sun.color.copy(_DC.sunD).lerp(_DC.sunW, litS); S.stage.sun.position.copy(_DC.sunPosD).lerp(_DC.sunPosW, litS);
  const sk = clamp(back(clamp(turn / 0.9)), 0, 1.15); S.sunMesh.visible = sk > 0.01; S.sunMesh.scale.setScalar(Math.max(0.001, sk)); S.sunMesh.position.y = lerp(11.4, 15.4, easeOut(prog(turn, 0, 2.4)));
  S.cloudMat.color.copy(_DC.cloudD).lerp(_DC.cloudW, litS);
  S.clouds.forEach((cl, i) => { cl.g.position.x = cl.x + Math.sin(t * 0.08 + i * 1.7) * 2.4; });
  // windows, sign, bulbs, lamp posts, point lights
  for (const w of S.windows) { const k = easeOut(prog(turn, w.delay, w.delay + 0.5)); w.mat.color.copy(_DC.winD).lerp(_DC.white, k); w.mat.emissiveIntensity = 0.04 + 0.85 * k; }
  S.signMat.emissiveIntensity = 0.5 * easeOut(prog(turn, 0.12, 0.62));
  S.bulbs.forEach((b, i) => { const k = easeOut(prog(turn, b.delay, b.delay + 0.3)); b.mat.color.copy(b.base).multiplyScalar(lerp(0.2, 1.85 * (1 + 0.06 * Math.sin(t * 9 + i * 1.7)), k)); });
  S.lamps.forEach((l) => { const k = easeOut(prog(turn, l.delay, l.delay + 0.38)); l.mat.color.copy(l.base).multiplyScalar(lerp(0.16, 2.2, k)); });
  S.points.forEach((p) => { p.l.intensity = p.max * easeOut(prog(turn, p.delay, p.delay + 0.45)); });
  const openNow = turn > 0.2;
  if (S.swing.open !== openNow) { S.swing.open = openNow; S.swing.mat.map = openNow ? S.swing.openTex : S.swing.closedTex; S.swing.mat.needsUpdate = true; }
  S.swing.mesh.rotation.z = (openNow ? wob3(turn - 0.2, 16, 4) * 0.26 : 0) + (u < 10 ? Math.sin(t * 1.6) * 0.05 : 0);
  // cast + confetti
  actCast(S, u, t);
  const C = S.confetti;
  for (let i = 0; i < C.parts.length; i++) {
    const p = C.parts[i];
    const age = t - (p.t0 + 10) * 0.5;                                  // t0 is in beats after the turn
    if (age <= 0 || age > 2.9) { _dummy.position.set(0, -60, 0); _dummy.scale.setScalar(0.0001); _dummy.rotation.set(0, 0, 0); }
    else { const k = 1 - smooth(2.0, 2.9, age); _dummy.position.set(p.x + p.vx * age, 7.4 + p.vy * age - 5.6 * age * age, p.z + p.vz * age); _dummy.rotation.set(p.p + p.w[0] * age, p.w[1] * age, p.w[2] * age); _dummy.scale.setScalar(p.s * k); }
    _dummy.updateMatrix(); C.im.setMatrixAt(i, _dummy.matrix);
  }
  C.im.instanceMatrix.needsUpdate = true;
  S.stage.render();
}

// ---------------------------------------------------------------- 2D overlay: hand-lettered captions, series pill, chapter ribbon
const PILL_Y = 300, RIB_Y = 378, TCREAM = '#fffdf6', TOUT = '#1b1a26';

function capText(ctx, str, x, y, size, fill, o = {}) {
  const { align = 'center', track = -0.02 * size, fam = DISPLAY, weight = 800, lw = size * 0.11, outline = TOUT, spacing = true } = o;
  const f = font(size, weight, fam);
  ctx.save(); ctx.font = f; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  if (spacing) ctx.letterSpacing = `${track}px`;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (outline && lw > 0) {
    ctx.shadowColor = 'rgba(6,5,18,0.45)'; ctx.shadowBlur = size * 0.14; ctx.shadowOffsetY = size * 0.07;
    ctx.lineWidth = lw; ctx.strokeStyle = outline; ctx.strokeText(str, x, y);
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.strokeText(str, x, y);
  }
  ctx.fillStyle = fill; ctx.fillText(str, x, y); ctx.restore();
}

// Justified lower-case word stack; the last word takes the accent colour like the real reels.
function drawStack(ctx, K, ws, cy, u, u0, o = {}) {
  if (!ws.length) return null;
  const { maxW = 850, maxH = 440, cap = 300, step = 0.07, spring = SPRING.bouncy, scrimA = 0.42, x = CX, accent = true } = o;
  const st = K.stackLayout(ctx, ws, maxW, maxH, cap, -0.025);
  if (scrimA > 0) scrim(ctx, x, cy, 670, Math.max(370, st.total * 0.8), '#0a0e22', scrimA);
  K.stackDrawAt(ctx, st, x, cy, (ln, i, base) => {
    const k = springU(u, u0 + i * step, spring); if (k <= 0) return;
    const kk = clamp(k, 0, 1.08), last = accent && i === st.lines.length - 1;
    ctx.save(); ctx.translate(x, base - ln.asc * 0.5 + (1 - kk) * 130); ctx.rotate((1 - kk) * 0.05 * (i % 2 ? 1 : -1)); ctx.scale(1 + 0.2 * (1 - kk), 1 + 0.2 * (1 - kk));
    capText(ctx, ln.w, 0, ln.asc * 0.5, ln.size, last ? K.ACC : TCREAM, { track: ln.track, lw: ln.size * 0.105 });
    ctx.restore();
  });
  return st;
}

function drawPill(ctx, y, k, K, im) {
  if (k <= 0) return;
  const kk = clamp(k, 0, 1.08), acc = K.ACC, brand = K.BRAND || 'BRAND';
  let lw = 0, lh = 44;
  if (im && im.logo) { try { lw = Math.min(150, im.logo.width * (lh / im.logo.height)); lh = im.logo.height * lw / im.logo.width; } catch (e) { lw = 0; } }
  const ts = fitSize(ctx, brand, 800, DISPLAY, 660 - (lw ? lw + 26 : 0), 40, 0.1), tw = layout(ctx, brand, font(ts, 800, DISPLAY), 0.1 * ts).width;
  const dot = lw ? 0 : 26, w = Math.min(860, lw + (lw ? 26 : 0) + tw + dot + 88), h = 72;
  ctx.save(); ctx.translate(CX, y); ctx.scale(kk, kk);
  rrect(ctx, -w / 2, -h / 2 + 6, w, h, h / 2); ctx.fillStyle = 'rgba(8,6,20,0.42)'; ctx.fill();
  rrect(ctx, -w / 2, -h / 2, w, h, h / 2); ctx.fillStyle = 'rgba(15,12,32,0.88)'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = acc; ctx.stroke();
  const tot = (lw ? lw + 26 : dot) + tw, x = -tot / 2;
  if (lw) ctx.drawImage(im.logo, x, -lh / 2, lw, lh);
  else { ctx.fillStyle = acc; ctx.beginPath(); ctx.arc(x + 9, 0, 9, 0, TAU); ctx.fill(); }
  ctx.font = font(ts, 800, DISPLAY); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.letterSpacing = `${0.1 * ts}px`; ctx.fillStyle = acc;
  ctx.fillText(brand, x + (lw ? lw + 26 : dot), ts * 0.36 - 1);
  ctx.restore();
}

function drawRibbon(ctx, u, K, y = RIB_Y) {
  if (u < 4.06 || u > 25.96) return;
  const inK = back(clamp((u - 4.06) / 0.42)), outK = 1 - E.inCubic(prog(u, 25.4, 25.95));
  if (outK <= 0) return;
  let pulse = 0; for (const b of [10, 14, 16, 18, 20]) if (u >= b) pulse += Math.exp(-7 * (u - b)) * Math.sin(18 * (u - b));
  const txt = (K.OPENER_W || []).join(' '), ts = fitSize(ctx, txt, 800, DISPLAY, 720, 46, 0.06);
  const tw = layout(ctx, txt, font(ts, 800, DISPLAY), 0.06 * ts).width, w = Math.min(880, tw + 112), h = 68, s = inK * (1 + 0.07 * pulse);
  ctx.save(); ctx.globalAlpha = outK; ctx.translate(CX, y - (1 - outK) * 56); ctx.scale(s, s);
  rrect(ctx, -w / 2, -h / 2 + 7, w, h, h / 2); ctx.fillStyle = 'rgba(8,6,20,0.42)'; ctx.fill();
  rrect(ctx, -w / 2, -h / 2, w, h, h / 2); ctx.fillStyle = K.ACC; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = TOUT; ctx.stroke();
  ctx.fillStyle = TOUT; for (const sx of [-1, 1]) { ctx.beginPath(); ctx.arc(sx * (w / 2 - 26), 0, 5, 0, TAU); ctx.fill(); }
  text(ctx, txt, 0, ts * 0.36, font(ts, 800, DISPLAY), TOUT, 'center', 0.06 * ts);
  ctx.restore();
}

let _SPK = null;
function sparkles(ctx, u, t, K) {
  const m = smooth(10, 10.8, u) * (1 - smooth(25.4, 26, u)); if (m <= 0.01) return;
  if (!_SPK) { const r = mulberry32(41), cols = [K.ACC, '#fffdf6', '#7fe3d4', '#ffb0c8']; _SPK = Array.from({ length: 18 }, () => ({ x: 80 + r() * 860, y0: 460 + r() * 880, sp: 0.35 + r() * 0.7, ph: r() * 9, sz: 7 + r() * 14, c: cols[Math.floor(r() * cols.length)], tw: 2 + r() * 3 })); }
  for (const p of _SPK) {
    const yy = p.y0 - ((t * 46 * p.sp + p.ph * 120) % 940), a = m * clamp(0.35 + 0.65 * Math.sin(t * p.tw + p.ph)) * smooth(400, 560, yy) * (1 - smooth(1330, 1450, yy));
    if (a > 0.02) spark(ctx, p.x + Math.sin(t * 0.7 + p.ph) * 22, yy, p.sz * (0.7 + 0.3 * Math.sin(t * p.tw + p.ph)), p.c, a * 0.85, p.ph);
  }
}

function opener(ctx, u, K) {
  const ws = low(K.OPENER); if (!ws.length) return;
  const ex = E.inCubic(prog(u, 3.5, 3.96));
  ctx.save(); if (ex > 0) { ctx.globalAlpha = 1 - ex; ctx.translate(0, -150 * ex); }
  drawStack(ctx, K, ws, 1055, u, 0.34, { maxW: 870, maxH: 390, cap: 265, step: 0.11, scrimA: 0.36 });
  ctx.restore();
}

function problem(ctx, u, K) {
  const c = K.capAt(u); if (!c) return;
  const ws = c.ws.map((w) => w.toLowerCase()), b = K.fitBlockC(ctx, ws, 830, 230, 116, 60, 2, -0.01);
  const cy = 1218, aIn = springU(u, c.t0 + 0.02, SPRING.snappy), aOut = prog(u, c.t1 - 0.13, c.t1);
  if (aIn <= 0 || aOut >= 1) return;
  scrim(ctx, CX, cy, 660, 280, '#0a0e22', 0.5 * clamp(aIn) * (1 - aOut));
  ctx.save(); ctx.globalAlpha = 1 - aOut; ctx.translate(0, -44 * E.inCubic(aOut));
  const top = cy - b.total / 2; let wi = 0;
  b.lines.forEach((ln, li) => {
    const base = top + b.asc + li * b.pitch, x0 = CX - ln.width / 2;
    ln.words.forEach((wd) => {
      const idx = wi++, k = springU(u, c.t0 + 0.03 + idx * 0.045, SPRING.snappy); if (k <= 0) return;
      const kk = clamp(k, 0, 1.08);
      ctx.save(); ctx.translate(x0 + wd.x + wd.wd / 2, base - b.asc * 0.5); ctx.scale(1 + 0.3 * (1 - kk), 1 + 0.3 * (1 - kk));
      capText(ctx, wd.w, 0, b.asc * 0.5, b.size, idx === c.hi ? K.ACC : TCREAM, { track: b.track, lw: b.size * 0.105 });
      ctx.restore();
    });
  });
  ctx.restore();
}

function hook(ctx, u, K) {
  const ws = low(K.CF.hook || ''); if (!ws.length) return;
  const ex = E.inCubic(prog(u, 13.55, 13.98));
  ctx.save(); if (ex > 0) { ctx.globalAlpha = 1 - ex; ctx.translate(0, -170 * ex); }
  drawStack(ctx, K, ws, 1120, u, 10.04, { maxW: 860, maxH: 400, cap: 270, step: 0.085, scrimA: 0.42 });
  ctx.restore();
}

function benefit(ctx, u, K, idx) {
  const a = 14 + idx * 2, ws = low(K.BENEFITS[idx] || ''); if (!ws.length) return;
  const cy = 1180, ex = E.inCubic(prog(u, a + 1.86, a + 2));
  ctx.save(); if (ex > 0) { ctx.globalAlpha = 1 - ex; ctx.translate(0, -110 * ex); }
  const st = drawStack(ctx, K, ws, cy, u, a + 0.12, { maxW: 850, maxH: 330, cap: 200, step: 0.075, spring: SPRING.snappy, scrimA: 0.46 });
  if (st) {
    const k = springU(u, a + 0.03, SPRING.bouncy);
    if (k > 0) {
      const label = `0${idx + 1}`, cs = 34, lw = layout(ctx, label, font(cs, 800, UI), 0.14 * cs).width + 58, ch = 54, kk = clamp(k, 0, 1.1);
      ctx.save(); ctx.translate(CX, cy - st.total / 2 - 46); ctx.scale(kk, kk);
      rrect(ctx, -lw / 2, -ch / 2 + 5, lw, ch, ch / 2); ctx.fillStyle = 'rgba(8,6,20,0.4)'; ctx.fill();
      rrect(ctx, -lw / 2, -ch / 2, lw, ch, ch / 2); ctx.fillStyle = K.ACC; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = TOUT; ctx.stroke();
      text(ctx, label, 0, cs * 0.36, font(cs, 800, UI), TOUT, 'center', 0.14 * cs); ctx.restore();
    }
  }
  ctx.restore();
}

function stat(ctx, u, K, im) {
  const val = K.STAT || '0', hasImg = !!im.image, cy = hasImg ? 1040 : 985, exitZ = E.inCubic(prog(u, 25.2, 26)), inK = E.outCubic(prog(u, 20, 20.45));
  if (exitZ >= 1) return;
  ctx.save(); ctx.globalAlpha = 1 - exitZ;
  scrim(ctx, CX, cy, 720, 540, '#0a0e22', 0.52 * inK);
  ctx.translate(CX, cy); const z = 1 + 0.08 * exitZ; ctx.scale(z, z); ctx.translate(-CX, -cy);
  if (hasImg) {
    const k = springU(u, 19.95, SPRING.bouncy), kk = clamp(k, 0, 1.08), iw = 520, ih = 330, icy = 616;
    if (k > 0) {
      ctx.save(); ctx.translate(CX, icy + (1 - kk) * 90); ctx.rotate(-0.035 + 0.02 * Math.sin(u * 0.9)); ctx.scale(kk, kk);
      ctx.save(); ctx.shadowColor = 'rgba(6,5,18,0.5)'; ctx.shadowBlur = 36; ctx.shadowOffsetY = 16;
      rrect(ctx, -iw / 2 - 14, -ih / 2 - 14, iw + 28, ih + 40, 28); ctx.fillStyle = '#fffaf0'; ctx.fill(); ctx.restore();
      ctx.save(); ctx.beginPath(); rrect(ctx, -iw / 2, -ih / 2, iw, ih, 18); ctx.clip();
      cover(ctx, im.image, -iw / 2, -ih / 2, iw, ih, { zoom: 1.04 + 0.02 * (u - 20) }); ctx.restore();
      ctx.restore();
    }
  }
  const chars = [...val], fs = fitSize(ctx, val, 800, DISPLAY, 760, hasImg ? 320 : 400, -0.03), f = font(fs, 800, DISPLAY), tr = -0.03 * fs;
  const cw = chars.map((ch) => layout(ctx, ch, f, tr).width), totW = cw.reduce((a, b) => a + b, 0), asc = fs * 0.74, base = cy + asc * 0.5, x0 = CX - totW / 2;
  const popK = springU(u, 19.95, SPRING.snappy);
  if (popK > 0) {
    let x = x0, di = 0; const digits = chars.filter((c) => /\d/.test(c)).length || 1;
    chars.forEach((ch, i) => {
      const w = cw[i], mx = x + w / 2, isD = /\d/.test(ch), col = isD ? K.ACC : TCREAM;
      ctx.save(); ctx.beginPath(); ctx.rect(x - 14, base - asc - fs * 0.16, w + 28, asc + fs * 0.34); ctx.clip();
      if (isD) {
        const target = +ch, t0 = 20.05 + (di / digits) * 0.65, tk = clamp((u - t0) / (1.6 - (di / digits) * 0.5)), e = E.outCubic(tk);
        const pos = target - 10 * (2 + di) * (1 - e), n = Math.floor(pos), fr = pos - n, dg = (m) => String(((m % 10) + 10) % 10);
        capText(ctx, dg(n), mx, base - fr * asc, fs, col, { track: tr, lw: fs * 0.1, spacing: false });
        if (tk < 0.999) capText(ctx, dg(n + 1), mx, base + (1 - fr) * asc, fs, col, { track: tr, lw: fs * 0.1, spacing: false });
      } else {
        const k = springU(u, 21.55 + i * 0.05, SPRING.bouncy);
        if (k > 0) { const kk = clamp(k, 0, 1.1); capText(ctx, ch, mx, base, fs, col, { track: tr, lw: fs * 0.1, spacing: false }); spark(ctx, mx + w * 0.5, base - asc * 0.92, fs * 0.11 * kk, K.ACC, clamp(k), u * 0.8); }
      }
      ctx.restore(); x += w; if (isD) di++;
    });
  }
  const lws = low(K.CF.statLabel || K.LABEL || '');
  if (lws.length) {
    const lb = K.fitBlockC(ctx, lws, 800, 190, 66, 40, 2, -0.01), lk = springU(u, 22.1, SPRING.snappy);
    if (lk > 0) {
      const kk = clamp(lk, 0, 1.06), ltop = base + 36 + (1 - kk) * 40;
      lb.lines.forEach((ln, li) => {
        const lby = ltop + lb.asc + li * lb.pitch, lx0 = CX - ln.width / 2;
        ln.words.forEach((wd) => capText(ctx, wd.w, lx0 + wd.x + wd.wd / 2, lby, lb.size, TCREAM, { track: lb.track, lw: lb.size * 0.1 }));
      });
    }
  }
  ctx.restore();
}

// S8: warm bloom from the lit shop + golden tiles popping outward, then a full amber plate
function wipe(ctx, u, K) {
  const p = prog(u, 26, 27.9); if (p <= 0) return;
  ctx.save();
  const a = smooth(0, 0.55, p), g = ctx.createRadialGradient(CX, 840, 40, CX, 840, 300 + 1500 * easeOut(p));
  g.addColorStop(0, hexA('#fff3c4', 0.95 * a)); g.addColorStop(0.45, hexA(K.ACC, 0.72 * a)); g.addColorStop(1, hexA(K.ACC, 0));
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1080, 1920);
  const cols = 5, rows = 8, tw = 1080 / cols, th = 1920 / rows;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const dx = (c + 0.5) / cols - 0.5, dy = (r + 0.5) / rows - 0.5, d = Math.hypot(dx, dy * 1.1) * 2.1;
    const k = clamp(back(clamp((p - 0.05 - d * 0.38) / 0.36)), 0, 1.12); if (k <= 0) continue;
    ctx.save(); ctx.translate((c + 0.5) * tw, (r + 0.5) * th); ctx.scale(k, k);
    ctx.fillStyle = (r + c) % 2 ? '#ffe6a6' : K.ACC; rrect(ctx, -tw / 2 - 1, -th / 2 - 1, tw + 2, th + 2, 26); ctx.fill();
    if ((r + c) % 3 === 0) { ctx.fillStyle = 'rgba(255,255,255,0.22)'; rrect(ctx, -tw / 2 + 14, -th / 2 + 14, tw - 28, 16, 8); ctx.fill(); }
    ctx.restore();
  }
  const full = smooth(0.86, 1, p); if (full > 0) { ctx.fillStyle = hexA('#ffe3a0', full); ctx.fillRect(0, 0, 1080, 1920); }
  ctx.restore();
}

function endCard(ctx, u, t, K, im) {
  const acc = K.ACC, punch = 1 - E.outCubic(prog(u, 28, 28.5));
  const g = ctx.createLinearGradient(0, 0, 0, 1920);
  g.addColorStop(0, '#141a44'); g.addColorStop(0.42, '#2c2a66'); g.addColorStop(0.74, '#7a3f66'); g.addColorStop(1, '#d97a48');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1080, 1920);
  const sg = ctx.createRadialGradient(540, 1760, 40, 540, 1760, 1100);
  sg.addColorStop(0, hexA('#fff0b8', 0.95)); sg.addColorStop(0.35, hexA(acc, 0.58)); sg.addColorStop(1, hexA(acc, 0));
  ctx.fillStyle = sg; ctx.fillRect(0, 0, 1080, 1920);
  // blocky town skyline with lit windows
  const sky = [[-20, 1560, 190, 300], [150, 1600, 150, 250], [285, 1510, 210, 340], [470, 1620, 130, 230], [590, 1540, 190, 310], [760, 1600, 150, 250], [895, 1530, 200, 330], [1060, 1600, 120, 250]];
  ctx.fillStyle = '#1a1638';
  for (const [x, y, w, h] of sky) { ctx.fillRect(x, y, w, h + 200); ctx.beginPath(); ctx.moveTo(x - 16, y); ctx.lineTo(x + w / 2, y - 70); ctx.lineTo(x + w + 16, y); ctx.closePath(); ctx.fill(); }
  for (let i = 0; i < sky.length; i++) { const [x, y, w] = sky[i]; for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) { ctx.fillStyle = hash01(i * 7 + r * 3 + c, 5) > 0.25 ? hexA('#ffd27a', 0.85) : 'rgba(255,210,122,0.14)'; rrect(ctx, x + 24 + c * (w / 2 - 12), y + 34 + r * 84, 34, 48, 7); ctx.fill(); } }
  // string lights / bokeh
  for (let i = 0; i < 26; i++) {
    const hx = 60 + (i / 25) * 960, hy = 474 + Math.sin(i * 0.9 + 0.4) * 46 + Math.sin(i * 0.37) * 24, rr = 5.2 + (i % 3) * 2.2, col = [acc, '#ff8f6a', '#6fe3d2', '#ffb0c8'][i % 4], a = 0.55 + 0.4 * Math.sin(t * 3 + i * 1.7);
    const bg = ctx.createRadialGradient(hx, hy, 1, hx, hy, rr * 3.6); bg.addColorStop(0, hexA(col, 0.8 * a)); bg.addColorStop(1, hexA(col, 0));
    ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(hx, hy, rr * 3.6, 0, TAU); ctx.fill();
    ctx.fillStyle = hexA('#fff6dc', 0.95); ctx.beginPath(); ctx.arc(hx, hy, rr * 0.6, 0, TAU); ctx.fill();
  }
  scrim(ctx, CX, 820, 700, 560, '#0a0e22', 0.6);
  drawPill(ctx, PILL_Y, springU(u, 28.02, SPRING.snappy), K, im);
  // opener chip
  { const ck = back(clamp((u - 28.08) / 0.42)), txt = K.OPENER_W.join(' '), ts = fitSize(ctx, txt, 800, DISPLAY, 720, 44, 0.06), tw = layout(ctx, txt, font(ts, 800, DISPLAY), 0.06 * ts).width, w = Math.min(880, tw + 112), h = 64;
    ctx.save(); ctx.translate(CX, RIB_Y); ctx.scale(ck, ck);
    rrect(ctx, -w / 2, -h / 2 + 6, w, h, h / 2); ctx.fillStyle = 'rgba(8,6,20,0.42)'; ctx.fill();
    rrect(ctx, -w / 2, -h / 2, w, h, h / 2); ctx.fillStyle = acc; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = TOUT; ctx.stroke();
    text(ctx, txt, 0, ts * 0.36, font(ts, 800, DISPLAY), TOUT, 'center', 0.06 * ts); ctx.restore(); }
  // CTA stack
  const ws = low(K.CF.cta || ''), cy = 822; let st = null;
  if (ws.length) {
    st = K.stackLayout(ctx, ws, 800, 430, 250, -0.025);
    ctx.save(); K.shake(ctx, u, 28.28, 12, 6, 0.14);
    K.stackDrawAt(ctx, st, CX, cy, (ln, i, base) => {
      const k = springU(u, 28.22 + i * 0.11, SPRING.snappy), kk = clamp(k, 0, 1.08), last = i === st.lines.length - 1; if (k <= 0) return;
      ctx.save(); ctx.translate(CX, base - ln.asc * 0.5 + (1 - kk) * 200); ctx.rotate((hash01(i + 21, 9) - 0.5) * 0.04 + (1 - kk) * 0.1 * (i % 2 ? 1 : -1)); ctx.scale(1 + 0.22 * (1 - kk), 1 + 0.22 * (1 - kk));
      capText(ctx, ln.w, 0, ln.asc * 0.5, ln.size, last ? acc : TCREAM, { track: ln.track, lw: ln.size * 0.105 }); ctx.restore();
    });
    ctx.restore();
  }
  const cby = cy + (st ? st.total / 2 : 0);
  // handle pill
  const hk = springU(u, 28.85, SPRING.bouncy);
  if (hk > 0) {
    const hs = fitSize(ctx, K.HANDLE, 800, DISPLAY, 640, 48, 0.01), hw = layout(ctx, K.HANDLE, font(hs, 800, DISPLAY), 0.01 * hs).width + 104, hh = 92, hy = Math.min(1342, cby + 136), kk = clamp(hk, 0, 1.08);
    ctx.save(); ctx.translate(CX, hy); ctx.rotate(0.012); ctx.scale(kk, kk);
    rrect(ctx, -hw / 2, -hh / 2 + 7, hw, hh, 46); ctx.fillStyle = 'rgba(8,6,20,0.45)'; ctx.fill();
    rrect(ctx, -hw / 2, -hh / 2, hw, hh, 46); ctx.fillStyle = 'rgba(15,12,32,0.92)'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = acc; ctx.stroke();
    text(ctx, K.HANDLE, 0, hs * 0.36 - 1, font(hs, 800, DISPLAY), TCREAM, 'center', 0.01 * hs); ctx.restore();
  }
  // brand lockup
  const lk = springU(u, 29.2, SPRING.snappy);
  if (lk > 0) {
    const lyc = 1438, kk = clamp(lk, 0, 1); let lw = 0, lh = 76;
    if (im && im.logo) { try { lw = Math.min(180, im.logo.width * (lh / im.logo.height)); lh = im.logo.height * lw / im.logo.width; } catch (e) { lw = 0; } }
    const bs = fitSize(ctx, K.BRAND, 800, DISPLAY, 680 - (lw ? lw + 26 : 54), 58, 0.07), tw = layout(ctx, K.BRAND, font(bs, 800, DISPLAY), 0.07 * bs).width, tot = (lw ? lw + 26 : 54) + tw, x = Math.max(86, CX - tot / 2) + (1 - kk) * 16, y = lyc + (1 - kk) * 22 + bs * 0.36;
    ctx.save(); ctx.globalAlpha = kk;
    if (lw) { ctx.drawImage(im.logo, x, lyc - lh / 2, lw, lh); } else { ctx.fillStyle = acc; ctx.beginPath(); ctx.arc(x + 16, lyc, 15, 0, TAU); ctx.fill(); }
    outText(ctx, K.BRAND, x + (lw ? lw + 26 : 54), y, font(bs, 800, DISPLAY), TCREAM, TOUT, Math.max(8, bs * 0.13), 0.07 * bs, 'left');
    ctx.restore();
  }
  // twinkles
  for (let i = 0; i < 8; i++) { const k = springU(u, 28.5 + i * 0.14, SPRING.bouncy); if (k > 0) spark(ctx, 110 + hash01(i + 3, 2) * 760, 560 + hash01(i + 11, 4) * 640, 16 * clamp(k, 0, 1.1) * (0.7 + 0.3 * Math.sin(t * 4 + i)), i % 3 ? acc : TCREAM, 0.9 * (0.65 + 0.35 * Math.sin(t * 3 + i * 2)), i); }
  if (punch > 0.01) { ctx.fillStyle = `rgba(255,240,200,${(0.5 * punch).toFixed(3)})`; ctx.fillRect(0, 0, 1080, 1920); }
}

// plain painted picture if WebGL is not available
function fallback2D(ctx, u, t, K) {
  const lit = easeOut(prog(u - 10, 0, 1)), g = ctx.createLinearGradient(0, 0, 0, 1920);
  g.addColorStop(0, lit > 0.5 ? '#26306a' : '#101840'); g.addColorStop(0.6, '#5a3f7c'); g.addColorStop(1, lit > 0.5 ? '#ff9a55' : '#3a3f78');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1080, 1920);
  ctx.save(); ctx.translate(540, 1160);
  ctx.fillStyle = '#2a2440'; ctx.fillRect(-420, -420, 840, 760);
  ctx.beginPath(); ctx.moveTo(-470, -420); ctx.lineTo(0, -640); ctx.lineTo(470, -420); ctx.closePath(); ctx.fill();
  ctx.fillStyle = lit > 0.5 ? hexA('#ffd27a', 0.95) : '#3a4568'; rrect(ctx, -340, -160, 300, 250, 18); ctx.fill(); rrect(ctx, 40, -110, 190, 430, 18); ctx.fill(); rrect(ctx, 270, -120, 130, 190, 18); ctx.fill();
  ctx.restore();
}

export async function init(ctx, K, im) {
  if (typeof document === 'undefined' || ST) return;
  try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch (e) { /* fonts ready or not: carry on */ }
  try { init3D(K || {}, im || {}); } catch (e) { ST = null; console.warn('[town] 3D init failed, using 2D fallback', e); }
}

export function post(ctx, s, K) {
  const v = ctx.createRadialGradient(540, 940, 560, 540, 960, 1280);
  v.addColorStop(0, 'rgba(8,6,22,0)'); v.addColorStop(0.7, 'rgba(8,6,22,0.08)'); v.addColorStop(1, 'rgba(8,6,22,0.38)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, K.W, K.H);
  const lit = smooth(10, 11.5, s.u) * (1 - smooth(28, 29, s.u));
  if (lit > 0.01) { const g = ctx.createRadialGradient(540, 760, 60, 540, 760, 900); g.addColorStop(0, `rgba(255,190,110,${(0.1 * lit).toFixed(3)})`); g.addColorStop(1, 'rgba(255,190,110,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, K.W, K.H); }
}

export default function draw(ctx, s, K, im) {
  const u = s.u, t = s.t; im = im || {};
  if (u >= 28) { endCard(ctx, u, t, K, im); return; }
  ctx.save(); K.shake(ctx, u, 10, 12, 5, 0.16);
  if (ST) {
    let ok = true;
    try { render3D(u, t); } catch (e) { ok = false; if (!ST._warned) { ST._warned = true; console.warn('[town] 3D frame failed, using 2D fallback', e); } }
    if (ok) ctx.drawImage(ST.canvas, 0, 0, 1080, 1920); else fallback2D(ctx, u, t, K);
  } else fallback2D(ctx, u, t, K);
  if (u >= 26) { ctx.restore(); wipe(ctx, u, K); return; }
  sparkles(ctx, u, t, K);
  if (u < 4) opener(ctx, u, K);
  else if (u < 10) problem(ctx, u, K);
  else if (u < 14) hook(ctx, u, K);
  else if (u < 16) benefit(ctx, u, K, 0);
  else if (u < 18) benefit(ctx, u, K, 1);
  else if (u < 20) benefit(ctx, u, K, 2);
  else stat(ctx, u, K, im);
  ctx.restore();
  drawPill(ctx, PILL_Y, springU(u, 0.1, SPRING.snappy), K, im);
  drawRibbon(ctx, u, K);
}
