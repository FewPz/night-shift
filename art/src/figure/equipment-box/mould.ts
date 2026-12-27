// The triangles of the case. Its fields, grooves and scratches are too shallow to change its outline, so they are only painted:
// `case.ts` knows which way they face.
import type { Vec3 } from "../../../../apps/web/src/game/building/mesh";
import type { Shaped } from "../solid";
import { CEILING, CUT, GAP, LID_LEAN, LOW, RAIL, TOP, wallOut, WELL } from "./case";
import { COLLAR, HINGE, HOLLOW, type Outline, SHELL, SIZE } from "./size";
import { type Ring, Skin } from "./skin";

const SPLIT = SIZE.split;
/** Triangles around a corner of the case. */
const BEND = 4;

const DOWN: Vec3 = [0, -1, 0];
const UP: Vec3 = [0, 1, 0];

export function mouldBody(): Shaped {
  const wall = (y: number, out = 0, bevel = false): Ring => ({ outline: SHELL, out: wallOut(y) + out, y, bevel });
  const collar = (y: number, out: number, bevel = false): Ring => ({ outline: SHELL, out, y, bevel });
  const bottom = wall(LOW, -0.016);
  const skin = new Skin();
  skin.cover([bottom], -1).loft([
    bottom, wall(LOW + 0.0047, -0.0047, true), wall(LOW + 0.016, 0, true), wall(SPLIT - 0.0305),
    collar(SPLIT - 0.03, COLLAR - CUT), collar(SPLIT - 0.03 + CUT, COLLAR, true), collar(SPLIT - CUT, COLLAR), collar(SPLIT, COLLAR - CUT, true),
    { outline: HOLLOW, out: 0.001, y: SPLIT }, { outline: HOLLOW, out: 0, y: SPLIT - 0.001, bevel: true }, { outline: HOLLOW, out: 0, y: SPLIT - 0.03 },
  ], BEND, [DOWN]);
  for (const x of [-0.128, 0.128]) {
    const foot: Outline = { x, wide: 0.021, front: -0.147, back: -0.109, corner: 0.007 };
    skin.loft([{ outline: foot, out: -0.003, y: 0 }, { outline: foot, out: 0, y: 0.003, bevel: true }, { outline: foot, out: 0, y: 0.036 }], 1, [DOWN]);
  }
  for (const x of [-0.1, 0.1]) skin.rod(x - 0.029, x + 0.029, HINGE);
  return skin.shaped;
}

export function mouldLid(): Shaped {
  const low = SPLIT + GAP;
  const wall = (y: number, out = 0, bevel = false): Ring => ({ outline: SHELL, out: out - LID_LEAN * (y - SPLIT), y, bevel });
  const collar = (y: number, out: number, bevel = false): Ring => ({ outline: SHELL, out, y, bevel });
  const top = wall(TOP, -0.024, true);
  const well: Ring = { outline: WELL, out: 0, y: TOP };
  const floor: Ring = { outline: WELL, out: -0.004, y: TOP - WELL.deep };
  const skin = new Skin();
  skin.loft([
    { outline: HOLLOW, out: 0, y: CEILING - 0.02 }, { outline: HOLLOW, out: 0, y: low + 0.001 }, { outline: HOLLOW, out: 0.001, y: low, bevel: true },
    collar(low, COLLAR - CUT), collar(low + CUT, COLLAR, true), collar(SPLIT + 0.0275, COLLAR), collar(SPLIT + 0.03, COLLAR - CUT, true),
    wall(SPLIT + 0.0305), wall(TOP - 0.024), wall(TOP - 0.007, -0.007, true), top,
  ], BEND, [undefined, UP]);
  skin.cover([top, well], 1, [BEND, 3]).loft([well, floor], 3).cover([floor], 1, [3]);
  for (const side of [-1, 1]) {
    const rail: Outline = { ...RAIL, x: side * RAIL.x };
    const upper: Ring = { outline: rail, out: -0.0045, y: TOP + RAIL.high, bevel: true };
    skin.loft([{ outline: rail, out: 0.001, y: TOP - 0.0005 }, { outline: rail, out: 0, y: TOP + RAIL.high - 0.0045 }, upper], 2, [undefined, UP]).cover([upper], 1, [2]);
  }
  return skin.shaped;
}
