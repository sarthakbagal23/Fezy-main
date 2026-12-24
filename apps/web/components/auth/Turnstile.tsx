"use client";

import Script from "next/script";
import { useEffect, useRef, useState, type ComponentProps } from "react";
import { isTurnstileEnabled } from "../../lib/turnstile-config";

type TurnstileApi = {
  render: (container: HTMLElement, options: Record<string, unknown>) => string;
  remove: (widgetId: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

type TurnstileProps = {
  action: string;
  onTokenChange: (token: string | null) => void;
  resetKey: number;
};

/** Cloudflare Turnstile widget used before sensitive public auth operations. */
export function Turnstile({
  action,
  onTokenChange,
  resetKey
}: TurnstileProps): JSX.Element | null {
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const onTokenChangeRef = useRef(onTokenChange);
  const [ready, setReady] = useState(false);
  const enabled = isTurnstileEnabled();

  useEffect(() => {
    onTokenChangeRef.current = onTokenChange;
  }, [onTokenChange]);

  useEffect(() => {
    if (!enabled || !siteKey || !ready || !containerRef.current || !window.turnstile) {
      return undefined;
    }

    const widget = window.turnstile.render(containerRef.current, {
      sitekey: siteKey,
      action,
      // Match the site theme (set on <html> before paint).
      theme: document.documentElement.dataset.theme === "dark" ? "dark" : "light",
      callback: (token: unknown) =>
        onTokenChangeRef.current(typeof token === "string" ? token : null),
      "expired-callback": () => onTokenChangeRef.current(null),
      "error-callback": () => onTokenChangeRef.current(null)
    });
    widgetId.current = widget;

    return () => {
      if (widgetId.current) window.turnstile?.remove(widgetId.current);
      widgetId.current = null;
    };
  }, [action, enabled, ready, resetKey, siteKey]);

  if (!enabled) return null;

  if (!siteKey) {
    return (
      <p className="auth2-error" role="alert">
        Bot protection is not configured. Please try again later.
      </p>
    );
  }

  return (
    <>
      <Script
        {...({
          src: "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit",
          strategy: "afterInteractive",
          onReady: () => setReady(true)
        } as unknown as ComponentProps<typeof Script>)}
      />
      <div aria-label="Bot protection" ref={containerRef} />
    </>
  );
}
