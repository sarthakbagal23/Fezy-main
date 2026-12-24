"use client";

import { useSyncExternalStore } from "react";
import { THEME_CHROME, THEME_COOKIE, type Theme } from "../../lib/theme";

// The theme lives on <html data-theme>, set before paint by THEME_SCRIPT.
// This store just reads and writes it, so every toggle on the site agrees.

const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function readTheme(): Theme {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

export function setTheme(next: Theme): void {
  const root = document.documentElement;
  // A year; read again by THEME_SCRIPT and by the dashboard layout on the server.
  document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;

  const commit = (): void => {
    root.dataset.theme = next;
    root.style.colorScheme = next;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_CHROME[next]);
    listeners.forEach((listener) => listener());
  };

  // A soft cross-fade between themes where the browser supports it.
  const doc = document as Document & { startViewTransition?: (update: () => void) => unknown };
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (doc.startViewTransition && !calm) doc.startViewTransition(commit);
  else commit();
}

/**
 * The current theme. `serverTheme` is what the server rendered with (the
 * dashboard reads the cookie; static pages assume light) so hydration matches.
 */
export function useTheme(serverTheme: Theme = "light"): { theme: Theme; setTheme: (next: Theme) => void } {
  const theme = useSyncExternalStore(subscribe, readTheme, () => serverTheme);
  return { theme, setTheme };
}
