"use client";

import { AlertTriangle, Copy, Download, ExternalLink, GalleryHorizontal } from "lucide-react";
import { useState } from "react";
import {
  CAROUSEL_SIZE,
  getCarouselTemplate,
  type Carousel,
  type CarouselBrief
} from "@muse/shared";
import { getErrorMessage } from "../../lib/api-error";
import { Button } from "../ui/Button";
import { Modal } from "../ui/Modal";
import { useToast } from "../ui/Toast";
import { CarouselSlideView } from "./CarouselSlideView";
import { PostToLinkedIn } from "./PostToLinkedIn";

/** Preview width of one slide in the chat strip. */
const THUMB_WIDTH = 216;
const THUMB_SCALE = THUMB_WIDTH / CAROUSEL_SIZE.width;

// ── Mini document icon — inspired by the FileCard reference ───────────────────
function BriefFileIcon(): JSX.Element {
  return (
    <div className="brief-file-icon" aria-hidden="true">
      {/* Page body with line placeholders */}
      <div className="brief-file-icon__page">
        <div className="brief-file-icon__line brief-file-icon__line--dark" style={{ width: "55%" }} />
        <div className="brief-file-icon__line" style={{ width: "80%" }} />
        <div className="brief-file-icon__line" style={{ width: "65%" }} />
        <div className="brief-file-icon__line" style={{ width: "75%" }} />
        <div className="brief-file-icon__line" style={{ width: "50%" }} />
        <div className="brief-file-icon__line" style={{ width: "70%" }} />
      </div>
      {/* Colored label banner bottom-right */}
      <div className="brief-file-icon__badge">doc</div>
    </div>
  );
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** Asks the renderer for PNG(s) and hands the browser the file. */
async function download(carousel: Carousel, slide?: number): Promise<void> {
  const res = await fetch("/api/carousel/render", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ carousel, ...(slide !== undefined ? { slide } : {}) })
  });

  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error ?? "Couldn't render the carousel.");
  }

  const blob = await res.blob();
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = href;
  link.download =
    slide !== undefined ? `slide-${String(slide + 1).padStart(2, "0")}.png` : "carousel.zip";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(href), 10_000);
}

// ── Brief modal ────────────────────────────────────────────────────────────────

function BriefModal({
  brief,
  url,
  onClose
}: {
  brief: CarouselBrief;
  url: string;
  onClose: () => void;
}): JSX.Element {
  const { usable, skipped, skippedReasons } = brief.images;

  return (
    <Modal open onClose={onClose} title="Brief">
        <div className="brief-modal__body">
          <dl className="carousel-brief">
            <div>
              <dt>What it is</dt>
              <dd>{brief.whatItIs}</dd>
            </div>
            {brief.keyPoints.length > 0 ? (
              <div>
                <dt>Key points</dt>
                <dd>
                  <ul>
                    {brief.keyPoints.map((point, i) => (
                      <li key={i}>{point}</li>
                    ))}
                  </ul>
                </dd>
              </div>
            ) : null}
            <div>
              <dt>Facts to include</dt>
              <dd>{brief.facts.length > 0 ? brief.facts.join(" · ") : "None found on the page"}</dd>
            </div>
            <div>
              <dt>Images</dt>
              <dd>
                {usable} usable / {skipped} skipped
                {skippedReasons.length > 0 ? ` (${skippedReasons.join(", ")})` : ""}
              </dd>
            </div>
            {brief.suggestedAngle ? (
              <div>
                <dt>Suggested angle</dt>
                <dd>{brief.suggestedAngle}</dd>
              </div>
            ) : null}
          </dl>

          <p className="brief-modal__source">
            From{" "}
            <a href={url} rel="noreferrer" target="_blank">
              {hostOf(url)}
            </a>
          </p>
        </div>
    </Modal>
  );
}

// ── CarouselBriefView — attachment chip, no CTA inside ─────────────────────────

export function CarouselBriefView({
  brief,
  note,
  url
}: {
  brief: CarouselBrief;
  note?: string | null;
  url: string;
  /** kept for API compat but unused — CTA moved to agent follow-up message */
  onApprove?: () => void;
}): JSX.Element {
  const [open, setOpen] = useState(false);

  return (
    <>
      <div className="brief-attachment" onClick={() => setOpen(true)} role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && setOpen(true)}>
        <div className="brief-attachment__icon">
          <BriefFileIcon />
        </div>
        <div className="brief-attachment__meta">
          <span className="brief-attachment__name">Brief</span>
          <span className="brief-attachment__sub">{hostOf(url)}</span>
        </div>
      </div>

      {note ? <p className="chat-result__note">{note}</p> : null}

      {open ? (
        <BriefModal brief={brief} url={url} onClose={() => setOpen(false)} />
      ) : null}
    </>
  );
}

// ── CarouselView ───────────────────────────────────────────────────────────────

export function CarouselView({
  carousel,
  notes,
  warnings
}: {
  carousel: Carousel;
  notes: string[];
  warnings: string[];
}): JSX.Element {
  const { toast } = useToast();
  const [busy, setBusy] = useState<number | "all" | null>(null);

  const run = async (slide?: number) => {
    setBusy(slide ?? "all");
    try {
      await download(carousel, slide);
    } catch (error) {
      toast({ variant: "error", message: getErrorMessage(error, "Couldn't render the carousel.") });
    } finally {
      setBusy(null);
    }
  };

  const copyCaption = async () => {
    try {
      await navigator.clipboard.writeText(carousel.caption);
      toast({ variant: "success", message: "Caption copied." });
    } catch {
      toast({ variant: "error", message: "Couldn't copy — select the caption instead." });
    }
  };

  return (
    <div className="chat-result">
      <p className="chat-result__note carousel-head">
        <GalleryHorizontal size={13} />
        <span>{getCarouselTemplate(carousel.template).name}</span>
        <span className="carousel-head__count">
          {carousel.slides.length} slides · {CAROUSEL_SIZE.width}×{CAROUSEL_SIZE.height}
        </span>
      </p>

      <div className="carousel-strip" role="list">
        {carousel.slides.map((_, index) => (
          <div className="carousel-thumb" key={index} role="listitem">
            <div
              className="carousel-thumb__frame"
              style={{ width: THUMB_WIDTH, height: CAROUSEL_SIZE.height * THUMB_SCALE }}
            >
              <div style={{ transform: `scale(${THUMB_SCALE})`, transformOrigin: "top left" }}>
                <CarouselSlideView carousel={carousel} index={index} />
              </div>
            </div>
            <button
              aria-label={`Download slide ${index + 1}`}
              className="carousel-thumb__download"
              disabled={busy !== null}
              title="Download this slide"
              type="button"
              onClick={() => void run(index)}
            >
              <Download size={13} />
            </button>
          </div>
        ))}
      </div>

      <div className="chat-result__cta">
        <Button loading={busy === "all"} disabled={busy !== null} size="sm" onClick={() => void run()}>
          <Download size={13} /> Download all
        </Button>
        <PostToLinkedIn carousel={carousel} />
        {carousel.caption ? (
          <Button size="sm" variant="secondary" onClick={() => void copyCaption()}>
            <Copy size={13} /> Copy caption
          </Button>
        ) : null}
      </div>

      {carousel.caption ? <p className="carousel-caption">{carousel.caption}</p> : null}

      {[...notes, ...warnings].length > 0 ? (
        <ul className="carousel-notes">
          {notes.map((note, i) => (
            <li key={`n${i}`}>{note}</li>
          ))}
          {warnings.map((warning, i) => (
            <li className="carousel-notes__warning" key={`w${i}`}>
              <AlertTriangle size={12} /> {warning}
            </li>
          ))}
        </ul>
      ) : null}

      {carousel.sources.length > 0 ? (
        <p className="chat-result__note">
          Facts from{" "}
          {carousel.sources.map((source, i) => (
            <a href={source} key={source} rel="noreferrer" target="_blank">
              {i > 0 ? ", " : ""}
              {hostOf(source)} <ExternalLink size={10} />
            </a>
          ))}
        </p>
      ) : null}
    </div>
  );
}
