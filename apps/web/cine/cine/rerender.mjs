#!/usr/bin/env node
// One command: render the video, synthesize SFX, mix to -14 LUFS, mux, poster.
//   MOTION_REEL=/path/to/motion-reel-skill node rerender.mjs
// Needs: node, ffmpeg, uv (for beats/sync only), and the `playwright` npm package installed in this folder's PARENT (npm i playwright).
// Output: ../out/<this folder name>/final.mp4 and poster.png (also copied next to this file).
import { spawnSync } from 'node:child_process';
import { existsSync, copyFileSync, renameSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), film = path.basename(here), parent = path.dirname(here);
const SKILL = process.env.MOTION_REEL;
if (!SKILL || !existsSync(path.join(SKILL, 'scripts', 'render.mjs'))) { console.error('Set MOTION_REEL to the motion-reel skill folder (the one that contains scripts/render.mjs).'); process.exit(1); }
if (!process.env.PLAYWRIGHT_BROWSERS_PATH && existsSync('/opt/pw-browsers')) process.env.PLAYWRIGHT_BROWSERS_PATH = '/opt/pw-browsers';
const run = (script, args, cwd = parent) => {
  console.log(`\n$ node ${script} ${args.join(' ')}`);
  const r = spawnSync('node', [script, ...args], { cwd, stdio: 'inherit', env: process.env });
  if (r.status !== 0) { console.error(`failed: ${script}`); process.exit(r.status || 1); }
};
const sc = (n) => path.join(SKILL, 'scripts', n), fmt = ['--format', '9x16'];
run(path.join(here, 'check.mjs'), [], here);                                     // prints over-limit warnings
run(sc('render.mjs'), ['--film', film, ...fmt, '--fps', '30', '--video-only']);                 // video (30 fps = filmic, half the render time)
{ // the raw render is ~150 MB (film grain); shrink the picture to a shareable size before the mix
  const vid = path.join(parent, 'out', film, 'video_9x16.mp4'), tmp = vid + '.tmp.mp4';
  const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', vid, '-an', '-c:v', 'libx264', '-crf', '27', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-r', '30', '-movflags', '+faststart', tmp], { stdio: 'inherit' });
  if (r.status !== 0) { console.error('ffmpeg re-encode failed'); process.exit(1); }
  renameSync(tmp, vid);
}
run(sc('render.mjs'), ['--film', film, ...fmt, '--fps', '30', '--hits']);          // hits.json from film.js
run(sc('sfx.mjs'), [film, ...fmt]);                                                // riser/impact/pop SFX on the hits
run(sc('mix.mjs'), [film, ...fmt]);                                                // music + SFX, -14 LUFS, mux
run(sc('render.mjs'), ['--film', film, ...fmt, '--fps', '30', '--poster', '2.35']);
const out = path.join(parent, 'out', film);
if (existsSync(path.join(out, 'poster_9x16.png'))) copyFileSync(path.join(out, 'poster_9x16.png'), path.join(out, 'poster.png'));
for (const f of ['final.mp4', 'poster.png']) if (existsSync(path.join(out, f))) copyFileSync(path.join(out, f), path.join(here, f));
console.log(`\ndone: ${path.join(here, 'final.mp4')}`);
