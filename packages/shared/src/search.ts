// How a box is searched. A light runs around a ring, three rounds long, and in every round it passes two marks: one for
// E, and then one for Q. Each key has to be pressed while the light is on its mark. The server draws the marks and
// judges every press. The page follows the same rules, to show at once what the server is going to say.

export type SearchKey = "E" | "Q";
export const SEARCH_KEYS = ["E", "Q"] as const;

export function isSearchKey(value: unknown): value is SearchKey {
  return SEARCH_KEYS.some((key) => key === value);
}

/** Milliseconds that the light needs for each round. */
export const ROUND_MS = [2000, 1750, 1500] as const;
/** So many marks have to be hit before a box opens. */
export const SEARCH_HITS = ROUND_MS.length * SEARCH_KEYS.length;

/** Half the length of a mark, as a share of the ring. */
export const MARK_HALF = 0.075;
/** Where the middle of the mark for E can be, and of the one for Q. */
const MARK_PLACES = [
  [0.2, 0.42],
  [0.62, 0.86],
] as const;

/** Milliseconds that the light waits, so that the marks can be seen before it runs. It takes longer after a miss. */
export const FIRST_WAIT_MS = 800;
export const NEXT_WAIT_MS = 1300;
/** The same key again so shortly after a hit is a finger that slipped, and not a miss. */
const SLIP_MS = 220;

export interface SearchCheck {
  /** The round that it starts with, from 0 on. */
  round: number;
  /** Milliseconds until the light starts to run. */
  wait: number;
  /** The middle of every mark from this round to the last one, as a share of the ring. */
  marks: number[];
}

/** `random` returns numbers from 0 to 1. */
export function drawCheck(round: number, wait: number, random: () => number): SearchCheck {
  const marks = ROUND_MS.slice(round).flatMap(() =>
    MARK_PLACES.map(([from, to]) => from + (to - from) * random()),
  );
  return { round, wait, marks };
}

/** Somebody's way through one check. All times are milliseconds since it began. */
export class SearchRun {
  /** The marks of this check that were hit. */
  hits = 0;
  private lastHit = Number.NEGATIVE_INFINITY;

  constructor(readonly check: SearchCheck) {}

  get done(): boolean {
    return this.hits >= this.check.marks.length;
  }

  /** The marks that were hit in this check and in those before it. */
  get allHits(): number {
    return this.check.round * SEARCH_KEYS.length + this.hits;
  }

  /** The round that the next mark is in. */
  get round(): number {
    return this.check.round + Math.floor(this.hits / SEARCH_KEYS.length);
  }

  /** The key that has to be pressed next. */
  get key(): SearchKey {
    return SEARCH_KEYS[this.hits % SEARCH_KEYS.length]!;
  }

  /** The round that the light is in, and the share of the ring that is behind it. It stops at the end of the last one. */
  lightAt(ms: number): { round: number; turn: number } {
    let left = Math.max(0, ms - this.check.wait);
    for (let round = this.check.round; round < ROUND_MS.length; round++) {
      if (left < ROUND_MS[round]!) return { round, turn: left / ROUND_MS[round]! };
      left -= ROUND_MS[round]!;
    }
    return { round: ROUND_MS.length - 1, turn: 1 };
  }

  press(key: SearchKey, ms: number): "hit" | "miss" | "nothing" {
    if (this.done || ms < this.check.wait) return "nothing";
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
    const long = ROUND_MS[this.round]!;
    const begins = this.check.wait + ROUND_MS.slice(this.check.round, this.round).reduce((sum, ms) => sum + ms, 0);
    const middle = this.check.marks[this.hits]!;
    return { from: begins + (middle - MARK_HALF) * long, to: begins + (middle + MARK_HALF) * long };
  }
}
