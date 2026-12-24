// node lore/check.mjs                 -> checks config.js (or --config <file.js>)
// node lore/check.mjs --theme pixel   -> checks config.js as it would render with that theme
// Prints a warning for every field over its limit (the film shrinks the text to fit).
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const SCENES = ['town', 'stickman', 'collage', 'pixel', 'chalk', 'riso'];
const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf(name); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : null; };
const cfgArg = flag('--config');
const cfgPath = cfgArg ? path.resolve(process.cwd(), cfgArg) : path.join(here, 'config.js');
if (!existsSync(cfgPath)) { console.error(`[lore] config not found: ${cfgPath}`); process.exit(1); }
const win = {}; vm.runInNewContext(readFileSync(cfgPath, 'utf8'), { window: win });
const C = win.CONFIG || {}, T = win.THEMES || {};
const themeArg = flag('--theme');
if (themeArg && !SCENES.includes(themeArg)) { console.error(`[lore] unknown theme "${themeArg}" (themes: ${SCENES.join(', ')})`); process.exit(1); }
if (themeArg) C.theme = themeArg;
const LIM = { brand: 18, opener: 24, hook: 28, subline: 50, statValue: 6, statLabel: 28, cta: 24, handle: 28 };
const HEX = /^#[0-9a-fA-F]{6}$/;
let n = 0; const warn = (m) => { n++; console.warn(`[lore] warning: ${m}`); };
for (const [k, lim] of Object.entries(LIM)) { const v = String(C[k] ?? '').trim(); if (!v) warn(`${k} is empty`); else if (v.length > lim) warn(`${k} is ${v.length} chars (limit ${lim}): will be shrunk to fit`); }
if (!Array.isArray(C.benefits) || C.benefits.length !== 3) warn('benefits needs exactly 3 entries');
else C.benefits.forEach((b, i) => { const v = String(b ?? '').trim(); if (!v) warn(`benefits[${i}] is empty`); else if (v.length > 24) warn(`benefits[${i}] is ${v.length} chars (limit 24): will be shrunk to fit`); });
if (typeof C.theme === 'string') {
  if (!SCENES.includes(C.theme)) warn(`theme "${C.theme}" not found (presets: ${SCENES.join(', ')}) — the film falls back to town`);
  else {
    const pal = (T && T[C.theme]) || {};
    for (const k of ['bg', 'ink', 'accent']) if (pal[k] && !HEX.test(String(pal[k]))) warn(`THEMES.${C.theme}.${k} is not a #rrggbb colour`);
  }
} else if (C.theme && typeof C.theme === 'object') {
  for (const k of ['bg', 'ink', 'accent']) if (!HEX.test(String(C.theme[k] ?? ''))) warn(`theme.${k} must be a #rrggbb colour`);
} else warn('theme must be a theme id or { bg, ink, accent }');
if (C.theme) { const id = typeof C.theme === 'string' ? C.theme : 'town'; if (SCENES.includes(id)) { const op = (T && T[id] && T[id].opener) || ''; console.log(`theme: ${id}${themeArg ? ' (override)' : ''}${op ? ` · default opener "${op}"` : ''}`); } }
console.log(n ? `${n} warning(s)` : 'config ok');
