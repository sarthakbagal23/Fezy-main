"use client";

import { useEffect, useRef } from "react";

/** Target gap between dots, in CSS px. The grid re-fits on resize. */
const SPACING = 38;
const DOT_RADIUS = 2.9;
/**
 * Opacity of a dot no band is touching — zero, so the field is invisible
 * between passes and the light reads as a glimmer moving through empty space
 * rather than a permanent grid that brightens.
 */
const BASE_ALPHA = 0;
/**
 * With motion suppressed there is no band to reveal anything, so the field
 * would be blank. Show it faintly and statically instead.
 */
const STILL_ALPHA = 0.11;
/** Half-width of the light band, in field units (x is normalised to 1). */
const BAND = 0.095;
const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

/**
 * Headings the band travels along, in order. Each pass crosses the field and
 * hands off to the next, so the light reads as bouncing off the edges into a
 * new direction rather than repeating one sweep.
 */
const ANGLES = [14, -70, 166, -116, 50, -158, 104, -26];
/** How long one band takes to cross the field. */
const TRAVEL_MS = 2600;
/** Quiet gap after a band leaves, before the next one enters. */
const REST_MS = 2600;
const CYCLE_MS = TRAVEL_MS + REST_MS;

type Dot = {
  x: number;
  y: number;
  /** Position relative to centre, both axes scaled by width so angles hold. */
  ux: number;
  uy: number;
  hue: number;
  /** Corner falloff, so the field doesn't stop on a hard line. */
  fade: number;
};

function buildDots(width: number, height: number): Dot[] {
  const cols = Math.max(6, Math.round(width / SPACING));
  const rows = Math.max(4, Math.round(height / SPACING));
  const stepX = width / cols;
  const stepY = height / rows;
  const dots: Dot[] = [];

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const x = stepX * (col + 0.5);
      const y = stepY * (row + 0.5);
      const fx = (x - width / 2) / (width / 2);
      const fy = (y - height / 2) / (height / 2);
      const dist = Math.hypot(fx, fy * 0.92);

      dots.push({
        x,
        y,
        ux: (x - width / 2) / width,
        uy: (y - height / 2) / width,
        hue: 228 + 24 * (x / width),
        // Covers the whole hero, dissolving gently towards the outer edges
        // rather than stopping on a hard line.
        fade: Math.min(1, Math.max(0.12, 1 - (dist - 0.85) / 0.7)),
      });
    }
  }

  return dots;
}

type Band = { cos: number; sin: number; at: number };

/**
 * Where the band sits this frame, and along which heading. Returns null during
 * the rest gap between passes, when the field should sit still.
 */
function pass(elapsed: number, ratio: number): Band | null {
  const local = elapsed % CYCLE_MS;
  if (local >= TRAVEL_MS) return null;

  const index = Math.floor(elapsed / CYCLE_MS);
  const angle = ANGLES[index % ANGLES.length] * DEG;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  // Furthest a dot can project along this heading, plus enough clearance that
  // the band has faded to nothing at both ends — otherwise the crest would
  // still be lit when the rest gap starts, and snap off.
  const reach = 0.5 * Math.abs(cos) + 0.5 * ratio * Math.abs(sin) + BAND * 2.6;

  return { cos, sin, at: -reach + (local / TRAVEL_MS) * 2 * reach };
}

/**
 * Dot field spanning the whole hero. Bands of light cross it on rotating
 * headings, bouncing off the edges into a new direction, with a quiet gap
 * between passes. Drawn on one canvas rather than as hundreds of animated
 * nodes, which also lets the grid hold an even density at any viewport size.
 */
export function HeroDotWave(): JSX.Element {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return undefined;

    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let dots: Dot[] = [];
    let width = 0;
    let height = 0;
    let ratio = 1;
    let frame = 0;
    let visible = true;
    let start = 0;
    /** True once the flat resting field has been painted, so we can skip
        redrawing an identical frame for the whole rest gap. */
    let resting = false;

    const draw = (elapsed: number): void => {
      const band = still ? null : pass(elapsed, ratio);
      const base = still ? STILL_ALPHA : BASE_ALPHA;

      if (!band) {
        if (resting) return;
        resting = true;
      } else {
        resting = false;
      }

      ctx.clearRect(0, 0, width, height);

      // Nothing to paint during the gap between passes: every dot would be
      // fully transparent, so skip several hundred no-op fills.
      if (!band && base === 0) return;

      for (const dot of dots) {
        const lit = band
          ? Math.exp(-(((dot.ux * band.cos + dot.uy * band.sin - band.at) / BAND) ** 2))
          : 0;

        const alpha = (base + (1 - base) * lit) * dot.fade;
        const radius = DOT_RADIUS * (1 + 0.8 * lit);
        const y = dot.y - 6 * lit;

        ctx.beginPath();
        ctx.arc(dot.x, y, radius, 0, TAU);
        ctx.fillStyle = `hsla(${dot.hue}, 88%, 66%, ${alpha})`;
        ctx.fill();

        // Crest dots get a soft halo so the band reads as light, not just size.
        if (lit > 0.25) {
          ctx.beginPath();
          ctx.arc(dot.x, y, radius * 2.8, 0, TAU);
          ctx.fillStyle = `hsla(${dot.hue}, 92%, 68%, ${(lit - 0.25) * 0.16})`;
          ctx.fill();
        }
      }
    };

    const tick = (now: number): void => {
      if (!start) start = now;
      draw(now - start);
      frame = window.requestAnimationFrame(tick);
    };

    const stop = (): void => {
      if (frame) window.cancelAnimationFrame(frame);
      frame = 0;
    };

    const resize = (): void => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      width = wrap.clientWidth;
      height = wrap.clientHeight;
      if (width === 0 || height === 0) return;

      ratio = height / width;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      dots = buildDots(width, height);

      // The new geometry has to be painted even mid-rest.
      resting = false;

      // Keep a correct frame on screen even while paused.
      if (still || !visible) draw(0);
    };

    resize();

    const observer = new ResizeObserver(resize);
    observer.observe(wrap);

    // Idle when scrolled away — no reason to paint a background nobody sees.
    const onScreen = new IntersectionObserver((entries) => {
      visible = entries[0]?.isIntersecting ?? true;
      if (visible && !still) {
        if (!frame) {
          start = 0;
          frame = window.requestAnimationFrame(tick);
        }
      } else {
        stop();
      }
    });
    onScreen.observe(wrap);

    if (still) draw(0);

    return () => {
      stop();
      observer.disconnect();
      onScreen.disconnect();
    };
  }, []);

  return (
    <div aria-hidden="true" className="lp-hero__dots" ref={wrapRef}>
      <canvas className="lp-hero__dots-canvas" ref={canvasRef} />
    </div>
  );
}
