/**
 * The physics behind the Snow chat background, kept free of the DOM so it can
 * be tested. A ledge is anything snow can settle on (the chat's input bar): a
 * box with rounded ends whose top edge carries a drift, one height per column.
 */

/** Width of one drift column, in CSS pixels. */
export const COLUMN = 3;
/** The deepest a drift gets before new snow just tops up what melts. */
export const MAX_DEPTH = 13;
const MELT_PER_SECOND = 0.09;
/** How uneven neighbouring columns can be before snow slumps sideways. */
const MAX_SLOPE = 1.1;

export type LedgeBox = { left: number; top: number; width: number; height: number; radius: number };
export type Ledge = LedgeBox & { drift: number[] };

export type Flake = {
  x: number;
  y: number;
  radius: number;
  /** Downward speed in px/s. */
  speed: number;
  sway: number;
  swaySpeed: number;
  phase: number;
  opacity: number;
};

export function createLedge(box: LedgeBox): Ledge {
  return { ...box, drift: new Array<number>(Math.max(1, Math.ceil(box.width / COLUMN))).fill(0) };
}

/** Moves a ledge to where its element is now, stretching the drift if it changed width. */
export function moveLedge(ledge: Ledge, box: LedgeBox): Ledge {
  const columns = Math.max(1, Math.ceil(box.width / COLUMN));
  if (columns === ledge.drift.length) return Object.assign(ledge, box);
  const previous = ledge.drift;
  const drift = Array.from(
    { length: columns },
    (_, i) => previous[Math.min(previous.length - 1, Math.floor((i / columns) * previous.length))]
  );
  return Object.assign(ledge, box, { drift });
}

/** The bare top edge at x, following the rounded ends. Null when x misses the ledge. */
export function edgeAt(ledge: LedgeBox, x: number): number | null {
  const inside = x - ledge.left;
  if (inside < 0 || inside > ledge.width) return null;
  const radius = Math.min(ledge.radius, ledge.height / 2, ledge.width / 2);
  const intoCurve = Math.max(0, radius - Math.min(inside, ledge.width - inside));
  return ledge.top + radius - Math.sqrt(Math.max(0, radius * radius - intoCurve * intoCurve));
}

/** Snow can't pile up on the steep part of a rounded end, so drifts taper there. */
export function depthLimit(ledge: LedgeBox, x: number): number {
  const edge = edgeAt(ledge, x);
  if (edge === null) return 0;
  const radius = Math.max(1, Math.min(ledge.radius, ledge.height / 2, ledge.width / 2));
  const steepness = Math.min(1, (edge - ledge.top) / (radius * 0.55));
  const fromEnd = Math.min(x - ledge.left, ledge.left + ledge.width - x);
  return MAX_DEPTH * (1 - steepness) * Math.min(1, 0.35 + fromEnd / 60);
}

function columnAt(ledge: Ledge, x: number): number {
  return Math.min(ledge.drift.length - 1, Math.max(0, Math.floor((x - ledge.left) / COLUMN)));
}

/** Where a falling flake meets this ledge: the top of the drift at x. */
export function surfaceAt(ledge: Ledge, x: number): number | null {
  const edge = edgeAt(ledge, x);
  return edge === null ? null : edge - ledge.drift[columnAt(ledge, x)];
}

/** Adds one landed flake to the drift. */
export function settle(ledge: Ledge, x: number, radius: number): void {
  const centre = columnAt(ledge, x);
  const reach = Math.max(1, Math.round((radius * 2.5) / COLUMN));
  for (let i = centre - reach; i <= centre + reach; i += 1) {
    if (i < 0 || i >= ledge.drift.length) continue;
    const share = 1 - Math.abs(i - centre) / (reach + 1);
    const limit = depthLimit(ledge, ledge.left + (i + 0.5) * COLUMN);
    ledge.drift[i] = Math.min(limit, ledge.drift[i] + radius * 0.8 * share);
  }
}

/** Melts and slumps a drift so it reads as a soft bank instead of spikes. */
export function relax(ledge: Ledge, seconds: number): void {
  const { drift } = ledge;
  for (let i = 0; i < drift.length; i += 1) drift[i] = Math.max(0, drift[i] - MELT_PER_SECOND * seconds);
  // Fresh lumps ease into their neighbours, so the bank stays rounded.
  const ease = Math.min(0.5, seconds * 0.9);
  let left = drift[0];
  for (let i = 1; i < drift.length - 1; i += 1) {
    const here = drift[i];
    drift[i] = Math.min(depthLimit(ledge, ledge.left + (i + 0.5) * COLUMN), here + ((left + drift[i + 1]) / 2 - here) * ease);
    left = here;
  }
  for (let i = 1; i < drift.length; i += 1) {
    const excess = Math.abs(drift[i] - drift[i - 1]) - MAX_SLOPE;
    if (excess <= 0) continue;
    const shift = (excess / 2) * Math.sign(drift[i] - drift[i - 1]);
    drift[i] -= shift;
    drift[i - 1] += shift;
  }
}

/**
 * Moves one flake. Returns the ledge it landed on, if any. The whole step is
 * checked, not just where it ends, so a fast flake can't skip past the bar.
 */
export function fall(flake: Flake, ledges: Ledge[], seconds: number): Ledge | null {
  const from = flake.y;
  flake.phase += flake.swaySpeed * seconds;
  flake.x += Math.cos(flake.phase) * flake.sway * seconds;
  flake.y += flake.speed * seconds;

  for (const ledge of ledges) {
    const surface = surfaceAt(ledge, flake.x);
    if (surface === null) continue;
    // Drifted into the side of the bar rather than onto it: slide past the end.
    const fromLeft = flake.x - ledge.left;
    const fromRight = ledge.width - fromLeft;
    const beside = Math.min(fromLeft, fromRight) < ledge.radius && from + flake.radius > surface + 2;
    if (beside && flake.y - flake.radius < ledge.top + ledge.height) {
      flake.x = fromLeft < fromRight ? ledge.left - 0.5 : ledge.left + ledge.width + 0.5;
      continue;
    }
    const wasAbove = from - flake.radius <= ledge.top + ledge.height;
    if (wasAbove && flake.y + flake.radius >= surface) {
      flake.y = surface - flake.radius;
      return ledge;
    }
  }
  return null;
}
