"use client";

import { useEffect, useRef } from "react";
import { createLedge, edgeAt, fall, moveLedge, relax, settle, type Flake, type Ledge, type LedgeBox } from "../../lib/snow";

type SnowFieldProps = {
  className?: string;
  /** CSS selector for whatever the snow settles on. Looked up live, so it can mount later. */
  landsOn: string;
  /** Flakes per 100,000 square pixels. */
  density?: number;
};

const MAX_FLAKES = 190;
const FALLBACK_RADIUS = 24;

/** The visible box of an element, relative to the canvas. */
function measure(element: Element, origin: DOMRect): LedgeBox | null {
  const rect = element.getBoundingClientRect();
  if (rect.width < 8 || rect.height < 4) return null;
  const radius = Number.parseFloat(getComputedStyle(element).borderTopLeftRadius);
  return {
    left: rect.left - origin.left,
    top: rect.top - origin.top,
    width: rect.width,
    height: rect.height,
    radius: Number.isFinite(radius) ? radius : FALLBACK_RADIUS
  };
}

function newFlake(width: number, height: number, anywhere: boolean): Flake {
  // Most flakes are small and slow; a few bigger, faster ones give it depth.
  const near = Math.random() ** 2.2;
  return {
    x: Math.random() * (width + 40) - 20,
    y: anywhere ? Math.random() * height : -6 - Math.random() * 60,
    radius: 0.9 + near * 1.9,
    speed: 26 + near * 44,
    sway: 6 + Math.random() * 12,
    swaySpeed: 0.5 + Math.random() * 0.9,
    phase: Math.random() * Math.PI * 2,
    opacity: 0.55 + near * 0.45
  };
}

/**
 * Snow that falls from the top of its box and piles up on the element it is
 * told to land on. Purely decorative: it ignores the pointer, sleeps while the
 * tab is hidden, and holds still for people who prefer reduced motion.
 */
export function SnowField({ className, landsOn, density = 16 }: SnowFieldProps): JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return undefined;

    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    const ledges = new Map<Element, Ledge>();
    let flakes: Flake[] = [];
    let width = 0;
    let height = 0;
    let frame = 0;
    let previous = 0;

    const resize = (): void => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width === width && rect.height === height) return;
      const first = width === 0;
      width = rect.width;
      height = rect.height;
      const scale = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      context.setTransform(scale, 0, 0, scale, 0, 0);
      const count = Math.min(MAX_FLAKES, Math.round((width * height * density) / 100_000));
      flakes = flakes.slice(0, count);
      while (flakes.length < count) {
        const flake = newFlake(width, height, still.matches);
        // Already snowing on arrival, but only high up: the bar starts out bare.
        if (first && !still.matches) flake.y = (Math.random() * 1.1 - 0.6) * height;
        flakes.push(flake);
      }
    };

    const findLedges = (): Ledge[] => {
      const origin = canvas.getBoundingClientRect();
      const found = new Set<Element>();
      document.querySelectorAll(landsOn).forEach((element) => {
        const box = measure(element, origin);
        if (!box) return;
        found.add(element);
        const known = ledges.get(element);
        if (known) moveLedge(known, box);
        else ledges.set(element, createLedge(box));
      });
      for (const element of ledges.keys()) if (!found.has(element)) ledges.delete(element);
      return [...ledges.values()];
    };

    const paint = (active: Ledge[]): void => {
      context.clearRect(0, 0, width, height);
      context.fillStyle = "#fff";
      for (const flake of flakes) {
        if (flake.y < -6) continue;
        context.globalAlpha = flake.opacity;
        context.beginPath();
        context.arc(flake.x, flake.y, flake.radius, 0, Math.PI * 2);
        context.fill();
      }
      context.globalAlpha = 1;
      for (const ledge of active) {
        const step = ledge.width / ledge.drift.length;
        const points = ledge.drift.map((depth, i) => {
          const x = ledge.left + (i + 0.5) * step;
          return { x, edge: edgeAt(ledge, x) ?? ledge.top, depth };
        });
        let open = false;
        const close = (end: number, start: number): void => {
          for (let i = end; i >= start; i -= 1) context.lineTo(points[i].x, points[i].edge + 0.5);
          context.closePath();
          context.fill();
        };
        let start = 0;
        points.forEach((point, i) => {
          const covered = point.depth > 0.25;
          if (covered && !open) {
            open = true;
            start = i;
            context.beginPath();
            context.moveTo(point.x, point.edge + 0.5);
          }
          if (covered) context.lineTo(point.x, point.edge - point.depth);
          if (open && (!covered || i === points.length - 1)) {
            open = false;
            close(covered ? i : i - 1, start);
          }
        });
      }
    };

    const tick = (now: number): void => {
      const seconds = Math.min(0.05, previous ? (now - previous) / 1000 : 0.016);
      previous = now;
      resize();
      const active = findLedges();
      flakes.forEach((flake, i) => {
        const landed = fall(flake, active, seconds);
        if (landed) settle(landed, flake.x, flake.radius);
        if (landed || flake.y > height + 6) flakes[i] = newFlake(width, height, false);
      });
      active.forEach((ledge) => relax(ledge, seconds));
      paint(active);
      frame = window.requestAnimationFrame(tick);
    };

    /** Reduced motion: one quiet frame, with snow already resting on the bar. */
    const paintStill = (): void => {
      resize();
      const active = findLedges();
      for (const ledge of active) {
        ledge.drift.fill(0);
        for (let x = 0; x < ledge.width; x += 5) settle(ledge, ledge.left + x, 2 + Math.sin(x / 31) * 1.2);
        relax(ledge, 0);
      }
      flakes = flakes.filter((flake) =>
        active.every((ledge) => flake.x < ledge.left || flake.x > ledge.left + ledge.width || flake.y < ledge.top - 16)
      );
      paint(active);
    };

    const start = (): void => {
      window.cancelAnimationFrame(frame);
      previous = 0;
      if (still.matches) {
        frame = window.requestAnimationFrame(paintStill);
        return;
      }
      if (!document.hidden) frame = window.requestAnimationFrame(tick);
    };

    start();
    document.addEventListener("visibilitychange", start);
    still.addEventListener("change", start);
    const onResize = (): void => {
      if (still.matches) start();
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", start);
      still.removeEventListener("change", start);
      window.removeEventListener("resize", onResize);
    };
  }, [density, landsOn]);

  return <canvas aria-hidden="true" className={className} ref={canvasRef} />;
}
