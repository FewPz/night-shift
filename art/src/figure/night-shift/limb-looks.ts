// How the hands, forearms, shins and feet of the ghost are painted.
import { add, dot, scale, subtract, unit, type Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { clamp, step } from "../../noise";
import { over, color } from "../brushes";
import type { Distance } from "../solid";
import { CLAW, FIST, GRIP, type Hand, JOINTS } from "./body";
import { blood, clouds, flesh, grooved, lifted, type Look, nail, shaded, shrivelled, sore, spatter, trail, withRelief } from "./dead";
import { fromFoot, inFoot, leg, TOES } from "./feet";
import { bonyAt, creasesOf, type Finger, leftOf, nailOf, onNail } from "./fingers";
import { claw, CLAW_FINGERS, fist, FIST_FINGERS, fromHand, inHand, inWorld } from "./hands";
import { branching, insideOf, type Strand, walk } from "./lines";
import { pressed, wound } from "./pressed";

const PRESSED = color("#c4b795");
const together = (shapes: readonly Distance[]): Distance => (x, y, z) => shapes.reduce((least, shape) => Math.min(least, shape(x, y, z)), 9);
const sum = (heights: readonly Distance[]): Distance => (x, y, z) => heights.reduce((all, height) => all + height(x, y, z), 0);

/** Veins on the back of a hand, from the knuckles up to the forearm. */
const veinsOf = (shape: Distance, hand: Hand, starts: readonly (readonly [at: Vec3, way: Vec3, long: number, thick: number])[]): Strand[] => starts.flatMap(([at, way, long, thick], i) => {
  const start = fromHand(hand, at);
  return branching(shape, { from: start, way: subtract(fromHand(hand, add(at, way)), start), long, thick: [thick, thick * 0.5], winding: 0.6, seed: i * 7.1 + 3 }, 2);
});

interface Painted { hand: Hand; fingers: readonly Finger[]; veins: Strand[] }
function handParts({ hand, fingers, veins }: Painted) {
  const nails = inWorld(hand, together(fingers.map(nailOf)));
  const creases = inWorld(hand, sum(fingers.map(creasesOf)));
  const vein = insideOf(veins, 0.004);
  return { nails, vein, left: leftOf(fingers), bony: bonyAt(fingers), nailAt: onNail(fingers), height: (x: number, y: number, z: number) => shrivelled(x, y, z) + creases(x, y, z) + lifted(vein(x, y, z), 0.0004) };
}

/** Blood ran down over the fist whenever the blade was lifted, and dried there. */
export function fistLook(): Look {
  const { nails, vein, left, bony, nailAt, height } = handParts({ hand: FIST, fingers: FIST_FINGERS, veins: veinsOf(fist, FIST, [
    [[0.078, 0.019, -0.016], [-1, -0.1, 0], 0.13, 0.0014], [[0.08, 0.001, -0.02], [-1, 0.25, 0], 0.1, 0.0016], [[0.072, -0.017, -0.012], [-1, 0.1, 0], 0.15, 0.0014], [[-0.02, 0.012, 0.03], [-1, -0.1, 0], 0.12, 0.0013],
  ]) });
  const elbow = scale(FIST.down, -1);
  const down = (at: Vec3, aside: number, out: number, long: number, thick: number, seed: number): Strand =>
    walk(fist, { from: fromHand(FIST, at), way: add(add(elbow, FIST.thumb, aside), FIST.palm, out), long, thick: [thick, thick * 0.45], winding: 0.4, seed });
  // From the knuckle and the thumb that are nearest to the blade up the arm. A few run into each other.
  const runs = insideOf([
    down([0.09, 0.034, -0.012], -0.04, -0.05, 0.25, 0.0026, 1.3), down([0.094, 0.016, -0.018], 0.32, 0, 0.066, 0.0018, 2.7), down([0.06, 0.046, 0.002], -0.12, 0.1, 0.19, 0.0023, 5.9),
    down([0.072, 0.04, -0.008], -0.45, -0.2, 0.05, 0.0013, 7.2), down([-0.03, 0.02, -0.016], 0.02, -0.3, 0.1, 0.0012, 4.4),
  ], 0.004);
  const cable = pressed([wound(fist, "armR", [[0.585, 0.9], [0.602, 1.9], [0.61, 2.9], [0.6, 3.22]])]);
  const all: Distance = (x, y, z) => height(x, y, z) + cable.height(x, y, z);
  const blade = add(GRIP.middle, GRIP.axis, 0.045);
  return {
    fine: withRelief(fist, (x, y, z) => all(x, y, z) + lifted(runs(x, y, z), 0.00012)),
    paint: (at, dab) => {
      const [x, y, z] = at;
      const own = inHand(FIST, at);
      const [along] = own;
      const rest = left(...own);
      const patchy = clouds(x * 30, y * 30, z * 30, 61);
      flesh(dab, at, { sunk: 0.8 * step(-0.12, 0.09, along + 0.05 * (patchy - 0.5)), black: 0.85 * step(0.05, 0.012, rest + 0.03 * (patchy - 0.5)), vein: vein(x, y, z), dirt: 0.35 * step(0.02, 0.1, along) });
      over(dab, PRESSED, 0.5 * bony(...own) * step(0.02, 0.05, rest) * step(0.3, 0.55, patchy));
      cable.paint(dab, at);
      shaded(dab, all(x, y, z));
      if (nails(x, y, z) < 0.0004) nail(dab, at, nailAt(...own));
      const near = Math.hypot(...subtract(at, blade));
      const smeared = 0.7 * step(0.06, 0.02, near) + 0.3 * step(0.13, 0.05, near);
      const between = step(0.8, 0.4, dab.open) * step(0.03, 0.06, along);
      const pool = 0.85 * step(0.5, 0.86, clouds(x * 58, y * 58, z * 58, 63) * (0.55 + 0.25 * Math.max(smeared, between)) + smeared * 0.34 + between * 0.28);
      const flown = step(-0.0002, 0.0003, Math.max(spatter(x, y, z, 0.013, 94, 0.13), spatter(x + 0.005, y, z, 0.0055, 96, 0.16)));
      blood(dab, at, Math.max(pool, trail(runs(x, y, z), at), 0.75 * flown));
    },
  };
}

export function clawLook(): Look {
  const { nails, vein, left, bony, nailAt, height } = handParts({ hand: CLAW, fingers: CLAW_FINGERS, veins: veinsOf(claw, CLAW, [
    [[0.082, 0.021, -0.014], [-1, -0.15, 0], 0.16, 0.0014], [[0.084, 0.002, -0.017], [-1, 0.2, 0], 0.24, 0.0016], [[0.075, -0.019, -0.012], [-1, 0.12, 0], 0.2, 0.0014],
    [[0.0, 0.004, 0.03], [-1, 0.12, 0], 0.24, 0.0014], [[-0.03, -0.012, 0.03], [-1, 0.05, 0], 0.2, 0.0011], [[-0.05, 0.03, 0], [-1, -0.12, 0], 0.22, 0.0013],
  ]) });
  // Somebody held on to this arm. Four nails slipped off it.
  const nailMarks = insideOf([0, 1, 2, 3].map((i) => walk(claw, {
    from: fromHand(CLAW, [-0.135 - i * 0.012 - (i === 3 ? 0.006 : 0), 0.03 - i * 0.004, -0.03]), way: add(scale(CLAW.down, 0.95), CLAW.thumb, -0.55), long: [0.052, 0.07, 0.061, 0.038][i]!, thick: [0.0011, 0.0003], winding: 0.12, seed: 9 + i,
  })), 0.005);
  // The large lines of the palm.
  const lines = insideOf(([
    [[0.076, 0.034, 0.03], [-0.6, -0.7, 0], 0.075], [[0.078, 0.032, 0.03], [-0.35, -1, 0], 0.07], [[0.088, 0.012, 0.03], [-0.35, -0.9, 0], 0.052],
  ] as const).map(([from, way, long], i) => walk(claw, { from: fromHand(CLAW, from), way: add(scale(CLAW.down, way[0]), CLAW.thumb, way[1]), long, thick: [0.0007, 0.0004], winding: 0.5, seed: 21 + i })), 0.003);
  const cables = pressed([
    wound(claw, "armL", [[0.31, 2.8], [0.365, 3.45], [0.41, 4.15], [0.47, 4.65], [0.53, 5.05], [0.57, 5.5], [0.585, 6.1], [0.592, 6.55]]),
    wound(claw, "armL", [[0.32, 5], [0.4, 5.4], [0.475, 5.95], [0.545, 6.6], [0.596, 7.3], [0.607, 8.2], [0.616, 9.3], [0.64, 9.75]]),
  ]);
  const all: Distance = (x, y, z) => height(x, y, z) + cables.height(x, y, z) + grooved(lines(x, y, z), 0.00055) + grooved(nailMarks(x, y, z), 0.0004);
  return {
    fine: withRelief(claw, all),
    paint: (at, dab) => {
      const [x, y, z] = at;
      const [along, thumb, palm] = inHand(CLAW, at);
      const rest = left(along, thumb, palm);
      const patchy = clouds(x * 30, y * 30, z * 30, 61);
      const inside = step(0.002, 0.012, palm) * step(0.0, 0.03, along);
      flesh(dab, at, { sunk: 0.78 * step(-0.17, 0.1, along + 0.12 * (patchy - 0.5)), black: step(0.068, 0.012, rest + 0.045 * (patchy - 0.5)), vein: vein(x, y, z), dirt: 0.2 + 0.25 * inside });
      over(dab, PRESSED, 0.55 * bony(along, thumb, palm) * step(0.02, 0.06, rest));
      cables.paint(dab, at);
      shaded(dab, all(x, y, z));
      sore(dab, at, nailMarks(x, y, z), 0.0028);
      if (nails(x, y, z) < 0.0004) nail(dab, at, nailAt(along, thumb, palm));
    },
  };
}

/** Both legs show the same picture, so nothing on it is so special that one would find it again on the other one. */
export function legLook(): Look {
  const fromInside = (at: Vec3, way: Vec3, long: number, thick: number, seed: number) => {
    const start = fromFoot(at);
    return branching(leg, { from: start, way: subtract(fromFoot(add(at, way)), start), long, thick: [thick, thick * 0.55], winding: 0.55, seed }, 2);
  };
  const vein = insideOf([
    ...fromInside([-0.022, 0.05, 0.15], [0.1, 0.35, -1], 0.13, 0.0015, 2), ...fromInside([0.018, 0.05, 0.145], [-0.15, 0.4, -1], 0.12, 0.0014, 5), ...fromInside([-0.02, 0.12, 0.06], [-0.05, 1, 0.05], 0.36, 0.0016, 8),
    ...fromInside([0.02, 0.16, 0.05], [0, 1, -0.05], 0.26, 0.0012, 11), ...fromInside([0, 0.16, 0], [0.05, 1, 0], 0.3, 0.0014, 13),
  ], 0.004);
  const nails = together(TOES.map(nailOf));
  const creases = sum(TOES.map(creasesOf));
  const left = leftOf(TOES);
  const nailAt = onNail(TOES);
  const height: Distance = (x, y, z) => shrivelled(x, y, z) + (y < 0.06 ? creases(...inFoot([x, y, z])) : 0) + lifted(vein(x, y, z), 0.00042);
  const shin = unit(subtract(JOINTS.knee, JOINTS.ankle));
  return {
    fine: withRelief(leg, height),
    paint: (at, dab) => {
      const [x, y, z] = at;
      const own = inFoot(at);
      const patchy = clouds(x * 26, y * 26, z * 26, 67);
      const sole = step(0.012, 0.003, y);
      const knee = clamp(1 - Math.abs(dot(subtract(at, JOINTS.knee), shin) - 0.01) / 0.05) * step(-0.01, 0.02, own[2] - inFoot(JOINTS.knee)[2]);
      flesh(dab, at, {
        sunk: step(0.56, 0.1, y + 0.3 * (patchy - 0.5)) * (1 - 0.6 * sole), black: 0.95 * step(0.04, 0.006, left(...own) + 0.03 * (patchy - 0.5)), vein: vein(x, y, z),
        dirt: 0.85 * step(0.035, 0.002, y) + 0.7 * knee + 0.2 * step(0.2, 0.05, y),
      });
      shaded(dab, height(x, y, z));
      if (nails(...own) < 0.0004) nail(dab, at, nailAt(...own));
    },
  };
}
