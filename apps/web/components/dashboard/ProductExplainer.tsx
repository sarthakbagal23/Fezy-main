"use client";

import { Button } from "glisse";
import { Hammer, Eye, Wrench, X } from "lucide-react";
import { useEffect, useState } from "react";

const STORAGE_KEY = "muse:explainer-dismissed";

/**
 * Three lines, no marketing voice.
 *
 * Beta testers repeatedly asked what Fezy is and how it differs from asking a
 * chat tool to look at a repo. The word carrying that difference is "on its
 * own" — so it stays in, and no competitor is named anywhere.
 */
const LINES = [
  { icon: Hammer, term: "Build", copy: "Describe a site, Fezy creates and deploys it." },
  { icon: Eye, term: "Watch", copy: "Fezy checks your projects around the clock, on its own." },
  { icon: Wrench, term: "Fix", copy: "When something breaks, fix it from your phone in one tap." }
] as const;

/**
 * Dismissible, and permanently dismissed once closed. Stored per device rather
 * than per account: it's a UI preference, and a round-trip to learn whether to
 * render a banner would make the dashboard flash on every load.
 */
export function ProductExplainer(): JSX.Element | null {
  // Starts hidden so a dismissed explainer never flickers in before hydration.
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      setVisible(window.localStorage.getItem(STORAGE_KEY) !== "1");
    } catch {
      setVisible(true);
    }
  }, []);

  function dismiss(): void {
    setVisible(false);
    try {
      window.localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      /* dismissal just won't persist */
    }
  }

  if (!visible) return null;

  return (
    <section className="explainer">
      <Button aria-label="Dismiss" className="explainer__close" icon={<X size={15} />} size="md" type="button" onClick={dismiss} />

      <ul className="explainer__list">
        {LINES.map(({ icon: Icon, term, copy }) => (
          <li className="explainer__item" key={term}>
            <span className="explainer__icon">
              <Icon aria-hidden="true" size={15} strokeWidth={1.75} />
            </span>
            <span className="explainer__text">
              <strong>{term}</strong> — {copy}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
