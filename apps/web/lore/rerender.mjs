#!/usr/bin/env node
// Render the lore template without the external motion-reel skill.
//   node lore/rerender.mjs                              -> ../out/lore/final.mp4 + poster.png (copied next to this file)
//   node lore/rerender.mjs --theme pixel                -> ../out/lore/pixel.mp4
//   node lore/rerender.mjs --theme pixel --opener "In this game…"
//   node lore/rerender.mjs --config path/to/config.js   -> ../out/lore/<config theme>.mp4
//   node lore/rerender.mjs --snap 0.8,3.2 --theme chalk -> ../out/lore/snaps/chalk-frame-*.png (stills only, fast)
// Options: --theme <id>  --config <file.js>  --opener <text>  --out <file.mp4>  --gpu
// Needs: node 22+, ffmpeg on PATH, and npx (Hyperframes 0.8.34 is fetched on first use; Chrome is found by Hyperframes
// or set HYPERFRAMES_BROWSER_PATH to your Chrome/Chromium executable).
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, copyFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), parent = path.dirname(here);
const args = process.argv.slice(2);
const flag = (name, fallback = null) => { const i = args.indexOf(name); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : fallback; };
const has = (name) => args.includes(name);
const HF = 'hyperframes@0.8.34';
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const SCENES = ['town', 'stickman', 'collage', 'pixel', 'chalk', 'riso'];

// ---- config.js (the one file a re-skin edits) or --config <file.js>
const cfgArg = flag('--config');
let cfgPath = path.join(here, 'config.js');
if (cfgArg) {
  const p1 = path.resolve(process.cwd(), cfgArg), p2 = path.join(here, cfgArg);
  cfgPath = existsSync(p1) ? p1 : p2;
  if (!existsSync(cfgPath)) { console.error(`config not found: ${cfgArg}`); process.exit(1); }
}
const win = {};
vm.runInNewContext(readFileSync(cfgPath, 'utf8'), { window: win });
const themes = win.THEMES || {}, config = { ...(win.CONFIG || {}) };
const theme = flag('--theme');
if (theme) {
  if (!SCENES.includes(theme)) { console.error(`unknown theme "${theme}" (themes: ${SCENES.join(', ')})`); process.exit(1); }
  config.theme = theme;
}
const opener = flag('--opener');
if (opener) config.opener = opener;
const film = JSON.parse(readFileSync(path.join(here, 'film.json'), 'utf8'));
const duration = Number(film.duration) || 16;

// ---- work folder: the exact film.js + themes the app preview serves, wrapped in a Hyperframes composition
const work = mkdtempSync(path.join(os.tmpdir(), 'lore-render-'));
const safeJson = (v) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
function prepare() {
  for (const f of ['film.js', 'beats.json', 'film.json']) cpSync(path.join(here, f), path.join(work, f));
  for (const d of ['lib', 'fonts', 'themes', 'vendor']) cpSync(path.join(here, d), path.join(work, d), { recursive: true });
  writeFileSync(path.join(work, 'index.html'), `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<script type="importmap">{"imports":{"three":"./vendor/three/three.module.js"}}</script>
<script>/* lib/motion.js reads the page query string for format/render/fps */ try { history.replaceState(null, '', location.pathname + '?format=9x16&render=1&fps=30'); } catch (e) { /* file:// keeps the defaults below */ }</script>
<style>
@font-face { font-family: Display; src: url(fonts/display.woff2) format('woff2'); font-weight: 800; font-display: block; }
@font-face { font-family: UI; src: url(fonts/ui.woff2) format('woff2'); font-weight: 600; font-display: block; }
* { margin: 0; padding: 0; box-sizing: border-box; }
html, body { width: 1080px; height: 1920px; overflow: hidden; background: #111; }
#root { position: relative; width: 1080px; height: 1920px; overflow: hidden; }
canvas { position: absolute; left: 0; top: 0; width: 1080px; height: 1920px; display: block; }
</style></head><body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${duration}" data-fps="30" data-width="1080" data-height="1920">
<canvas id="film"></canvas>
</div>
<script>window.THEMES = ${safeJson(themes)}; window.CONFIG = ${safeJson(config)};
window.__loreAt = 0;
window.addEventListener('hf-seek', (event) => { window.__loreAt = event.detail.time; if (window.filmReady) window.seek(window.__loreAt); });
</script>
<script type="module" src="./film.js"></script>
<script>
const ready = setInterval(() => { if (!window.filmReady) return; clearInterval(ready); window.seek(window.__hfThreeTime || window.__loreAt || 0); }, 16);
</script>
</body></html>`);
}

// ---- run helpers
function run(cmd, cmdArgs, opts = {}) {
  const r = spawnSync(cmd, cmdArgs, { stdio: 'inherit', shell: process.platform === 'win32' && /npx/.test(cmd), ...opts });
  if (r.error) { console.error(`failed to start ${cmd}: ${r.error.message}`); process.exit(1); }
  return r.status ?? 1;
}
const hf = (hfArgs) => run(npx, ['--yes', HF, ...hfArgs]);
const outDir = path.join(parent, 'out', 'lore');
const tag = theme || (config.theme && typeof config.theme === 'string' ? config.theme : 'custom');
const isDefault = !theme && !cfgArg && !flag('--out');

try {
  prepare();
  const snapAt = flag('--snap');
  if (snapAt) {
    const dest = path.join(outDir, 'snaps');
    mkdirSync(dest, { recursive: true });
    for (const f of readdirSync(dest)) if (/^frame-.*\.png$/.test(f) || f.startsWith(`${tag}-frame-`) && f.endsWith('.png')) rmSync(path.join(dest, f));
    const code = hf(['snapshot', work, '--at', snapAt, '--no-end', ...(has('--gpu') ? ['--browser-gpu'] : [])]);
    const snapDir = path.join(work, 'snapshots');
    if (code !== 0 || !existsSync(snapDir)) { console.error('snapshot failed'); process.exit(1); }
    const files = readdirSync(snapDir).filter((f) => f.endsWith('.png')).sort();
    for (const f of files) copyFileSync(path.join(snapDir, f), path.join(dest, `${tag}-${f}`));
    console.log(`wrote ${files.length} snapshots to ${dest}`);
    process.exit(0);
  }
  mkdirSync(outDir, { recursive: true });
  const raw = path.join(work, 'raw.mp4');
  // drawElement fast capture rejects a 2D canvas on Windows Chrome: use screenshot capture instead
  const code = hf(['render', work, '-o', raw, '--fps', '30', '-q', 'standard', '--experimental-fast-capture=false', '--workers', '3', ...(has('--gpu') ? ['--browser-gpu'] : [])]);
  if (code !== 0 || !existsSync(raw)) { console.error('render failed'); process.exit(1); }
  const out = path.resolve(flag('--out', path.join(outDir, isDefault ? 'final.mp4' : `${tag}.mp4`)));
  mkdirSync(path.dirname(out), { recursive: true });
  const mix = path.join(here, 'audio', 'mix.wav');
  const muxCode = run('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, '-i', mix, '-map', '0:v:0', '-map', '1:a:0',
    '-c:v', 'libx264', '-crf', '22', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-r', '30',
    '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', out]);
  if (muxCode !== 0) { console.error('ffmpeg mux failed'); process.exit(1); }
  console.log(`\ndone: ${out}`);
  if (isDefault) {                                      // the default config is the template's shipped demo
    copyFileSync(out, path.join(here, 'final.mp4'));
    const posterAt = Number(film.poster ?? Math.max(0, duration - 0.8));
    const pcode = hf(['snapshot', work, '--at', String(posterAt), '--no-end', ...(has('--gpu') ? ['--browser-gpu'] : [])]);
    const pdir = path.join(work, 'snapshots');
    if (pcode === 0 && existsSync(pdir)) {
      const png = readdirSync(pdir).filter((f) => f.endsWith('.png')).sort()[0];
      if (png) { copyFileSync(path.join(pdir, png), path.join(here, 'poster.png')); copyFileSync(path.join(pdir, png), path.join(outDir, 'poster.png')); console.log(`poster: ${path.join(here, 'poster.png')}`); }
    }
  }
} finally {
  try { rmSync(work, { recursive: true, force: true }); } catch { /* temp folder: safe to leave */ }
}
