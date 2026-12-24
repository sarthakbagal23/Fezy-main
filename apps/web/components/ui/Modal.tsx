"use client";

import clsx from "clsx";
import { Sheet } from "glisse";
import type { ReactNode } from "react";

export type ModalProps = {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  /** A button for the sheet's top corner, as iOS's Done (the close button moves to the other corner). */
  action?: ReactNode;
  className?: string;
  /** Whether a drag down, Escape or a press outside may close it (e.g. not mid-save). */
  dismissible?: boolean;
};

/**
 * Every popup in the app: a glisse sheet that slides up from the bottom, as
 * iOS 26's does. It's as tall as what it holds, and drags down to close.
 * glisse handles focus, Escape and the dimmed page behind.
 */
export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  action,
  className,
  dismissible = true
}: ModalProps): JSX.Element {
  return (
    <Sheet
      action={action}
      className={clsx("ui-sheet", className)}
      closeButton
      dismissible={dismissible}
      handle
      onOpenChange={(next: boolean) => {
        if (!next) onClose();
      }}
      open={open}
      title={title}
    >
      <div className="ui-sheet__body">{children}</div>
      {footer ? <div className="ui-sheet__footer">{footer}</div> : null}
    </Sheet>
  );
}
