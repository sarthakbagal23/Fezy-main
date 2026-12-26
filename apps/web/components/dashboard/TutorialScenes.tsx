"use client";

import { animate, motion, useReducedMotion } from "motion/react";
import Image from "next/image";
import { useEffect, useState } from "react";
import { AppleHelloEffect } from "../onboarding/AppleHelloEffect";
import { FezAvatar } from "./FaizAvatar";

/** One small animated picture per tutorial step. Each remounts on entry, so it replays. */

function useTyped(text: string, delay = 0, speed = 38): string {
  const reduce = useReducedMotion();
  const [n, setN] = useState(reduce ? text.length : 0);
  useEffect(() => {
    if (reduce) return;
    let i = 0;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      i += 1;
      setN(i);
      if (i < text.length) timer = setTimeout(tick, speed);
    };
    timer = setTimeout(tick, delay);
    return () => clearTimeout(timer);
  }, [text, delay, speed, reduce]);
  return text.slice(0, n);
}

function Count({ to, delay = 0 }: { to: number; delay?: number }): JSX.Element {
  const reduce = useReducedMotion();
  const [n, setN] = useState(reduce ? to : 0);
  useEffect(() => {
    if (reduce) return;
    const c = animate(0, to, { duration: 1.2, delay, ease: "easeOut", onUpdate: (v) => setN(Math.round(v)) });
    return () => c.stop();
  }, [to, delay, reduce]);
  return <>{n}</>;
}

const pop = (delay: number, lift = 12) => ({
  initial: { opacity: 0, scale: 0.6, y: lift },
  animate: { opacity: 1, scale: 1, y: 0 },
  transition: { type: "spring" as const, stiffness: 420, damping: 24, delay }
});

function Dots({ delay }: { delay: number }): JSX.Element {
  return (
    <motion.span className="tz-dots" initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 1, 0] }} transition={{ delay, duration: 1.1, times: [0, 0.1, 0.85, 1] }}>
      <i /><i /><i />
    </motion.span>
  );
}

export function WelcomeScene(): JSX.Element {
  const steps = ["Build", "Launch", "Measure", "Learn"];
  return (
    <div className="tz-scene">
      <motion.div animate={{ y: [0, -8, 0] }} transition={{ repeat: Infinity, duration: 2.8, ease: "easeInOut" }}>
        <FezAvatar size={84} mascot="happy" />
      </motion.div>
      <div className="tz-hello"><AppleHelloEffect /></div>
      <div className="tz-loop">
        {steps.map((s, i) => (
          <motion.span key={s} {...pop(0.9 + i * 0.3)}>
            <b>{i + 1}</b>{s}
          </motion.span>
        ))}
      </div>
    </div>
  );
}

export function BrandScene(): JSX.Element {
  const text = useTyped("Tell me once. I'll remember.", 300, 34);
  const chips = [["Product", -100, -66], ["Audience", 100, -52], ["Tone", 0, -112]] as const;
  return (
    <div className="tz-scene">
      {chips.map(([label, x, y], i) => (
        <span key={label} className="tz-spot" style={{ transform: `translate(${x}px, ${y}px)` }}>
          <motion.span className="tz-chip" {...pop(1.3 + i * 0.35)}>{label}</motion.span>
        </span>
      ))}
      <FezAvatar size={76} mascot="normal" />
      <div className="tz-bubble tz-bubble--agent">{text}<span className="tz-caret" /></div>
    </div>
  );
}

export function ConnectScene({ connected }: { connected: Record<string, boolean | undefined> }): JSX.Element {
  const nodes = [
    { key: "github", src: "/github.png", x: -104, y: 40 },
    { key: "vercel", src: "/vercel.png", x: 0, y: -62 },
    { key: "supabase", src: "/supabase.png", x: 104, y: 40 }
  ];
  return (
    <div className="tz-scene tz-hub">
      <svg className="tz-hub__lines" viewBox="-130 -90 260 180" aria-hidden="true">
        {nodes.map((n, i) => (
          <motion.line
            key={n.key}
            x1={0} y1={0} x2={n.x} y2={n.y}
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ delay: 0.3 + i * 0.25, duration: 0.7 }}
          />
        ))}
      </svg>
      <FezAvatar className="tz-hub__center" size={58} mascot="normal" />
      {nodes.map((n, i) => (
        <span key={n.key} className="tz-spot" style={{ transform: `translate(${n.x}px, ${n.y}px)` }}>
          <motion.div className="tz-node" {...pop(0.6 + i * 0.25)}>
            <Image src={n.src} alt="" width={30} height={30} />
            {connected[n.key] ? <motion.i className="tz-node__ok" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 1.4, type: "spring" }}>✓</motion.i> : null}
          </motion.div>
        </span>
      ))}
    </div>
  );
}

export function BuildScene(): JSX.Element {
  const text = useTyped("Build me a landing page for my project", 200, 30);
  return (
    <div className="tz-scene tz-col">
      <div className="tz-bubble tz-bubble--user">{text}<span className="tz-caret" /></div>
      <Dots delay={1.7} />
      <motion.div className="tz-site" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 2.7, type: "spring", stiffness: 260, damping: 24 }}>
        <div className="tz-site__bar"><i /><i /><i /></div>
        {[70, 46, 100, 64].map((w, i) => (
          <motion.span key={i} className={i === 2 ? "tz-site__hero" : ""} style={{ width: `${w}%` }} initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: 2.9 + i * 0.2, duration: 0.4 }} />
        ))}
      </motion.div>
    </div>
  );
}

export function ReviewScene(): JSX.Element {
  const reduce = useReducedMotion();
  return (
    <div className="tz-scene tz-col">
      <div className="tz-site tz-site--review">
        <div className="tz-site__bar"><i /><i /><i /></div>
        <motion.span className="tz-site__title" animate={reduce ? undefined : { width: ["88%", "88%", "52%"] }} transition={{ duration: 3.4, times: [0, 0.6, 0.75] }} />
        <span style={{ width: "64%" }} />
        <div className="tz-actions">
          <motion.button type="button" tabIndex={-1} animate={reduce ? undefined : { scale: [1, 1, 0.92, 1] }} transition={{ duration: 3.4, times: [0, 0.35, 0.42, 0.5] }}>Edit in chat</motion.button>
          <motion.button type="button" tabIndex={-1} className="is-go" animate={reduce ? undefined : { boxShadow: ["0 0 0 0 rgba(10,132,255,0)", "0 0 0 0 rgba(10,132,255,0)", "0 0 0 8px rgba(10,132,255,0.3)"] }} transition={{ duration: 3.4, times: [0, 0.8, 1] }}>Launch</motion.button>
        </div>
        {!reduce ? (
          <motion.svg className="tz-cursor" width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"
            initial={{ x: 170, y: 120, opacity: 0 }}
            animate={{ x: [170, 62, 62, 150], y: [120, 98, 98, 104], opacity: [0, 1, 1, 1] }}
            transition={{ duration: 3.4, times: [0, 0.35, 0.5, 1] }}>
            <path d="M3 2l14 7-6 2-2 6z" fill="#111" stroke="#fff" strokeWidth="1.4" strokeLinejoin="round" />
          </motion.svg>
        ) : null}
      </div>
      <motion.div className="tz-bubble tz-bubble--user" initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 1.5, type: "spring" }}>shorter headline</motion.div>
    </div>
  );
}

export function NumbersScene(): JSX.Element {
  const text = useTyped("how many signups?", 200, 45);
  const rows = [["Signups", 128], ["Page views", 640], ["Link clicks", 57]] as const;
  return (
    <div className="tz-scene tz-col">
      <div className="tz-bubble tz-bubble--user">{text}<span className="tz-caret" /></div>
      <motion.div className="tz-stats" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.2, type: "spring", stiffness: 280, damping: 24 }}>
        {rows.map(([label, n], i) => (
          <div key={label}>
            <span>{label}</span>
            <b><Count to={n} delay={1.4 + i * 0.15} /></b>
            <motion.i initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: 1.5 + i * 0.15, duration: 0.7 }} style={{ width: `${[70, 100, 28][i]}%` }} />
          </div>
        ))}
      </motion.div>
    </div>
  );
}

export function CheckinScene(): JSX.Element {
  const reduce = useReducedMotion();
  return (
    <div className="tz-scene tz-col">
      <motion.div className="tz-notif" initial={reduce ? false : { y: -70, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.5, type: "spring", stiffness: 380, damping: 26 }}>
        <span><motion.i animate={reduce ? undefined : { rotate: [0, -18, 14, -10, 0] }} transition={{ delay: 1.1, duration: 0.7 }} />Fezy · weekly check-in</span>
        <b>12 signups, up from 5.</b>
        <em>Next: a follow-up carousel.</em>
      </motion.div>
      <div className="tz-toggle"><span>Weekly check-in</span>
        <motion.span className="tz-switch" animate={{ backgroundColor: ["#c7c7cc", "#c7c7cc", "#34c759"] }} transition={{ delay: 0.4, duration: 1.8, times: [0, 0.7, 1] }}>
          <motion.i animate={{ x: [0, 0, 18] }} transition={{ delay: 0.4, duration: 1.8, times: [0, 0.7, 1] }} />
        </motion.span>
      </div>
    </div>
  );
}

export function DoneScene(): JSX.Element {
  const reduce = useReducedMotion();
  const colors = ["#0a84ff", "#ff9f0a", "#30d158", "#ff375f", "#bf5af2"];
  return (
    <div className="tz-scene">
      {!reduce ? Array.from({ length: 34 }, (_, i) => {
        const angle = (i / 34) * Math.PI * 2;
        const dist = 90 + (i % 5) * 26;
        return (
          <motion.i
            key={i}
            className="tz-confetti"
            style={{ background: colors[i % colors.length] }}
            initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }}
            animate={{ x: Math.cos(angle) * dist, y: Math.sin(angle) * dist * 0.8 + 30, opacity: 0, rotate: 300 + i * 20 }}
            transition={{ duration: 1.5 + (i % 4) * 0.2, ease: "easeOut", delay: 0.1 }}
          />
        );
      }) : null}
      <motion.div initial={{ scale: 0.4, y: 30 }} animate={{ scale: 1, y: 0 }} transition={{ type: "spring", stiffness: 300, damping: 14 }}>
        <FezAvatar size={104} mascot="happy" />
      </motion.div>
    </div>
  );
}
