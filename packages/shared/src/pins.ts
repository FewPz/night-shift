import type { Item } from "./items";
import type { BoxKind } from "./map/types";
import type { Part, RackNeed } from "./repair";

// How survivors show each other something without a word: they look at it and pin it, and for a moment all of them see a mark there, also
// through walls. Everybody has one pin. Pinning the same thing again takes it away, and another thing gets it instead. The server judges
// what somebody looks at and whether they can see it. It never tells the ghost anything about it. Every number is a first guess.

export const PIN = {
  /** Milliseconds for which a pin stays. */
  lasts: 6000,
  /** Milliseconds between two pins of somebody, and how many they can set within a longer time. Taking one away is always possible. */
  rests: 1000, most: 5, within: 10_000,
  /** Metres from which something can be pinned. From further away the haze leaves nothing of it. */
  far: 40,
  /** The camera of whoever pins is at most so many metres away from their head. It is 1.9 m behind it, and they may have run on for a moment. */
  camera: 3.6,
  /** The same place is pinned again within so many metres. */
  same: 1.5,
} as const;

/** What a pin is on, and what whoever reads it has to know about that. */
export type Pinned =
  /** The place where the ghost was seen. The pin does not follow it. */
  | { kind: "ghost" }
  | { kind: "thing"; what: Part | Item }
  /** The session id of whoever it belongs to. */
  | { kind: "card"; what: string }
  | { kind: "box"; what: BoxKind }
  /** What it needs next. */
  | { kind: "rack"; what: Exclude<RackNeed, "nothing"> }
  | { kind: "closet" }
  | { kind: "screen" }
  /** Nobody knows which of them open before some of them do. */
  | { kind: "exit"; what: "unknown" | "open" | "shut" }
  /** A place on the floor, where everybody should come. */
  | { kind: "floor" };

export type Pin = Pinned & {
  /** Another one for every pin of a match. */
  id: number;
  /** The session id of whoever has set it. */
  by: string;
  /** Where its mark floats. */
  x: number;
  y: number;
  z: number;
};

interface Place {
  x: number;
  y: number;
  z: number;
}

/** Something that can be looked at, as a box that stands on the floor: the middle of its lower side, its size, and how far it is turned, in degrees like on the map. */
export interface Shape extends Place {
  size: readonly [width: number, height: number, depth: number];
  turn?: number;
}

/** So many metres beside something still count for every metre that it is away, because nobody has a cross in the middle of their screen. */
const ASIDE = 0.045;

/** The way that somebody looks, one metre long. Both angles are in radians, and the second one goes up. */
export const wayOf = (yaw: number, pitch: number): Place => ({ x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) });

/** How far beside the middle of something somebody looks, in radians, or nothing if they look past it. They see `far` metres at most, and `way` is one metre long. */
export function asideOf(from: Place, way: Place, { x, y, z, size, turn = 0 }: Shape, far: number, beside = ASIDE): number | undefined {
  const middle = { x: x - from.x, y: y + size[1] / 2 - from.y, z: z - from.z };
  const away = Math.hypot(middle.x, middle.y, middle.z);
  const more = away * beside;
  const [sin, cos] = [Math.sin((turn * Math.PI) / 180), Math.cos((turn * Math.PI) / 180)];
  const turned = (at: Place) => [at.x * cos - at.z * sin, at.y, at.x * sin + at.z * cos] as const;
  const [to, along] = [turned(middle), turned(way)];
  let [enters, leaves] = [0, far];
  for (const i of [0, 1, 2] as const) {
    const half = size[i] / 2 + more;
    if (Math.abs(along[i]) < 1e-9) {
      if (Math.abs(to[i]) > half) return undefined;
      continue;
    }
    const [a, b] = [(to[i] - half) / along[i], (to[i] + half) / along[i]];
    enters = Math.max(enters, Math.min(a, b));
    leaves = Math.min(leaves, Math.max(a, b));
  }
  // Whatever is around the camera or behind it is not what they look at.
  if (enters === 0 || enters > leaves) return undefined;
  return Math.acos(Math.max(-1, Math.min(1, (middle.x * way.x + middle.y * way.y + middle.z * way.z) / away)));
}

/** Keeps somebody from pinning all the time. */
export class PinPace {
  /** When they have set their last ones. */
  private times: number[] = [];

  /** Whether they can set another one. If so, it counts. */
  trySet(now: number): boolean {
    this.times = this.times.filter((time) => now - time < PIN.within);
    if (this.times.length >= PIN.most || now - (this.times.at(-1) ?? Number.NEGATIVE_INFINITY) < PIN.rests) return false;
    this.times.push(now);
    return true;
  }
}
