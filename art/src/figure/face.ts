// How a head is put together: a skull on a neck, a face that is given by its outline, and nose, lips, lids and ears on it.
// Whose head it becomes is a matter of numbers, which are in `first-head.ts` and `second-head.ts`.
import type { Vec3 } from "../../../apps/web/src/game/building/mesh";
import { EYE, EYEBALL, FACE } from "./anatomy";
import { ball, blend, carve, type Distance, egg, limb } from "./solid";

type Egg = readonly [middle: Vec3, radii: Vec3];
/** From one end to the other, and half its thickness at both. */
type Bar = readonly [from: Vec3, to: Vec3, first: number, last: number];
/** Points that something goes through, and half its thickness there. */
type Cord = readonly (readonly [at: Vec3, thick: number])[];
/** Upper and lower edge of the open eye, `x` from its middle and positive away from the nose. */
export type Lids = (x: number) => [upper: number, lower: number];

/** The numbers of a head. Places are in metres and seen from `FACE`. Of what there is twice, it is the right one. */
export interface Build {
  cranium: Egg;
  forehead: Egg;
  /** Half its thickness below the head and at its lower end. */
  neck: readonly [number, number];
  /** The face without nose, lips and eyes, from the chin up: half its width, how far its front lies from the middle of the head, how deep it is from there to where it is widest, and how square it is. */
  outline: readonly (readonly [height: number, half: number, front: number, deep: number, square: number])[];
  cheekbone: Bar;
  brow: Bar;
  /** What the eye lies in. */
  hollow: Egg;
  /** What stands out around the teeth. */
  muzzle: Egg;
  /** `body` joins the bridge to the cheeks, and `wall` is between the nostrils. */
  nose: { bridge: Bar; body: Bar; tip: readonly [middle: Vec3, radius: number]; wing: Egg; wall: Bar; nostril: Egg };
  /** The groove below the nose, and the one above the chin. */
  grooves: readonly [Bar, Bar];
  /** From the middle to the corner of the mouth: both lips, and the gap between them. */
  lips: { upper: Cord; lower: Cord; gap: Cord };
  lids: Lids;
  /** Half the length of the open eye. */
  open: number;
  /** The fold of the upper lid, seen from the middle of the eye. */
  fold: Bar;
  /** Where the ear grows, and how large it is. */
  ear: readonly [at: Vec3, size: number];
  /** What turns the head. */
  muscle: Bar;
  larynx?: Egg;
  /** Length of the lashes, and how far they bend up. */
  lash: readonly [number, number];
}

/** A head as a shape, and what has to be known about its face to paint it. */
export interface Head {
  shape: Distance;
  /** Without its ears: the arms of glasses lie against this. */
  earless: Distance;
  /** The skull without its face, for hair to grow on. */
  scalp: Distance;
  /** Only the lips, as far as they are painted. */
  mouth: Distance;
  /** What is cut out of the nose. */
  nostril: Distance;
  lids: Lids;
  lash: Build["lash"];
}

const inEgg = (x: number, y: number, z: number, one: Egg) => egg(x, y, z, one[0], one[1]);
const inBar = (x: number, y: number, z: number, one: Bar) => limb(x, y, z, one[0], one[1], one[2], one[3]);
const cord = (points: Cord, soft: number): Distance => (x, y, z) => {
  let all = 9;
  for (let i = 1; i < points.length; i++) all = blend(all, limb(x, y, z, points[i - 1]![0], points[i]![0], points[i - 1]![1], points[i]![1]), soft);
  return all;
};

/** The face as its outline says, of which nothing is left below the jaw: that goes up from the chin to the ears. */
function outlined(rows: Build["outline"]): Distance {
  const [lowest, highest, by] = [rows[0]![0], rows.at(-1)![0], 0.0005];
  // The same in small steps, because it is read very often.
  const fine = Array.from({ length: Math.round((highest - lowest) / by) + 1 }, (_, i) => {
    const y = lowest + i * by;
    const k = Math.min(rows.length - 2, Math.max(0, rows.findLastIndex(([height]) => height <= y)));
    const row = (n: number) => rows[Math.min(rows.length - 1, Math.max(0, k + n))]!;
    const [a, b, c, d] = [row(-1), row(0), row(1), row(2)];
    const t = (y - b[0]) / (c[0] - b[0]);
    // Between two heights it goes on the way that it has at both of them.
    return [1, 2, 3, 4].map((n) => {
      const [from, to] = [(c[n]! - a[n]!) / (c[0] - a[0]) * (c[0] - b[0]), (d[n]! - b[n]!) / (d[0] - b[0]) * (c[0] - b[0])];
      return (2 * t ** 3 - 3 * t ** 2 + 1) * b[n]! + (t ** 3 - 2 * t ** 2 + t) * from + (3 * t ** 2 - 2 * t ** 3) * c[n]! + (t ** 3 - t ** 2) * to;
    });
  });
  /** How far a place is from the outline at its own height. */
  const level = (x: number, y: number, z: number): number => {
    const at = Math.min(fine.length - 1.001, Math.max(0, (y - lowest) / by));
    const [from, to, t] = [fine[Math.floor(at)]!, fine[Math.floor(at) + 1]!, at % 1];
    const read = (n: number) => from[n]! + (to[n]! - from[n]!) * t;
    const [half, deep, square] = [read(0), read(2), read(3)];
    const back = z + read(1) - deep;
    const wide = back > 0 ? 0.045 : deep;
    const [px, pz] = [Math.max(x / half, 1e-4), Math.max(Math.abs(back) / wide, 1e-4)];
    const far = (px ** square + pz ** square) ** (1 / square);
    return ((far - 1) * far ** (square - 1)) / Math.hypot(px ** (square - 1) / half, pz ** (square - 1) / wide);
  };
  return (x, y, z) => {
    const here = level(x, y, z);
    if (here > 0.04) return here;
    const slope = (level(x, y + 0.0005, z) - level(x, y - 0.0005, z)) / 0.001;
    const side = Math.max(here / Math.sqrt(1 + slope * slope), lowest - y, y - highest);
    return carve(side, (y - lowest + 0.001) * 0.842 - (z + 0.064) * 0.539, 0.018);
  };
}

// The ear, seen from where it grows: out from the head, up, and to the back. Its rim goes from the hollow in the
// middle over the top and down to the lobe, and beside it runs a fold that parts in two at the top.
const rim = cord([
  [[0.0012, 0.0008, -0.001], 0.0015], [[0.0028, 0.005, -0.0078], 0.0019], [[0.0034, 0.0128, -0.0096], 0.0021], [[0.004, 0.0215, -0.0068], 0.0023], [[0.0046, 0.0277, 0.0008], 0.0024], [[0.0052, 0.0282, 0.0095], 0.0024],
  [[0.0056, 0.0232, 0.0163], 0.0024], [[0.0056, 0.0138, 0.0193], 0.0023], [[0.005, 0.0028, 0.0184], 0.0022], [[0.004, -0.0078, 0.0148], 0.0022], [[0.003, -0.0165, 0.0098], 0.0024],
], 0.0016);
const fold = cord([[[0.004, -0.0122, 0.0036], 0.0018], [[0.005, -0.0055, 0.0098], 0.0022], [[0.0056, 0.0045, 0.0116], 0.0024], [[0.0052, 0.0128, 0.0092], 0.0021], [[0.0042, 0.0186, 0.0032], 0.0015]], 0.0016);
function ear(x: number, y: number, z: number): number {
  const [out, along] = [x * 0.921 - z * 0.389, x * 0.389 + z * 0.921];
  const [up, back] = [y * 0.985 + along * 0.17, along * 0.985 - y * 0.17];
  let ear = egg(out, up, back, [0.0012, 0.0045, 0.0042], [0.0026, 0.0255, 0.0148]);
  ear = blend(ear, limb(out, up, back, [0.0048, 0.0128, 0.0092], [0.0044, 0.0212, 0.0088], 0.0018, 0.0013), 0.003);
  ear = blend(ear, fold(out, up, back), 0.003);
  ear = blend(ear, egg(out, up, back, [0.0026, -0.0215, 0.001], [0.0029, 0.0084, 0.0074]), 0.004);
  ear = carve(ear, egg(out, up, back, [0.0062, -0.0032, 0.0012], [0.0072, 0.0098, 0.0072]), 0.0025);
  ear = blend(ear, rim(out, up, back), 0.0022);
  // The two small bumps in front of the hollow and below it.
  ear = blend(ear, egg(out, up, back, [0.0046, -0.0052, -0.0082], [0.0024, 0.005, 0.0031]), 0.003);
  return blend(ear, egg(out, up, back, [0.0044, -0.0138, -0.0004], [0.0022, 0.0027, 0.0036]), 0.0028);
}

export function headOf(build: Build): Head {
  const { cranium, forehead, neck, cheekbone, brow, hollow, muzzle, nose, grooves, lids, open, muscle, larynx, lash } = build;
  const mask = outlined(build.outline);
  const [upper, lower, gap] = [cord(build.lips.upper, 0.003), cord(build.lips.lower, 0.003), cord(build.lips.gap, 0.002)];
  const [[earX, earY, earZ], size] = build.ear;

  const scalp: Distance = (wx, wy, wz) => {
    const [x, y, z] = [wx - FACE[0], wy - FACE[1], wz - FACE[2]];
    const skull = blend(inEgg(x, y, z, cranium), inEgg(x, y, z, forehead), 0.035);
    return blend(skull, limb(x, y, z, [0, -0.06, 0.028], [0, -0.2, 0.019], neck[0], neck[1]), 0.05);
  };
  const mouth: Distance = (wx, wy, wz) => {
    const [x, y, z] = [Math.abs(wx - FACE[0]), wy - FACE[1], wz - FACE[2]];
    return Math.min(upper(x, y, z), lower(x, y, z));
  };
  const earless: Distance = (wx, wy, wz) => {
    const [x, y, z] = [Math.abs(wx - FACE[0]), wy - FACE[1], wz - FACE[2]];
    const [skull, front] = [scalp(wx, wy, wz), mask(x, y, z)];
    // Far from both nothing below matters, of which the nose reaches out the furthest.
    if (Math.min(skull, front) > 0.032) return Math.min(skull, front) - 0.012;
    let face = blend(skull, front, 0.022);
    // Cheekbones, and the brow with the hollows below it. They are not deep.
    face = blend(face, inBar(x, y, z, cheekbone), 0.026);
    face = blend(face, inBar(x, y, z, brow), 0.028);
    face = carve(face, inEgg(x, y, z, hollow), 0.02);
    face = blend(face, inEgg(x, y, z, muzzle), 0.02);
    let ridge = inBar(x, y, z, nose.bridge);
    ridge = blend(ridge, inBar(x, y, z, nose.body), 0.011);
    ridge = blend(ridge, ball(x, y, z, nose.tip[0], nose.tip[1]), 0.012);
    ridge = blend(ridge, inEgg(x, y, z, nose.wing), 0.008);
    ridge = blend(ridge, inBar(x, y, z, nose.wall), 0.004);
    face = blend(face, ridge, 0.012);
    face = carve(face, inEgg(x, y, z, nose.nostril), 0.0024);
    face = carve(face, inBar(x, y, z, grooves[0]), 0.004);
    face = carve(face, inBar(x, y, z, grooves[1]), 0.012);
    face = blend(face, mouth(wx, wy, wz), 0.0065);
    face = carve(face, gap(x, y, z), 0.0025);
    // Lids: a shell around the eyeball with an opening in it, and a fold above that.
    const [ex, ey, ez] = [x - EYE[0], y - EYE[1], z - EYE[2]];
    if (Math.hypot(ex, ey, ez) < 0.035) {
      const [top, bottom] = lids(ex);
      face = blend(face, ball(x, y, z, EYE, EYEBALL + 0.0019), 0.013);
      face = carve(face, inBar(ex, ey, ez, build.fold), 0.002);
      face = carve(face, Math.max(ey - top, bottom - ey, ez + 0.004, Math.abs(ex) - open), 0.0011);
    }
    face = blend(face, inBar(x, y, z, muscle), 0.022);
    return larynx ? blend(face, inEgg(x, y, z, larynx), 0.026) : face;
  };
  const shape: Distance = (wx, wy, wz) => {
    const [x, y, z] = [Math.abs(wx - FACE[0]), wy - FACE[1], wz - FACE[2]];
    const head = earless(wx, wy, wz);
    return x > 0.05 && y < 0.04 && y > -0.07 ? blend(head, ear((x - earX) / size, (y - earY) / size, (z - earZ) / size) * size, 0.0055) : head;
  };
  // They are painted to where they run out into the skin.
  return { shape, earless, scalp, mouth: (x, y, z) => mouth(x, y, z) - 0.0006, nostril: (x, y, z) => inEgg(Math.abs(x - FACE[0]), y - FACE[1], z - FACE[2], nose.nostril), lids, lash };
}
