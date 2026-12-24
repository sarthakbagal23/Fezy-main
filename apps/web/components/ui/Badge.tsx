import clsx from "clsx";
import type { HTMLAttributes, ReactNode } from "react";

export type BadgeVariant = "default" | "success" | "danger" | "warning";

export type BadgeProps = {
  variant?: BadgeVariant;
  children: ReactNode;
} & HTMLAttributes<HTMLSpanElement>;

export function Badge({
  variant = "default",
  className,
  children,
  ...props
}: BadgeProps): JSX.Element {
  return (
    <span {...props} className={clsx("ui-badge", `ui-badge--${variant}`, className)}>
      {children}
    </span>
  );
}
