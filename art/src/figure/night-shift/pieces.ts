// The three large pieces of the dust coat, from fallen cloth to triangles: where each of them lies on the
// pictures, where it ends, and which bones it follows.
import { dot, subtract, unit, type Vec2, type Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { step } from "../../noise";
import type { Hold } from "../bones";
import type { Cloth, Tube } from "../cloth";
import type { Grown } from "../module";
import { newPatch, onSheet, type Patch, type Region } from "../patch";
import { LEFT, RIGHT } from "./body";
import { back } from "./bones";
import { COAT, coat, dragged, draggedCoat, FRONT, leftOfCoat } from "./coat";
import { REGIONS } from "./regions";
import { leftOfSleeve, type Side, sleeve, SLEEVES } from "./sleeves";
import { outwardsOf, trimmed, type Trimmed } from "./trim";
import { reader } from "./wet-cloth";

/** `letFall` only has to keep what has fallen by itself already. */
function fallen(make: () => Tube, around: number, rows: number): Cloth {
  let tube: Tube | undefined;
  return {
    cut: (u, v) => {
      const { at } = (tube ??= make());
      const i = (Math.round(v * (rows - 1)) * around + (Math.round(u * around) % around)) * 3;
      return [at[i]!, at[i + 1]!, at[i + 2]!];
    },
    loose: () => [0, 0], held: () => true, touch: () => false, stiff: 0, levels: [[around, rows, 0]], seed: 0,
  };
}
export const CLOTHS = {
  gown: fallen(() => coat([[96, 82, 900], [192, 164, 420], [288, 246, 260]]), 288, 246),
  sleeveR: fallen(() => sleeve("R", [[48, 56, 900], [96, 112, 400], [136, 160, 220]]), 136, 160),
  sleeveL: fallen(() => sleeve("L", [[48, 56, 900], [96, 112, 400], [136, 160, 220]]), 136, 160),
};
export type PieceName = keyof typeof CLOTHS;

const mixed = (share: number, bone: string, rest: Hold): Hold => [...rest.map(([name, part]) => [name, part * (1 - share)] as const), [bone, share]];
/** The hem hangs on bones of its own, but wet cloth clings to the legs, and most of all in front, where the knees come through. */
export const coatHold = (u: number, v: number, at: Vec3): Hold => {
  const down = step(1.02, 0.86, at[1]);
  if (down <= 0) return mixed(draggedCoat(u, v), at[0] < 0 ? "armL" : "armR", back(at));
  const ahead = step(0.12, -0.08, at[2]);
  const right = step(-0.07, 0.07, at[0]);
  const clings = down * (0.8 + 0.14 * ahead);
  const shin = 0.8 * step(0.53, 0.36, at[1]);
  return [
    ["hips", 1 - down], ["hemFront", (down - clings) * ahead], ["hemBack", (down - clings) * (1 - ahead)],
    ["legR", clings * right * (1 - shin)], ["legL", clings * (1 - right) * (1 - shin)], ["kneeR", clings * right * shin], ["kneeL", clings * (1 - right) * shin],
  ];
};
const sleeveHold = (side: Side) => (u: number, v: number, at: Vec3): Hold => {
  const { elbow, upper, fore } = side === "R" ? RIGHT : LEFT;
  const high = Math.cos(u * 2 * Math.PI) * (side === "R" ? 1 : -1);
  const own = dragged(high) + (1 - dragged(high)) * step(0, 0.17, v);
  const bent = step(-0.045, 0.045, dot(subtract(at, elbow), unit([upper[0] + fore[0], upper[1] + fore[1], upper[2] + fore[2]])));
  const [low, top] = [[`elbow${side}`, own * bent], [`arm${side}`, own * (1 - bent)]] as const;
  return [low, top, ...back(at).map(([name, share]) => [name, share * (1 - own)] as const)];
};

export const holdOf: Record<PieceName, (u: number, v: number, at: Vec3) => Hold> = { gown: coatHold, sleeveR: sleeveHold("R"), sleeveL: sleeveHold("L") };

interface Plan {
  region: Region;
  whole: Parameters<typeof reader>[1];
  left: (u: number, v: number) => number;
  /** Where its part of the pictures begins on the cloth. A tube that is open there has two edges. */
  from: number;
  closed: boolean;
  /** Length around and along it, for the threads of the cloth. */
  metres: Vec2;
  size: number;
  triangles: number;
}
const sleevePlan = (side: Side): Plan => ({
  region: REGIONS[`sleeve${side}`], whole: SLEEVES[side], left: leftOfSleeve(side), from: 0, closed: true, metres: [0.36, 0.66], size: 128, triangles: 1500,
});
const PLANS: Record<PieceName, Plan> = {
  gown: { region: REGIONS.gown, whole: COAT, left: leftOfCoat, from: FRONT, closed: false, metres: [1.2, 1.45], size: 256, triangles: 6300 },
  sleeveR: sleevePlan("R"),
  sleeveL: sleevePlan("L"),
};

/** Chest and shoulders are looked at more closely, and get more of the pictures. */
const CLOSER = 0.3;
const downCloth = (down: number) => (1 + CLOSER - Math.sqrt((1 + CLOSER) ** 2 - 4 * CLOSER * down)) / (2 * CLOSER);
export const downPicture = (v: number) => v * (1 + CLOSER * (1 - v));

/** A place on a piece is given across and down its part of the pictures, from 0 to 1. */
export interface Piece {
  region: Region;
  metres: Vec2;
  /** The same place on the cloth, which goes around from +x over the back. */
  onCloth: (across: number, down: number) => Vec2;
  /** Metres to its nearest edge. */
  left: (across: number, down: number) => number;
  at: (across: number, down: number) => Vec3;
  mesh: Trimmed;
  size: number;
}
const known = new WeakMap<Tube, Piece>();
export function pieceOf({ cloths }: Grown, name: PieceName): Piece {
  const tube = cloths[name]!;
  const before = known.get(tube);
  if (before) return before;
  const { region, whole, left: leftOf, from, closed, metres, size, triangles } = PLANS[name];
  const read = reader(tube, whole);
  const out = new Float32Array(3);
  const onCloth = (across: number, down: number): Vec2 => [(across + from) % 1, downCloth(Math.min(1, Math.max(0, down)))];
  const left = (across: number, down: number) => leftOf(...onCloth(across, down));
  const at = (across: number, down: number): Vec3 => {
    read(...onCloth(across, down), out);
    return [out[0]!, out[1]!, out[2]!];
  };
  const piece: Piece = { region, metres, onCloth, left, at, size, mesh: trimmed({ at, left, closed, size, triangles }) };
  known.set(tube, piece);
  return piece;
}

export function patchOf(grown: Grown, name: PieceName): Patch {
  const { region, metres, onCloth, mesh } = pieceOf(grown, name);
  const hold = holdOf[name];
  return {
    ...newPatch(name, "gown"),
    at: mesh.at, facing: mesh.facing, index: mesh.index,
    spot: mesh.places.map((place) => onSheet(region, ...place)),
    metres: mesh.places.map(([across, down]) => [across * metres[0], onCloth(across, down)[1] * metres[1]]),
    hold: mesh.places.map((place, i) => hold(...onCloth(...place), mesh.at[i]!)),
  };
}

/** What a painter needs to know about a piece: the cloth with one place for every pixel, and which way the triangles face. */
export function canvasOf({ region, at, mesh, size }: Piece): { tube: Tube; coarse: Patch } {
  const [around, rows] = [region.w - 16, region.h - 16];
  const points = new Float32Array(around * rows * 3);
  for (let i = 0; i < around * rows; i++) points.set(at((i % around) / around, Math.floor(i / around) / (rows - 1)), i * 3);
  const outwards = outwardsOf(mesh, size, (across, down) => {
    const [a, b, c] = [at(across, down), at(Math.min(1 - 1e-7, across + 0.004), down), at(across, Math.min(1, down + 0.004))];
    const [p, q] = [subtract(b, a), subtract(c, a)];
    const way: Vec3 = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
    return Math.hypot(...way) > 0 ? unit(way) : [0, 1, 0];
  });
  return { tube: { around, rows, at: points }, coarse: { ...newPatch("net", "gown"), facing: outwards } };
}
