"use client";

import { Check, Download, Film, Scissors, Upload } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type DragEvent } from "react";
import { formatTimestamp, type ClipJobRequest } from "@muse/shared";
import { preloadAudioTools } from "../../lib/clips/audio";
import { analyzeVideo } from "../../lib/clips/pipeline";
import { renderClip, type ClipLayout } from "../../lib/clips/render";
import {
  getJobState,
  hasSavedAnalysis,
  loadAnalysis,
  saveAnalysis,
  setJobState,
  subscribeJob,
  takeHandoffFile,
  type ClipJobState,
  type ClipOutput,
  type WorkStage
} from "../../lib/clips/store";
import { createZip } from "../../lib/zip";
import { Button } from "../ui/Button";
import { ClipSetup, type ClipSetupChoice } from "./ClipSetup";

/**
 * The Clipping card in chat. Waits for the video, asks how the clips should
 * look, then shows each stage — reading the audio, listening, finding
 * moments, cutting — and the clips as they come out. The video never leaves
 * the user's computer.
 */

function videoDuration(url: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.preload = "metadata";
    video.muted = true;
    video.onerror = () =>
      reject(new Error("Your browser can't open that video. MP4 (H.264) works best — OBS can remux MKV to MP4."));
    video.onloadedmetadata = () => {
      if (Number.isFinite(video.duration)) return resolve(video.duration);
      // Recorded WebM often has no length in its header until the player
      // seeks to the end and finds it.
      video.ontimeupdate = () => {
        video.ontimeupdate = null;
        resolve(video.duration);
      };
      video.currentTime = Number.MAX_SAFE_INTEGER;
    };
    video.src = url;
  });
}

function slug(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "clip"
  );
}

async function runJob(key: string, file: File, job: ClipJobRequest, choice: ClipSetupChoice): Promise<void> {
  const fileName = file.name;
  const source = URL.createObjectURL(file);
  const backgroundUrl = choice.style === "gameplay" && choice.background ? URL.createObjectURL(choice.background) : null;
  const layout: ClipLayout =
    choice.style === "facecam"
      ? { style: "facecam", cam: choice.cam }
      : choice.style === "gameplay" && backgroundUrl
        ? { style: "gameplay", background: backgroundUrl }
        : { style: choice.style === "gameplay" ? "stacked" : choice.style };
  const set = (stage: WorkStage, clips: ClipOutput[] = []) =>
    setJobState(key, { status: "working", fileName, stage, clips });

  try {
    set({ stage: "reading", progress: 0 });
    const duration = await videoDuration(source);
    if (!Number.isFinite(duration) || duration <= 0) throw new Error("Couldn't tell how long that video is.");

    const analysis = loadAnalysis(key, file) ?? (await analyzeVideo(file, duration, job, (stage) => set(stage)));
    saveAnalysis(key, file, analysis.moments, analysis.words);

    const clips: ClipOutput[] = analysis.moments.map((moment) => ({ moment }));
    for (const [index, clip] of clips.entries()) {
      set({ stage: "cutting", index, total: clips.length, progress: 0 }, [...clips]);
      try {
        clip.rendered = await renderClip(
          source,
          clip.moment,
          analysis.words,
          { title: job.mode === "auto" || Boolean(job.title), captions: true, layout },
          (progress) => set({ stage: "cutting", index, total: clips.length, progress }, [...clips])
        );
      } catch (error) {
        clip.error = error instanceof Error ? error.message : "Couldn't cut this one.";
      }
    }
    setJobState(key, { status: "done", fileName, clips });
  } catch (error) {
    setJobState(key, {
      status: "error",
      fileName,
      message: error instanceof Error ? error.message : "Something went wrong."
    });
  } finally {
    // Renders are done with the source; the clips keep their own URLs.
    URL.revokeObjectURL(source);
    if (backgroundUrl) URL.revokeObjectURL(backgroundUrl);
  }
}

function useJob(key: string): ClipJobState {
  return useSyncExternalStore(
    useCallback((fn) => subscribeJob(key, fn), [key]),
    () => getJobState(key),
    () => getJobState(key)
  );
}

function summary(job: ClipJobRequest): string {
  if (job.mode === "range" && job.start !== undefined && job.end !== undefined) {
    return `${formatTimestamp(job.start)} → ${formatTimestamp(job.end)}`;
  }
  const parts = [`${job.count} clip${job.count === 1 ? "" : "s"}`];
  if (job.length) parts.push(`~${job.length}s each`);
  if (job.focus) parts.push(job.focus);
  return parts.join(" · ");
}

const STEPS = [
  { id: "reading", label: "Reading the audio" },
  { id: "listening", label: "Listening" },
  { id: "finding", label: "Finding the best moments" },
  { id: "cutting", label: "Cutting the clips" }
] as const;

function stepIndex(stage: WorkStage): number {
  if (stage.stage === "picking") return 2;
  return STEPS.findIndex((s) => s.id === stage.stage);
}

function stepDetail(stage: WorkStage, step: (typeof STEPS)[number]["id"]): string | null {
  if (stage.stage !== step) return null;
  if (stage.stage === "reading") return `${Math.round(stage.progress * 100)}%`;
  if (stage.stage === "listening" || stage.stage === "finding") return `${stage.done}/${stage.total}`;
  if (stage.stage === "cutting") return `${stage.index + 1} of ${stage.total}`;
  return null;
}

function Progress({ stage, range }: { stage: WorkStage; range: boolean }): JSX.Element {
  const current = stepIndex(stage);
  const steps = range ? STEPS.filter((s) => s.id !== "finding") : STEPS;
  return (
    <ol className="clipper-steps">
      {steps.map((step) => {
        const index = STEPS.findIndex((s) => s.id === step.id);
        const state = index < current ? "done" : index === current ? "active" : "todo";
        const detail = stepDetail(stage, step.id);
        const fraction =
          state === "active"
            ? stage.stage === "reading"
              ? stage.progress
              : stage.stage === "cutting"
                ? (stage.index + stage.progress) / stage.total
                : stage.stage === "listening" || stage.stage === "finding"
                  ? stage.done / Math.max(1, stage.total)
                  : null
            : null;
        return (
          <li className={`clipper-step clipper-step--${state}`} key={step.id}>
            <span className="clipper-step__dot" aria-hidden="true">
              {state === "done" ? <Check size={11} strokeWidth={3} /> : null}
            </span>
            <span className="clipper-step__label">{step.label}</span>
            {detail ? <span className="clipper-step__detail">{detail}</span> : null}
            {fraction !== null ? (
              <span className="clipper-step__bar" aria-hidden="true">
                <i style={{ transform: `scaleX(${Math.max(0.02, fraction)})` }} />
              </span>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

function ClipCard({ clip, cutting }: { clip: ClipOutput; cutting?: number }): JSX.Element {
  const { moment, rendered, error } = clip;
  const length = Math.round(moment.end - moment.start);
  return (
    <figure className="clipper-clip">
      <div className="clipper-clip__frame">
        {rendered ? (
          <video controls playsInline preload="metadata" src={`${rendered.url}#t=0.1`} />
        ) : (
          <div className="clipper-clip__placeholder">
            {error ? (
              <span>{error}</span>
            ) : (
              <>
                <Film size={20} />
                {cutting !== undefined ? <span>{Math.round(cutting * 100)}%</span> : <span>Up next</span>}
              </>
            )}
          </div>
        )}
      </div>
      <figcaption>
        <b>{moment.title || `Clip ${moment.rank}`}</b>
        <span className="clipper-clip__meta">
          {length}s · from {formatTimestamp(moment.start)}
          {moment.category !== "other" ? ` · ${moment.category}` : ""}
        </span>
        {moment.reason ? <span className="clipper-clip__reason">{moment.reason}</span> : null}
        {rendered ? (
          <a
            className="clipper-clip__download"
            download={`${String(moment.rank).padStart(2, "0")}-${slug(moment.title)}.${rendered.extension}`}
            href={rendered.url}
          >
            <Download size={13} /> Download
          </a>
        ) : null}
      </figcaption>
    </figure>
  );
}

async function downloadAll(clips: ClipOutput[]): Promise<void> {
  const entries = await Promise.all(
    clips
      .filter((c) => c.rendered)
      .map(async (c) => ({
        name: `${String(c.moment.rank).padStart(2, "0")}-${slug(c.moment.title)}.${c.rendered!.extension}`,
        data: new Uint8Array(await c.rendered!.blob.arrayBuffer())
      }))
  );
  const zip = createZip(entries);
  const url = URL.createObjectURL(new Blob([zip.slice().buffer], { type: "application/zip" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "fezy-clips.zip";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function ClipStudio({ job, fallbackKey }: { job: ClipJobRequest; fallbackKey: string }): JSX.Element {
  const key = job.jobId ?? fallbackKey;
  const state = useJob(key);
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [zipping, setZipping] = useState(false);
  const savedBefore = state.status === "waiting" && hasSavedAnalysis(key);

  const start = useCallback(
    (file: File | undefined | null) => {
      if (!file) return;
      if (!file.type.startsWith("video/") && !/\.(mp4|mov|m4v|webm|mkv)$/i.test(file.name)) {
        setJobState(key, { status: "error", fileName: file.name, message: "That isn't a video file." });
        return;
      }
      const current = getJobState(key);
      if (current.status === "working") return;
      preloadAudioTools();
      setJobState(key, { status: "setup", file });
    },
    [job, key]
  );

  // A video sent with the message that started this job; pick it up once,
  // when the card first appears (not on later re-renders of older cards).
  const startRef = useRef(start);
  startRef.current = start;
  useEffect(() => {
    if (getJobState(key).status !== "waiting") return;
    const file = takeHandoffFile();
    if (file) startRef.current(file);
    else preloadAudioTools();
  }, [key]);

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setDragging(false);
    start(event.dataTransfer.files?.[0]);
  };

  const picker = (
    <input
      accept="video/*,.mkv"
      className="clipper-file"
      onChange={(e) => {
        start(e.target.files?.[0]);
        e.target.value = "";
      }}
      ref={inputRef}
      type="file"
    />
  );

  return (
    <div className="chat-result clipper">
      <p className="chat-result__note clipper-head">
        <Scissors size={13} />
        <span>Clipping</span>
        <span className="clipper-head__summary">{summary(job)}</span>
      </p>

      {state.status === "waiting" || state.status === "error" ? (
        <>
          {state.status === "error" ? (
            <p className="imessage-card-error clipper-error">{state.message}</p>
          ) : null}
          <div
            className={`clipper-drop${dragging ? " is-dragging" : ""}`}
            onClick={() => inputRef.current?.click()}
            onDragLeave={() => setDragging(false)}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDrop={onDrop}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") inputRef.current?.click();
            }}
            role="button"
            tabIndex={0}
          >
            <Upload size={20} />
            <b>{state.status === "error" ? "Try another video" : "Drop your video here"}</b>
            <span>or click to choose one. MP4 works best.</span>
            {picker}
          </div>
          {job.link ? (
            <p className="clipper-note">
              I can&rsquo;t pull videos from links yet. Download it first (Twitch: Creator Dashboard → Content →
              Video Producer → Download, YouTube: Studio → Content → Download) and drop the file here.
            </p>
          ) : null}
          {savedBefore ? (
            <p className="clipper-note">Drop the same video again to get these clips back without waiting.</p>
          ) : (
            <p className="clipper-note">Your video stays on your computer. Fezy only sends the audio to find the moments.</p>
          )}
        </>
      ) : null}

      {state.status === "setup" ? (
        <ClipSetup
          clipCount={job.mode === "range" ? 1 : job.count}
          file={state.file}
          initialStyle={job.style}
          onCancel={() => setJobState(key, { status: "waiting" })}
          onStart={(choice) => void runJob(key, state.file, job, choice)}
        />
      ) : null}

      {state.status === "working" ? (
        <>
          <p className="clipper-file-name">{state.fileName}</p>
          <Progress range={job.mode === "range"} stage={state.stage} />
          {state.stage.stage === "cutting" ? (
            <>
              <p className="clipper-note">Keep this tab open while the clips render. Each one takes about as long as it plays.</p>
              <div className="clipper-grid">
                {state.clips.map((clip, i) => (
                  <ClipCard
                    clip={clip}
                    cutting={state.stage.stage === "cutting" && state.stage.index === i ? state.stage.progress : undefined}
                    key={clip.moment.rank}
                  />
                ))}
              </div>
            </>
          ) : null}
        </>
      ) : null}

      {state.status === "done" ? (
        <>
          <div className="clipper-grid">
            {state.clips.map((clip) => (
              <ClipCard clip={clip} key={clip.moment.rank} />
            ))}
          </div>
          {state.clips.filter((c) => c.rendered).length > 1 ? (
            <div className="clipper-actions">
              <Button
                loading={zipping}
                onClick={async () => {
                  setZipping(true);
                  try {
                    await downloadAll(state.clips);
                  } finally {
                    setZipping(false);
                  }
                }}
                size="sm"
                variant="secondary"
              >
                <Download size={14} /> Download all
              </Button>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
