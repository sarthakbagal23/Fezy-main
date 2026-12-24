"use client";

import { createContext, useContext, useEffect } from "react";
import type { ChatBackground } from "./chatBackgrounds";

/**
 * Lets a page paint the whole dashboard window, so the glass sidebar and the
 * phone tab bar sit over the same art as the page instead of a grey strip.
 */
export const ShellBackgroundContext = createContext<(background: ChatBackground | null) => void>(() => {});

/** Paints `background` behind the whole shell while the calling page is mounted. */
export function useShellBackground(background: ChatBackground): void {
  const setBackground = useContext(ShellBackgroundContext);
  useEffect(() => {
    setBackground(background);
    return () => setBackground(null);
  }, [background, setBackground]);
}
