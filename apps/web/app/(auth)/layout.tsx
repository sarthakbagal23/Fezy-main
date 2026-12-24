import type { Metadata } from "next";
import type { ReactNode } from "react";

/**
 * Auth pages (login, signup, forgot/reset password, verify email) must never
 * appear in search results while the product is pre-launch. `noindex` here
 * applies to every page in the (auth) group; individual pages still set their
 * own title/description, which merge over this. Kept crawlable (not disallowed
 * in robots.txt) so Google can actually see and honour the noindex.
 */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function AuthLayout({
  children,
}: {
  children: ReactNode;
}): JSX.Element {
  return <>{children}</>;
}
