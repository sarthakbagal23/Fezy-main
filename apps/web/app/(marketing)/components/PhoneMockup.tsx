"use client";

import { AlertTriangle } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import Image from "next/image";
import { ShimmerText } from "../../../components/ui/ShimmerText";

export type PhoneSnapshot = "hero" | "build" | "watch" | "alert" | "fix" | "carousel" | "ready" | "stats";

type MessageLine =
  | { kind: "warn"; text: string }
  | { kind: "user"; text: string }
  | { kind: "agent"; text: string }
  | { kind: "step"; text: string; done?: boolean }
  | { kind: "preview" }
  | { kind: "stats" }
  | { kind: "divider" };

const SCRIPT: MessageLine[] = [
  { kind: "user",  text: "Launching my candle shop Friday, need a launch video" },
  { kind: "agent", text: "Say less, on it 🕯️" },
  { kind: "step",  text: "Writing the script…" },
  { kind: "preview" },
  { kind: "user",  text: "Love it. Also clip my stream tonight" },
  { kind: "agent", text: "Bet, watching it live 👀" },
  { kind: "step",  text: "3 clips ready from the stream.", done: true },
  { kind: "divider" },
  { kind: "user",  text: "Now a carousel + a reel for launch day" },
  { kind: "agent", text: "Alr, gimme a sec ✦" },
  { kind: "step",  text: "Designing slides…" },
  { kind: "step",  text: "Carousel ready.", done: true },
  { kind: "step",  text: "Cutting the reel…" },
  { kind: "step",  text: "Reel ready.", done: true },
];

const DELAYS: number[] = [
  900, 700, 1100, 1700,
  900, 700, 1100, 700,
  900, 900, 1200, 900, 1300,
];

const SNAPSHOTS: Record<Exclude<PhoneSnapshot, "hero">, MessageLine[]> = {
  build: [
    { kind: "user",  text: "Build a landing page for a car detailing business" },
    { kind: "agent", text: "Say less, on it 🚀" },
    { kind: "step",  text: "Building your site…" },
  ],
  watch: [
    { kind: "step", text: "All clear!", done: true },
  ],
  ready: [
    { kind: "agent", text: "Ready when you are." },
  ],
  alert: [
    { kind: "warn", text: "RLS Disabled on 3 tables!" },
  ],
  fix: [
    { kind: "warn",  text: "RLS Disabled!" },
    { kind: "user",  text: "Fix it" },
    { kind: "agent", text: "Bet, on it 🫡" },
    { kind: "step",  text: "Enabling RLS…" },
  ],
  stats: [
    { kind: "user",  text: "how many signups?" },
    { kind: "agent", text: "Here you go 📈" },
    { kind: "stats" },
  ],
  carousel: [
    { kind: "user",  text: "Make me a carousel from fezy.com" },
    { kind: "agent", text: "Alr, pulling it now ✦" },
    { kind: "step",  text: "Reading site…" },
    { kind: "step",  text: "Generating slides…" },
    { kind: "step",  text: "Carousel ready.", done: true },
  ],
};

/**
 * Miniature launch-video preview — player chrome around a dark frame with a
 * play button and scrubber, shown before anything is posted.
 */
function PreviewCard(): JSX.Element {
  return (
    <div className="phone-preview">
      <div className="phone-preview__bar">
        <span className="phone-preview__dots">
          <i /><i /><i />
        </span>
        <span className="phone-preview__url">ember-and-oak-launch.mp4</span>
      </div>

      <div className="phone-preview__page phone-preview__video">
        <span className="phone-preview__h1" />
        <span className="phone-preview__h1 phone-preview__h1--short" />
        <span className="phone-preview__play">
          <svg width="8" height="8" viewBox="0 0 8 8" aria-hidden="true">
            <path d="M2 1l5 3-5 3z" fill="currentColor" />
          </svg>
        </span>
        <span className="phone-preview__scrub">
          <i />
        </span>
      </div>

      <div className="phone-preview__foot">Preview · 0:30 · nothing posted yet</div>
    </div>
  );
}

export function PhoneMockup({ snapshot = "hero" }: { snapshot?: PhoneSnapshot }): JSX.Element {
  const isAnimated = snapshot === "hero";
  const [visible, setVisible] = useState(1);

  useEffect(() => {
    if (!isAnimated) return;
    if (visible >= SCRIPT.length) {
      const t = setTimeout(() => setVisible(0), 2800);
      return () => clearTimeout(t);
    }
    const delay = DELAYS[visible] ?? 700;
    const t = setTimeout(() => setVisible((v) => v + 1), delay);
    return () => clearTimeout(t);
  }, [isAnimated, visible]);

  const lines = isAnimated ? SCRIPT.slice(0, visible) : SNAPSHOTS[snapshot];

  return (
    <div className={`phone-shell${isAnimated ? "" : " phone-shell--static"}`} aria-hidden="true">

      {/* ── Titanium frame sides (purely decorative) ── */}
      <div className="phone-side-btn phone-side-btn--left-top" />
      <div className="phone-side-btn phone-side-btn--left-mid" />
      <div className="phone-side-btn phone-side-btn--left-bot" />
      <div className="phone-side-btn phone-side-btn--right" />

      {/* ── Status bar ── */}
      <div className="phone-statusbar">
        <span className="phone-statusbar__time">9:41</span>
        {/* Dynamic Island */}
        <div className="phone-dynamic-island" />
        <span className="phone-statusbar__right">
          {/* Cellular */}
          <svg className="phone-statusbar__cellular" width="18" height="12" viewBox="0 0 18 12" aria-hidden="true">
            <rect x="1" y="7" width="3" height="4" rx="1.2" fill="currentColor" />
            <rect x="5.5" y="5" width="3" height="6" rx="1.2" fill="currentColor" />
            <rect x="10" y="3" width="3" height="8" rx="1.2" fill="currentColor" />
            <rect x="14.5" y="1" width="3" height="10" rx="1.2" fill="currentColor" />
          </svg>
          {/* Battery */}
          <svg width="25" height="12" viewBox="0 0 25 12" fill="none">
            <rect x="0.5" y="0.5" width="21" height="11" rx="3.5" stroke="currentColor" strokeOpacity=".35"/>
            <rect x="2" y="2" width="16" height="8" rx="2" fill="currentColor"/>
            <path d="M23 4v4a2 2 0 0 0 0-4z" fill="currentColor" fillOpacity=".4"/>
          </svg>
        </span>
      </div>

      {/* ── Chat header — centered column: avatar + name pill (matches real agent) ── */}
      <div className="phone-header">
        <div className="phone-header__contact-area">
          <div className="phone-header__avatar-wrap">
            <Image src="/fezynormal.png" alt="" width={30} height={29} style={{ marginTop: 3 }} />
          </div>
          <div className="phone-header__pill">
            <span className="phone-header__name">Fez</span>
          </div>
        </div>
      </div>

      {/* ── Messages ── */}
      <div className="phone-messages">
        {lines.map((line, i) => {
          if (line.kind === "divider") {
            return <motion.div layout="position" className="phone-divider" key={i} />;
          }
          if (line.kind === "warn") {
            return (
              <motion.div layout="position" className="phone-msg phone-msg--warn" key={i}>
                <AlertTriangle size={13} strokeWidth={2.25} />
                <span>{line.text}</span>
              </motion.div>
            );
          }
          if (line.kind === "user") {
            return (
              <motion.div layout="position" className="phone-msg phone-msg--user" key={i}>
                {line.text}
              </motion.div>
            );
          }
          if (line.kind === "agent") {
            return (
              <motion.div layout="position" className="phone-msg phone-msg--agent" key={i}>
                {line.text}
              </motion.div>
            );
          }
          if (line.kind === "stats") {
            return (
              <motion.div layout="position" className="phone-stats" key={i}>
                <div className="phone-stats__row">Signups<span><b>128</b><em>+23 this week</em></span></div>
                <div className="phone-stats__row">Page views<span><b>640</b><em>+56%</em></span></div>
                <div className="phone-stats__row">Link clicks<span><b>57</b><em>+84%</em></span></div>
                <div className="phone-stats__src">Top source: reel · 210 views</div>
              </motion.div>
            );
          }
          if (line.kind === "preview") {
            return <motion.div layout="position" key={i}><PreviewCard /></motion.div>;
          }
          if (line.kind === "step") {
            if (!line.done) {
              return (
                <motion.div layout="position" className="phone-step" key={i}>
                  <ShimmerText>{line.text}</ShimmerText>
                </motion.div>
              );
            }

            return (
              <motion.div layout="position" className="phone-step" key={i}>
                <span className="phone-step__icon phone-step__icon--done">
                  <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                    <path d="M2 5.5L4 7.5L8 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                </span>
                <span>{line.text}</span>
              </motion.div>
            );
          }
          return null;
        })}
      </div>

      {/* ── Input bar ── */}
      <div className="phone-input-bar">
        <div className="phone-input-field">Ask Fez anything…</div>
        <button className="phone-send" type="button" aria-label="Send">
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
            <path d="M2 7h10M8 3l4 4-4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </button>
      </div>

      {/* ── Home indicator ── */}
      <div className="phone-home-bar" />
    </div>
  );
}
