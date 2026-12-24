// node check.mjs  ->  prints a warning for every config.js field over its limit (the reel shrinks the text to fit)
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const win = {}; vm.runInNewContext(readFileSync(path.join(here, 'config.js'), 'utf8'), { window: win });
const C = win.CONFIG || {}, T = win.THEMES || {};
const LIM = { brand: 18, hook: 28, subline: 50, statValue: 6, statLabel: 28, credit: 28, tagline: 32, modalTitle: 24, modalBody: 80, modalButton: 20, modalDismiss: 14, cta: 24, handle: 28 };
const STK = ['fire', 'heart', 'sparkle', 'star', 'clapper', 'camera', 'popcorn', 'film-reel'];
let n = 0; const warn = (m) => { n++; console.warn(`[cine] warning: ${m}`); };
for (const [k, lim] of Object.entries(LIM)) { const v = String(C[k] ?? '').trim(); if (v.length > lim) warn(`${k} is ${v.length} chars (limit ${lim}): will be shrunk to fit`); }
if (!Array.isArray(C.benefits) || C.benefits.length !== 3) warn('benefits needs exactly 3 entries');
else C.benefits.forEach((b, i) => { if (String(b).length > 24) warn(`benefits[${i}] is ${String(b).length} chars (limit 24): will be shrunk to fit`); });
const words = String(C.hook ?? '').trim().split(/\s+/).filter(Boolean); if (words.length < 1 || words.length > 4) warn(`hook has ${words.length} words (use 1-4)`);
if (!Array.isArray(C.stickers) || !C.stickers.some((s) => STK.includes(s))) warn(`stickers needs at least one of: ${STK.join(', ')}`);
const th = typeof C.theme === 'string' ? T[C.theme] : C.theme; if (!th || !th.bg || !th.ink || !th.accent) warn(`theme "${C.theme}" not found (presets: ${Object.keys(T).join(', ')})`);
console.log(n ? `${n} warning(s)` : 'config ok');
