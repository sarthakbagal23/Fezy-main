"use client";

import clsx from "clsx";
import { Button as GlassButton, Spinner } from "glisse";
import type { ButtonHTMLAttributes, MouseEvent, ReactNode } from "react";

export type ButtonVariant = "primary" | "secondary" | "danger" | "ghost";
export type ButtonSize = "sm" | "md";

export type ButtonProps = {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  fullWidth?: boolean;
  children: ReactNode;
} & ButtonHTMLAttributes<HTMLButtonElement>;

/**
 * The app's button, drawn by glisse: primary is the filled accent, secondary
 * and ghost are clear glass, danger is red glass. While loading, the label
 * steps aside for a spinner and the button keeps its width.
 */
export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  fullWidth = false,
  disabled,
  className,
  children,
  type = "button",
  onClick,
  ...props
}: ButtonProps): JSX.Element {
  return (
    <GlassButton
      {...props}
      aria-busy={loading || undefined}
      aria-disabled={loading || undefined}
      className={clsx("ui-btn", fullWidth && "ui-btn--full", loading && "ui-btn--loading", className)}
      destructive={variant === "danger"}
      disabled={disabled}
      onClick={(event: MouseEvent<HTMLButtonElement>) => {
        if (loading) {
          event.preventDefault();
          return;
        }
        onClick?.(event);
      }}
      size={size === "sm" ? "md" : "lg"}
      type={type}
      variant={variant === "primary" ? "filled" : "glass"}
    >
      <span aria-hidden={loading || undefined} className={clsx("ui-btn__content", loading && "ui-btn__content--hidden")}>
        {children}
      </span>
      {loading ? (
        <span className="ui-btn__spinner">
          <Spinner size="sm" aria-label="Loading" />
        </span>
      ) : null}
    </GlassButton>
  );
}
