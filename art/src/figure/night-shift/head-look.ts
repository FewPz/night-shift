// How the head of the ghost is painted, with its neck and the top of its chest.
import { dot, scale, subtract, type Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { step } from "../../noise";
import { type Color, color, over } from "../brushes";
import { blood, cloud, clouds, flesh, grooved, lifted, type Look, shaded, shrivelled, sore, trail, withRelief } from "./dead";
import { framed, fromHead, HALF, head, hollow, inHead, leftOnGlass, NAPE, onPanel, torn } from "./head";
import { branching, insideOf, walk } from "./lines";
import { onLimb, pressed, wound } from "./pressed";

const STRETCHED = color("#cdbf9f");
const INFLAMED = color("#85574a");
/** The screen shines through where the skin is thin. */
const LIT = color("#8c4731");
const CRUST = color("#200c08");
const STUBBLE = color("#2a2726");
const INSIDE: Color = [0.011, 0.0022, 0.0018];

/** Places in the space of the head, with where they lead to, how long and how thick. The other side of the head has its own. */
const VEINS: readonly (readonly [at: Vec3, way: Vec3, long: number, thick: number])[] = [
  [[0.07, 0.004, 0.006], [-0.12, 1, 0.28], 0.1, 0.0014], [[-0.07, 0.0, 0.008], [0.1, 1, 0.15], 0.11, 0.0015], [[0.062, -0.012, -0.045], [-0.2, 0.8, -0.6], 0.11, 0.0011], [[-0.06, -0.016, -0.046], [0.15, 0.9, -0.5], 0.12, 0.0012],
  [[0.034, 0.1, 0.012], [-0.1, 0.1, -1], 0.12, 0.0012], [[-0.022, 0.104, 0.01], [-0.3, 0.1, -1], 0.13, 0.0013], [[0.058, -0.03, 0.024], [0, -0.25, 1], 0.045, 0.0009], [[-0.058, -0.024, 0.022], [0, 0.3, 1], 0.05, 0.001],
];
/** The same for neck and chest, in the world. */
const DEEPER: typeof VEINS = [
  [[0.056, 1.497, -0.19], [-0.22, -0.75, 0.6], 0.15, 0.0024], [[-0.055, 1.5, -0.192], [0.2, -0.8, 0.55], 0.15, 0.0022], [[0.066, 1.392, -0.055], [-0.5, -1, 0], 0.12, 0.0015], [[-0.058, 1.39, -0.055], [0.35, -1, 0], 0.12, 0.0014],
  [[0.035, 1.46, 0.0], [0.1, 0.5, -0.9], 0.1, 0.0013],
];
/** Sores in the space of the head and in the world: their middle and how large they are. */
const SORES: readonly (readonly [at: Vec3, size: number])[] = [
  [fromHead([0.041, 0.079, -0.052]), 0.0062], [fromHead([0.0525, 0.064, -0.044]), 0.0028], [fromHead([-0.05, 0.05, -0.062]), 0.0048], [fromHead([0.056, -0.062, 0.006]), 0.0042],
  [[-0.063, 1.378, -0.058], 0.0052], [[0.043, 1.352, -0.062], 0.0068], [[0.055, 1.345, -0.06], 0.0026], [[-0.028, 1.318, -0.06], 0.004],
];

/** Where cables grow out of the nape, as the cables count it: along the neck, and in turns around it. */
const ROOTS = [[0.1, 0.45], [0.112, 0.535], [0.088, 0.41], [0.092, 0.56], [0.122, 0.485], [0.078, 0.615], [0.088, 0.648], [0.099, 0.68], [0.082, 0.34], [0.07, 0.39], [0.105, 0.62], [0.073, 0.6], [0.065, 0.66], [0.066, 1.88]] as const;

export function headLook(): Look {
  const vein = insideOf([
    ...VEINS.flatMap(([at, way, long, thick], i) => branching(head, { from: fromHead(at), way: subtract(fromHead(way), fromHead([0, 0, 0])), long, thick: [thick, thick * 0.5], winding: 0.7, seed: i * 5.3 + 2 }, 2)),
    ...DEEPER.flatMap(([from, way, long, thick], i) => branching(head, { from, way, long, thick: [thick, thick * 0.55], winding: 0.4, seed: i * 3.9 + 50 }, 1)),
  ], 0.004);
  // He tried to get his nails below whatever lay around his neck.
  const nails = insideOf(([
    [[-0.034, 1.4775, -0.155], [0.25, -1, 0.42], 0.046], [[-0.0375, 1.4765, -0.144], [0.22, -1, 0.42], 0.058], [[-0.041, 1.4745, -0.133], [0.2, -1, 0.4], 0.05], [[-0.0435, 1.4695, -0.122], [0.16, -1, 0.4], 0.031],
    [[0.033, 1.471, -0.148], [-0.2, -1, 0.5], 0.04], [[0.036, 1.4735, -0.137], [-0.16, -1, 0.46], 0.052],
  ] as const).map(([from, way, long], i) => walk(head, { from, way, long, thick: [0.0011, 0.0003], winding: 0.14, seed: 70 + i })), 0.005);
  const runs = insideOf([
    walk(head, { from: fromHead([-0.079, -0.034, -0.01]), way: [0.15, -1, 0.2], long: 0.1, thick: [0.0017, 0.0011], winding: 0.5, seed: 81 }),
    walk(head, { from: fromHead([-0.07, -0.044, 0.03]), way: [0, -1, 0], long: 0.055, thick: [0.0015, 0.001], winding: 0.4, seed: 83 }),
    walk(head, { from: fromHead([0.058, -0.066, 0.048]), way: [0, -1, 0.1], long: 0.04, thick: [0.0016, 0.0011], winding: 0.4, seed: 85 }),
  ], 0.004);

  const cables = pressed([
    wound(head, "neck", [[0.07, 0.39], [0.05, 0.3], [0.056, -0.3], [0.05, -0.8], [0.062, -1.4], [0.066, -1.9], [0.078, -2.35]]), wound(head, "neck", [[0.085, 0.7], [0.07, 1.1], [0.05, 1.45], [0.062, 1.8]]),
  ]);
  // On the chest they only lie, and the gown carries most of them.
  const lying = pressed([
    ...[0, 0.0065, 0.013].map((apart) => wound(head, "chest", [[1.4 - apart, -0.13], [1.362 - apart, -0.06], [1.325 - apart, 0.03], [1.285 - apart, 0.13]])),
    wound(head, "chest", [[1.39, 0.135], [1.33, 0.12], [1.27, 0.075], [1.215, -0.01]]),
  ], 0.4);
  const roots = ROOTS.map(([along, turn]) => onLimb(head, "neck", along, turn));

  /** Around the panel, so many times finer than along the way to it. */
  const ridges = (a: number, b: number, c: number, fine: number) => 1 - Math.abs(cloud(Math.atan2(b / HALF.b, a / HALF.a) * fine, c * 26, Math.hypot(a, b) * 20, 71) * 2 - 1);
  const tightAt = (c: number) => step(-0.07, -0.022, c);
  const height = (x: number, y: number, z: number): number => {
    const [a, b, c] = onPanel([x, y, z]);
    const tight = tightAt(c);
    let high = shrivelled(x, y, z) * (1 - 0.6 * tight) + lifted(vein(x, y, z), 0.00042) + grooved(nails(x, y, z), 0.0004) + cables.height(x, y, z) + lying.height(x, y, z);
    if (tight > 0) high += 0.0006 * tight * (ridges(a, b, c, 17) ** 2 - 0.35);
    if (c > -0.004) high += 0.0005 * step(0.006, 0.001, leftOnGlass(a, b)) * (cloud(x * 520, y * 520, z * 520, 73) - 0.3);
    return high;
  };
  return {
    fine: withRelief(head, height),
    paint: (at, dab) => {
      const [x, y, z] = at;
      const [hx, hy, hz] = inHead(at);
      const [a, b, c] = onPanel(at);
      const tight = tightAt(c);
      const patchy = clouds(x * 34, y * 34, z * 34, 75);
      const along = dot(subtract(at, NAPE.from), NAPE.way);
      const neck = step(1.4, 1.43, y) * step(0.15, 0.11, along);
      const ear = step(0.0735, 0.079, Math.abs(hx) - 0.2 * Math.max(0, -hz - 0.02)) * step(0.045, 0.03, Math.hypot(hy + 0.01, hz + 0.018));
      flesh(dab, at, { sunk: 0.62 * ear + 0.3 * neck * patchy, black: ear * step(-0.012, 0.03, hy + 0.03 * (patchy - 0.5)) * (hx < 0 ? 0.75 : 0.4), tight: 0.8 * tight, vein: vein(x, y, z), dirt: 0.25 * neck + 0.15 });
      // What is left of the hair between the long strands sticks to the skull.
      const hairy = step(-0.026, 0.02, hy + 0.028 - 0.85 * Math.max(0, hz + 0.004) + 0.05 * (patchy - 0.5)) * (1 - tight) * (1 - ear);
      if (hairy > 0) {
        // It lies across the skull from the crown on, in pieces, and has fallen out in places.
        const turn = Math.atan2(hx, hz + 0.045) + 0.5 * (cloud(x * 18, y * 18, z * 18, 76) - 0.5);
        const strands = 0.6 * cloud(turn * 74, hy * 52, hz * 14, 77) + 0.4 * cloud(turn * 190, hy * 75, hz * 25, 81);
        const left = step(0.36, 0.6, clouds(x * 24, y * 24, z * 24, 78));
        over(dab, STUBBLE, hairy * left * (0.24 + 0.6 * step(0.44, 0.66, strands)));
      }
      if (tight > 0) {
        const pulled = ridges(a, b, c, 17);
        over(dab, STRETCHED, tight * step(0.45, 0.95, pulled) * 0.55);
        over(dab, INFLAMED, tight * step(0.55, 0.15, pulled) * 0.42);
      }
      cables.paint(dab, at);
      lying.paint(dab, at);
      shaded(dab, height(x, y, z));
      for (const [middle, size] of SORES) if (Math.hypot(...subtract(at, middle)) < 0.03) sore(dab, at, size - Math.hypot(...subtract(at, middle)) + 0.004 * (patchy - 0.5));
      // The flesh around the cables never got used to them.
      const rooted = Math.min(...roots.map((root) => Math.hypot(...subtract(at, root)))) + 0.009 * (cloud(x * 150, y * 150, z * 150, 86) - 0.5);
      over(dab, INFLAMED, step(0.016, 0.006, rooted) * 0.75);
      over(dab, CRUST, step(0.0052, 0.0026, rooted) * 0.62);
      sore(dab, at, nails(x, y, z), 0.0028);
      blood(dab, at, trail(runs(x, y, z), at));
      onTheEdge(dab, at, [a, b, c], patchy);
    },
  };
}

/** Where the skin ends: inflamed, then thin enough for the light behind it, then dried and black. Behind the panel everything is raw. */
function onTheEdge(dab: Parameters<Look["paint"]>[1], [x, y, z]: Vec3, [a, b, c]: Vec3, patchy: number): void {
  if (c < -0.05) return;
  const fine = cloud(x * 430, y * 430, z * 430, 79) - 0.5;
  // In some places it has healed as well as it could, and in others it never will.
  const bad = step(0.34, 0.66, clouds(x * 31 + 7, y * 31, z * 31, 82));
  const onGlass = c > -0.001 && framed(a, b, HALF.a, HALF.b) < 0.003;
  const left = (onGlass ? leftOnGlass(a, b) : 0.02) + 0.005 * (patchy - 0.5) + 0.0018 * fine;
  over(dab, INFLAMED, step(0.017, 0.006, left) * (0.2 + 0.5 * bad));
  over(dab, LIT, step(0.0075, 0.0015, left) * (0.22 + 0.45 * bad));
  const tear = Math.abs(torn(a, b, c)) + 0.0022 * (patchy - 0.5) + 0.0012 * fine;
  over(dab, INFLAMED, step(0.009, 0.003, tear) * 0.45);
  const crust = Math.max(step(0.001 + 0.0024 * bad, 0.0003 + 0.0007 * bad, left), step(0.0026, 0.0009, tear));
  over(dab, CRUST, crust * (0.6 + 0.34 * bad));
  dab.rough += crust * (0.36 + 0.35 * fine - dab.rough);
  const inside = step(0.0028, 0.0004, hollow(a, b, c)) * step(0.002, -0.003, c);
  if (inside <= 0) return;
  over(dab, scale(INSIDE as Vec3, 0.5 + 2.6 * cloud(x * 160, y * 160, z * 160, 80) ** 2), inside);
  dab.rough += inside * (0.22 - dab.rough);
}
