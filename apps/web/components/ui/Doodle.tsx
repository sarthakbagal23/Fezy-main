import Image from "next/image";

/**
 * The Muse mascot, as drawn.
 *
 * Each entry carries the file's intrinsic pixel size so `size` can mean one
 * thing everywhere: the rendered height. Widths follow from the real aspect
 * ratio, so a tall figure and a wide one placed at the same `size` look like
 * the same character at the same distance rather than one being squashed.
 *
 * Decoration only — every instance is `aria-hidden` with an empty alt, because
 * nothing here says anything the adjacent text doesn't already say.
 */
const DOODLES = {
  cheer: { src: "/doodlecheer.png", width: 114, height: 93 },
  computer: { src: "/doodlecomputer.png", width: 143, height: 111 },
  peekSide: { src: "/doodlepeakingside.png", width: 107, height: 143 },
  peekUp: { src: "/doodlepeakingup.png", width: 103, height: 77 },
  read: { src: "/doodleread.png", width: 87, height: 104 },
  sit: { src: "/doodlesit.png", width: 101, height: 103 },
  skate: { src: "/doodleskate.png", width: 99, height: 109 },
  water: { src: "/doodlewater.png", width: 106, height: 109 }
} as const;

export type DoodleVariant = keyof typeof DOODLES;

type DoodleProps = {
  variant: DoodleVariant;
  /** Rendered height in px; width follows the artwork's aspect ratio. */
  size?: number;
  className?: string;
  /** Loads eagerly — for the one doodle that's above the fold on arrival. */
  priority?: boolean;
};

export function Doodle({
  variant,
  size = 72,
  className,
  priority = false
}: DoodleProps): JSX.Element {
  const art = DOODLES[variant];
  const width = Math.round((art.width / art.height) * size);

  return (
    <Image
      alt=""
      aria-hidden="true"
      className={className ? `doodle ${className}` : "doodle"}
      height={size}
      priority={priority}
      src={art.src}
      width={width}
    />
  );
}
