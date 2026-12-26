"use client";

import { animate, AnimatePresence, motion, useInView, useReducedMotion } from "motion/react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { PhoneMockup } from "./PhoneMockup";

/**
 * The part of the page about what happens after the first draft:
 * build → launch → measure → learn. Everything here is example data and says so.
 */

const LOOP = [
  { name: "Build", line: "A page, carousel or reel from one message." },
  { name: "Launch", line: "You look it over first. Nothing goes live without you." },
  { name: "Measure", line: "Signups, views and link clicks, on request." },
  { name: "Learn", line: "A weekly check-in on what moved, and what to try." },
] as const;

export function LoopStrip(): JSX.Element {
  const reduce = useReducedMotion();
  const [on, setOn] = useState(0);

  useEffect(() => {
    if (reduce) return;
    const t = setInterval(() => setOn((v) => (v + 1) % LOOP.length), 2200);
    return () => clearInterval(t);
  }, [reduce]);

  return (
    <ol className="gl-loop">
      {LOOP.map((step, i) => (
        <li key={step.name} className={on === i && !reduce ? "is-on" : ""} onMouseEnter={() => setOn(i)}>
          {on === i && !reduce ? <motion.span layoutId="gl-loop-glow" className="gl-loop__glow" transition={{ type: "spring", stiffness: 380, damping: 34 }} /> : null}
          <span className="gl-loop__n">{i + 1}</span>
          <strong>{step.name}</strong>
          <span>{step.line}</span>
        </li>
      ))}
    </ol>
  );
}

/** Counts up the first time it scrolls into view. */
function CountUp({ to }: { to: number }): JSX.Element {
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, { once: true, margin: "-10% 0px" });
  const reduce = useReducedMotion();
  const [n, setN] = useState(reduce ? to : 0);

  useEffect(() => {
    if (!seen || reduce) return;
    const controls = animate(0, to, { duration: 1.4, ease: "easeOut", onUpdate: (v) => setN(Math.round(v)) });
    return () => controls.stop();
  }, [seen, to, reduce]);

  return <span ref={ref}>{n.toLocaleString("en-US")}</span>;
}

const METRICS = [
  { key: "signups", title: "Signups", text: "Counted from your own waitlist.", n: 128, week: "23 this week, up from 9", bars: [3, 5, 4, 7, 6, 9, 12] },
  { key: "views", title: "Page views", text: "Counted on sites Fezy publishes.", n: 640, week: "up from 410", bars: [5, 6, 6, 8, 7, 10, 11] },
  { key: "clicks", title: "Link clicks", text: "Which buttons and links get used.", n: 57, week: "up from 31", bars: [2, 3, 3, 4, 6, 5, 8] },
] as const;

export function NumbersScene(): JSX.Element {
  return (
    <div className="gl-numbers">
      <div className="gl-numbers__list">
        {METRICS.map((m, i) => (
          <motion.article
            key={m.key}
            className="gl-metric"
            initial={{ opacity: 0, x: -24 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, margin: "-12% 0px" }}
            transition={{ duration: 0.6, delay: i * 0.12, ease: [0.22, 1, 0.36, 1] }}
          >
            <div>
              <h3>{m.title}</h3>
              <p>{m.text}</p>
              <small>{m.week}</small>
            </div>
            <div className="gl-metric__right">
              <b><CountUp to={m.n} /></b>
              <span className="gl-bars" aria-hidden="true">
                {m.bars.map((h, j) => (
                  <motion.i
                    key={j}
                    initial={{ scaleY: 0 }}
                    whileInView={{ scaleY: 1 }}
                    viewport={{ once: true }}
                    style={{ height: `${h * 7}%`, originY: 1 }}
                    transition={{ duration: 0.5, delay: 0.3 + i * 0.12 + j * 0.05 }}
                  />
                ))}
              </span>
            </div>
          </motion.article>
        ))}
        <p className="gl-note">Example numbers. Free, and they don&rsquo;t use your daily messages.</p>
      </div>
      <div className="gl-numbers__phone">
        <PhoneMockup snapshot="stats" />
        <span className="fz-sr">A chat where the user asks how many signups they have and Fezy answers with signups, page views and link clicks.</span>
      </div>
    </div>
  );
}

const NOTES = [
  { title: "Your weekly check-in", body: "12 signups this week, up from 5. Most came from your reel.", next: "Next: a follow-up carousel." },
  { title: "Your weekly check-in", body: "Page views doubled after you posted the carousel.", next: "Next: share the site again with a new tagged link." },
];

const CHIPS = [
  ["Product", "Crumb & Co bakery"],
  ["Audience", "students near campus"],
  ["Tone", "warm, a little funny"],
] as const;

export function CheckinScene(): JSX.Element {
  const reduce = useReducedMotion();
  const [i, setI] = useState(0);
  const memory = useRef<HTMLDivElement>(null);
  const memorySeen = useInView(memory, { once: true, margin: "-15% 0px" });

  useEffect(() => {
    if (reduce) return;
    const t = setInterval(() => setI((v) => (v + 1) % NOTES.length), 4200);
    return () => clearInterval(t);
  }, [reduce]);

  const note = NOTES[i];

  return (
    <div className="gl-pair">
      <article className="gl-card">
        <h3>It comes to you.</h3>
        <p>Turn on the weekly check-in and Fezy tells you what changed and what to try, by email or browser notification. Off until you say so.</p>
        <div className="gl-lock">
          <Image className="gl-lock__fez" src="/fezyhappy.png" alt="" width={72} height={65} />
          <AnimatePresence mode="wait">
            <motion.div
              key={i}
              className="gl-notif"
              initial={reduce ? false : { opacity: 0, y: -40, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduce ? undefined : { opacity: 0, y: 14, scale: 0.97 }}
              transition={{ type: "spring", stiffness: 420, damping: 30 }}
            >
              <span className="gl-notif__app">
                <motion.i animate={reduce ? undefined : { rotate: [0, -16, 14, -10, 0] }} transition={{ duration: 0.7, delay: 0.25 }} />
                Fezy · now
              </span>
              <strong>{note.title}</strong>
              <span>{note.body}</span>
              <em>{note.next}</em>
            </motion.div>
          </AnimatePresence>
        </div>
        <small className="gl-note">Example check-in.</small>
      </article>

      <article className="gl-card" ref={memory}>
        <h3>It remembers your product.</h3>
        <p>Save your name, one line, your audience and your tone once. Every page, carousel and video starts from them.</p>
        <div className="gl-memory">
          {CHIPS.map(([k, v], j) => (
            <motion.div
              key={k}
              initial={reduce ? false : { opacity: 0, scale: 0.7, y: 12 }}
              animate={memorySeen ? { opacity: 1, scale: 1, y: 0 } : undefined}
              transition={{ type: "spring", stiffness: 420, damping: 26, delay: 0.15 + j * 0.28 }}
            >
              <span>{k}</span>
              {v}
            </motion.div>
          ))}
          <motion.p
            initial={reduce ? false : { opacity: 0 }}
            animate={memorySeen ? { opacity: 1 } : undefined}
            transition={{ delay: 1.2 }}
          >
            ✦ New carousel &mdash; written for <b>students near campus</b>, in a warm, a little funny voice.
          </motion.p>
        </div>
        <small className="gl-note">Example profile.</small>
      </article>
    </div>
  );
}
