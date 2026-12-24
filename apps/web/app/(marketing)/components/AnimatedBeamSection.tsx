"use client";

import Image from "next/image";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { motion } from "motion/react";

// ── Animated beam ─────────────────────────────────────────────────────────────

interface BeamProps {
  containerRef: React.RefObject<HTMLDivElement | null>;
  fromRef: React.RefObject<HTMLDivElement | null>;
  toRef: React.RefObject<HTMLDivElement | null>;
  curvature?: number;
  reverse?: boolean;
  delay?: number;
  duration?: number;
  gradientStart?: string;
  gradientStop?: string;
}

function AnimatedBeam({
  containerRef,
  fromRef,
  toRef,
  curvature = 0,
  reverse = false,
  delay = 0,
  duration = 3,
  gradientStart = "#3b82f6",
  gradientStop = "#8b5cf6",
}: BeamProps): JSX.Element | null {
  const id = useId();
  const [pathD, setPathD] = useState("");
  const [dims, setDims] = useState({ w: 0, h: 0 });
  const [gCoords, setGCoords] = useState({ x1: "0%", y1: "0%", x2: "100%", y2: "0%" });

  const update = useCallback(() => {
    const container = containerRef.current;
    const from = fromRef.current;
    const to = toRef.current;
    if (!container || !from || !to) return;

    const cr = container.getBoundingClientRect();
    const fr = from.getBoundingClientRect();
    const tr = to.getBoundingClientRect();

    setDims({ w: cr.width, h: cr.height });

    const sx = fr.left - cr.left + fr.width / 2;
    const sy = fr.top  - cr.top  + fr.height / 2;
    const ex = tr.left - cr.left + tr.width / 2;
    const ey = tr.top  - cr.top  + tr.height / 2;
    const cx = (sx + ex) / 2;
    const cy = (sy + ey) / 2 - curvature;

    setPathD(`M ${sx},${sy} Q ${cx},${cy} ${ex},${ey}`);
    setGCoords({ x1: `${sx}px`, y1: `${sy}px`, x2: `${ex}px`, y2: `${ey}px` });
  }, [containerRef, fromRef, toRef, curvature]);

  useEffect(() => {
    update();
    const ro = new ResizeObserver(update);
    if (containerRef.current) ro.observe(containerRef.current);
    window.addEventListener("resize", update);
    return () => { ro.disconnect(); window.removeEventListener("resize", update); };
  }, [update, containerRef]);

  if (!pathD) return null;

  return (
    <svg
      className="beam-svg"
      fill="none"
      width={dims.w}
      height={dims.h}
      viewBox={`0 0 ${dims.w} ${dims.h}`}
    >
      <defs>
        <linearGradient id={id} gradientUnits="userSpaceOnUse"
          x1={gCoords.x1} y1={gCoords.y1} x2={gCoords.x2} y2={gCoords.y2}>
          <stop offset="0%"   stopColor={gradientStart} stopOpacity="0" />
          <stop offset="25%"  stopColor={gradientStart} stopOpacity="0.9" />
          <stop offset="65%"  stopColor={gradientStop}  stopOpacity="1" />
          <stop offset="100%" stopColor={gradientStop}  stopOpacity="0" />
        </linearGradient>
        <filter id={`glow-${id}`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="2.5" result="blur" />
          <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>

      {/* Static baseline path */}
      <path d={pathD} stroke="currentColor" strokeWidth={1.5} strokeOpacity={0.07} strokeLinecap="round" />

      {/* Animated beam */}
      <motion.path
        d={pathD}
        stroke={`url(#${id})`}
        strokeWidth={2.4}
        strokeLinecap="round"
        strokeDasharray="40 160"
        filter={`url(#glow-${id})`}
        initial={{ strokeDashoffset: reverse ? 0 : 200 }}
        animate={{ strokeDashoffset: reverse ? 200 : 0 }}
        transition={{
          duration,
          delay,
          ease: [0.45, 0.05, 0.55, 0.95],
          repeat: Infinity,
          repeatType: "loop",
        }}
      />
    </svg>
  );
}

// ── Node circle ────────────────────────────────────────────────────────────────

interface NodeProps {
  nodeRef: React.RefObject<HTMLDivElement | null>;
  children: React.ReactNode;
  label: string;
  center?: boolean;
}

function Node({ nodeRef, children, label, center = false }: NodeProps): JSX.Element {
  return (
    <div
      ref={nodeRef}
      className={`beam-node${center ? " beam-node--center" : ""}`}
      aria-label={label}
      role="img"
    >
      {children}
    </div>
  );
}

// ── Section ────────────────────────────────────────────────────────────────────

export function AnimatedBeamSection(): JSX.Element {
  const containerRef = useRef<HTMLDivElement>(null);
  // Left column
  const githubRef    = useRef<HTMLDivElement>(null); // top-left
  const supabaseRef  = useRef<HTMLDivElement>(null); // bottom-left
  // Center
  const centerRef    = useRef<HTMLDivElement>(null);
  // Right column
  const vercelRef    = useRef<HTMLDivElement>(null); // top-right
  const googleRef    = useRef<HTMLDivElement>(null); // bottom-right

  return (
    <section className="beam-section">
      <div className="beam-section__inner">
        <p className="lp-label">Integrations</p>
        <h2 className="lp-h2">Works with the tools you already use.</h2>
        <p className="lp-lead">
          Fezy talks directly to your services. Nothing stored, nothing proxied.
        </p>

        <div ref={containerRef} className="beam-canvas">

          {/* Left column — stacked vertically */}
          <div className="beam-col beam-col--left">
            <Node nodeRef={githubRef} label="GitHub">
              <Image src="/github.png" alt="GitHub" width={28} height={28} />
            </Node>
            <Node nodeRef={supabaseRef} label="Supabase">
              <Image src="/supabase.png" alt="Supabase" width={28} height={28} />
            </Node>
          </div>

          {/* Center hub */}
          <div className="beam-col beam-col--center">
            <Node nodeRef={centerRef} label="Fezy" center>
              <Image src="/logo.png" alt="Fezy" width={36} height={36} />
            </Node>
          </div>

          {/* Right column — stacked vertically */}
          <div className="beam-col beam-col--right">
            <Node nodeRef={vercelRef} label="Vercel">
              <Image src="/vercel.png" alt="Vercel" width={28} height={28} />
            </Node>
            <Node nodeRef={googleRef} label="Google Calendar">
              <Image src="/googlecalander.png" alt="Google Calendar" width={28} height={28} />
            </Node>
          </div>

          {/* Beams — diagonal only (top-left→center, bottom-left→center, top-right→center, bottom-right→center) */}
          <AnimatedBeam containerRef={containerRef} fromRef={githubRef}   toRef={centerRef} curvature={-40} delay={0}    duration={3.2} gradientStart="#6366f1" gradientStop="#3b82f6" />
          <AnimatedBeam containerRef={containerRef} fromRef={supabaseRef} toRef={centerRef} curvature={40}  delay={0.6}  duration={3.0} gradientStart="#10b981" gradientStop="#06b6d4" reverse />
          <AnimatedBeam containerRef={containerRef} fromRef={vercelRef}   toRef={centerRef} curvature={40}  delay={1.1}  duration={2.8} gradientStart="#f59e0b" gradientStop="#6366f1" />
          <AnimatedBeam containerRef={containerRef} fromRef={googleRef}   toRef={centerRef} curvature={-40} delay={0.3}  duration={3.4} gradientStart="#ef4444" gradientStop="#f59e0b" reverse />
        </div>
      </div>
    </section>
  );
}
