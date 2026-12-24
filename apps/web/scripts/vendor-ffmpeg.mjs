// Copies @ffmpeg/ffmpeg's browser build into public/vendor/ffmpeg.
//
// Clipping loads ffmpeg.wasm at runtime from these same-origin files instead
// of bundling it: the package starts a module Worker via
// `new URL(..., import.meta.url)`, which Turbopack can't resolve, and a Worker
// must be same-origin anyway. Run after upgrading @ffmpeg/ffmpeg:
//   npm run vendor:ffmpeg -w @muse/web
import { copyFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
// Under Node the package resolves to dist/esm/empty.mjs; its folder holds the
// browser build.
const from = dirname(require.resolve("@ffmpeg/ffmpeg"));
if (!existsSync(join(from, "index.js")) || !existsSync(join(from, "worker.js"))) {
  throw new Error(`Unexpected @ffmpeg/ffmpeg layout in ${from}`);
}
const to = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "vendor", "ffmpeg");

mkdirSync(to, { recursive: true });
for (const name of readdirSync(from)) {
  if (name.endsWith(".js")) copyFileSync(join(from, name), join(to, name));
}
console.log(`Copied @ffmpeg/ffmpeg browser build to ${to}`);
