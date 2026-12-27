import type { BoxKind } from "./map/types";

// How a box is opened. Somebody has to kneel at it for a while, and what they have done stays done when they go away.
// The lid of an equipment box also jams three times, at moments that nobody knows before. Then a light runs around a
// ring and passes two marks: one for E, and then one for Q. Each key has to be pressed while the light is on its mark.
// Whoever misses one has to get up, and the ghost hears it. The server draws the moments and the marks, and judges every
// press. The page follows the same rules, to show at once what the server is going to say.

export type SearchKey = "E" | "Q";
export const SEARCH_KEYS = ["E", "Q"] as const;

export function isSearchKey(value: unknown): value is SearchKey {
  return SEARCH_KEYS.some((key) => key === value);
}

/** Milliseconds that somebody has to work on a box until it opens. */
export const OPENING_MS: Readonly<Record<BoxKind, number>> = { general: 5000, equipment: 14_000 };
/** The checks on the way: milliseconds that the light needs to go around the ring in each of them. */
export const RINGS_MS: Readonly<Record<BoxKind, readonly number[]>> = { general: [], equipment: [2000, 1750, 1500] };

/** Milliseconds for which the marks can be seen before the light runs. */
export const WAIT_MS = 700;
/** Milliseconds before the first check, for getting down on the knees, and at least between two of them. */
const [SETTLE_MS, PAUSE_MS] = [900, 600];
/** So many milliseconds are always left to chance. Otherwise whoever comes back to a box would know when it jams. */
const CHANCE_MS = 1500;

/** Half the length of a mark, as a share of the ring. */
export const MARK_HALF = 0.075;
/** Where the middle of the mark for E can be, and of the one for Q. */
const MARK_PLACES = [
  [0.2, 0.42],
  [0.62, 0.86],
] as const;
/** The same key again so shortly after a hit is a finger that slipped, and not a miss. */
const SLIP_MS = 220;

export interface SearchCheck {
  /** Which of the checks of this box it is, from 0 on. */
  index: number;
  /** Milliseconds that the light needs for the ring. */
  ring: number;
  /** The middle of the mark for E and of the one for Q, as shares of the ring. */
  marks: [number, number];
}

/** `random` returns numbers from 0 to 1. */
export function drawCheck(kind: BoxKind, index: number, random: () => number): SearchCheck {
  const [e, q] = MARK_PLACES.map(([from, to]) => from + (to - from) * random()) as [number, number];
  return { index, ring: RINGS_MS[kind][index]!, marks: [e, q] };
}

/**
 * After how many milliseconds of work each check begins that is left, when `worked` are done and `passed` checks are
 * over. They never overlap. A box that is almost open waits for them a little.
 */
export function drawMoments(kind: BoxKind, worked: number, passed: number, random: () => number): number[] {
  const long = RINGS_MS[kind].slice(passed).map((ring) => WAIT_MS + ring + PAUSE_MS);
  const free = Math.max(CHANCE_MS, OPENING_MS[kind] - worked - SETTLE_MS - long.reduce((sum, ms) => sum + ms, 0));
  let from = worked + SETTLE_MS;
  return long
    .map(() => random() * free)
    .sort((a, b) => a - b)
    .map((later, i) => {
      const moment = from + later;
      from += long[i]!;
      return moment;
    });
}

/** Somebody's way through one check. All times are milliseconds since it began. */
export class SearchRun {
  /** The marks that were hit. */
  hits = 0;
  private lastHit = Number.NEGATIVE_INFINITY;

  constructor(readonly check: SearchCheck) {}

  get done(): boolean {
    return this.hits >= this.check.marks.length;
  }

  /** The key that has to be pressed next. */
  get key(): SearchKey {
    return SEARCH_KEYS[this.hits % SEARCH_KEYS.length]!;
  }

  /** The share of the ring that is behind the light. */
  lightAt(ms: number): number {
    return Math.max(0, Math.min(1, (ms - WAIT_MS) / this.check.ring));
  }

  press(key: SearchKey, ms: number): "hit" | "miss" | "nothing" {
    if (this.done || ms < WAIT_MS) return "nothing";
    const slipped = key !== this.key && ms - this.lastHit < SLIP_MS;
    if (slipped) return "nothing";
    const { from, to } = this.nextMark();
    if (key !== this.key || ms < from || ms > to) return "miss";
    this.hits++;
    this.lastHit = ms;
    return "hit";
  }

  /** Whether the light has left the next mark behind. */
  isLate(ms: number): boolean {
    return !this.done && ms > this.nextMark().to;
  }

  /** When the light is on the mark that has to be hit next. */
  private nextMark(): { from: number; to: number } {
    const { marks, ring } = this.check;
    const middle = marks[this.hits]!;
    return { from: WAIT_MS + (middle - MARK_HALF) * ring, to: WAIT_MS + (middle + MARK_HALF) * ring };
  }
}
