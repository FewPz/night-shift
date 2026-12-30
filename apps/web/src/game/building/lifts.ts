import type { MapData } from "@night-shift/shared/map";
import type { Vec3 } from "./mesh";

// The doors of the lifts. Their models are made elsewhere, but whoever opens them during a match, or gets in, has to know where
// they are. All of them look south.

/** Width and height of a door, how far each of its two leaves slides aside, and where the middle of a leaf is behind the front of the wall. */
export const LIFT_DOOR = { width: 1.1, height: 2.15, slides: 0.53, behind: 0.05 } as const;
/** How wide, high and deep the cabin is, and where it begins behind the front of the wall. */
export const CABIN = { width: 1.72, height: 2.26, depth: 1.5, behind: 0.09 } as const;
/** Metres from the middle of a front with two doors to each of them. */
const ASIDE = 1.25;

export interface LiftDoor {
  /** The middle of its threshold, on the front of the wall. */
  at: Vec3;
  /** Which of the lifts stops behind it, at which of its stops, and where it goes from here. Behind some doors there is none. */
  opens: { lift: number; stop: 0 | 1; goal: string; up: boolean } | undefined;
}

/** Every door of a lift, also those that never open. */
export function liftDoorsOf({ fixtures, lifts }: Pick<MapData, "fixtures" | "lifts">): LiftDoor[] {
  return fixtures.filter(({ kind }) => kind === "liftPortal" || kind === "liftPortalRed").flatMap(({ at: [x, z], y }) =>
    [-ASIDE, ASIDE].map((aside): LiftDoor => {
      const at: Vec3 = [x + aside, y, z];
      const [opens] = lifts.flatMap(({ stops }, lift) =>
        ([0, 1] as const)
          .filter((stop) => Math.abs(stops[stop].at[0] - at[0]) < 0.3 && Math.abs(stops[stop].at[1] - y) < 0.3)
          .map((stop) => ({ lift, stop, goal: stops[stop === 0 ? 1 : 0].floor, up: stop === 0 })),
      );
      return { at, opens };
    }),
  );
}

/** The number of a leaf in the building: two for every stop of every lift. The left one is the first. */
export const liftLeaf = (lift: number, stop: number, leaf: number): number => (lift * 2 + stop) * 2 + leaf;
