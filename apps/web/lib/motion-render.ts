import type { MotionTemplateId, MotionVoiceLine } from "@muse/shared";

/**
 * Plays and exports the motion films. A film is a deterministic canvas: seek(t)
 * paints the frame at t seconds. That lets an export step through frame by frame
 * at whatever speed the machine manages, so the file never stutters even when
 * the preview does.
 */

export type FilmWindow = Window & {
  filmReady?: boolean;
  DURATION?: number;
  seek?: (seconds: number) => void;
};

export type Film = { seek: (seconds: number) => void; canvas: HTMLCanvasElement; duration: number };

const SAMPLE_RATE = 48_000;
const EXPORT_FPS = 30;
const VIDEO_BITRATE = 12_000_000;
/** How far the music drops while the narrator speaks. */
const DUCKED = 0.3;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export async function waitForFilm(frame: HTMLIFrameElement): Promise<Film> {
  const deadline = performance.now() + 20_000;
  while (performance.now() < deadline) {
    const film = frame.contentWindow as FilmWindow | null;
    // The canvas belongs to the iframe's realm, so `instanceof HTMLCanvasElement`
    // (this window's constructor) is always false. Check the tag instead.
    const canvas = frame.contentDocument?.querySelector("canvas");
    if (film?.filmReady && typeof film.seek === "function" && canvas?.tagName === "CANVAS") {
      return {
        seek: film.seek,
        canvas: canvas as HTMLCanvasElement,
        duration: Math.max(1, Number(film.DURATION) || 15)
      };
    }
    await wait(80);
  }
  throw new Error("The video didn't finish loading. Try again.");
}

function bytesOf(dataUrl: string): ArrayBuffer {
  const binary = atob(dataUrl.slice(dataUrl.indexOf(",") + 1));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

/** The template's music with the narration on top, mixed once and used by both the preview and the export. */
export async function mixSoundtrack(
  template: MotionTemplateId,
  voice: readonly MotionVoiceLine[],
  duration: number
): Promise<AudioBuffer> {
  const mix = new OfflineAudioContext(2, Math.ceil(duration * SAMPLE_RATE), SAMPLE_RATE);
  const response = await fetch(`/motion-preview/${template}/audio/mix.wav`);
  if (!response.ok) throw new Error("The soundtrack didn't load. Try again.");
  const music = mix.createBufferSource();
  music.buffer = await mix.decodeAudioData(await response.arrayBuffer());
  const level = mix.createGain();
  music.connect(level).connect(mix.destination);
  music.start(0);

  const lines = voice.filter((line) => line.audio && line.at < duration).sort((a, b) => a.at - b.at);
  const clips = await Promise.all(lines.map((line) => mix.decodeAudioData(bytesOf(line.audio)).catch(() => null)));
  lines.forEach((line, i) => {
    const clip = clips[i];
    if (!clip) return;
    // A line stops where the next one starts, so the narrator never talks over themself.
    const next = lines[i + 1]?.at ?? duration;
    const end = Math.min(line.at + clip.duration, next - 0.05, duration);
    if (end <= line.at) return;
    const speech = mix.createBufferSource();
    speech.buffer = clip;
    const fade = mix.createGain();
    fade.gain.setValueAtTime(1, Math.max(line.at, end - 0.04));
    fade.gain.linearRampToValueAtTime(0, end);
    speech.connect(fade).connect(mix.destination);
    speech.start(line.at, 0, end - line.at);
    level.gain.setTargetAtTime(DUCKED, line.at, 0.04);
    if (next - end > 0.35) level.gain.setTargetAtTime(1, end, 0.12);
  });
  return mix.startRendering();
}

/** Lets the page breathe between frames. Unlike a timer, it isn't slowed down in a background tab. */
function nextTurn(): Promise<void> {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      channel.port1.close();
      resolve();
    };
    channel.port2.postMessage(null);
  });
}

type RenderOptions = {
  film: Film;
  soundtrack: AudioBuffer;
  onProgress: (percent: number) => void;
  isCancelled: () => boolean;
};

export class RenderCancelled extends Error {}

/** Encodes every frame in turn. Null when this browser has no suitable encoder. */
async function renderFrames({ film, soundtrack, onProgress, isCancelled }: RenderOptions): Promise<Blob | null> {
  if (typeof VideoEncoder === "undefined" || typeof AudioEncoder === "undefined") return null;
  const media = await import("mediabunny");
  const { width, height } = film.canvas;
  const size = { width, height, bitrate: VIDEO_BITRATE };
  const h264 = await media.canEncodeVideo("avc", size);
  const videoCodec = h264 ? "avc" : await media.getFirstEncodableVideoCodec(["vp9", "vp8"], size);
  const audioCodec = await media.getFirstEncodableAudioCodec(h264 ? ["aac", "opus"] : ["opus"], {
    numberOfChannels: 2,
    sampleRate: SAMPLE_RATE,
    bitrate: 192_000
  });
  if (!videoCodec || !audioCodec) return null;

  // Frames are copied to a canvas of this window: the film's own belongs to the iframe.
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) return null;

  const target = new media.BufferTarget();
  const output = new media.Output({
    format: h264 ? new media.Mp4OutputFormat({ fastStart: "in-memory" }) : new media.WebMOutputFormat(),
    target
  });
  const video = new media.CanvasSource(canvas, { codec: videoCodec, bitrate: VIDEO_BITRATE, keyFrameInterval: 1 });
  const audio = new media.AudioBufferSource({ codec: audioCodec, bitrate: 192_000 });
  output.addVideoTrack(video, { frameRate: EXPORT_FPS });
  output.addAudioTrack(audio);

  try {
    await output.start();
    await audio.add(soundtrack);
    audio.close();
    const frames = Math.round(film.duration * EXPORT_FPS);
    for (let i = 0; i < frames; i += 1) {
      if (isCancelled()) throw new RenderCancelled();
      film.seek(i / EXPORT_FPS);
      context.drawImage(film.canvas, 0, 0);
      await video.add(i / EXPORT_FPS, 1 / EXPORT_FPS);
      onProgress(Math.floor(((i + 1) / frames) * 99));
      await nextTurn();
    }
    video.close();
    await output.finalize();
  } catch (error) {
    if (output.state !== "finalized") await output.cancel().catch(() => undefined);
    throw error;
  }
  if (!target.buffer) throw new Error("The video came out empty. Try again.");
  return new Blob([target.buffer], { type: h264 ? "video/mp4" : "video/webm" });
}

function recorderOptions(): MediaRecorderOptions {
  const mimeType = [
    "video/mp4;codecs=avc1.640028,mp4a.40.2",
    "video/mp4",
    "video/webm;codecs=vp9,opus",
    "video/webm"
  ].find((type) => MediaRecorder.isTypeSupported(type));
  return { ...(mimeType ? { mimeType } : {}), videoBitsPerSecond: VIDEO_BITRATE };
}

/** For browsers without a frame encoder: plays the film once and records it. Needs the tab in front. */
async function recordPlayback({ film, soundtrack, onProgress, isCancelled }: RenderOptions): Promise<Blob> {
  if (typeof MediaRecorder === "undefined" || typeof film.canvas.captureStream !== "function") {
    throw new Error("This browser can't export video. Open Fezy in a current version of Chrome, Edge, Safari or Firefox.");
  }
  const context = new AudioContext();
  const stream = film.canvas.captureStream(EXPORT_FPS);
  try {
    const destination = context.createMediaStreamDestination();
    const source = context.createBufferSource();
    source.buffer = soundtrack;
    source.connect(destination);
    destination.stream.getAudioTracks().forEach((track) => stream.addTrack(track));

    const recorder = new MediaRecorder(stream, recorderOptions());
    const chunks: BlobPart[] = [];
    const finished = new Promise<Blob>((resolve, reject) => {
      recorder.addEventListener("dataavailable", (event) => event.data.size && chunks.push(event.data));
      recorder.addEventListener("error", () => reject(new Error("This browser couldn't encode the video.")));
      recorder.addEventListener("stop", () => resolve(new Blob(chunks, { type: recorder.mimeType || "video/webm" })));
    });

    film.seek(0);
    await context.resume();
    recorder.start();
    const startedAt = context.currentTime;
    source.start(startedAt);
    await new Promise<void>((resolve, reject) => {
      const draw = (): void => {
        if (isCancelled()) return reject(new RenderCancelled());
        // The audio clock is the film clock, so picture and sound can't drift apart.
        if (document.hidden && context.state === "running") {
          recorder.pause();
          void context.suspend();
        } else if (!document.hidden && context.state === "suspended") {
          recorder.resume();
          void context.resume();
        }
        const at = context.currentTime - startedAt;
        if (at >= film.duration) return resolve();
        film.seek(at);
        onProgress(Math.floor((at / film.duration) * 99));
        window.setTimeout(draw, 1000 / EXPORT_FPS);
      };
      draw();
    });
    recorder.stop();
    const blob = await finished;
    if (!blob.size) throw new Error("The video came out empty. Try again.");
    return blob;
  } finally {
    stream.getTracks().forEach((track) => track.stop());
    void context.close().catch(() => undefined);
  }
}

export async function renderFilm(options: RenderOptions): Promise<Blob> {
  let blob: Blob | null = null;
  try {
    blob = await renderFrames(options);
  } catch (error) {
    if (error instanceof RenderCancelled) throw error;
    console.error("Frame-by-frame export failed; recording playback instead.", error);
  }
  return blob ?? recordPlayback(options);
}
