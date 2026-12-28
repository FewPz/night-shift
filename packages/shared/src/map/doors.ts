import type { Box } from "../movement/layout";
import { isAlongX, isDoor, OPENINGS } from "./compile";
import type { MapData } from "./types";

/** What closes a doorway when the ghost locks it. */
export interface Door {
  id: string;
  box: Box;
  alongX: boolean;
}

const THICKNESS = 0.12;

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
