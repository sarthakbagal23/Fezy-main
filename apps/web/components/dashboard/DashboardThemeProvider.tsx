"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { Theme } from "../../lib/theme";
import { useTheme } from "../theme/useTheme";

type ThemeContextValue = {
  theme: Theme;
  setTheme: (theme: Theme) => void;
};

const ThemeContext = createContext<ThemeContextValue>({ theme: "light", setTheme: () => {} });

/** The site-wide theme, seeded with what the server read from the cookie. */
export function DashboardThemeProvider({
  initialTheme,
  children
}: {
  initialTheme: Theme;
  children: ReactNode;
}): JSX.Element {
  const { theme, setTheme } = useTheme(initialTheme);
  const value = useMemo(() => ({ theme, setTheme }), [theme, setTheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useDashboardTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
