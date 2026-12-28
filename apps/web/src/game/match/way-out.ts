import { IT_BUILDING } from "@night-shift/shared/map";
import type { Vec3 } from "@night-shift/shared/movement";

/** Metres between the middle of a door and somebody who pushes it, and how near they get to its frame. */
const [OFF, BESIDE] = [0.65, 0.35];

interface WayOut {
  /** The middle of the door on the floor, and which way it looks into the building, as a vector of length 1. */
  door: Vec3;
  in: { x: number; z: number };
  half: number;
}

/** The ways out of the building, by their ids. */
const WAYS_OUT = new Map(
  IT_BUILDING.data.exits.flatMap(({ id, at: [x, y, z] }): [string, WayOut][] =>
    IT_BUILDING.data.walls.flatMap(({ from, to, open = [] }): [string, WayOut][] => {
      const door = open.find((opening) => opening.id === id);
      if (!door) return [];
      const alongX = from[1] === to[1];
      const middle = alongX ? { x: door.at, y, z: from[1] } : { x: from[0], y, z: door.at };
      return [[id, { door: middle, in: alongX ? { x: 0, z: Math.sign(z - middle.z) } : { x: Math.sign(x - middle.x), z: 0 }, half: door.w / 2 }]];
    }),
  ),
);

/**
 * How far inside of the middle of a door its leaves are, so many metres to one side of that. The panes of the main one have
 * frames, and slide in front of each other.
 */
const LEAVES: Readonly<Record<string, (aside: number) => number>> = {
  "exit-main": (aside) => (aside < 0.09 ? -0.01 : aside < 0.66 ? -0.03 : aside < 0.84 || aside > 1.34 ? 0.05 : 0.03),
  "exit-fire": () => 0.014,
};

/** Moves a place in the world onto the leaves of the way out that is next to it. */
export function ontoDoor(at: Vec3): void {
  const far = ({ door: { x, y, z } }: WayOut) => Math.hypot(at.x - x, at.y - y, at.z - z);
  const [id, { door, in: way }] = [...WAYS_OUT].reduce((best, one) => (far(one[1]) < far(best[1]) ? one : best));
  if (way.z) at.z = door.z + way.z * LEAVES[id]!(Math.abs(at.x - door.x));
  else at.x = door.x + way.x * LEAVES[id]!(Math.abs(at.z - door.z));
}

/** Where somebody who comes from there stands to push a way out open, and which way they look then. */
export function placeAtExit(id: string, from: Vec3): { place: Vec3; facing: number } {
  const { door, in: way, half } = WAYS_OUT.get(id)!;
  // As far along the door as they are already, so that two of them can push it together.
  const along = Math.max(BESIDE - half, Math.min(half - BESIDE, (from.x - door.x) * Math.abs(way.z) + (from.z - door.z) * Math.abs(way.x)));
  return {
    place: { x: door.x + way.x * OFF + along * Math.abs(way.z), y: door.y, z: door.z + way.z * OFF + along * Math.abs(way.x) },
    facing: Math.atan2(way.x, way.z),
  };
}
