/** Site-wide light/dark theme, kept in a cookie so every page can paint it
 *  before React loads (see THEME_SCRIPT) and the server can read it. */
export const THEME_COOKIE = "fezy-theme";

export type Theme = "light" | "dark";
/** @deprecated The theme is site-wide now; kept for older imports. */
export type DashboardTheme = Theme;

export function parseTheme(value: string | undefined | null): Theme {
  return value === "dark" ? "dark" : "light";
}

/** Page background per theme, for the browser chrome (theme-color). */
export const THEME_CHROME: Record<Theme, string> = { light: "#ffffff", dark: "#000000" };

/**
 * Runs in <head> before first paint: puts the saved theme on <html> so a
 * page never flashes light before turning dark. Tiny and dependency-free.
 */
export const THEME_SCRIPT = `(function(){try{var m=document.cookie.match(/(?:^|; )${THEME_COOKIE}=(dark|light)/);var t=m?m[1]:"light";var d=document.documentElement;d.dataset.theme=t;d.style.colorScheme=t;var c=t==="dark"?"${THEME_CHROME.dark}":"${THEME_CHROME.light}";var s=function(){var e=document.querySelector('meta[name="theme-color"]');if(e)e.setAttribute("content",c)};s();document.addEventListener("DOMContentLoaded",s)}catch(e){}})();`;
