// Re-render the reel after editing config.js.
//   MOTION_REEL=<path to motion-reel skill> node reel/rerender.mjs     (run from the folder that contains reel/)
import { spawnSync } from 'node:child_process';
const S = process.env.MOTION_REEL;
if (!S) { console.error('Set MOTION_REEL to the motion-reel skill folder (the one with scripts/render.mjs).'); process.exit(1); }
const run = (a) => { const r = spawnSync('node', a, { stdio: 'inherit' }); if (r.status) process.exit(r.status); };
run([`${S}/scripts/render.mjs`, '--film', 'reel', '--format', '9x16', '--video-only']);
run([`${S}/scripts/sfx.mjs`, 'reel']);
run([`${S}/scripts/mix.mjs`, 'reel', '--format', '9x16']);
console.log('done -> out/reel/final.mp4');
