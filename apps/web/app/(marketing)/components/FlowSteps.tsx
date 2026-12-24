"use client";

import { useEffect, useRef, useState } from "react";

type Step = { label: string; sub: string };

/**
 * Scroll-driven step list. Progress is measured across the whole list's
 * travel through the viewport rather than per-node proximity, so each step
 * gets a real slice of scroll. Clamped at both ends — it settles on the last
 * step and stays there.
 */
export function FlowSteps({ steps }: { steps: readonly Step[] }): JSX.Element {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [active, setActive] = useState(0);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    let frame = 0;

    const measure = (): void => {
      frame = 0;
      const rect = root.getBoundingClientRect();
      const vh = window.innerHeight;

      /* Step 1 lights up as the list crosses 80% of the viewport; the cycle
         is stretched over the list height plus 0.6vh so it reads slowly. */
      const startLine = vh * 0.8;
      const travel = rect.height + vh * 0.6;
      const progress = (startLine - rect.top) / travel;

      const index = Math.min(
        steps.length - 1,
        Math.max(0, Math.floor(progress * steps.length))
      );
      setActive(index);
    };

    const onScroll = (): void => {
      if (frame === 0) frame = window.requestAnimationFrame(measure);
    };

    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);

    return () => {
      if (frame !== 0) window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [steps.length]);

  return (
    <div className="lp-flow" ref={rootRef}>
      {steps.map((step, i) => {
        const state = i === active ? "is-active" : i < active ? "is-done" : "";
        return (
          <div className={`lp-flow__step ${state}`} key={step.label}>
            <div className="lp-flow__node">
              <span className="lp-flow__num">{i + 1}</span>
            </div>
            {i < steps.length - 1 && (
              <div className="lp-flow__connector" aria-hidden="true" />
            )}
            <p className="lp-flow__label">{step.label}</p>
            <p className="lp-flow__sub">{step.sub}</p>
          </div>
        );
      })}
    </div>
  );
}
