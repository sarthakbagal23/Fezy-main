"use client";

import type { ClipMoment, ClipStyle, ClipWord } from "@muse/shared";
import { captionGroups, emojiPops, wordsBetween, type CaptionGroup, type EmojiPop } from "./detect";

/**
 * Renders one clip in the browser: the source video plays from the moment's
 * start while each frame is composed onto a 1080×1920 canvas, and the canvas
 * plus the video's audio are recorded. Real time — a 30 s clip takes ~30 s.
 *
 * The look follows richy: one of its four layouts (see ClipStyle), a quick
 * zoom-out at the start, a zoom punch on the peak, bold 3-word captions with
 * the spoken word in yellow, emoji that pop on trigger words, and the hook
 * title in a white box on top.
 */

const W = 1080;
const H = 1920;
const FPS = 30;
const FG_MAX_HEIGHT = H * 0.6667;
const CAPTION_Y = H * 0.75;
const TITLE_Y = H * 0.115;
const INTRO_SECONDS = 0.3;
const INTRO_ZOOM = 0.15;
const PUNCH_ZOOM = 0.12;
const CAPTION_FONT = '900 {size}px "Arial Black", "Inter", Impact, system-ui, sans-serif';
const HIGHLIGHT = "#FFE600";

export type RenderedClip = { blob: Blob; url: string; extension: "mp4" | "webm"; seconds: number };

/** A box in the source video, as fractions of its width and height. */
export type Rect = { x: number; y: number; w: number; h: number };

export type ClipLayout =
  | { style: "stacked" }
  | { style: "crop" }
  | { style: "facecam"; cam: Rect }
  /** `background`: object URL of the gameplay video to play underneath. */
  | { style: "gameplay"; background: string };

export type RenderOptions = {
  /** Draw the hook title box. */
  title: boolean;
  /** Burn in captions. */
  captions: boolean;
  layout: ClipLayout;
};

/** Share of the height the top panel takes in the split layouts (richy's defaults). */
const SPLIT: Record<"facecam" | "gameplay", number> = { facecam: 0.4, gameplay: 0.5 };

/** Where captions sit: low in the full-frame layouts, on the seam in the split ones. */
function captionY(style: ClipStyle): number {
  if (style === "facecam") return H * SPLIT.facecam;
  if (style === "gameplay") return H * SPLIT.gameplay;
  return style === "crop" ? H * 0.72 : CAPTION_Y;
}

type Source = HTMLVideoElement;

/**
 * Draws `crop` (pixels of the source; the whole frame if null) so it covers
 * the destination box, trimming whichever sides overflow, zoomed about the centre.
 */
function drawCover(
  ctx: CanvasRenderingContext2D,
  src: Source,
  crop: { x: number; y: number; w: number; h: number } | null,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  zoom = 1
) {
  const sw = src.videoWidth || 1920;
  const sh = src.videoHeight || 1080;
  const r = crop ?? { x: 0, y: 0, w: sw, h: sh };
  let cw = r.w;
  let ch = r.h;
  if (cw / ch > dw / dh) cw = ch * (dw / dh);
  else ch = cw / (dw / dh);
  cw /= zoom;
  ch /= zoom;
  const cx = Math.max(0, Math.min(sw - cw, r.x + (r.w - cw) / 2));
  const cy = Math.max(0, Math.min(sh - ch, r.y + (r.h - ch) / 2));
  ctx.drawImage(src, cx, cy, cw, ch, dx, dy, dw, dh);
}

/**
 * The footage part of a frame (no captions), in 1080×1920 coordinates.
 * `blurPx` is in canvas pixels, so a scaled-down preview passes a smaller one.
 */
export function drawFootage(
  ctx: CanvasRenderingContext2D,
  video: Source,
  layout: ClipLayout,
  zoom: number,
  extras: { blur?: HTMLCanvasElement | null; background?: Source | null; blurPx?: number } = {}
): void {
  const vw = video.videoWidth || 1920;
  const vh = video.videoHeight || 1080;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);

  if (layout.style === "facecam") {
    const top = Math.round(H * SPLIT.facecam);
    const cam = {
      x: layout.cam.x * vw,
      y: layout.cam.y * vh,
      w: Math.max(8, layout.cam.w * vw),
      h: Math.max(8, layout.cam.h * vh)
    };
    drawCover(ctx, video, cam, 0, 0, W, top, zoom);
    drawCover(ctx, video, null, 0, top, W, H - top);
    return;
  }

  if (layout.style === "gameplay") {
    const top = Math.round(H * SPLIT.gameplay);
    drawCover(ctx, video, null, 0, 0, W, top, zoom);
    if (extras.background && extras.background.readyState >= 2) {
      drawCover(ctx, extras.background, null, 0, top, W, H - top);
    }
    return;
  }

  const portrait = vh / vw > 1.3;
  if (layout.style === "crop" || portrait) {
    drawCover(ctx, video, null, 0, 0, W, H, zoom);
    return;
  }

  // Stacked: blurred, darkened copy behind (drawn tiny, then scaled up), footage full width in the middle.
  const blur = extras.blur;
  const blurCtx = blur?.getContext("2d");
  if (blur && blurCtx) {
    const cover = Math.max(blur.width / vw, blur.height / vh);
    blurCtx.drawImage(video, (blur.width - vw * cover) / 2, (blur.height - vh * cover) / 2, vw * cover, vh * cover);
    ctx.save();
    ctx.imageSmoothingQuality = "high";
    ctx.filter = `blur(${extras.blurPx ?? 18}px) brightness(0.7) saturate(1.1)`;
    ctx.drawImage(blur, -60, -60, W + 120, H + 120);
    ctx.restore();
  }
  let fgW = W;
  let fgH = (W * vh) / vw;
  if (fgH > FG_MAX_HEIGHT) {
    fgH = FG_MAX_HEIGHT;
    fgW = (fgH * vw) / vh;
  }
  const w = fgW * zoom;
  const h = fgH * zoom;
  ctx.drawImage(video, (W - w) / 2, (H - h) / 2, w, h);
}

/** A small blur buffer for the stacked layout's background. */
export function makeBlurBuffer(): HTMLCanvasElement {
  const blur = document.createElement("canvas");
  blur.width = 54;
  blur.height = 96;
  return blur;
}

/** Draws a still preview of `layout` onto `canvas` (any 9:16 size). */
export function drawLayoutPreview(
  canvas: HTMLCanvasElement,
  video: Source,
  layout: ClipLayout,
  background?: Source | null
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const scale = canvas.width / W;
  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  drawFootage(ctx, video, layout, 1, { blur: makeBlurBuffer(), background, blurPx: Math.max(1, 18 * scale) });
  ctx.restore();
  if (layout.style === "gameplay" && !(background && background.readyState >= 2)) {
    // No gameplay picked yet: show where it goes.
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    ctx.fillRect(0, canvas.height * SPLIT.gameplay, canvas.width, canvas.height * (1 - SPLIT.gameplay));
  }
}

function pickMime(): { mimeType: string; extension: "mp4" | "webm" } | null {
  const types: Array<[string, "mp4" | "webm"]> = [
    ["video/mp4;codecs=avc1.640028,mp4a.40.2", "mp4"],
    ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "mp4"],
    ["video/mp4", "mp4"],
    ["video/webm;codecs=vp9,opus", "webm"],
    ["video/webm;codecs=vp8,opus", "webm"],
    ["video/webm", "webm"]
  ];
  const hit = types.find(([type]) => MediaRecorder.isTypeSupported(type));
  return hit ? { mimeType: hit[0], extension: hit[1] } : null;
}

function once<K extends keyof HTMLMediaElementEventMap>(el: HTMLMediaElement, event: K): Promise<void> {
  return new Promise((resolve, reject) => {
    const onError = () => reject(new Error("The browser couldn't play that video. Try an MP4 (H.264) file."));
    el.addEventListener(event, () => {
      el.removeEventListener("error", onError);
      resolve();
    }, { once: true });
    el.addEventListener("error", onError, { once: true });
  });
}

const easeOut = (x: number) => 1 - (1 - x) ** 3;

function zoomAt(t: number, peak: number): number {
  let zoom = 1;
  if (t < INTRO_SECONDS) zoom += INTRO_ZOOM * (1 - easeOut(t / INTRO_SECONDS));
  const p = t - peak;
  if (p >= 0 && p < 0.1) zoom += PUNCH_ZOOM * easeOut(p / 0.1);
  else if (p >= 0.1 && p < 0.45) zoom += PUNCH_ZOOM;
  else if (p >= 0.45 && p < 0.8) zoom += PUNCH_ZOOM * (1 - easeOut((p - 0.45) / 0.35));
  return zoom;
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line);
      line = word;
      if (lines.length === maxLines) break;
    } else {
      line = next;
    }
  }
  if (lines.length < maxLines && line) lines.push(line);
  return lines;
}

function drawTitle(ctx: CanvasRenderingContext2D, title: string, t: number) {
  ctx.save();
  ctx.font = '800 60px "Inter", "Arial", system-ui, sans-serif';
  const lines = wrapLines(ctx, title, W - 220, 2);
  const lineHeight = 74;
  const width = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 72;
  const height = lines.length * lineHeight + 44;
  const appear = Math.min(1, t / 0.35);
  ctx.globalAlpha = appear;
  ctx.translate(W / 2, TITLE_Y + height / 2);
  ctx.scale(0.9 + 0.1 * easeOut(appear), 0.9 + 0.1 * easeOut(appear));
  ctx.fillStyle = "#ffffff";
  ctx.shadowColor = "rgba(0,0,0,0.35)";
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 6;
  ctx.beginPath();
  ctx.roundRect(-width / 2, -height / 2, width, height, 22);
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.fillStyle = "#0a0a0a";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  lines.forEach((line, i) => {
    ctx.fillText(line, 0, -((lines.length - 1) * lineHeight) / 2 + i * lineHeight);
  });
  ctx.restore();
}

function drawCaption(ctx: CanvasRenderingContext2D, group: CaptionGroup, t: number, y: number) {
  const words = group.words.map((w) => w.word.toUpperCase());
  let size = 92;
  ctx.font = CAPTION_FONT.replace("{size}", String(size));
  const spaceWidth = () => ctx.measureText(" ").width;
  let total = words.reduce((sum, w) => sum + ctx.measureText(w).width, 0) + spaceWidth() * (words.length - 1);
  if (total > W - 120) {
    size = Math.floor(size * ((W - 120) / total));
    ctx.font = CAPTION_FONT.replace("{size}", String(size));
    total = words.reduce((sum, w) => sum + ctx.measureText(w).width, 0) + spaceWidth() * (words.length - 1);
  }

  // The spoken word: the last one that has started.
  let active = 0;
  group.words.forEach((w, i) => {
    if (t >= w.start) active = i;
  });

  const pop = Math.min(1, (t - group.start) / 0.12);
  ctx.save();
  ctx.translate(W / 2, y);
  ctx.scale(0.82 + 0.18 * easeOut(Math.max(0, pop)), 0.82 + 0.18 * easeOut(Math.max(0, pop)));
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(8, size * 0.16);
  ctx.strokeStyle = "#000000";
  ctx.shadowColor = "rgba(0,0,0,0.55)";
  ctx.shadowOffsetY = 5;
  ctx.shadowBlur = 6;
  let x = -total / 2;
  words.forEach((word, i) => {
    const width = ctx.measureText(word).width;
    ctx.strokeText(word, x, 0);
    ctx.fillStyle = i === active ? HIGHLIGHT : "#ffffff";
    ctx.fillText(word, x, 0);
    x += width + spaceWidth();
  });
  ctx.restore();
}

function drawEmoji(ctx: CanvasRenderingContext2D, pop: EmojiPop, t: number, y: number) {
  const age = t - pop.at;
  if (age < 0 || age > 1.3) return;
  const grow = age < 0.18 ? easeOut(age / 0.18) * 1.15 : age < 0.3 ? 1.15 - 0.15 * ((age - 0.18) / 0.12) : 1;
  const shrink = age > 1.05 ? 1 - (age - 1.05) / 0.25 : 1;
  const scale = Math.max(0, grow * shrink);
  ctx.save();
  ctx.translate(W / 2, y - 190 + Math.sin(age * 7) * 6);
  ctx.rotate(Math.sin(age * 5) * 0.08 - 0.06);
  ctx.scale(scale, scale);
  ctx.font = '150px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(pop.emoji, 0, 0);
  ctx.restore();
}

/**
 * @param source an object URL for the user's video file
 */
export async function renderClip(
  source: string,
  moment: ClipMoment,
  allWords: ClipWord[],
  options: RenderOptions,
  onProgress: (fraction: number) => void
): Promise<RenderedClip> {
  if (typeof MediaRecorder === "undefined") throw new Error("This browser can't record video. Try Chrome or Edge.");
  const mime = pickMime();
  if (!mime) throw new Error("This browser can't record video. Try Chrome or Edge.");

  const duration = moment.end - moment.start;
  const words = wordsBetween(allWords, moment.start, moment.end);
  const groups = options.captions ? captionGroups(words, moment.start) : [];
  const pops = options.captions ? emojiPops(words, moment.start) : [];
  const peak = moment.peak - moment.start;

  const video = document.createElement("video");
  video.src = source;
  video.playsInline = true;
  video.preload = "auto";
  await once(video, "loadedmetadata");
  video.currentTime = moment.start;
  await once(video, "seeked");

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Couldn't draw the clip.");
  const blur = makeBlurBuffer();
  const { layout } = options;
  const textY = captionY(layout.style);

  // Gameplay layout: the background video plays muted underneath, from a
  // spot picked by the clip so re-rendering the same clip looks the same.
  let background: HTMLVideoElement | null = null;
  if (layout.style === "gameplay") {
    background = document.createElement("video");
    background.src = layout.background;
    background.muted = true;
    background.loop = true;
    background.playsInline = true;
    background.preload = "auto";
    await once(background, "loadedmetadata");
    const room = Math.max(0, background.duration - duration - 60);
    const offset = room > 0 ? 30 + ((moment.rank * 7919 + Math.round(moment.start)) % Math.floor(room)) : 0;
    background.currentTime = offset;
    await once(background, "seeked");
  }

  const draw = (t: number) => {
    drawFootage(ctx, video, layout, zoomAt(t, peak), { blur, background });
    if (options.title && moment.title) drawTitle(ctx, moment.title, t);
    const group = groups.find((g) => t >= g.start && t <= g.end);
    if (group) drawCaption(ctx, group, t, textY);
    for (const pop of pops) drawEmoji(ctx, pop, t, textY);
  };

  // Video audio goes to the recording only — nothing plays out loud.
  const audioCtx = new AudioContext();
  const source2 = audioCtx.createMediaElementSource(video);
  const destination = audioCtx.createMediaStreamDestination();
  source2.connect(destination);

  const stream = canvas.captureStream(FPS);
  for (const track of destination.stream.getAudioTracks()) stream.addTrack(track);
  const recorder = new MediaRecorder(stream, {
    mimeType: mime.mimeType,
    videoBitsPerSecond: 8_000_000,
    audioBitsPerSecond: 160_000
  });
  const parts: BlobPart[] = [];
  recorder.addEventListener("dataavailable", (e) => {
    if (e.data.size > 0) parts.push(e.data);
  });
  const stopped = new Promise<void>((resolve) => recorder.addEventListener("stop", () => resolve(), { once: true }));

  draw(0);
  try {
    if (audioCtx.state === "suspended") await audioCtx.resume();
    recorder.start(1000);
    if (background) await background.play().catch(() => undefined);
    await video.play();

    await new Promise<void>((resolve, reject) => {
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        resolve();
      };
      video.addEventListener("ended", finish, { once: true });
      video.addEventListener("error", () => reject(new Error("The video stopped playing.")), { once: true });
      const tick = () => {
        if (finished) return;
        const t = video.currentTime - moment.start;
        if (t >= duration) {
          finish();
          return;
        }
        draw(Math.max(0, t));
        onProgress(Math.min(0.99, t / duration));
        if ("requestVideoFrameCallback" in video) {
          video.requestVideoFrameCallback(tick);
        } else {
          requestAnimationFrame(tick);
        }
      };
      tick();
      // Backstop: rVFC stops firing when the tab is hidden; poll the clock too.
      const timer = window.setInterval(() => {
        if (finished) return window.clearInterval(timer);
        if (video.currentTime - moment.start >= duration) {
          window.clearInterval(timer);
          finish();
        }
      }, 250);
    });
  } finally {
    video.pause();
    if (background) {
      background.pause();
      background.removeAttribute("src");
      background.load();
    }
    if (recorder.state !== "inactive") recorder.stop();
    await stopped.catch(() => undefined);
    stream.getTracks().forEach((track) => track.stop());
    await audioCtx.close().catch(() => undefined);
    video.removeAttribute("src");
    video.load();
  }

  onProgress(1);
  const blob = new Blob(parts, { type: mime.mimeType.split(";")[0] });
  if (blob.size === 0) throw new Error("The recording came out empty. Keep this tab open while clips render.");
  return { blob, url: URL.createObjectURL(blob), extension: mime.extension, seconds: duration };
}
