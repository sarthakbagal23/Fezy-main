"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

/**
 * "As easy as texting a friend": an iMessage exchange that cycles through
 * real-sounding asks. Each round: your blue bubble pops in, Fezy's typing
 * dots show, its grey reply lands, then the pair clears for the next one.
 * The happy mascot bobs alongside.
 */

const EXCHANGES = [
  { ask: "need a site for my dog walking biz by tonight", reply: "say less. drafting it now 🐕" },
  { ask: "turn this blog post into 6 slides", reply: "on it, 6 slides coming up ✦" },
  { ask: "can the reel be less corporate lol", reply: "haha fair. making it way more fun" },
  { ask: "make something people would watch for my bakery", reply: "on it. going with the town look 🔥" },
  { ask: "black friday carousel pls", reply: "ooh yes. big numbers, bold colors 🛍️" },
  { ask: "add a waitlist to the page", reply: "done, it's live on the page" },
  { ask: "how many signups so far?", reply: "128 total, 23 this week, up from 9 📈" },
];

/** ask → typing → reply → hold, in ms */
const BEATS = [1100, 1300, 2600, 500] as const;

type Phase = 0 | 1 | 2 | 3;

const pop = {
  initial: { opacity: 0, scale: 0.6, y: 14 },
  animate: { opacity: 1, scale: 1, y: 0, transition: { type: "spring" as const, stiffness: 520, damping: 30 } },
  exit: { opacity: 0, y: -10, transition: { duration: 0.25 } },
};

export function TextingScene(): JSX.Element {
  const reduce = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>(0);

  useEffect(() => {
    if (reduce) return;
    const t = setTimeout(() => {
      if (phase === 3) {
        setIndex((i) => (i + 1) % EXCHANGES.length);
        setPhase(0);
      } else {
        setPhase((p) => (p + 1) as Phase);
      }
    }, BEATS[phase]);
    return () => clearTimeout(t);
  }, [phase, reduce]);

  const ex = EXCHANGES[index];
  // Reduced motion: hold the first exchange, fully answered.
  const shown: Phase = reduce ? 2 : phase;
  const showAsk = shown < 3;

  return (
    <div className="fz-texting">
      {/* For screen readers: the examples as a plain list. */}
      <ul className="fz-sr">
        {EXCHANGES.map((e) => (
          <li key={e.ask}>{e.ask} — Fezy: {e.reply}</li>
        ))}
      </ul>

      <div className="fz-imsg" aria-hidden="true">
        <AnimatePresence mode="popLayout">
          {showAsk && (
            <motion.div key={`ask-${index}`} className="fz-imsg__row fz-imsg__row--sent" layout {...pop}>
              <p className="fz-imsg__bubble fz-imsg__bubble--sent">{ex.ask}</p>
            </motion.div>
          )}
          {showAsk && shown === 1 && (
            <motion.div key={`typing-${index}`} className="fz-imsg__row" layout {...pop}>
              <p className="fz-imsg__bubble fz-imsg__bubble--recv fz-imsg__typing">
                <i /><i /><i />
              </p>
            </motion.div>
          )}
          {showAsk && shown === 2 && (
            <motion.div key={`reply-${index}`} className="fz-imsg__row" layout {...pop}>
              <p className="fz-imsg__bubble fz-imsg__bubble--recv">{ex.reply}</p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="fz-mascot" aria-hidden="true">
        <Image
          src="/fezyhappy.png"
          alt=""
          width={576}
          height={518}
          className="fz-mascot__img"
          sizes="240px"
        />
        <span className="fz-mascot__shadow" />
      </div>
    </div>
  );
}
