import type { Box, Vec3 } from "../movement/layout";
import { isAlongX, isDoor, OPENINGS } from "./compile";
import { LIFT } from "../tricks";
import type { Lift, MapData } from "./types";

/** What closes a doorway when the ghost locks it. */
export interface Door {
  id: string;
  box: Box;
  alongX: boolean;
}

const THICKNESS = 0.12;
/** Metres from a way out where somebody can push it open. */
const EXIT_REACH = 1.8;

/** The way out of the building that somebody stands at. */
export const exitAt = ({ exits }: Pick<MapData, "exits">, { x, y, z }: Vec3): MapData["exits"][number] | undefined =>
  exits.find(({ at }) => Math.hypot(x - at[0], z - at[2]) < EXIT_REACH && Math.abs(y - at[1]) < 1);

/** The lift that somebody stands in front of, and at which of its two stops. Where two of them are side by side, it is the one with the nearer door. */
export function liftAt({ lifts }: Pick<MapData, "lifts">, { x, y, z }: Vec3): { lift: Lift; stop: 0 | 1 } | undefined {
  let best: { lift: Lift; stop: 0 | 1 } | undefined;
  let least: number = LIFT.reach;
  for (const lift of lifts) {
    for (const stop of [0, 1] as const) {
      const { at } = lift.stops[stop];
      const far = Math.hypot(x - at[0], z - at[2]);
      if (far < least && Math.abs(y - at[1]) < 1) [best, least] = [{ lift, stop }, far];
    }
  }
  return best;
}

/** All doors that can be locked. The ways out of the building have doors of their own. */
export function doorsOf({ walls, exits }: Pick<MapData, "walls" | "exits">): Door[] {
  return walls.flatMap(({ from, to, y, open = [] }) =>
    open.flatMap((opening) => {
      const { id, at, w, up = 0 } = opening;
      if (!id || !isDoor(opening) || exits.some((exit) => exit.id === id)) return [];
      const height = OPENINGS[opening.kind].free;
      const alongX = isAlongX(from, to);
      const [x, z] = alongX ? [at, from[1]] : [from[0], at];
      const size = alongX ? { x: w, y: height, z: THICKNESS } : { x: THICKNESS, y: height, z: w };
      return [{ id, alongX, box: { center: { x, y: y + up + height / 2, z }, size } }];
    }),
  );
}
