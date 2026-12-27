// The frame of steel tubes with its grip, the clamps that hold it, and the handle on the lid.
import type { Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { noise, rough, step } from "../../noise";
import { only } from "../bones";
import { base, color, edge, line, over, peak, times } from "../brushes";
import { dice } from "../dice";
import type { Module } from "../module";
import { newPatch, type Patch } from "../patch";
import { type Dab, type Painter, Sheet } from "../sheet";
import { brick, carve, type Distance } from "../solid";
import { layFlat } from "../solids";
import { type Line, lengthOf, sweep, through } from "../sweep";
import { REGIONS } from "./atlas";
import { evenly, paintShape } from "./faces";
import { type Outline, TUBE } from "./size";
import { type Ring, Skin } from "./skin";
import { chipped, film, oldMetal, scratches } from "./wear";

const RUBBER = color("#1f2022");
const TORN = color("#55524a");
const BLACK = color("#232427");
const WORN = color("#85888a");
const NYLON = color("#c3b893");
const DUST = color("#857d6c");
const GRIME = color("#2a261f");

/** The inner frame, from the right tube over the grip to the left one, which somebody bent when he let the case fall. */
const FRAME = through([
  [0.2055, 0.44, 0.128], [0.2055, 0.6, 0.128], [0.2065, 0.76, 0.13], [0.204, 0.876, 0.135], [0.194, 0.922, 0.138], [0.158, 0.945, 0.14], [0.11, 0.945, 0.142],
  [0, 0.938, 0.147], [-0.11, 0.928, 0.154], [-0.158, 0.922, 0.158], [-0.2, 0.9, 0.161], [-0.2165, 0.852, 0.163], [-0.2245, 0.75, 0.161], [-0.2175, 0.645, 0.143], [-0.207, 0.57, 0.1295], [-0.2055, 0.44, 0.128],
]);
const FRAME_LENGTH = lengthOf(FRAME);
/** Rings where it bends, and few where it is straight. */
const RINGS = [0, 0.17, 0.3, 0.335, 0.355, 0.375, 0.395, 0.43, 0.6, 0.635, 0.655, 0.675, 0.7, 0.76, 0.81, 0.85, 0.89, 1];
/** Where on it the grip is. */
const GRIP = [0.43, 0.6] as const;
/** Where it buckled, on the left. */
const KINK = 0.832;

/** Reads a line so that even steps along it land on the given places. */
const stops = (along: Line, at: readonly number[]): Line => (t) => {
  const i = Math.min(at.length - 2, Math.floor(t * (at.length - 1) + 1e-6));
  return along(at[i]! + (at[i + 1]! - at[i]!) * (t * (at.length - 1) - i));
};

/** The outer tubes end in a collar that locks the frame. Heights are counted from their lower end. */
const LONG = TUBE.high - TUBE.low;
const PROFILE: readonly (readonly [height: number, radius: number])[] = [[0, TUBE.radius], [LONG - 0.0275, TUBE.radius], [LONG - 0.0265, 0.0143], [LONG - 0.0015, 0.0143], [LONG, 0.0098]];

/** The clamps, seen from above. They reach into the wall, which leans away from the tubes further down. */
const BLOCK = { x: 0.1955, wide: 0.0245, front: TUBE.z - 0.0215, back: TUBE.z + 0.0215, corner: 0.006 } satisfies Outline;
/** Half of their height. */
const HIGH = 0.0145;
/** One of them around the height 0, with the slit that is pulled together by a bolt. Both are only painted. */
const clamp: Distance = (x, y, z) =>
  carve(brick(x, y, z, [BLOCK.x, 0, TUBE.z], [BLOCK.wide, HIGH, 0.0215], 0.006), Math.max(Math.abs(z - TUBE.z) - 0.0011, 0.2065 - x), 0.0008);
const CLAMP = dice(REGIONS.clamp, [0.17, -0.015, 0.105], [0.221, 0.015, 0.151], 0.004);
/** Heights of the clamps on the tubes. */
const CLAMPS = [0.166, 0.405] as const;
function clampAt(height: number): Patch {
  const ring = (y: number, out: number, bevel = false): Ring => ({ outline: BLOCK, out, y: height + y, bevel });
  const [low, high] = [ring(-HIGH, -0.005), ring(HIGH, -0.005, true)];
  const { shaped } = new Skin()
    .cover([low], -1, [1]).loft([low, ring(0.005 - HIGH, 0, true), ring(HIGH - 0.005, 0), high], 1, [[0, -1, 0], [0, 1, 0]]).cover([high], 1, [1]);
  return layFlat(shaped, {
    name: `clamp ${height}`, material: "plastic", mirrored: true, region: REGIONS.clamp, follow: only("base"), metres: CLAMP.metres, around: false,
    chart: CLAMP.chart, spot: ([x, y, z], ...facing) => CLAMP.spot([x, y - height, z], ...facing),
  });
}

const BAIL = through([
  [0.0655, 0.583, 0.004], [0.066, 0.584, -0.014], [0.062, 0.5845, -0.03], [0.046, 0.5855, -0.0355],
  [0, 0.587, -0.0365], [-0.046, 0.5855, -0.0355], [-0.062, 0.5845, -0.03], [-0.066, 0.584, -0.014], [-0.0655, 0.583, 0.004],
]);

function frame(): Patch[] {
  const follow = only("base");
  const [tube, inner, grip] = [newPatch("tube", "steel", true), newPatch("frame", "steel"), newPatch("grip", "foam")];
  const heights = PROFILE.map(([height]) => height / LONG);
  const upwards = stops((t): Vec3 => [TUBE.x, TUBE.low + t * LONG, TUBE.z], heights);
  const rows = PROFILE.length - 1;
  sweep(tube, upwards, {
    region: REGIONS.tube, follow, sides: 8, step: (1.0001 * LONG) / rows,
    radius: (t) => {
      const radius = PROFILE[Math.round(t * rows)]![1];
      return [radius, radius];
    },
  });
  sweep(inner, stops(FRAME, RINGS), { region: REGIONS.frame, follow, radius: 0.0092, sides: 8, step: FRAME_LENGTH / (RINGS.length - 1.5) });
  sweep(grip, (t) => FRAME(GRIP[0] + (GRIP[1] - GRIP[0]) * t), {
    region: REGIONS.grip, follow, sides: 10, step: 0.04,
    radius: (t) => (t < 0.01 || t > 0.99 ? [0.0125, 0.0125] : [0.0155, 0.0165]),
  });
  return [evenly(tube, REGIONS.tube, heights), evenly(inner, REGIONS.frame, RINGS), grip];
}

/** The lower left clamp is broken. A cable tie has held it for years, and nobody cut off its end. */
function cableTie(): Patch {
  const patch = newPatch("tie", "plastic");
  const [height, options] = [CLAMPS[0] + 0.003, { region: REGIONS.tie, follow: only("base"), sides: 4 }];
  const band = through([[-0.187, height, 0.1035], [-0.205, height, 0.1035], [-0.2215, height, 0.1085], [-0.2232, height, 0.128], [-0.2215, height, 0.1475], [-0.205, height, 0.1525], [-0.187, height, 0.1525]]);
  sweep(patch, band, { ...options, radius: () => [0.0009, 0.0027], step: 0.0165 });
  const head = (t: number): Vec3 => [-0.2085 - 0.0085 * t, height, 0.1005];
  sweep(patch, head, { ...options, radius: (t) => (t < 0.1 || t > 0.9 ? [0.0001, 0.0001] : [0.0036, 0.0043]), step: 0.0029 });
  const end = through([[-0.211, height, 0.1005], [-0.2125, height + 0.0005, 0.085], [-0.2195, height + 0.003, 0.0665], [-0.2335, height + 0.0085, 0.057]]);
  sweep(patch, end, { ...options, radius: () => [0.0007, 0.0021], step: 0.0125 });
  return patch;
}

/** A tube, by the turn around it and the place along it in metres. */
function tubing(dab: Dab, turn: number, along: number, seed: number, rusty: number): void {
  const around = turn * 0.06;
  oldMetal(dab, around, along, seed, rusty);
  // It slides in and out of another one, which draws long lines on it.
  const drawn = step(0.62, 0.8, noise(turn * 46, along * 5, seed + 11));
  times(dab, 1 - 0.3 * drawn);
  dab.rough += 0.14 * drawn;
}

function paintTubes(): Sheet {
  const sheet = new Sheet();
  sheet.plain(REGIONS.tube, (u, v, dab) => {
    const height = v * LONG;
    const collar = step(LONG - 0.028, LONG - 0.0265, height);
    const besideClamp = Math.max(...CLAMPS.map((at) => peak(height + TUBE.low, at, 0.024)));
    tubing(dab, u, height, 61, 0.06 + 0.5 * besideClamp + 0.45 * step(0.06, 0, height));
    over(dab, GRIME, 0.6 * besideClamp * rough(u * 9, height * 60, 63) + 0.8 * line(height - LONG + 0.0275, 0.0012));
    if (collar > 0) {
      base(dab, BLACK);
      over(dab, WORN, 0.5 * step(0.55, 0.8, rough(u * 14, height * 260, 65)));
      times(dab, 1 - 0.45 * step(0.3, 0.7, Math.abs(((u * 18) % 1) - 0.5) * 2) * step(LONG - 0.004, LONG - 0.006, height));
      dab.rough = 0.7;
    }
  });
  sheet.plain(REGIONS.frame, (u, v, dab) => {
    const metres = v * FRAME_LENGTH;
    const kink = peak(v, KINK, 0.022);
    tubing(dab, u, metres, 71, 0.04 + 0.75 * kink + 0.4 * peak(v, GRIP[0], 0.014) + 0.4 * peak(v, GRIP[1], 0.014));
    times(dab, 1 - 0.35 * kink * step(0.4, 0.7, noise(u * 5, metres * 160, 73)));
    over(dab, GRIME, 0.7 * step(0.012, 0, Math.abs(v - (GRIP[0] + GRIP[1]) / 2) - (GRIP[1] - GRIP[0]) / 2));
  });
  return sheet;
}

function paintGrip(): Sheet {
  const sheet = new Sheet();
  const long = FRAME_LENGTH * (GRIP[1] - GRIP[0]);
  sheet.plain(REGIONS.grip, (u, v, dab) => {
    const [around, along] = [u * 0.1, v * long];
    base(dab, RUBBER);
    // Sweat and hands have made it smooth in the middle, and hard and grey at the ends.
    const held = peak(v, 0.42, 0.24);
    over(dab, TORN, 0.16 * (1 - held) * rough(around * 60, along * 30, 81));
    times(dab, 0.8 + 0.4 * rough(around * 120, along * 120, 83));
    dab.rough = 0.92 - 0.2 * held;
    const groove = line(Math.abs(((along / 0.0115) % 1) - 0.5) * 0.0115, 0.0016) * (1 - 0.75 * held);
    dab.height -= 0.0007 * groove;
    dab.open *= 1 - 0.5 * groove;
    // It crumbles where it was dropped on.
    const torn = chipped(around, along, 0.95 * peak(v, 0.93, 0.07) * step(0.25, 0.5, noise(u * 3, 2, 85)) + 0.62 * peak(v, 0.1, 0.05) * step(0.4, 0.7, noise(u * 4 + 5, 3, 86)), 87);
    over(dab, TORN, torn * 0.85);
    dab.height -= 0.0013 * torn;
    over(dab, DUST, 0.42 * film(around, along, 89) * (1 - 0.8 * held));
  });
  sheet.emboss(REGIONS.grip, [0.1, long]);
  sheet.plain(REGIONS.carry, (u, v, dab) => {
    base(dab, BLACK);
    const held = peak(v, 0.5, 0.2);
    times(dab, 0.85 + 0.3 * rough(u * 9, v * 40, 91));
    over(dab, WORN, 0.3 * held * rough(u * 12, v * 60, 92));
    over(dab, DUST, 0.35 * (1 - held) * film(u * 0.05, v * 0.17, 93));
    dab.rough = 0.75 - 0.15 * held;
  });
  sheet.plain(REGIONS.tie, (u, v, dab) => {
    base(dab, NYLON);
    over(dab, GRIME, 0.5 * step(0.35, 0.8, rough(u * 5, v * 18, 95)));
    const teeth = 0.5 + 0.5 * Math.sin(v * 330);
    times(dab, 0.86 + 0.18 * teeth);
    dab.rough = 0.6;
  });
  return sheet;
}

const black: Painter = ({ at: [x, up, z], facing }, dab) => {
  const along = x + z;
  base(dab, BLACK);
  times(dab, 0.8 + 0.4 * rough(along * 60, up * 60, 101));
  dab.rough = 0.74;
  over(dab, WORN, 0.75 * chipped(along, up, 0.85 * edge(clamp, [x, up, z], facing, 0.0025), 103) + 0.5 * scratches(along, up, 0.012, 105, 0.4, 60, 80));
  over(dab, DUST, 0.5 * step(0.4, 0.8, facing[1]) + 0.2 * film(along, up, 107));
  // The bolt that pulls it together.
  const bolt = Math.hypot(up, z - TUBE.z) - 0.0052;
  if (facing[0] < 0.7 || bolt > 0.001) return;
  const head = step(0.0003, -0.0003, bolt);
  const socket = step(-0.0026, -0.003, bolt);
  const metal: Dab = { ...dab, color: [...dab.color] };
  oldMetal(metal, up, z, 109, 0.5);
  over(dab, metal.color, head);
  times(dab, 1 - 0.8 * socket - 0.5 * line(bolt, 0.0008));
  dab.height += 0.0009 * head - 0.0016 * socket;
};

export default {
  files: [],
  patches: () => {
    const carry = newPatch("carry", "plastic");
    sweep(carry, BAIL, { region: REGIONS.carry, follow: only("lid"), radius: () => [0.0085, 0.0052], sides: 6, step: 0.019 });
    return [...frame(), ...CLAMPS.map(clampAt), cableTie(), carry];
  },
  paint: { tubes: paintTubes, grip: paintGrip, clamp: () => paintShape(new Sheet(REGIONS.clamp), clampAt(0), REGIONS.clamp, CLAMP.metres, clamp, black) },
} satisfies Module;
