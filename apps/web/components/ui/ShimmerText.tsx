import clsx from "clsx";

export type ShimmerTextProps = {
  /** The text to shimmer. Duplicated into data-text for the gradient mask. */
  children: string;
  className?: string;
};

/**
 * Animated "working" text. A gradient band sweeps across the glyphs via a
 * ::before layer masked with background-clip: text — no spinner, no JS.
 *
 * `children` must be a plain string: it is mirrored into `data-text` so the
 * pseudo-element can paint the exact same glyphs.
 */
export function ShimmerText({ children, className }: ShimmerTextProps): JSX.Element {
  return (
    <span className={clsx("t-shimmer", className)} data-text={children}>
      {children}
    </span>
  );
}
