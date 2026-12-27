import type { Role } from "@night-shift/shared";

/** How bright everything is that shines here, where 1 is as bright as it ever is for long. */
export interface Levels {
  /** A room beside the corridor whose door stands open, and the corridor. */
  room: number;
  corridor: number;
  /** The lamp that hangs in front of the lifts. */
  lamp: number;
  /** The numbers above the lifts. In the dark, eyes get used to them. */
  numbers: number;
  /** The screen that the ghost has in place of a face, and the one that shines behind it. */
  screen: number;
}

export const AT_REST: Record<Role, Levels> = {
  survivor: { room: 1, corridor: 1, lamp: 1, numbers: 0.12, screen: 0 },
  ghost: { room: 0, corridor: 0, lamp: 0, numbers: 1, screen: 1 },
};

/** Seconds and brightness, one pair after the other. */
type Curve = readonly (readonly [second: number, level: number])[];

/** What the lights do when somebody else takes the place. Nothing here flashes more than three times a second. */
export interface Change {
  /** When it is darkest, so that nobody sees who comes and goes. */
  swap: number;
  end: number;
  curves: Readonly<Record<keyof Levels, Curve>>;
}

export const CHANGES: Record<"ghost" | "survivor" | "clothes", Change> = {
  // The lamps give up one by one, the last one after a fight. Then something switches itself on.
  ghost: {
    swap: 1.5,
    end: 2.6,
    curves: {
      room: [[0, 1], [0.05, 0]],
      corridor: [[0.26, 1], [0.3, 0.3], [0.4, 0.7], [0.46, 0]],
      lamp: [[0.62, 1], [0.67, 0.25], [0.8, 0.95], [1.05, 0.8], [1.1, 0.1], [1.22, 0.3], [1.45, 0]],
      numbers: [[1.5, 0.12], [2.5, 1]],
      screen: [[1.85, 0], [1.9, 1.3], [2.02, 0.45], [2.14, 1.1], [2.6, 1]],
    },
  },
  survivor: {
    swap: 0.5,
    end: 2,
    curves: {
      screen: [[0, 1], [0.05, 0.35], [0.16, 0.9], [0.32, 0]],
      numbers: [[0, 1], [0.45, 0.12]],
      lamp: [[0.75, 0], [0.8, 0.5], [0.9, 0.06], [1.15, 0.06], [1.2, 1.12], [1.5, 1]],
      corridor: [[1.5, 0], [1.54, 1.1], [1.7, 1]],
      room: [[1.86, 0], [1.9, 1]],
    },
  },
  clothes: {
    swap: 0.3,
    end: 0.85,
    curves: {
      room: [[0, 1]],
      corridor: [[0, 1]],
      lamp: [[0, 1], [0.06, 0.12], [0.2, 0], [0.42, 0], [0.47, 0.75], [0.56, 0.55], [0.85, 1]],
      numbers: [[0, 0.12]],
      screen: [[0, 0]],
    },
  },
};

function read(curve: Curve, second: number): number {
  const next = curve.findIndex(([at]) => at > second);
  if (next < 0) return curve.at(-1)![1];
  if (next === 0) return curve[0]![1];
  const [[from, a], [till, b]] = [curve[next - 1]!, curve[next]!];
  return a + ((b - a) * (second - from)) / (till - from);
}

export function levelsAt({ curves }: Change, second: number): Levels {
  return {
    room: read(curves.room, second), corridor: read(curves.corridor, second), lamp: read(curves.lamp, second), numbers: read(curves.numbers, second), screen: read(curves.screen, second),
  };
}

/** When the lamp fails for a moment, in seconds, over and over again. */
const FAILS = [8.4, 19.7, 24.9, 38.2, 51.6] as const;
const ROUND = 60;
const FAIL: Curve = [[0, 1], [0.04, 0.14], [0.17, 0.1], [0.22, 0.85], [0.34, 0.4], [0.42, 0.95], [0.6, 1]];

/** How many times the lamp has failed until now, and for how long the last time is over. */
export function lastFail(seconds: number): { count: number; since: number } {
  const second = seconds % ROUND;
  const done = FAILS.filter((at) => at <= second).length;
  const count = Math.floor(seconds / ROUND) * FAILS.length + done;
  return { count, since: count === 0 ? Number.POSITIVE_INFINITY : done === 0 ? second + ROUND - FAILS.at(-1)! : second - FAILS[done - 1]! };
}

/** The lamp left alone: a loose contact, and a current that is never quite even. */
export const flicker = (seconds: number): number => read(FAIL, lastFail(seconds).since) * (1 - 0.05 * Math.sin(seconds * 1.9) ** 2 * Math.sin(seconds * 0.7) ** 2);
