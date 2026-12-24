import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

type AuthShellProps = {
  children: ReactNode;
  /** Omit when a focused child surface owns its own heading. */
  title?: string;
  subtitle?: string;
  /** Lets a focused auth surface widen or add its own card treatment. */
  cardClassName?: string;
};

/**
 * Shared wrapper for all auth pages.
 * Matches the landing page's visual language — minimal, centred, wordmark header.
 */
export function AuthShell({ children, title, subtitle, cardClassName }: AuthShellProps): JSX.Element {
  return (
    <div className="auth2-page">
      <header className="auth2-header">
        <Link className="auth2-wordmark" href="/">
          <Image src="/logo.png" alt="Fezy" width={30} height={30} priority />
          Fezy
        </Link>
      </header>

      <main className="auth2-main">
        <div className={`auth2-card${cardClassName ? ` ${cardClassName}` : ""}`}>
          {title || subtitle ? (
            <div className="auth2-card__heading">
              {title ? <h1 className="auth2-card__title">{title}</h1> : null}
              {subtitle ? <p className="auth2-card__sub">{subtitle}</p> : null}
            </div>
          ) : null}
          {children}
        </div>
      </main>
    </div>
  );
}
