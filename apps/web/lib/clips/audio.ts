"use client";

import { CLIP_LIMITS } from "@muse/shared";
import type { FFmpeg } from "@ffmpeg/ffmpeg";

/**
 * Reads the audio out of the user's video, in their browser, with ffmpeg.wasm.
 *
 * The file is mounted read-only (WORKERFS), so a multi-gigabyte stream
 * recording is streamed through, never copied into memory. Out come small
 * 16 kHz mono mp3 chunks (~2 MB per 10 minutes) — small enough to send to
 * the transcription route — and a per-second loudness curve.
 */

const CORE_BASE = "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm";
/** @ffmpeg/ffmpeg's browser build, copied by scripts/vendor-ffmpeg.mjs. */
const FFMPEG_MODULE = "/vendor/ffmpeg/index.js";

type FFmpegModule = typeof import("@ffmpeg/ffmpeg");

let loading: Promise<{ ffmpeg: FFmpeg; FFFSType: FFmpegModule["FFFSType"] }> | null = null;

/** Fetches a cross-origin script into a same-origin blob: URL (what @ffmpeg/util's toBlobURL does). */
async function toBlobURL(url: string, type: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Couldn't download the video tools (${response.status}).`);
  return URL.createObjectURL(new Blob([await response.arrayBuffer()], { type }));
}

async function getFFmpeg(): Promise<{ ffmpeg: FFmpeg; FFFSType: FFmpegModule["FFFSType"] }> {
  if (!loading) {
    loading = (async () => {
      // Loaded at runtime, not bundled: its module Worker must be same-origin
      // and the bundler can't follow how the package creates it.
      const mod = (await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ FFMPEG_MODULE)) as FFmpegModule;
      const ffmpeg = new mod.FFmpeg();
      await ffmpeg.load({
        coreURL: await toBlobURL(`${CORE_BASE}/ffmpeg-core.js`, "text/javascript"),
        wasmURL: await toBlobURL(`${CORE_BASE}/ffmpeg-core.wasm`, "application/wasm")
      });
      return { ffmpeg, FFFSType: mod.FFFSType };
    })().catch((error) => {
      loading = null;
      throw error;
    });
  }
  return loading;
}

/** Starts the ~30 MB ffmpeg download early (on file drop, say). */
export function preloadAudioTools(): void {
  void getFFmpeg().catch(() => undefined);
}

export type AudioChunk = { blob: Blob; offset: number };

export type ExtractedAudio = {
  chunks: AudioChunk[];
  /** Loudness per second (dB), from `offset` 0 of the range. */
  levels: number[];
};

/**
 * @param duration the video's (or range's) length in seconds, for progress.
 * @param range    only read this part of the video (hand-picked clips).
 */
export async function extractAudio(
  file: File,
  duration: number,
  onProgress: (fraction: number) => void,
  range?: { start: number; end: number }
): Promise<ExtractedAudio> {
  const { ffmpeg, FFFSType } = await getFFmpeg();
  const mount = `/in-${Date.now()}`;
  const out = `/out-${Date.now()}`;

  const total = range ? range.end - range.start : duration;
  const onLog = ({ message }: { message: string }) => {
    const m = message.match(/time=(\d+):(\d+):(\d+(?:\.\d+)?)/);
    if (m && total > 0) {
      const t = Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
      onProgress(Math.min(0.99, t / total));
    }
  };
  ffmpeg.on("log", onLog);

  await ffmpeg.createDir(mount);
  await ffmpeg.createDir(out);
  try {
    await ffmpeg.mount(FFFSType.WORKERFS, { files: [file] }, mount);

    const args = [
      ...(range ? ["-ss", String(range.start), "-t", String(range.end - range.start)] : []),
      "-i",
      `${mount}/${file.name}`,
      "-map",
      "0:a:0",
      "-vn",
      "-ac",
      "1",
      "-ar",
      "16000",
      "-c:a",
      "libmp3lame",
      "-b:a",
      "24k",
      "-f",
      "segment",
      "-segment_time",
      String(CLIP_LIMITS.chunkSeconds),
      "-reset_timestamps",
      "1",
      `${out}/a%03d.mp3`
    ];
    const code = await ffmpeg.exec(args);
    if (code !== 0) {
      throw new Error("Couldn't read the audio from that video. Is it a video file with sound?");
    }

    const names = (await ffmpeg.listDir(out))
      .filter((e) => !e.isDir && e.name.endsWith(".mp3"))
      .map((e) => e.name)
      .sort();
    if (names.length === 0) throw new Error("That video doesn't seem to have any audio.");

    const chunks: AudioChunk[] = [];
    for (const [i, name] of names.entries()) {
      const data = (await ffmpeg.readFile(`${out}/${name}`)) as Uint8Array;
      await ffmpeg.deleteFile(`${out}/${name}`);
      chunks.push({
        blob: new Blob([data.slice().buffer], { type: "audio/mpeg" }),
        offset: (range?.start ?? 0) + i * CLIP_LIMITS.chunkSeconds
      });
    }
    onProgress(1);

    const levels = await loudness(chunks);
    return { chunks, levels };
  } finally {
    ffmpeg.off("log", onLog);
    await ffmpeg.unmount(mount).catch(() => undefined);
    await ffmpeg.deleteDir(mount).catch(() => undefined);
    await ffmpeg.deleteDir(out).catch(() => undefined);
  }
}

/** Per-second RMS loudness (dB) across the chunks, in order. */
async function loudness(chunks: AudioChunk[]): Promise<number[]> {
  const levels: number[] = [];
  for (const chunk of chunks) {
    const ctx = new OfflineAudioContext(1, 1, 16000);
    let samples: Float32Array;
    try {
      const decoded = await ctx.decodeAudioData(await chunk.blob.arrayBuffer());
      samples = decoded.getChannelData(0);
    } catch {
      // Loudness is a bonus signal; a chunk that won't decode just adds none.
      const seconds = CLIP_LIMITS.chunkSeconds;
      for (let i = 0; i < seconds; i++) levels.push(-60);
      continue;
    }
    const rate = 16000;
    for (let i = 0; i < samples.length; i += rate) {
      let sum = 0;
      const end = Math.min(samples.length, i + rate);
      for (let j = i; j < end; j++) sum += samples[j] * samples[j];
      const rms = Math.sqrt(sum / Math.max(1, end - i));
      levels.push(rms > 0 ? Math.max(-90, 20 * Math.log10(rms)) : -90);
    }
  }
  return levels;
}
