"use client";

import { Button } from "glisse";
import Image from "next/image";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { createBrowserClient } from "../../lib/supabase";

type AuthSplitProps = {
  title: string;
  subtitle: string;
  children: ReactNode;
};

/**
 * Login / signup layout: artwork fills the left half, the form sits centred
 * in the right half. Below the md breakpoint the artwork is dropped.
 */
export function AuthSplit({ title, subtitle, children }: AuthSplitProps): JSX.Element {
  return (
    <div className="authx-page">
      <div className="authx-art" aria-hidden="true">
        <Image
          src="/loginart.png"
          alt=""
          fill
          priority
          sizes="(min-width: 860px) 50vw, 0px"
          className="authx-art__img"
        />
      </div>

      <div className="authx-panel">
        <Link className="authx-wordmark" href="/">
          <Image src="/logo.png" alt="Fezy" width={28} height={28} priority />
          Fezy
        </Link>

        <main className="authx-main">
          <div className="authx-card">
            <h1 className="authx-title">{title}</h1>
            <p className="authx-sub">{subtitle}</p>
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}

/** "or sign in with email" rule between the Google button and the form. */
export function AuthDivider({ children }: { children: ReactNode }): JSX.Element {
  return (
    <div className="authx-divider">
      <span />
      <p>{children}</p>
      <span />
    </div>
  );
}

/** A pill-shaped field with a leading icon, as in the reference layout. */
export function AuthPill({
  icon,
  invalid,
  children,
}: {
  icon: "mail" | "lock";
  invalid?: boolean;
  children: ReactNode;
}): JSX.Element {
  return (
    <div className={`authx-pill${invalid ? " authx-pill--error" : ""}`}>
      {icon === "mail" ? (
        <svg width="16" height="11" viewBox="0 0 16 11" fill="none" aria-hidden="true">
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M0 .55.571 0H15.43l.57.55v9.9l-.571.55H.57L0 10.45zm1.143 1.138V9.9h13.714V1.69l-6.503 4.8h-.697zM13.749 1.1H2.25L8 5.356z"
            fill="currentColor"
          />
        </svg>
      ) : (
        <svg width="13" height="17" viewBox="0 0 13 17" fill="none" aria-hidden="true">
          <path
            d="M13 8.5c0-.938-.729-1.7-1.625-1.7h-.812V4.25C10.563 1.907 8.74 0 6.5 0S2.438 1.907 2.438 4.25V6.8h-.813C.729 6.8 0 7.562 0 8.5v6.8c0 .938.729 1.7 1.625 1.7h9.75c.896 0 1.625-.762 1.625-1.7zM4.063 4.25c0-1.406 1.093-2.55 2.437-2.55s2.438 1.144 2.438 2.55V6.8H4.061z"
            fill="currentColor"
          />
        </svg>
      )}
      {children}
    </div>
  );
}

function GoogleLogo(): JSX.Element {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

/**
 * Starts Supabase's Google OAuth flow. Google sends the user back to
 * /api/auth/callback, which exchanges the code for a session and then
 * redirects to `next` (already sanitised there).
 */
export function GoogleButton({ next, label = "Continue with Google" }: { next?: string | null; label?: string }): JSX.Element {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start(): Promise<void> {
    setError(null);
    setBusy(true);
    const callback = new URL("/api/auth/callback", window.location.origin);
    if (next) callback.searchParams.set("next", next);

    const { error: oauthError } = await createBrowserClient().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: callback.toString() },
    });

    // On success the browser is already navigating to Google.
    if (oauthError) {
      setBusy(false);
      setError("Couldn\u2019t start Google sign-in. Please try again.");
    }
  }

  return (
    <>
      <Button
        className="authx-google"
        icon={<GoogleLogo />}
        loading={busy}
        onClick={start}
        size="lg"
        type="button"
        variant="glass"
      >
        {label}
      </Button>
      {error ? <p className="auth2-error authx-google__error" role="alert">{error}</p> : null}
    </>
  );
}
