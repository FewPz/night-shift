// Dresses the figure: the fallen cloth with few triangles, and everything that is too stiff to
// fall, such as collar, cuffs, tie and belt.
import { add, cross, dot, scale, subtract, unit, type Vec3 } from "../../../apps/web/src/game/building/mesh";
import { bendTo } from "./bend";
import { ARM, JOINTS, onArm } from "./body";
import { leg, only, sewnAt } from "./bones";
import type { Tube } from "./cloth";
import { aroundBody, aroundLimb, away, type Ring } from "./garments";
import { grid, newPatch, onTube, type Patch } from "./patch";
import { REGIONS } from "./regions";
import { clamp, step } from "../noise";

export interface Fallen {
  shirt: Tube;
  sleeve: Tube;
  bentSleeve: Tube;
  leg: Tube;
}

/** Rounder or squarer than a circle: 1 is round, and near 0 it has corners. */
const corner = (value: number, by: number) => Math.sign(value) * Math.abs(value) ** by;

/** Where the shirt starts to be seen above the belt. */
export const TUCK = 0.03;
/** The side seam of the sleeve is below the arm, where nobody sees its two ends. */
export const SLEEVE_SEAM = 0.5;
const SLEEVE_ROWS = 62;
export const SLEEVE_COLUMNS = 28;
/** The row along which it is sewn to the shirt. Those before it are out of sight. */
const SEWN_ROW = 4;
/** The same as a share of its length. */
export const SEWN_ON = SEWN_ROW / SLEEVE_ROWS;

/** Below the arm the sleeve only comes out of the shirt, or it would leave a dent beside it that everybody can see. */
const aboveArmpit = ([, y]: Vec3) => step(1.25, 1.3, y);

/**
 * Sews the sleeves on. Shirt and sleeve fell on their own, and the round end of the shirt hangs
 * lower than the sleeve beside it. So the shirt comes to the seam, and dives below the sleeve there.
 */
export function sewn<T extends Fallen>(fallen: T): T {
  const onSleeve = onTube(fallen.sleeve);
  const at = Float32Array.from(fallen.shirt.at);
  const shirt: Tube = { ...fallen.shirt, at };
  const points = 90;
  const passes = 4;
  for (let pass = 1; pass <= passes; pass++) {
    const above = heightAbove(onTube(shirt));
    const seam = Array.from({ length: points }, (_, i) => {
      const here = onSleeve(i / points, SEWN_ON);
      const { height, up } = above(here);
      const along = unit(subtract(onSleeve(i / points, SEWN_ON + 0.03), here));
      return { here, along, up, pull: (height - 0.002) * step(-0.026, -0.013, height) * aboveArmpit(here) };
    });
    for (let i = 0; i < at.length; i += 3) {
      const side = at[i]! < 0 ? -1 : 1;
      const point: Vec3 = [at[i]! * side, at[i + 1]!, at[i + 2]!];
      let [total, beyond, near] = [1e-12, 0, 1];
      let move: Vec3 = [0, 0, 0];
      let up: Vec3 = [0, 0, 0];
      // The later passes only correct what the wide brush of the first ones left.
      const wide = 0.02 / pass;
      for (const place of seam) {
        const from = subtract(point, place.here);
        const far = Math.hypot(...from);
        near = Math.min(near, far);
        const weight = Math.exp(-((far / wide) ** 2) / 2);
        total += weight;
        beyond += weight * dot(from, place.along);
        move = add(move, place.up, weight * place.pull);
        up = add(up, place.up, weight);
      }
      if (near > 0.13) continue;
      const inside = step(0.001, 0.02, beyond / total);
      move = scale(move, (1 / total) * step(0.085 + 0.045 * inside, 0.004, near));
      if (pass === passes) move = add(move, up, (-0.011 * inside * step(0.13, 0.06, near) * aboveArmpit(point)) / total);
      at[i]! += move[0] * side;
      at[i + 1]! += move[1];
      at[i + 2]! += move[2];
    }
  }
  smoothAlong(shirt, Array.from({ length: points }, (_, i) => onSleeve(i / points, SEWN_ON)));
  return { ...fallen, shirt };
}

/** Takes the folds out of cloth that is pulled tight by a seam, more the closer they are to it. */
function smoothAlong({ around, rows, at }: Tube, seam: readonly Vec3[]): void {
  const tight = Array.from({ length: at.length / 3 }, (_, i) => {
    const [x, y, z] = [Math.abs(at[i * 3]!), at[i * 3 + 1]!, at[i * 3 + 2]!];
    if (x < 0.07 || y < 1.24) return 0;
    return 0.6 * step(0.05, 0.012, Math.min(...seam.map((place) => Math.hypot(x - place[0], y - place[1], z - place[2]))));
  });
  // Forth and a little more back, so that the round shoulder does not shrink.
  for (let round = 0; round < 60; round++) {
    const strength = round % 2 ? -0.53 : 0.5;
    const before = Float32Array.from(at);
    tight.forEach((share, i) => {
      if (share === 0) return;
      const [row, column] = [Math.floor(i / around), i % around];
      if (row === 0 || row === rows - 1) return;
      const beside = [i - around, i + around, row * around + ((column + 1) % around), row * around + ((column + around - 1) % around)];
      for (let k = 0; k < 3; k++) {
        const middle = beside.reduce((sum, other) => sum + before[other * 3 + k]!, 0) / 4;
        at[i * 3 + k] = before[i * 3 + k]! + (middle - before[i * 3 + k]!) * share * strength;
      }
    });
  }
}

export function clothes({ shirt, sleeve, bentSleeve, leg: trouser }: Fallen): Patch[] {
  const body = newPatch("shirt", "shirt");
  const [onShirt, onSleeve] = [onTube(shirt), onTube(sleeve)];
  const { trunk, arm } = sewnAt(Array.from({ length: 60 }, (_, i) => onSleeve(i / 60, SEWN_ON)));
  grid(body, 52, 32, (u, v) => onShirt(u, TUCK + v * (1 - TUCK)), {
    region: REGIONS.shirt, follow: trunk, metres: [1, 0.52], closed: true, spot: (u, v) => [u, 1 - v],
  });

  const arms = newPatch("sleeve", "shirt", true);
  const above = heightAbove(onShirt);
  grid(arms, SLEEVE_COLUMNS, SLEEVE_ROWS, (u, v) => {
    const row = Math.round(v * SLEEVE_ROWS);
    const at = onSleeve(u + SLEEVE_SEAM, v);
    if (v > 0.86) return inCuff(at, v > 0.945);
    if (row > SEWN_ROW + 9) return at;
    // Below the arm the sleeve only comes out of the shirt, and its seam is inside.
    const seen = step(0, 0.006, above(onSleeve(u + SLEEVE_SEAM, (SEWN_ROW + 4) / SLEEVE_ROWS)).height);
    const below = above(at);
    const inside = add(at, below.up, Math.min(0, -0.005 - below.height) * step(SEWN_ROW + 9, SEWN_ROW + 4, row));
    // The rows before the seam hang below it, out of sight.
    const from = row < SEWN_ROW ? onSleeve(u + SLEEVE_SEAM, SEWN_ON) : at;
    const { height, up } = above(from);
    const least = 0.002 + 0.002 * clamp(row - SEWN_ROW, 0, 2);
    const outside = add(from, up, (row > SEWN_ROW ? Math.max(least, height) : least) - height - 0.006 * Math.max(0, SEWN_ROW - row));
    return add(scale(inside, 1 - seen), outside, seen);
  }, { region: REGIONS.sleeve, follow: arm, metres: [0.42, 0.56], closed: true });
  const [bent, onBent] = [newPatch("bent", "shirt"), onTube(bentSleeve)];
  grid(bent, SLEEVE_COLUMNS, SLEEVE_ROWS, (u, v) => onBent(u + SLEEVE_SEAM, v), { region: REGIONS.sleeve, follow: arm, metres: [0, 0], closed: true });
  arms.bend = bendTo(arms, bent, (at) => step(0.17, 0.11, Math.hypot(...subtract(at, JOINTS.elbow))));

  const legs: Patch = { ...newPatch("leg", "trousers", true), look: "trousers" };
  const onLeg = onTube(trouser);
  const rows = 40;
  grid(legs, 28, rows, (u, v) => {
    const down = (v * rows) / (rows - 1);
    if (down <= 1) return onLeg(u, down);
    // The hem is turned in.
    const [edge, axis] = [onLeg(u, 0.985), scale(add(onLeg(u, 0.985), onLeg(u + 0.5, 0.985)), 0.5)];
    return add(edge, unit(subtract(axis, edge)), 0.006);
  }, { region: REGIONS.leg, follow: leg, metres: [0.5, 1.02], closed: true, spot: (u, v) => [u, Math.min(1, (v * rows) / (rows - 1))] });

  return [body, arms, legs, ...collar(), cuff(), ...tie(onShirt), ...belt()];
}

/** Height above the shirt at its shoulders, and which way that is. */
function heightAbove(onShirt: (u: number, v: number) => Vec3): (at: Vec3) => { height: number; up: Vec3 } {
  const places: { at: Vec3; up: Vec3 }[] = [];
  for (let u = 0; u < 1; u += 1 / 160) {
    for (let v = 0.45; v < 0.995; v += 1 / 100) {
      const at = onShirt(u, v);
      if (at[0] < 0.07) continue;
      const up = unit(cross(subtract(onShirt(u, v + 0.012), onShirt(u, v - 0.012)), subtract(onShirt(u + 0.008, v), onShirt(u - 0.008, v))));
      places.push({ at, up: up[0] * (at[0] - 0.06) + up[1] * (at[1] - 1.25) + up[2] * at[2] < 0 ? scale(up, -1) : up });
    }
  }
  return (at) => {
    let [best, least] = [places[0]!, Number.POSITIVE_INFINITY];
    for (const place of places) {
      const [x, y, z] = subtract(at, place.at);
      const far = x * x + y * y + z * z;
      if (far < least) [best, least] = [place, far];
    }
    return { height: dot(subtract(at, best.at), best.up), up: best.up };
  };
}

const neckline = aroundBody({ y: [1.46, 1.428, 1.471], w: 0.0645, front: 0.056, back: 0.081, n: 2 });
const standTop = aroundBody({ y: [1.491, 1.462, 1.505], w: 0.0585, front: 0.0535, back: 0.0785, n: 2 });
const fall = aroundBody({ y: [1.449, 1.41, 1.459], w: 0.085, front: 0.079, back: 0.101, n: 2.2 });
/** Away from the neck. */
const outOfNeck = ([x, , z]: Vec3): Vec3 => unit([x, 0, z - 0.018]);

function collar(): Patch[] {
  // From its right end in front around the back to the left one. The top button is open.
  const turn = (u: number) => 0.774 + u * 0.952;
  const stand = newPatch("stand", "shirt");
  const upright = (u: number, v: number) => add(scale(neckline(turn(u)), 1 - v), standTop(turn(u)), v);
  const options = { region: REGIONS.collar, follow: only("chest"), metres: [0.4, 0.035] as const, spot: (u: number, v: number) => [u, 0.72 + 0.28 * v] as const };
  grid(stand, 28, 2, (u, v) => add(upright(u, v), outOfNeck(upright(u, v)), 0.0008), options);
  grid(stand, 28, 2, (u, v) => add(upright(u, v), outOfNeck(upright(u, v)), -0.0008), { ...options, flip: true });

  const leaf = newPatch("collar", "shirt");
  const point: Vec3 = [0.05, 1.398, -0.0915];
  const rows: readonly (readonly [mix: number, out: number, up: number])[] = [
    [0, -0.001, -0.006], [0, 0.0004, 0.0005], [0.03, 0.003, 0.0012], [0.14, 0.0052, 0], [0.4, 0.0055, 0], [0.72, 0.0032, 0], [1, 0.0006, 0], [1, -0.0012, -0.0004], [0.7, 0.0004, -0.001],
  ];
  grid(leaf, 44, rows.length - 1, (u, v) => {
    // More columns at the ends, where the points are.
    const s = u - Math.sin(u * 4 * Math.PI) / (4 * Math.PI) * 0.45;
    const end = Math.max(0, (Math.abs(s * 2 - 1) - 0.7) / 0.3);
    const pull = end * end * (3 - 2 * end);
    const side = s < 0.5 ? 1 : -1;
    const bottom = add(scale(fall(turn(s)), 1 - pull), [point[0] * side, point[1], point[2]], pull);
    const top = standTop(turn(s));
    const [mix, out, up] = rows[Math.round(v * (rows.length - 1))]!;
    const at = add(scale(top, 1 - mix), bottom, mix);
    return add(add(at, outOfNeck(at), out), [0, 1, 0], up);
  }, { region: REGIONS.collar, follow: only("chest"), metres: [0.5, 0.06], flip: true, spot: (u, v) => [u, 0.68 * v] });
  return [stand, leaf];
}

/** Rings along the forearm. */
const aroundWrist = (metres: number, r: number): Ring => aroundLimb(onArm(metres), away(ARM.fore), ARM.fore, [r, r * 1.05, r, r * 1.05]);

/** The end of the sleeve is gathered into its cuff, and what does not hang over it right before that is in there, too. */
function inCuff(at: Vec3, isEnd: boolean): Vec3 {
  const axis = onArm(0.285 + dot(subtract(at, JOINTS.elbow), ARM.fore));
  const far = Math.hypot(...subtract(at, axis));
  return isEnd || far < 0.046 ? add(axis, subtract(at, axis), Math.min(1, 0.0335 / far)) : at;
}

function cuff(): Patch {
  const patch = newPatch("cuff", "shirt", true);
  const rows = ([[0.464, 0.032], [0.468, 0.0352], [0.474, 0.0366], [0.49, 0.0364], [0.512, 0.0358], [0.5315, 0.0352], [0.535, 0.0343], [0.533, 0.0334], [0.512, 0.0326]] as const).map(([s, r]) => aroundWrist(s, r));
  // One end lies on top of the other, towards the back of the arm.
  const lap = (u: number) => 0.0014 * Math.max(0, 1 - Math.abs(u - 0.9) / 0.14);
  grid(patch, 28, rows.length - 1, (u, v) => {
    const at = rows[Math.round(v * (rows.length - 1))]!(u + 0.5);
    return add(at, unit(subtract(at, onArm(0.5))), lap((u + 0.5) % 1));
  }, { region: REGIONS.cuff, follow: only("elbowR"), metres: [0.23, 0.065], closed: true });
  const place = aroundWrist(0.503, 0.0372)(0.86);
  button(patch, place, unit(subtract(place, onArm(0.503))), 0.0052);
  return patch;
}

/** A small round button, sewn on. */
function button(patch: Patch, at: Vec3, out: Vec3, radius: number): void {
  const side = unit(cross(out, [0.3, 1, 0.2]));
  const up = cross(side, out);
  const rings = [[1, 0], [1, 0.0016], [0.78, 0.0021], [0.6, 0.0014], [0, 0.0014]] as const;
  const follow = patch.hold.at(-1)!;
  grid(patch, 10, rings.length - 1, (u, v) => {
    const [r, h] = rings[Math.round(v * (rings.length - 1))]!;
    const angle = u * 2 * Math.PI;
    return add(add(add(at, side, Math.cos(angle) * r * radius), up, Math.sin(angle) * r * radius), out, h);
  }, {
    region: REGIONS.button, follow: () => follow, metres: [0, 0], closed: true, flip: true,
    spot: (u, v) => {
      const r = rings[Math.round(v * (rings.length - 1))]![0] * 0.5;
      return [0.5 + Math.cos(u * 2 * Math.PI) * r, 0.5 + Math.sin(u * 2 * Math.PI) * r];
    },
  });
}

/** The knot has slipped down, and it hangs a little crooked. */
const TIE = { top: 1.455, knot: 1.411, tip: 1.012, slant: 0.09 };

function tie(onShirt: (u: number, v: number) => Vec3): Patch[] {
  // How far the shirt reaches to the front at every height.
  const samples = Array.from({ length: 5 * 100 }, (_, i) => onShirt(0.71 + (i % 5) * 0.02, 0.06 + (0.94 * Math.floor(i / 5)) / 99));
  const front = (y: number) => samples.reduce((least, at) => (Math.abs(at[1] - y) < 0.011 ? Math.min(least, at[2]) : least), -0.05);
  const steps = 24;
  // It hangs straight down from wherever the chest holds it away.
  const hang: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const y = TIE.knot + ((TIE.tip - TIE.knot) * i) / steps;
    hang.push(Math.min((hang[i - 1] ?? 0) + 0.0012, front(y) - 0.0048));
  }
  const blade = newPatch("tie", "tie");
  const wide = (v: number) => (v > 0.9 ? 0.0385 * Math.max(0.03, (1 - v) / 0.1) : 0.0128 + 0.0257 * (v / 0.9) ** 0.8);
  grid(blade, 12, steps, (u, v) => {
    const angle = u * 2 * Math.PI;
    const i = Math.round(v * steps);
    const turn = 0.12 * Math.sin(v * 4.2 + 0.6);
    const x = wide(v) * corner(Math.cos(angle), 0.4);
    // Its edges bend back towards the shirt.
    const z = 0.0016 * corner(Math.sin(angle), 0.7) + (x * x) * 1.6;
    return [0.004 + TIE.slant * 0.35 * (TIE.knot - 1.42 - v * 0.05) + 0.005 * Math.sin(v * 3.4) + x * Math.cos(turn), TIE.knot + (TIE.tip - TIE.knot) * v, hang[i]! + z + x * Math.sin(turn)];
  }, { region: REGIONS.tie, follow: ([, y]) => (y > TIE.knot - 0.01 ? [["chest", 1]] : [["chest", Math.max(0, 1 - (TIE.knot - 0.01 - y) / 0.04)], ["tie", Math.min(1, (TIE.knot - 0.01 - y) / 0.04)]]), metres: [0.16, 0.4], closed: true, flip: true });

  const knot = newPatch("knot", "tie");
  const sections = [[0.2, 0.006, 0.001], [0.05, 0.0125, 0.004], [-0.01, 0.0162, 0.0066], [0.02, 0.0188, 0.0092], [0.16, 0.0196, 0.0118], [0.45, 0.0174, 0.0132], [0.78, 0.0138, 0.0122], [0.97, 0.0118, 0.0094], [1.03, 0.011, 0.006]] as const;
  const middle = front(1.42) - 0.0075;
  grid(knot, 14, sections.length - 1, (u, v) => {
    const [along, w, d] = sections[Math.round(v * (sections.length - 1))]!;
    const angle = u * 2 * Math.PI;
    // Its upper edge sinks in the middle, where the band comes out of it.
    const dip = 0.0055 * Math.max(0, 1 - along / 0.3) * (1 - Math.abs(Math.cos(angle)) ** 1.5);
    const y = TIE.top + (TIE.knot - TIE.top) * along - dip;
    const fold = 1 + 0.045 * Math.sin(angle * 3 + along * 5);
    return [0.004 + TIE.slant * (y - 1.42) + w * fold * corner(Math.cos(angle), 0.88), y, middle - 0.007 * along - d * fold * corner(Math.sin(angle), 0.9)];
  }, { region: REGIONS.knot, follow: only("chest"), metres: [0.1, 0.045], closed: true });
  // Around the neck, until it disappears below the collar.
  const band = [aroundBody({ y: [1.476, 1.442, 1.49], w: 0.0655, front: 0.0715, back: 0.083, n: 2 }), aroundBody({ y: [1.462, 1.426, 1.474], w: 0.0705, front: 0.076, back: 0.0865, n: 2 })] as const;
  for (const side of [0, 1]) {
    grid(knot, 7, 1, (u, v) => {
      const at = band[v]!(side ? 0.5 + u * 0.232 : 0.768 + u * 0.232);
      // Both ends run into the knot.
      const near = Math.max(0, (side ? u : 1 - u) - 0.55) / 0.45;
      return [at[0], at[1] - near * 0.004, at[2] - near * 0.004];
    }, { region: REGIONS.knot, follow: only("chest"), metres: [0.12, 0.02], flip: true, spot: (u, v) => [u, 0.1 + 0.3 * v] });
  }
  return [blade, knot];
}

const BELT = { top: 1.0235, bottom: 0.9905 };

function belt(): Patch[] {
  const ring = (y: number, out: number) => {
    const t = (BELT.top - y) / (BELT.top - BELT.bottom);
    return aroundBody({ y: [y, y, y], w: 0.1562 + 0.0052 * t + out, front: 0.1052 + 0.0042 * t + out, back: 0.1075 + 0.0075 * t + out, n: 2 });
  };
  const leather = newPatch("belt", "leather");
  const rows = ([[-0.002, -0.004], [0, -0.0008], [0.0012, 0.0004], [0.004, 0.001], [0.029, 0.001], [0.0318, 0.0004], [0.033, -0.0008], [0.032, -0.004]] as const).map(([down, out]) => ring(BELT.top - down, out + 0.002));
  grid(leather, 56, rows.length - 1, (u, v) => rows[Math.round(v * (rows.length - 1))]!(u), { region: REGIONS.belt, follow: only("hips"), metres: [0.9, 0.036], closed: true, flip: true });

  const loops = newPatch("loops", "trousers");
  for (const turn of [0.005, 0.125, 0.25, 0.375, 0.495, 0.655, 0.845]) {
    const profile = [[0.0105, 0.0008], [0.0085, 0.0042], [0.001, 0.0058], [-0.032, 0.0058], [-0.0425, 0.004], [-0.0445, 0.0008]] as const;
    grid(loops, 4, profile.length - 1, (u, v) => {
      const [up, out] = profile[Math.round(v * (profile.length - 1))]!;
      const across = [0, 0.02, 0.5, 0.98, 1][Math.round(u * 4)]! - 0.5;
      const edge = u === 0 || u === 1 ? 0.0022 : 0;
      return ring(Math.min(BELT.top, Math.max(BELT.bottom, BELT.top + up)), out - edge)(turn + across * 0.0115).map((value, k) => (k === 1 ? BELT.top + up : value)) as unknown as Vec3;
    }, { region: REGIONS.loop, follow: only("hips"), metres: [0.01, 0.055], flip: true });
  }

  // A plain frame with a pin.
  const buckle = newPatch("buckle", "metal");
  const middle: Vec3 = [0, (BELT.top + BELT.bottom) / 2, ring((BELT.top + BELT.bottom) / 2, 0.0045)(0.75)[2]];
  const profile = [[0.0055, 0.0002], [0.0052, 0.0022], [0.003, 0.0034], [0.0008, 0.0024], [0, 0.0002]] as const;
  const frame = (angle: number, grow: number): readonly [number, number] => [(0.0168 + grow) * corner(Math.cos(angle), 0.42), (0.0142 + grow) * corner(Math.sin(angle), 0.42)];
  grid(buckle, 28, profile.length - 1, (u, v) => {
    const [grow, out] = profile[Math.round(v * (profile.length - 1))]!;
    const [x, y] = frame(u * 2 * Math.PI, grow);
    return [x, middle[1] + y, middle[2] - out + x * x * 3.4];
  }, { region: REGIONS.metal, follow: only("hips"), metres: [0, 0], closed: true });
  grid(buckle, 6, 1, (u, v) => {
    const angle = u * Math.PI;
    return [-0.019 + v * 0.036, middle[1] + 0.0016 * Math.cos(angle), middle[2] - 0.0022 - 0.0018 * Math.sin(angle) + 0.0012 * v];
  }, { region: REGIONS.metal, follow: only("hips"), metres: [0, 0], flip: true });
  return [leather, loops, buckle];
}
