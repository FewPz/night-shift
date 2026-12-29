// Works out how cloth has to change so that its bones bring it to where it fell around a bent joint.
import { add, cross, dot, scale, subtract, unit, type Vec3 } from "../../../apps/web/src/game/building/mesh";
import { bent, ELBOW } from "./body";
import type { Patch } from "./patch";

/** What the angle of a joint adds to a patch, corner by corner, before its bones move it. */
export interface Bend {
  joint: string;
  /** In radians, when all of it is added. */
  angle: number;
  at: Vec3[];
  facing: Vec3[];
}

/** How far every bone of the sleeve goes when the elbow bends. */
const SHARES: Readonly<Record<string, number>> = { elbowHalfR: 0.5, elbowSwingR: 1, elbowR: 1 };

/** `there` is the same patch around the bent elbow. `share` is how much of the change a place takes part in. */
export function bendTo(patch: Patch, there: Patch, share: (at: Vec3) => number): Bend {
  const [at, facing]: [Vec3[], Vec3[]] = [[], []];
  patch.at.forEach((rest, i) => {
    const hold = patch.hold[i]!;
    const all = hold.reduce((sum, [, much]) => sum + much, 0);
    // What the bones do to a direction, as three columns, and how to undo that.
    const [x, y, z] = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as const).map((axis) =>
      hold.reduce((sum, [bone, much]) => add(sum, bent(axis, ELBOW.most * (SHARES[bone] ?? 0)), much / all), [0, 0, 0] as Vec3)) as [Vec3, Vec3, Vec3];
    const rows = [cross(y, z), cross(z, x), cross(x, y)] as const;
    const undo = (v: Vec3) => scale(rows.map((row) => dot(row, v)) as unknown as Vec3, 1 / dot(x, rows[0]));
    const own = share(rest);
    at.push(scale(subtract(add(undo(subtract(there.at[i]!, ELBOW.at)), ELBOW.at), rest), own));
    facing.push(scale(subtract(unit(undo(there.facing[i]!)), patch.facing[i]!), own));
  });
  return { joint: "elbowR", angle: ELBOW.most, at, facing };
}
