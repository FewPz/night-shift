import { add, type Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { clamp } from "../../noise";
import { type Distance, outwards } from "../solid";

/** How much light everything around lets through to a place on a surface, from 0 to 1. */
export function openness(around: Distance, at: Vec3, facing: Vec3): number {
  let open = 1;
  for (const [far, weight] of [[0.004, 0.5], [0.01, 0.4], [0.022, 0.32], [0.05, 0.26]] as const) {
    open -= weight * clamp(1 - around(...add(at, facing, far)) / far);
  }
  return clamp(open, 0.1);
}

/** The exact direction of a shape at a place, and how open it is there. */
export const light = (shape: Distance, around: Distance) => (at: Vec3): { facing: Vec3; open: number } => {
  const facing = outwards(shape, ...at);
  // Triangles cut corners, so the place can be a little below or above the shape that is meant.
  return { facing, open: openness(around, add(at, facing, -shape(...at)), facing) };
};
