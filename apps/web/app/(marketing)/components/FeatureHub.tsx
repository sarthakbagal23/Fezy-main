"use client";

import Image from "next/image";
import { GitBranch, Layers, Lock, ShieldCheck, Wifi } from "lucide-react";
import { useEffect, useRef, useState } from "react";

const FEATURES = [
  {
    icon: Layers,
    title: "Skills",
    desc: "Each skill teaches Fezy a new capability.",
  },
  {
    icon: ShieldCheck,
    title: "Updates",
    desc: "Fezy checks your projects around the clock and alerts you the moment something breaks.",
  },
  {
    icon: Wifi,
    title: "Real-time",
    desc: "Tasks run the moment you send them, straight against GitHub, Supabase, and Vercel. Results stream back in seconds.",
  },
  {
    icon: Lock,
    title: "Secure",
    desc: "Credentials are encrypted at rest, decrypted only in memory to run a task you started, and never shown to your browser. Revocable in one click.",
  },
  {
    icon: GitBranch,
    title: "Workspace",
    desc: "Connections and skills are scoped to a workspace. Invite teammates, switch contexts, stay organised.",
  },
] as const;

/**
 * The hub pins to the viewport while the tall wrapper scrolls past. Scroll
 * progress maps to a feature index — the active bubble sits centred above the
 * Fezy logo, its neighbours fade off to either side.
 */
export function FeatureHub(): JSX.Element {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [active, setActive] = useState(0);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;

    let frame = 0;

    const measure = (): void => {
      frame = 0;
      const rect = wrap.getBoundingClientRect();
      const travel = rect.height - window.innerHeight;
      if (travel <= 0) return;

      const progress = Math.min(Math.max(-rect.top / travel, 0), 1);
      const index = Math.min(
        FEATURES.length - 1,
        Math.floor(progress * FEATURES.length)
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
  }, []);

  return (
    <div className="lp-hub-scroll" ref={wrapRef}>
      <div className="lp-hub-sticky">
        <div className="lp-hub-head">
          <p className="lp-label">Why Fezy</p>
          <h2 className="lp-h2">Built differently.</h2>
        </div>

        <div className="lp-hub-stage">
          <div className="lp-hub-stage__rail">
            {FEATURES.map((f, i) => {
              const Icon = f.icon;
              const offset = i - active;
              const distance = Math.abs(offset);
              return (
                <div
                  className="lp-hub-orbit"
                  key={f.title}
                  aria-hidden={offset !== 0}
                  data-offset={Math.min(distance, 3)}
                  style={{ "--offset": offset } as React.CSSProperties}
                >
                  <div className="lp-hub-card">
                    <div className="lp-hub-card__icon">
                      <Icon size={26} strokeWidth={1.75} />
                    </div>
                    <p className="lp-hub-card__title">{f.title}</p>
                    <p className="lp-hub-card__desc">{f.desc.split(".")[0]}.</p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="lp-hub-stage__beam" aria-hidden="true" />

          <div className="lp-hub-stage__logo" aria-hidden="true">
            <Image src="/logo-light.png" alt="" width={44} height={44} />
          </div>

          <div className="lp-hub-stage__dots" aria-hidden="true">
            {FEATURES.map((f, i) => (
              <span
                className={`lp-hub-dot ${i === active ? "is-active" : ""}`}
                key={f.title}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
