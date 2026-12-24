"use client";

import { Gamepad2, Scissors, Video } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { CLIP_STYLES, type ClipStyle } from "@muse/shared";
import { drawLayoutPreview, type ClipLayout, type Rect } from "../../lib/clips/render";
import { lastCam, lastStyle, rememberCam, rememberStyle } from "../../lib/clips/store";
import { Button } from "../ui/Button";

/**
 * The step between choosing a video and cutting it: pick one of richy's
 * layouts, previewed on a frame of the user's own video. Facecam asks where
 * the webcam is (a box to drag), gameplay asks for the video to play below.
 */

export type ClipSetupChoice = { style: ClipStyle; cam: Rect; background: File | null };

const STYLE_COPY: Record<ClipStyle, { label: string; hint: string }> = {
  stacked: { label: "Stacked", hint: "Whole video, blurred behind" },
  crop: { label: "Full screen", hint: "Middle of the video, cropped" },
  facecam: { label: "Facecam + gameplay", hint: "Your cam on top" },
  gameplay: { label: "Clip + gameplay", hint: "Filler gameplay below" }
};

const DEFAULT_CAM: Rect = { x: 0.02, y: 0.6, w: 0.27, h: 0.36 };
const MIN_CAM = 0.06;

function layoutFor(style: ClipStyle, cam: Rect): ClipLayout {
  if (style === "facecam") return { style, cam };
  if (style === "gameplay") return { style, background: "" };
  return { style };
}

function isStyle(value: string | null | undefined): value is ClipStyle {
  return Boolean(value && (CLIP_STYLES as readonly string[]).includes(value));
}

/** A paused video element at a representative frame, ready to draw. */
function useFrame(file: File): { video: HTMLVideoElement | null; error: string | null } {
  const [video, setVideo] = useState<HTMLVideoElement | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const el = document.createElement("video");
    el.muted = true;
    el.playsInline = true;
    el.preload = "auto";
    let cancelled = false;
    el.onerror = () => {
      if (!cancelled) setError("Your browser can't open that video. MP4 (H.264) works best — OBS can remux MKV to MP4.");
    };
    el.onloadedmetadata = () => {
      // Recorded WebM may report no length; any early frame will do then.
      const duration = Number.isFinite(el.duration) ? el.duration : 20;
      el.currentTime = Math.min(duration * 0.3, 90);
    };
    el.onseeked = () => {
      if (!cancelled) setVideo(el);
    };
    el.src = url;
    return () => {
      cancelled = true;
      el.removeAttribute("src");
      el.load();
      URL.revokeObjectURL(url);
    };
  }, [file]);

  return { video, error };
}

function useBackground(file: File | null): HTMLVideoElement | null {
  const [video, setVideo] = useState<HTMLVideoElement | null>(null);
  useEffect(() => {
    setVideo(null);
    if (!file) return;
    const url = URL.createObjectURL(file);
    const el = document.createElement("video");
    el.muted = true;
    el.preload = "auto";
    el.onloadedmetadata = () => {
      el.currentTime = Math.min(Number.isFinite(el.duration) ? el.duration * 0.3 : 5, 60);
    };
    el.onseeked = () => setVideo(el);
    el.src = url;
    return () => {
      el.removeAttribute("src");
      el.load();
      URL.revokeObjectURL(url);
    };
  }, [file]);
  return video;
}

function StyleTile({
  style,
  selected,
  video,
  cam,
  background,
  onSelect
}: {
  style: ClipStyle;
  selected: boolean;
  video: HTMLVideoElement | null;
  cam: Rect;
  background: HTMLVideoElement | null;
  onSelect: () => void;
}): JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (video && canvasRef.current) drawLayoutPreview(canvasRef.current, video, layoutFor(style, cam), background);
  }, [video, style, cam, background]);

  return (
    <button
      aria-pressed={selected}
      className={`clipper-style${selected ? " is-selected" : ""}`}
      onClick={onSelect}
      type="button"
    >
      <canvas className="clipper-style__preview" height={192} ref={canvasRef} width={108} />
      <b>{STYLE_COPY[style].label}</b>
      <span>{STYLE_COPY[style].hint}</span>
    </button>
  );
}

/** A frame of the video with a box the user drags over their webcam. */
function CamPicker({ video, cam, onChange }: { video: HTMLVideoElement; cam: Rect; onChange: (cam: Rect) => void }): JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ mode: "move" | "resize"; x: number; y: number; start: Rect } | null>(null);
  const aspect = (video.videoWidth || 16) / (video.videoHeight || 9);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    canvas.width = 640;
    canvas.height = Math.round(640 / aspect);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  }, [video, aspect]);

  const onPointerDown = (mode: "move" | "resize") => (event: ReactPointerEvent) => {
    event.preventDefault();
    event.stopPropagation();
    (event.target as Element).setPointerCapture(event.pointerId);
    drag.current = { mode, x: event.clientX, y: event.clientY, start: cam };
  };

  const onPointerMove = useCallback(
    (event: ReactPointerEvent) => {
      const d = drag.current;
      const frame = frameRef.current?.getBoundingClientRect();
      if (!d || !frame) return;
      const dx = (event.clientX - d.x) / frame.width;
      const dy = (event.clientY - d.y) / frame.height;
      const s = d.start;
      if (d.mode === "move") {
        onChange({
          ...s,
          x: Math.min(1 - s.w, Math.max(0, s.x + dx)),
          y: Math.min(1 - s.h, Math.max(0, s.y + dy))
        });
      } else {
        onChange({
          ...s,
          w: Math.min(1 - s.x, Math.max(MIN_CAM, s.w + dx)),
          h: Math.min(1 - s.y, Math.max(MIN_CAM, s.h + dy))
        });
      }
    },
    [onChange]
  );

  const onPointerUp = () => {
    drag.current = null;
  };

  return (
    <div className="clipper-cam">
      <p className="clipper-note">Drag the box over your webcam. Pull the corner to resize it.</p>
      <div className="clipper-cam__frame" ref={frameRef} style={{ aspectRatio: String(aspect) }}>
        <canvas ref={canvasRef} />
        <div
          aria-label="Webcam area"
          className="clipper-cam__box"
          onPointerDown={onPointerDown("move")}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          role="presentation"
          style={{
            left: `${cam.x * 100}%`,
            top: `${cam.y * 100}%`,
            width: `${cam.w * 100}%`,
            height: `${cam.h * 100}%`
          }}
        >
          <span>Webcam</span>
          <i
            className="clipper-cam__handle"
            onPointerDown={onPointerDown("resize")}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
          />
        </div>
      </div>
    </div>
  );
}

export function ClipSetup({
  file,
  initialStyle,
  clipCount,
  onStart,
  onCancel
}: {
  file: File;
  initialStyle?: ClipStyle;
  clipCount: number;
  onStart: (choice: ClipSetupChoice) => void;
  onCancel: () => void;
}): JSX.Element {
  const remembered = lastStyle();
  const [style, setStyle] = useState<ClipStyle>(initialStyle ?? (isStyle(remembered) ? remembered : "stacked"));
  const [cam, setCam] = useState<Rect>(() => lastCam() ?? DEFAULT_CAM);
  const [backgroundFile, setBackgroundFile] = useState<File | null>(null);
  const backgroundInput = useRef<HTMLInputElement>(null);
  const { video, error } = useFrame(file);
  const background = useBackground(backgroundFile);

  const ready = style !== "gameplay" || backgroundFile !== null;

  return (
    <div className="clipper-setup">
      <p className="clipper-file-name">
        <Video size={13} /> {file.name}
      </p>
      {error ? <p className="imessage-card-error clipper-error">{error}</p> : null}

      <p className="clipper-setup__ask">How should the clips look?</p>
      <div className="clipper-styles" role="group" aria-label="Clip layout">
        {CLIP_STYLES.map((s) => (
          <StyleTile
            background={background}
            cam={cam}
            key={s}
            onSelect={() => setStyle(s)}
            selected={style === s}
            style={s}
            video={video}
          />
        ))}
      </div>

      {style === "facecam" && video ? <CamPicker cam={cam} onChange={setCam} video={video} /> : null}

      {style === "gameplay" ? (
        <div className="clipper-gameplay">
          <Button onClick={() => backgroundInput.current?.click()} size="sm" variant="secondary">
            <Gamepad2 size={14} /> {backgroundFile ? "Change gameplay video" : "Choose a gameplay video"}
          </Button>
          <span className="clipper-note">
            {backgroundFile ? backgroundFile.name : "Plays muted under each clip. Use footage you have the rights to."}
          </span>
          <input
            accept="video/*"
            className="clipper-file"
            onChange={(e) => {
              setBackgroundFile(e.target.files?.[0] ?? null);
              e.target.value = "";
            }}
            ref={backgroundInput}
            type="file"
          />
        </div>
      ) : null}

      <div className="clipper-actions clipper-actions--split">
        <Button onClick={onCancel} size="sm" variant="ghost">
          Different video
        </Button>
        <Button
          disabled={!ready || Boolean(error)}
          onClick={() => {
            rememberStyle(style);
            if (style === "facecam") rememberCam(cam);
            onStart({ style, cam, background: backgroundFile });
          }}
          size="sm"
        >
          <Scissors size={14} /> {clipCount === 1 ? "Cut the clip" : `Find ${clipCount} clips`}
        </Button>
      </div>
    </div>
  );
}
