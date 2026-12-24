"use client";

import { Download, Volume2, VolumeX } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { MotionBrief, MotionPackage, MotionVideo } from "@muse/shared";
import { mixSoundtrack, RenderCancelled, renderFilm, waitForFilm } from "../../lib/motion-render";
import { Button } from "../ui/Button";
import { Modal } from "../ui/Modal";

// ── Mini document icon (shared with CarouselResult) ────────────────────────────
function BriefFileIcon(): JSX.Element {
  return (
    <div className="brief-file-icon" aria-hidden="true">
      <div className="brief-file-icon__page">
        <div className="brief-file-icon__line brief-file-icon__line--dark" style={{ width: "55%" }} />
        <div className="brief-file-icon__line" style={{ width: "80%" }} />
        <div className="brief-file-icon__line" style={{ width: "65%" }} />
        <div className="brief-file-icon__line" style={{ width: "75%" }} />
        <div className="brief-file-icon__line" style={{ width: "50%" }} />
        <div className="brief-file-icon__line" style={{ width: "70%" }} />
      </div>
      <div className="brief-file-icon__badge">doc</div>
    </div>
  );
}

function previewConfig(motion: MotionPackage, index: number): string {
  const video = motion.videos[index];
  const image = motion.assets_to_fetch.find((asset) => asset.save_as === "assets/photo.jpg")?.url;
  const logo = motion.assets_to_fetch.find((asset) => asset.save_as === "assets/logo.png")?.url;
  const asset = (url: string | undefined): string | null =>
    url ? `/api/motion/asset?url=${encodeURIComponent(url)}` : null;
  const config = {
    ...video.config,
    image: video.config.image ? asset(image) : null,
    logo: video.config.logo ? asset(logo) : null
  };
  return `/motion-preview/${video.template}?format=${motion.format ?? "9x16"}&config=${encodeURIComponent(JSON.stringify(config))}`;
}

const TEMPLATE_NAMES: Record<MotionVideo["template"], string> = {
  reel: "Bold type",
  pop: "Playful",
  cine: "Cinematic",
  lore: "Story"
};

type RenderedVideo = { url: string; isMp4: boolean; fileName: string };
type Sound = { context: AudioContext; source: AudioBufferSourceNode; startedAt: number };

function fileName(video: MotionVideo, isMp4: boolean): string {
  const brand = video.config.brand.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "fezy";
  return `${brand}-video.${isMp4 ? "mp4" : "webm"}`;
}

/**
 * The film plays live on a canvas in the frame, and the same canvas is what gets
 * exported, so what you see is the file you get. Everything stays in the browser.
 */
function MotionPreview({ motion, index, video }: { motion: MotionPackage; index: number; video: MotionVideo }): JSX.Element {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const renderingRef = useRef(false);
  const mountedRef = useRef(true);
  const soundRef = useRef<Sound | null>(null);
  const [ready, setReady] = useState(false);
  const [rendering, setRendering] = useState(false);
  const [progress, setProgress] = useState(0);
  const [sound, setSound] = useState<"off" | "loading" | "on">("off");
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<RenderedVideo | null>(null);
  const src = previewConfig(motion, index);
  const landscape = motion.format === "16x9";

  const stopSound = useCallback(() => {
    const playing = soundRef.current;
    soundRef.current = null;
    if (playing) {
      playing.source.onended = null;
      void playing.context.close().catch(() => undefined);
    }
    if (mountedRef.current) setSound("off");
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopSound();
    };
  }, [stopSound]);

  // Loop the film silently while it's on screen. Frames of the 3D story are
  // expensive and share this page's thread, so each one is followed by a rest
  // at least as long as it took to draw: the chat stays smooth on slow machines.
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return undefined;
    let cancelled = false;
    let animation = 0;
    let visible = true;
    const watcher = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
    });
    watcher.observe(frame);

    void waitForFilm(frame)
      .then((film) => {
        if (cancelled) return;
        setReady(true);
        const startedAt = performance.now();
        let restUntil = 0;
        const tick = (now: number): void => {
          if (cancelled) return;
          animation = requestAnimationFrame(tick);
          if (renderingRef.current || !visible || now < restUntil) return;
          const playing = soundRef.current;
          const seconds = playing
            ? playing.context.currentTime - playing.startedAt
            : (now - startedAt) / 1000;
          const before = performance.now();
          film.seek(Math.max(0, seconds) % film.duration);
          const cost = performance.now() - before;
          restUntil = now + Math.max(playing ? 24 : 32, cost * (playing ? 1.4 : 2)) - 8;
        };
        animation = requestAnimationFrame(tick);
      })
      .catch(() => {
        // Exporting reports the problem in words; a still frame is fine until then.
      });

    return () => {
      cancelled = true;
      watcher.disconnect();
      cancelAnimationFrame(animation);
    };
  }, [src]);

  useEffect(
    () => () => {
      if (output) URL.revokeObjectURL(output.url);
    },
    [output]
  );

  const toggleSound = async (): Promise<void> => {
    if (sound === "on") return stopSound();
    if (sound === "loading" || !frameRef.current) return;
    setSound("loading");
    setError(null);
    // Created in the click itself, or the browser keeps it muted.
    const context = new AudioContext();
    try {
      const film = await waitForFilm(frameRef.current);
      const mixed = await mixSoundtrack(video.template, motion.voice?.lines ?? [], film.duration);
      if (!mountedRef.current) {
        void context.close();
        return;
      }
      const source = context.createBufferSource();
      source.buffer = mixed;
      source.connect(context.destination);
      source.onended = stopSound;
      await context.resume();
      source.start();
      soundRef.current = { context, source, startedAt: context.currentTime };
      setSound("on");
    } catch {
      void context.close().catch(() => undefined);
      if (!mountedRef.current) return;
      setSound("off");
      setError("The sound didn't load. Try again.");
    }
  };

  const render = async (): Promise<void> => {
    if (renderingRef.current || !frameRef.current) return;
    stopSound();
    setError(null);
    setProgress(0);
    setRendering(true);
    renderingRef.current = true;
    try {
      const film = await waitForFilm(frameRef.current);
      const soundtrack = await mixSoundtrack(video.template, motion.voice?.lines ?? [], film.duration);
      const blob = await renderFilm({
        film,
        soundtrack,
        onProgress: (percent) => mountedRef.current && setProgress(percent),
        isCancelled: () => !mountedRef.current
      });
      if (!mountedRef.current) return;
      const isMp4 = blob.type.includes("mp4");
      const url = URL.createObjectURL(blob);
      setOutput({ url, isMp4, fileName: fileName(video, isMp4) });
      // Save it straight away: that's what the button was pressed for.
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName(video, isMp4);
      link.click();
    } catch (cause) {
      if (cause instanceof RenderCancelled) return;
      if (mountedRef.current) setError(cause instanceof Error ? cause.message : "The video didn't export. Try again.");
    } finally {
      renderingRef.current = false;
      if (mountedRef.current) setRendering(false);
    }
  };

  return (
    <div className="motion-card" data-shape={landscape ? "landscape" : "vertical"}>
      <div className="motion-card__screen">
        <iframe
          ref={frameRef}
          loading="lazy"
          src={src}
          tabIndex={-1}
          title={`${video.config.brand} video preview`}
        />
        {ready ? null : <span className="motion-card__loading">Loading preview…</span>}
        <button
          aria-label={sound === "on" ? "Stop sound" : "Play from the start with sound"}
          aria-pressed={sound === "on"}
          className="motion-card__sound"
          disabled={rendering || !ready}
          onClick={() => void toggleSound()}
          type="button"
        >
          {sound === "on" ? <Volume2 size={15} /> : <VolumeX size={15} />}
          <span>{sound === "on" ? "Sound on" : sound === "loading" ? "Loading…" : "Play with sound"}</span>
        </button>
        {rendering ? (
          <div aria-label="Export progress" aria-valuemax={100} aria-valuemin={0} aria-valuenow={progress} className="motion-card__progress" role="progressbar">
            <span style={{ transform: `scaleX(${progress / 100})` }} />
          </div>
        ) : null}
      </div>
      <div className="motion-card__actions">
        {output ? (
          <a className="ui-btn ui-btn--primary ui-btn--sm" download={output.fileName} href={output.url}>
            <span className="ui-btn__content"><Download size={13} /> Download {output.isMp4 ? "MP4" : "WebM"} again</span>
          </a>
        ) : (
          /* `disabled`, not `loading`: the loading state hides the label, and the progress belongs there. */
          <Button size="sm" disabled={rendering} onClick={() => void render()}>
            <Download size={13} /> {rendering ? `Exporting ${progress}%` : "Download video"}
          </Button>
        )}
        <span className="chat-result__note">
          {rendering ? "This takes about half a minute." : `${landscape ? "1920 × 1080" : "1080 × 1920"}, with sound`}
        </span>
      </div>
      {error ? <p className="motion-card__error" role="alert">{error}</p> : null}
    </div>
  );
}

export function MotionBriefView({
  brief,
  // onApprove kept for API compat — CTA moved to agent follow-up message
  onApprove: _onApprove
}: {
  brief: MotionBrief;
  onApprove?: () => void;
}): JSX.Element {
  const [open, setOpen] = useState(false);

  return (
    <>
      <div
        className="brief-attachment"
        onClick={() => setOpen(true)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => e.key === "Enter" && setOpen(true)}
      >
        <div className="brief-attachment__icon">
          <BriefFileIcon />
        </div>
        <div className="brief-attachment__meta">
          <span className="brief-attachment__name">Brief</span>
          <span className="brief-attachment__sub">{TEMPLATE_NAMES[brief.template]} · {brief.format === "16x9" ? "landscape" : "vertical"}</span>
        </div>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Video brief">
            <div className="brief-modal__body">
              <dl className="carousel-brief">
                <div>
                  <dt>What it is</dt>
                  <dd>{brief.whatItIs}</dd>
                </div>
                <div>
                  <dt>Hook</dt>
                  <dd>{brief.hook}</dd>
                </div>
                <div>
                  <dt>Benefits</dt>
                  <dd>{brief.benefits.join(" · ") || "Fezy will write these"}</dd>
                </div>
                <div>
                  <dt>Stat</dt>
                  <dd>
                    {brief.stat ? `${brief.stat.value} ${brief.stat.label}` : "Fezy will pick one"}
                    {brief.stat?.sourceLine ? <small className="brief-modal__source">From the page: {brief.stat.sourceLine}</small> : null}
                  </dd>
                </div>
                <div>
                  <dt>Style</dt>
                  <dd>
                    {TEMPLATE_NAMES[brief.template]}, {brief.format === "16x9" ? "landscape 16:9" : "vertical 9:16"}
                  </dd>
                </div>
              </dl>
              {brief.note ? <p className="brief-modal__source">{brief.note}</p> : null}
            </div>
      </Modal>
    </>
  );
}

export function MotionView({ motion }: { motion: MotionPackage }): JSX.Element {
  return (
    <div className="chat-result">
      <div className="motion-cards">
        {motion.videos.map((video, index) => (
          <MotionPreview index={index} key={video.template} motion={motion} video={video} />
        ))}
      </div>
      {motion.notes.length ? (
        <ul className="carousel-notes">
          {motion.notes.map((note) => <li key={note}>{note}</li>)}
        </ul>
      ) : null}
    </div>
  );
}
