'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, type Variants, useSpring } from 'motion/react';
import { PhoneMockup } from './PhoneMockup';

// ── Fade-in variants ───────────────────────────────────────────────────────────

const PHONE_DELAY      = 0.65;
const BEHIND_DELAY     = 0.72;

// "Marketing, handled." — stagger container, fires immediately
const h1Container: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.1, delayChildren: 0.05 } },
};

// Each word in the h1 rises up
const h1Word: Variants = {
  hidden:  { opacity: 0, y: 20, filter: 'blur(8px)' },
  visible: {
    opacity: 1, y: 0, filter: 'blur(0px)',
    transition: { type: 'spring', bounce: 0.2, duration: 1.0 },
  },
};

const rise: Variants = {
  hidden:  { opacity: 0, y: 22, filter: 'blur(8px)' },
  visible: {
    opacity: 1, y: 0, filter: 'blur(0px)',
    transition: { type: 'spring', bounce: 0.2, duration: 1.0 },
  },
};

const phoneVariant: Variants = {
  hidden:  { opacity: 0, y: 28, rotate: 3, filter: 'blur(10px)' },
  visible: {
    opacity: 1, y: 0, rotate: 3, filter: 'blur(0px)',
    transition: { type: 'spring', bounce: 0.18, duration: 1.2, delay: PHONE_DELAY },
  },
};

// "Just TEXT." — stagger container delays until after the phone arrives
const behindContainer: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.18, delayChildren: BEHIND_DELAY } },
};

// Each word rises out of a blur like the onboarding intro letters
const behindWord: Variants = {
  hidden:  { opacity: 0, y: '0.3em', filter: 'blur(14px)', scale: 0.95 },
  visible: {
    opacity: 1, y: '0em', filter: 'blur(0px)', scale: 1,
    transition: { type: 'spring', bounce: 0.18, duration: 1.1 },
  },
};

const integrationsContainer: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.07, delayChildren: 0.88 } },
};

const integrationItem: Variants = {
  hidden:  { opacity: 0, y: 10, filter: 'blur(4px)' },
  visible: {
    opacity: 1, y: 0, filter: 'blur(0px)',
    transition: { type: 'spring', bounce: 0.2, duration: 0.8 },
  },
};

// ── Cursor label variants ──────────────────────────────────────────────────────

const labelVariants: Variants = {
  initial: { opacity: 0, scale: 0.75 },
  animate: { opacity: 1, scale: 1,   transition: { duration: 0.14, ease: 'easeOut' } },
  exit:    { opacity: 0, scale: 0.75, transition: { duration: 0.10, ease: 'easeIn'  } },
};

// ── Data ───────────────────────────────────────────────────────────────────────

// ── Component ──────────────────────────────────────────────────────────────────

export function HeroAnimated(): JSX.Element {
  const heroRef  = useRef<HTMLDivElement>(null);
  const phoneRef = useRef<HTMLDivElement>(null);

  // true  = cursor is anywhere inside the hero section
  const [inHero,  setInHero]  = useState(false);
  // true  = cursor is specifically over the phone mockup
  const [onPhone, setOnPhone] = useState(false);

  // ── Gliding spring: loose enough to trail behind the real pointer ──────────
  // Low stiffness + moderate damping = the cursor overshoots slightly and
  // settles, giving that characteristic "glide" feel.
  const cursorX = useSpring(0, { stiffness: 120, damping: 18, mass: 0.8 });
  const cursorY = useSpring(0, { stiffness: 120, damping: 18, mass: 0.8 });

  const onMouseMove = useCallback((e: MouseEvent) => {
    const hero  = heroRef.current;
    const phone = phoneRef.current;
    if (!hero) return;

    const heroRect = hero.getBoundingClientRect();
    const cx = e.clientX;
    const cy = e.clientY;

    const inside =
      cx >= heroRect.left && cx <= heroRect.right &&
      cy >= heroRect.top  && cy <= heroRect.bottom;

    if (inside) {
      // Keep position relative to the hero section
      cursorX.set(cx - heroRect.left);
      cursorY.set(cy - heroRect.top);
    }

    setInHero(inside);

    if (phone && inside) {
      const phoneRect = phone.getBoundingClientRect();
      setOnPhone(
        cx >= phoneRect.left && cx <= phoneRect.right &&
        cy >= phoneRect.top  && cy <= phoneRect.bottom,
      );
    } else {
      setOnPhone(false);
    }
  }, [cursorX, cursorY]);

  const onMouseLeave = useCallback(() => {
    setInHero(false);
    setOnPhone(false);
  }, []);

  useEffect(() => {
    const hero = heroRef.current;
    if (!hero) return;
    window.addEventListener('mousemove', onMouseMove, { passive: true });
    hero.addEventListener('mouseleave', onMouseLeave);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      hero.removeEventListener('mouseleave', onMouseLeave);
    };
  }, [onMouseMove, onMouseLeave]);

  const scrollToHowItWorks = () => {
    document.getElementById('how-it-works')?.scrollIntoView({ behavior: 'smooth' });
  };

  // Tiny dot everywhere in hero; a blue iMessage bubble over the phone
  const pillW = onPhone ? 122 : 14;
  const pillH = onPhone ? 40  : 14;

  return (
    <div ref={heroRef} className="lp-hero__cursor-root">

      {/* ── Custom cursor ── */}
      <AnimatePresence>
        {inHero && (
          <motion.div
            className="lp-hero__cursor"
            style={{ x: cursorX, y: cursorY }}
            initial={{ scale: 0.4, opacity: 0 }}
            animate={{ scale: 1,   opacity: 1 }}
            exit={{    scale: 0.4, opacity: 0 }}
            transition={{ duration: 0.12, ease: 'easeOut' }}
          >
            <motion.div
              className={`lp-hero__cursor-pill${onPhone ? ' is-bubble' : ''}`}
              animate={{ width: pillW, height: pillH, borderRadius: onPhone ? 20 : 999 }}
              transition={{ type: 'spring', stiffness: 380, damping: 28 }}
            >
              <AnimatePresence>
                {onPhone && (
                  <motion.span
                    key="label"
                    className="lp-hero__cursor-label"
                    variants={labelVariants}
                    initial="initial"
                    animate="animate"
                    exit="exit"
                  >
                    Learn more
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.div>
            <AnimatePresence>
              {onPhone && (
                <motion.svg
                  key="tail"
                  className="lp-hero__cursor-tail"
                  width="16"
                  height="18"
                  viewBox="0 0 16 18"
                  initial={{ opacity: 0, scale: 0.4 }}
                  animate={{ opacity: 1, scale: 1, transition: { delay: 0.08, duration: 0.14 } }}
                  exit={{ opacity: 0, scale: 0.4, transition: { duration: 0.08 } }}
                  style={{ originX: 0, originY: 1 }}
                >
                  <path d="M0 0h7c0 8 2.5 13.5 9 18-6 .6-11.5-1.4-16-5z" fill="currentColor" />
                </motion.svg>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Invisible overlay — clicking anywhere on the phone triggers the scroll */}
      <button
        type="button"
        className="lp-hero__cursor-overlay"
        onClick={scrollToHowItWorks}
        aria-label="Learn more — scroll to how it works"
        tabIndex={-1}
      />

      {/* ── Animated content ── */}
      <motion.div className="lp-hero__centre" initial="hidden" animate="visible">

        <motion.h1 className="lp-hero__h1" variants={h1Container}>
          {['Marketing,', 'handled.'].map((word) => (
            <motion.span key={word} variants={h1Word} style={{ display: 'inline-block' }}>
              {word}
            </motion.span>
          ))}
        </motion.h1>

        <div className="lp-hero__phone-wrap">
          {/* "Just TEXT." — each word arrives one at a time, display font */}
          <motion.p className="lp-hero__h1-behind" variants={behindContainer}>
            {['Just', 'TEXT.'].map((word) => (
              <motion.span key={word} variants={behindWord} style={{ display: 'inline-block' }}>
                {word}
              </motion.span>
            ))}
          </motion.p>

          <div className="lp-hero__phone-stage">

            {/* phoneRef tracks the exact element for hover detection */}
            <motion.div
              ref={phoneRef}
              className="lp-hero__phone"
              variants={phoneVariant}
            >
              <PhoneMockup />
            </motion.div>
          </div>

          <div className="lp-hero__left" />
        </div>


      </motion.div>
    </div>
  );
}
