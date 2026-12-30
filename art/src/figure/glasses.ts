// The glasses of the first student: a black frame of plastic, with a strip of metal behind each hinge.
import { add, cross, subtract, unit, type Vec3 } from "../../../apps/web/src/game/building/mesh";
import { FACE } from "./anatomy";
import { only } from "./bones";
import { FIRST } from "./first-head";
import { grid, newPatch, type Patch } from "./patch";
import { REGIONS } from "./regions";
import { through } from "./sweep";

/** The middle of the right glass and half of its size, seen from `FACE`. */
const GLASS = { x: 0.0334, y: -0.0046, wide: 0.0262, high: 0.0178 };
/** How far the front of the frame lies ahead: it is bent around the face a little, and leans forward at the top. */
const ahead = (x: number, y: number) => -0.0968 + 1.75 * x * x - 0.11 * (y - GLASS.y);

/** The rim around a glass: nearly a rectangle, with rounder corners below, where it is narrower too. */
function rim(turn: number): Vec3 {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const round = (value: number) => Math.sign(value) * Math.abs(value) ** (s > 0 ? 0.46 : 0.58);
  const y = GLASS.y + GLASS.high * round(s);
  const x = GLASS.x + GLASS.wide * round(c) * (1 + 0.05 * s);
  return [x, y, ahead(x, y)];
}
/** Beside the head from the hinge to the top of the ear, over which it goes, and down behind it. */
const ARM = through(([[0.0635, 0.0078, -0.0892], [0.0682, 0.0079, -0.0835], [0.068, 0.0087, -0.066], [0.066, 0.0102, -0.04], [0.066, 0.0122, -0.016], [0.066, 0.0136, 0.0025], [0.064, 0.0118, 0.0185], [0.06, -0.0015, 0.0315]] as const).map(([x, y, z]): Vec3 => {
  let out = x;
  while (FIRST.earless(FACE[0] + out, FACE[1] + y, FACE[2] + z) < 0.0019) out += 0.0002;
  return [out, y, z];
}));

/** A flat bar with rounded edges along a line. `size` is half its thickness to the side of `up`, and along it. */
function bar(patch: Patch, line: (t: number) => Vec3, rows: number, size: (t: number) => readonly [number, number], up: (t: number) => Vec3, spot: "frame" | "metal", sides = 8): void {
  const round = (value: number) => Math.sign(value) * Math.abs(value) ** 0.6;
  grid(patch, sides, rows, (u, t) => {
    const way = unit(subtract(line(t + 0.004), line(t - 0.004)));
    const high = up(t);
    const [thick, tall] = size(t);
    const turn = (u + 0.5 / sides) * 2 * Math.PI;
    return add(FACE, add(add(line(t), unit(cross(high, way)), round(Math.cos(turn)) * thick), high, round(Math.sin(turn)) * tall));
  }, { region: REGIONS[spot], follow: only("head"), metres: [0.02, 0.12], closed: true, spot: (u, v) => [0.1 + 0.8 * u, 0.1 + 0.8 * v] });
}

export function glasses(): Patch[] {
  const [frame, strip] = [newPatch("glasses", "plastic", true), newPatch("strip", "metal", true)];
  const middle: Vec3 = [GLASS.x, GLASS.y, ahead(GLASS.x, GLASS.y)];
  bar(frame, (t) => rim(t * 2 * Math.PI), 32, (t) => [0.0017, 0.0014 + 0.0011 * Math.max(0, Math.sin(t * 2 * Math.PI)) ** 0.7], (t) => unit(subtract(rim(t * 2 * Math.PI), middle)), "frame");
  // The bridge goes over the nose in a bow, and ends inside the rim.
  const bridge = through([[-0.004, 0.0058, ahead(0, 0.0058)], [0.004, 0.0056, ahead(0.004, 0.0056)], [0.0092, 0.0032, ahead(0.0092, 0.0032)]]);
  bar(frame, bridge, 4, () => [0.0017, 0.0021], () => [0, 1, 0], "frame");
  // The corner of the frame, and the arm behind it.
  const corner = through([[0.0568, 0.0078, ahead(0.0568, 0.0078)], [0.063, 0.0079, ahead(0.063, 0.0079)], [0.0672, 0.0079, -0.0868]]);
  bar(frame, corner, 3, () => [0.0018, 0.003], () => [0, 1, 0], "frame");
  bar(frame, ARM, 14, (t) => [0.0011, 0.0031 - 0.0014 * t], () => [0, 1, 0], "frame", 6);
  bar(strip, (t) => ARM(0.12 + 0.017 * t), 1, () => [0.0013, 0.0032], () => [0, 1, 0], "metal", 6);
  return [frame, strip].map((patch) => ({ ...patch, look: "trousers" }));
}
