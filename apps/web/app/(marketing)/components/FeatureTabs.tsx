"use client";

import { useState, type ReactNode } from "react";
import { motion, useReducedMotion, type Variants } from "motion/react";
import { CarouselArt, ClipArt, LaunchVideoArt, ReelArt, ViralReelArt } from "./FeatureArt";

/**
 * "What Fezy makes": a list of features on the left — the selected one opens
 * to show its description — and a matching picture on the right that
 * crossfades as you pick. Enters with a soft blur-up once scrolled into view.
 */

type Feature = {
  id: string;
  title: string;
  description: string;
  art: ReactNode;
  badge?: string;
};

const FEATURES: Feature[] = [
  {
    id: "launch-videos",
    title: "Launch videos",
    description:
      "Tell it what you\u2019re launching. Fezy writes the script, cuts the footage and hands you a video before your coffee cools.",
    art: <LaunchVideoArt />,
  },
  {
    id: "viral-reels",
    title: "Viral AI Animated Reel",
    badge: "New",
    description:
      "Ask for something people would watch. Fezy turns your link or idea into a 9:16 reel in its lit 3D blocky town look \u2014 a shop that lights up, a crowd, punchy captions. Ask for another look (stickman, collage, pixel, chalk or riso) if you want one.",
    art: <ViralReelArt />,
  },
  {
    id: "carousels",
    title: "Carousels",
    description:
      "On-brand slides for Instagram and LinkedIn. Text \u201cpunchier hook\u201d and it rewrites.",
    art: <CarouselArt />,
  },
  {
    id: "reels",
    title: "Reels",
    description:
      "Short motion videos for launches, drops and sales. Shorter, louder, different vibe: just say so.",
    art: <ReelArt />,
  },
  {
    id: "clipping",
    title: "Clipping",
    description:
      "Upload a stream recording or long video. Fezy finds the best moments and cuts them into short clips.",
    art: <ClipArt />,
  },
];

const EASE = [0.22, 1, 0.36, 1] as const;

const container: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.1, delayChildren: 0.05 } },
};

const navList: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.06, delayChildren: 0.04 } },
};

const navItem: Variants = {
  hidden: { opacity: 0, y: 12, filter: "blur(8px)" },
  visible: { opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 0.55, ease: EASE } },
};

const mediaEnter: Variants = {
  hidden: { opacity: 0, scale: 0.96, filter: "blur(8px)" },
  visible: {
    opacity: 1,
    scale: 1,
    filter: "blur(0px)",
    transition: { duration: 0.75, ease: EASE, delay: 0.08 },
  },
};

export function FeatureTabs(): JSX.Element {
  const [selected, setSelected] = useState(0);
  const reduce = useReducedMotion();

  return (
    <motion.div
      className="fz-features"
      variants={container}
      initial={reduce ? false : "hidden"}
      whileInView="visible"
      viewport={{ once: true, margin: "-80px" }}
    >
      <motion.nav className="fz-features__nav" variants={navList} aria-label="What Fezy makes">
        {FEATURES.map((f, i) => {
          const on = i === selected;
          return (
            <motion.div key={f.id} variants={navItem}>
              <button
                type="button"
                id={f.id}
                className={`fz-features__item${on ? " is-on" : ""}`}
                aria-current={on ? "true" : undefined}
                aria-expanded={on}
                aria-controls={`${f.id}-desc`}
                aria-labelledby={`${f.id}-title`}
                aria-describedby={`${f.id}-desc`}
                onClick={() => setSelected(i)}
              >
                <span className="fz-features__title" id={`${f.id}-title`}>
                  {f.title}
                  {f.badge ? <span className="fz-features__badge">{f.badge}</span> : null}
                </span>
                <span className="fz-features__reveal">
                  <span>
                    <span className="fz-features__desc" id={`${f.id}-desc`}>{f.description}</span>
                  </span>
                </span>
              </button>
            </motion.div>
          );
        })}
      </motion.nav>

      <motion.div className="fz-features__media" variants={mediaEnter} aria-hidden="true">
        {FEATURES.map((f, i) => (
          <div key={f.id} className={`fz-features__panel${i === selected ? " is-on" : ""}`}>
            {f.art}
          </div>
        ))}
      </motion.div>
    </motion.div>
  );
}
