import clsx from "clsx";
import type { HTMLAttributes, ReactNode } from "react";

export type CardPadding = "sm" | "md" | "lg";

export type CardProps = {
  padding?: CardPadding;
  hover?: boolean;
  children: ReactNode;
} & HTMLAttributes<HTMLElement>;

export function Card({
  padding = "md",
  hover = false,
  className,
  children,
  ...props
}: CardProps): JSX.Element {
  return (
    <article
      {...props}
      className={clsx(
        "ui-card",
        `ui-card--${padding}`,
        hover && "ui-card--hover",
        className
      )}
    >
      {children}
    </article>
  );
}
