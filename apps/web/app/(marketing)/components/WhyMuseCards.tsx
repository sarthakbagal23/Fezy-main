"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { motion } from "motion/react";
import { useCallback, useEffect, useState } from "react";
import { PhoneMockup, type PhoneSnapshot } from "./PhoneMockup";

const ROTATE_MS = 5000;

const CARDS: { name: string; snapshot: PhoneSnapshot }[] = [
  { name: "Say less, building it.",   snapshot: "build" },
  { name: "On it, watching.",         snapshot: "watch" },
  { name: "Heads up — something's off.", snapshot: "alert" },
  { name: "Bet, already fixed.",      snapshot: "fix" },
  { name: "Carousel? Done.",          snapshot: "carousel" },
];

export function WhyMuseCards(): JSX.Element {
  const [active, setActive] = useState(0);
  const [rotation, setRotation] = useState(0);

  const goTo = useCallback((index: number): void => {
    setActive((index + CARDS.length) % CARDS.length);
    setRotation((value) => value + 1);
  }, []);

  useEffect(() => {
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (reduced) return;

    const id = window.setInterval(() => goTo(active + 1), ROTATE_MS);
    return () => window.clearInterval(id);
  }, [active, goTo, rotation]);

  return (
    <div className="why-muse">
      <div className="why-muse__stack">
        {CARDS.map((card, index) => {
          const isActive = index === active;
          // Distance behind active card (wrapping)
          const behind = (index - active + CARDS.length) % CARDS.length;
          const cls = [
            'why-muse__card',
            isActive       ? 'why-muse__card--active'   : '',
            behind === 1   ? 'why-muse__card--behind-1' : '',
            behind === 2   ? 'why-muse__card--behind-2' : '',
          ].filter(Boolean).join(' ');
          return (
            <article
              className={cls}
              key={card.name}
              aria-hidden={!isActive}
            >
              <p className="why-muse__card-name">{card.name}</p>
              <div className="why-muse__phone-crop">
                <PhoneMockup snapshot={card.snapshot} />
              </div>
            </article>
          );
        })}
      </div>

      <motion.div className="why-muse__controls" animate={{ backgroundColor: "#171717" }} transition={{ duration: 0.3 }}>
        <button className="why-muse__arrow" type="button" onClick={() => goTo(active - 1)} aria-label="Previous card">
          <ChevronLeft size={20} strokeWidth={2.5} />
        </button>
        <div className="why-muse__dots" aria-label="Choose a card">
          {CARDS.map((card, index) => (
            <button className={`why-muse__dot${index === active ? " why-muse__dot--active" : ""}`} key={card.name} type="button" onClick={() => goTo(index)} aria-label={`Show ${card.name}`} aria-current={index === active ? "true" : undefined}>
              {index === active && <span key={rotation} className="why-muse__dot-progress" />}
            </button>
          ))}
        </div>
        <button className="why-muse__arrow" type="button" onClick={() => goTo(active + 1)} aria-label="Next card">
          <ChevronRight size={20} strokeWidth={2.5} />
        </button>
      </motion.div>
    </div>
  );
}
