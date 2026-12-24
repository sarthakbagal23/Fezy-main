"use client";

import clsx from "clsx";
import Image from "next/image";

/** The three Fez mascots a person can pick from in the chat's settings. */
export const MASCOTS = {
  normal: { label: "Classic", src: "/fezynormal.png", width: 528, height: 503 },
  happy: { label: "Happy", src: "/fezyhappy.png", width: 576, height: 518 },
  mono: { label: "Ink", src: "/fezyblackwhite.png", width: 520, height: 461 }
} as const;

export type Mascot = keyof typeof MASCOTS;

export function isMascot(value: unknown): value is Mascot {
  return typeof value === "string" && value in MASCOTS;
}

type FezAvatarProps = {
  className?: string;
  size?: number;
  mascot?: Mascot;
};

/** Fez's face, sat in a soft circle, anywhere the agent speaks. */
export function FezAvatar({ className, size = 40, mascot = "normal" }: FezAvatarProps): JSX.Element {
  const art = MASCOTS[mascot];
  return (
    <span
      aria-hidden="true"
      className={clsx("fez-avatar", `fez-avatar--${mascot}`, className)}
      style={{ width: size, height: size }}
    >
      <Image alt="" height={art.height} src={art.src} width={art.width} />
    </span>
  );
}
