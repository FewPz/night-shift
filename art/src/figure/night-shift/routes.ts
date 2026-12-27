// Where every cable runs. Turns around a limb are counted from its front over the right side of the body.
import { add, cross, dot, scale, subtract, unit, type Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { noise, step } from "../../noise";
import { peak } from "../brushes";
import type { Hold } from "../bones";
import { BONES } from "./bones";
import { FACING, JOINTS, LEFT, RIGHT, SCREEN } from "./body";
import type { Guide } from "./cords";
import type { Core, Ground } from "./lying";

/** A slice through a limb: its middle, and the ways to its front and to the right side of the body. */
interface Slice {
  middle: Vec3;
  ahead: Vec3;
  side: Vec3;
}
interface Limb {
  /** A slice so many metres along it. The trunk is measured from the floor. */
  slice: (along: number) => Slice;
  bones: readonly string[];
  /** How far from its middle it may reach, and what is taken for its size where there is nothing. */
  reach: (along: number) => number;
  usual: number;
  /** From where to where cables go around all of it. Elsewhere they climb over shoulder and collar, and keep to what is nearest. */
  whole: readonly [from: number, to: number];
}

const between = (points: readonly (readonly [number, number])[], x: number): number => {
  const i = Math.max(0, Math.min(points.length - 2, points.findIndex(([at]) => at > x) - 1));
  const [[x0, y0], [x1, y1]] = [points[i]!, points[i + 1]!];
  return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
};
const SPINE = [[0.4, 0.045], [0.995, 0.05], [1.125, 0.07], [1.28, 0.05], [1.4, 0], [1.47, -0.03]] as const;

const slab = (middle: Vec3, way: Vec3, front: Vec3): Slice => {
  const ahead = unit(add(front, way, -dot(front, way)));
  const side = unit(cross(ahead, way));
  return { middle, ahead, side: side[0] < 0 ? scale(side, -1) : side };
};
const arm = ({ shoulder, upper, elbow, fore }: typeof LEFT): Limb["slice"] => (along) => {
  const bent = step(0.29, 0.39, along);
  const middle = along < 0.34 ? add(shoulder, upper, along) : add(elbow, fore, along - 0.34);
  return slab(middle, unit(add(scale(upper, 1 - bent), fore, bent)), [0, 0, -1]);
};
/** A wet sleeve hangs far off the arm. Below the elbow it is torn, and a cable goes under the rags. */
const sleeve = (along: number) => (along < 0.4 ? 0.14 : 0.06);
const NECK: Vec3 = [0, 1.44, -0.012];
const NECK_WAY = unit(subtract([0, 1.52, -0.145], NECK));
const SHIN = unit(subtract(JOINTS.ankle, JOINTS.knee));

const LIMBS = {
  trunk: { slice: (y) => ({ middle: [0, y, between(SPINE, y)], ahead: [0, 0, -1], side: [1, 0, 0] }), bones: ["hips", "spine", "chest", "hemFront", "hemBack"], reach: () => 0.26, usual: 0.13, whole: [0, 1.3] },
  neck: { slice: (along) => slab(add(NECK, NECK_WAY, along), NECK_WAY, [0, -1, 0]), bones: ["chest", "neck", "head"], reach: () => 0.085, usual: 0.05, whole: [1, 1] },
  armL: { slice: arm(LEFT), bones: ["armL", "elbowL", "handL"], reach: sleeve, usual: 0.04, whole: [0.1, 1] },
  armR: { slice: arm(RIGHT), bones: ["armR", "elbowR", "handR"], reach: sleeve, usual: 0.04, whole: [0.1, 1] },
  shin: { slice: (along) => slab(add(JOINTS.knee, SHIN, along), SHIN, [0, 0, -1]), bones: ["legR", "kneeR", "footR"], reach: () => 0.09, usual: 0.04, whole: [0, 1] },
} satisfies Record<string, Limb>;
type LimbName = keyof typeof LIMBS;

const share = (hold: Hold, bones: readonly string[]) => hold.reduce((sum, [bone, part]) => sum + (bones.includes(bone) ? part : 0), 0);

type Side = "Right" | "Left";
/** How far along its bones a trailing cable is, by how far behind the body it lies on the floor: 3 at the fourth bone, where it touches down. */
const BEHIND = { Right: [[0.6, 3], [0.92, 4], [1.3, 5]], Left: [[0.64, 3], [1.02, 4], [1.4, 5]] } as const;
const trailBone = (side: Side, number: number) => BONES.find(({ name }) => name === `trail${side}${number}`)!.at;
/** What a place follows that is so far along the bones of the trailing cables. */
const trailHold = (side: Side, along: number): Hold => {
  const own = step(-0.1, 0.25, along);
  const place = Math.min(3.999, Math.max(0, along - 0.5));
  const next = step(0.12, 0.88, place % 1);
  const number = Math.floor(place) + 1;
  return [["hips", 1 - own], [`trail${side}${number}`, own * (1 - next)], [`trail${side}${number + 1}`, own * next]];
};
const mix = (a: Hold, b: Hold, t: number): Hold => [...a.map(([bone, part]) => [bone, part * (1 - t)] as const), ...b.map(([bone, part]) => [bone, part * t] as const)];

export type Kind = "blue" | "worn" | "bloody" | "grey" | "black";
export type End = "none" | "plug" | "lit" | "torn" | "cut";
export interface Route {
  kind: Kind;
  guides: Guide[];
  /** What is at its last guide. */
  end: End;
  /** Lies below the gown, so that only the skin counts. */
  below?: boolean;
  /** Which of its ends grow out of the flesh. */
  roots?: readonly ("start" | "end")[];
}
type Way = readonly (readonly [along: number, turn: number])[];
type Floor = readonly (readonly [x: number, z: number])[];

/** Where the hanging bundles are tied together: how far along their bones, and where the lock of the tie is, in turns. */
const TIES = [{ side: "Right", along: 0.52, lock: 0.6 }, { side: "Right", along: 1.62, lock: 0.1 }, { side: "Left", along: 0.86, lock: 0.3 }] as const;
const hanging = (side: Side, along: number): Vec3 => {
  const from = Math.min(2, Math.floor(along));
  return add(trailBone(side, from + 1), subtract(trailBone(side, from + 2), trailBone(side, from + 1)), along - from);
};
export const TIED = TIES.map(({ side, along, lock }) => ({ at: hanging(side, along), reach: 0.022, turn: lock * 2 * Math.PI }));

/** Leads all cables over a body. Those that hold the others down come last. */
export function routes(ground: Ground, flesh: Ground): Route[] {
  const on = (name: LimbName, along: number, turn: number, lift = 0.003, shape = ground): Vec3 => {
    const { slice, bones, reach, usual, whole } = LIMBS[name];
    const { middle, ahead, side } = slice(along);
    const way = add(scale(ahead, Math.cos(turn * 2 * Math.PI)), side, Math.sin(turn * 2 * Math.PI));
    // The gown on a shoulder still belongs to the chest.
    const counted = along < whole[0] ? [...bones, "chest"] : bones;
    const far = shape.outermost(middle, way, reach(along), (hold) => share(hold, counted) > 0.5)?.far ?? usual;
    return add(middle, way, far + lift);
  };
  const coreOf = (name: LimbName, along: number): Core | undefined => {
    const { slice, bones, reach, whole } = LIMBS[name];
    if (along < whole[0] || along > whole[1]) return undefined;
    const { middle, ahead, side } = slice(along);
    return { middle, along: cross(ahead, side), reach: reach(along), belongs: (hold) => share(hold, bones) > 0.5 };
  };
  /** Around a limb through some places, and never quite evenly. */
  const wind = (name: LimbName, way: Way, seed: number, wander = 0.003): Guide[] => way.slice(1).flatMap(([along, turn], i) => {
    const [along0, turn0] = way[i]!;
    const count = Math.max(1, Math.ceil(Math.abs(turn - turn0) * 13 + Math.abs(along - along0) * 22));
    return Array.from({ length: i === way.length - 2 ? count + 1 : count }, (_, n) => {
      const t = n / count;
      const at = turn0 + (turn - turn0) * t;
      const place = along0 + (along - along0) * t + wander * 2 * (noise(at * 2.7, along * 9, seed) - 0.5);
      const core = coreOf(name, place);
      return { at: on(name, place, at), ...(core && { core }) };
    });
  });

  /** Into the flesh, like a root, or out of it when the order is turned around. */
  const root = (name: LimbName, along: number, turn: number, bone: string): Guide[] => [0.007, -0.001, -0.01].map((lift) => ({ at: on(name, along, turn, lift, flesh), free: [[bone, 1]], deep: lift < 0 }));
  /** Out of the skin of the nape. It comes up steeply and then bends down. */
  const nape = (along: number, turn: number): Guide[] => root("neck", along, turn, "neck").reverse();
  /** Stands off in a bow, because a cable is stiff, and comes down again somewhere else. */
  const bow = (from: Vec3, to: Vec3, out: Vec3, first: Hold, last: Hold): Guide[] => [0.12, 0.3, 0.5, 0.7, 0.88].map((t) => ({ at: add(add(from, subtract(to, from), t), out, 4 * t * (1 - t)), free: mix(first, last, t) }));
  /** Hangs down from the back in a bundle, at its own place in it, and lies on the floor where it was dragged. */
  const trail = (side: Side, place: number, seed: number, floor: Floor): Guide[] => {
    const falls = [0.12, 0.35, 0.52, 0.75, 1, 1.3, 1.62, 1.88, 2.15, 2.4, 2.65, 2.88].map((along): Guide => {
      // They are twisted around each other, and stand apart where nothing holds them.
      const [angle, held] = [(place + along * 0.45) * 2 * Math.PI, Math.max(...TIES.filter((tie) => tie.side === side).map((tie) => peak(along, tie.along, 0.16)))];
      const far = place < 0 ? 0 : 0.0061;
      const [x, z] = [0, 7].map((row) => 0.045 * step(0.1, 0.9, along) * (1 - held) * (noise(along * 1.7, row, seed) - 0.5)) as [number, number];
      // Where the bones bend to the floor nothing hangs below them, or it would sink in when they lie flat.
      const low = step(1.8, 2.1, along);
      const off = far * Math.sin(angle) + z;
      return { at: add(hanging(side, along), [far * Math.cos(angle) + x * (1 + low), low * (Math.abs(off) + far * 0.5), off * (1 - low)]), free: trailHold(side, along) };
    });
    return [...falls, ...floor.map(([x, z]): Guide => ({ at: [x, 0.003, z], free: trailHold(side, between(BEHIND[side], z)) }))];
  };
  /** At the edge of the screen: so much to the right and down from its middle for somebody who looks at it, and so far behind the glass. */
  const edge = (right: number, down: number, behind: number): Vec3 => add(add(add(SCREEN.middle, SCREEN.right, right), SCREEN.down, down), FACING, -behind);
  const HEAD: Hold = [["head", 1]];
  const NECK_ONLY: Hold = [["neck", 1]];
  const CHEST: Hold = [["chest", 1]];
  /** Out of the nape and over the collar, down to a place on the gown. */
  const climb = (along: number, turn: number, to: Vec3, out: Vec3): Guide[] => [...nape(along, turn), ...bow(on("neck", along, turn, 0.01), to, out, NECK_ONLY, CHEST)];

  /** On the edge of the collar, which is the last cloth on the way up beside the neck. */
  const collar = (turn: number): Guide => {
    for (let along = 0.12; along > 0; along -= 0.002) {
      const { middle, ahead, side } = LIMBS.neck.slice(along);
      const way = add(scale(ahead, Math.cos(turn * 2 * Math.PI)), side, Math.sin(turn * 2 * Math.PI));
      const [cloth, bare] = [ground, flesh].map((shape) => shape.outermost(middle, way, 0.12, () => true)?.far ?? 0) as [number, number];
      if (cloth > bare + 0.01) return { at: add(add(middle, way, cloth), NECK_WAY, 0.004), free: CHEST };
    }
    throw new Error("the gown has no collar there");
  };

  // Over the back, from the nape to where they hang down.
  const spine: Route[] = [
    { kind: "blue", end: "plug", roots: ["start"], guides: [...climb(0.1, 0.45, on("trunk", 1.385, 0.45), [0.004, 0.022, 0.03]), ...wind("trunk", [[1.37, 0.445], [1.32, 0.43], [1.24, 0.395], [1.17, 0.388], [1.08, 0.383]], 3), ...trail("Right", 0, 3, [[0.185, 0.65], [0.215, 0.77], [0.2, 0.89], [0.14, 0.935], [0.092, 0.88], [0.12, 0.81], [0.175, 0.86], [0.165, 1.01], [0.12, 1.1], [0.15, 1.24]])] },
    { kind: "worn", end: "cut", roots: ["start"], guides: [...climb(0.112, 0.535, on("trunk", 1.375, 0.553), [-0.006, 0.026, 0.034]), ...wind("trunk", [[1.36, 0.558], [1.31, 0.578], [1.24, 0.608], [1.08, 0.622]], 4), ...trail("Left", 0, 4, [[-0.215, 0.67], [-0.28, 0.76], [-0.303, 0.767], [-0.31, 0.79], [-0.285, 0.9], [-0.345, 0.99]])] },
    { kind: "grey", end: "plug", roots: ["start"], guides: [...climb(0.088, 0.41, on("trunk", 1.39, 0.468), [0.012, 0.02, 0.026]), ...wind("trunk", [[1.375, 0.464], [1.33, 0.45], [1.24, 0.414], [1.08, 0.4]], 5), ...trail("Right", 0.33, 5, [[0.165, 0.64], [0.105, 0.75], [0.055, 0.88], [0.085, 1.02], [0.04, 1.12]])] },
  ];
  const bows: Route[] = [
    { kind: "blue", end: "plug", roots: ["start"], guides: [...climb(0.092, 0.56, on("trunk", 1.31, 0.567), [-0.014, 0.048, 0.07]), ...wind("trunk", [[1.3, 0.57], [1.24, 0.592], [1.08, 0.605]], 6), ...trail("Left", 0.5, 6, [[-0.195, 0.67], [-0.2, 0.82], [-0.255, 0.98], [-0.265, 1.13], [-0.33, 1.27], [-0.42, 1.32]])] },
    { kind: "black", end: "lit", roots: ["start"], guides: [...climb(0.122, 0.485, on("trunk", 1.28, 0.45), [0.022, 0.066, 0.078]), ...wind("trunk", [[1.27, 0.447], [1.24, 0.43], [1.08, 0.415]], 7), ...trail("Right", 0.66, 7, [[0.225, 0.64], [0.265, 0.74], [0.262, 0.86], [0.23, 0.97]])] },
  ];
  // Over the collar, from the left shoulder across the open coat to the ribs, and below the right arm to the back.
  const chest = ([
    [0, "blue", "torn", [[0.2, 0.65], [0.24, 0.8], [0.205, 0.95], [0.22, 1.08], [0.265, 1.15]]],
    [0.0065, "blue", "cut", []],
    [0.013, "grey", "cut", []],
  ] as const).map(([apart, kind, end, floor], i): Route => ({
    kind, end, roots: ["start"],
    guides: [
      ...nape(0.078 + apart * 1.6, 0.625 + apart * 5), ...wind("neck", [[0.084, 0.67], [0.082, 0.71]], 31, 0), collar(0.755 + apart * 2),
      ...wind("trunk", [[1.405 - apart, -0.105], [1.36 - apart, -0.07]], 31, 0),
      ...wind("trunk", [[1.312 - apart, 0.075], [1.285 - apart, 0.13], [1.25 - apart, 0.23], [1.2 - apart, 0.31], [1.135 - apart, 0.36]], 31, 0.002),
      ...(floor.length > 0 ? [...wind("trunk", [[1.1, 0.365], [1.075, 0.37]], 31, 0), ...trail("Right", -1, 31, floor)] : wind("trunk", [[1.1, 0.4 + 0.05 * i], [1.05 - 0.02 * i, 0.42 + 0.09 * i]], 32, 0)),
    ],
  }));
  // Down the other side, but inside of the collar. It comes out over the left lapel, and ends above the floor.
  const other: Route = {
    kind: "worn", end: "torn", roots: ["start"],
    guides: [
      ...nape(0.082, 0.34), ...wind("neck", [[0.05, 0.28], [0.03, 0.2]], 41),
      ...wind("trunk", [[1.29, -0.09], [1.23, -0.13], [1.17, -0.17], [1.13, -0.25], [1.1, -0.34], [1.075, -0.385]], 41, 0.004),
      ...trail("Left", 0.25, 41, []).slice(0, 6),
    ],
  };
  // Tight around the waist, where they hold all the others down.
  const waist: Route[] = [
    { kind: "blue", end: "plug", guides: [...wind("trunk", [[1.128, 0.3], [1.124, 0.8], [1.117, 1.4], [1.121, 1.9], [1.112, 2.5], [1.115, 3], [1.106, 3.35], [1.08, 3.39]], 51), ...trail("Left", 0.75, 51, [[-0.22, 0.68], [-0.265, 0.84], [-0.345, 0.97], [-0.405, 1.1], [-0.385, 1.24]])] },
    { kind: "grey", end: "cut", guides: wind("trunk", [[1.105, 0.7], [1.118, 0.3], [1.133, -0.15], [1.128, -0.6], [1.11, -0.95], [1.075, -1.06]], 54) },
    { kind: "blue", end: "torn", guides: wind("trunk", [[1.231, 0.62], [1.241, 0.1], [1.248, -0.4], [1.24, -0.9], [1.233, -1.4], [1.243, -1.9], [1.247, -2.4], [1.236, -2.93], [1.2, -2.99]], 52) },
    { kind: "black", end: "cut", guides: wind("trunk", [[1.25, 0.55], [1.232, 0.95], [1.19, 1.12], [1.14, 1.3], [1.118, 1.6]], 53, 0.004) },
  ];
  const throat: Route[] = [
    { kind: "blue", end: "none", roots: ["start"], guides: [...nape(0.07, 0.39), ...wind("neck", [[0.05, 0.3], [0.056, -0.3], [0.05, -0.8], [0.062, -1.4], [0.066, -1.9], [0.078, -2.35]], 61), { at: edge(-0.07, 0.096, 0.024), free: HEAD }, { at: edge(-0.074, 0.088, 0.004), free: HEAD }] },
    { kind: "grey", end: "none", roots: ["start", "end"], guides: [...nape(0.105, 0.62), ...wind("neck", [[0.085, 0.7], [0.07, 1.1], [0.05, 1.45], [0.062, 1.8]], 63), ...root("neck", 0.066, 1.88, "neck")] },
  ];
  // From the lower edge of the screen into the hollow of the throat.
  const beard = ([[0.022, 0.1, 0.006, 1.408, -0.055, 0.05, "blue"], [-0.03, 0.099, -0.014, 1.428, -0.058, 0.034, "worn"], [0.05, 0.097, -0.028, 1.412, -0.056, 0.062, "black"]] as const).map(([right, down, x, y, z, sag, kind]): Route => ({
    kind, end: "none", roots: ["end"],
    guides: [{ at: edge(right, down - 0.02, 0.01), free: HEAD }, ...bow(edge(right, down, 0.012), [x, y, z - 0.004], [0, -sag, 0], HEAD, CHEST), { at: [x, y, z + 0.012], free: CHEST, deep: true }],
  }));
  // Two that wind around the left arm like a creeper around a stem.
  const left: Route[] = [
    { kind: "worn", end: "torn", roots: ["start"], guides: [...climb(0.073, 0.6, on("armL", 0.012, 0.56), [-0.012, 0.034, 0.03]), ...wind("armL", [[0.025, 0.6], [0.07, 0.95], [0.12, 1.45], [0.18, 1.92], [0.24, 2.25], [0.31, 2.8], [0.365, 3.45], [0.41, 4.15], [0.47, 4.65], [0.53, 5.05], [0.57, 5.5], [0.585, 6.1], [0.592, 6.55]], 74, 0.006)] },
    { kind: "blue", end: "none", roots: ["start", "end"], guides: [
      ...climb(0.065, 0.66, on("armL", 0.016, 0.5), [-0.016, 0.042, 0.03]),
      ...wind("armL", [[0.03, 0.56], [0.08, 0.85], [0.135, 1.2], [0.19, 1.7], [0.235, 2.3], [0.25, 3.1], [0.257, 4], [0.266, 4.6], [0.32, 5], [0.4, 5.4], [0.475, 5.95], [0.545, 6.6], [0.596, 7.3], [0.607, 8.2], [0.616, 9.3], [0.64, 9.75]], 71, 0.005),
      ...root("armL", 0.662, 9.83, "elbowL"),
    ] },
  ];
  const wrist: Route = {
    kind: "bloody", end: "plug",
    guides: [
      ...wind("armR", [[0.585, 0.9], [0.602, 1.9], [0.61, 2.9], [0.6, 3.22]], 81, 0.002),
      ...([[0.02, 0.05, 0.01], [0.034, 0.02, 0.012], [0.038, -0.03, 0.016], [0.035, -0.075, 0.02]] as const).map((from): Guide => ({ at: add(RIGHT.wrist, from), free: [["plug", 1]] })),
    ],
  };
  const shin: Route = { kind: "worn", end: "cut", below: true, guides: wind("shin", [[0, 0.62], [0.08, 0.85], [0.17, 1.25], [0.26, 1.7], [0.34, 2.35], [0.378, 3.1], [0.388, 4], [0.398, 4.65], [0.42, 4.85]], 91, 0.005) };
  return [...spine, ...chest, other, ...bows, ...waist, ...throat, ...beard, ...left, wrist, shin];
}
