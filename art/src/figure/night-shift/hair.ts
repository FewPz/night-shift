// Long wet hair: heavy locks that hang down from a head on which not much of it is left.
import { randomFrom } from "../../surface";
import type { Grown, Module } from "../module";
import { newPatch, type Patch } from "../patch";
import cables from "./cables";
import gown from "./gown";
import { LOCKS, paintHair } from "./locks";
import { Ground } from "./lying";
import { REGIONS } from "./regions";
import screen from "./screen";
import skin from "./skin";
import { fall, type Part, type Ribbon, ribbon, type Strand } from "./strands";

type Span = readonly [low: number, high: number];
/** Locks that grow on the same part of the head. */
interface Group {
  part: Part;
  count: number;
  /** Where they grow, in degrees. */
  down: Span;
  around: Span;
  long: Span;
  /** Half their width in metres. */
  wide: Span;
  side: Span;
  sticks: Span;
  back: number;
  /** Thinner ones beside each of them, which come together with it at its tip. */
  more: number;
  /** Wide strips of single hairs between them. */
  fine: number;
  rows: number;
}
const GROUPS: readonly Group[] = [
  // Below, around the neck and behind the ears, so that nobody can look through.
  { part: "Right", count: 6, down: [60, 84], around: [66, 126], long: [0.26, 0.36], wide: [0.007, 0.01], side: [-12, 12], sticks: [0.01, 0.05], back: 0, more: 0, fine: 0, rows: 9 },
  { part: "Left", count: 7, down: [60, 84], around: [-124, -66], long: [0.28, 0.4], wide: [0.008, 0.011], side: [-12, 12], sticks: [0.01, 0.05], back: 0, more: 0, fine: 0, rows: 9 },
  // Over the neck and down the back, where it dried on the gown.
  { part: "Back", count: 14, down: [36, 90], around: [142, 218], long: [0.36, 0.52], wide: [0.006, 0.0095], side: [-16, 16], sticks: [0.4, 0.4], back: 0.75, more: 1, fine: 5, rows: 17 },
  // Over the ears.
  { part: "Right", count: 6, down: [24, 50], around: [50, 130], long: [0.38, 0.5], wide: [0.0045, 0.0075], side: [-22, 22], sticks: [0, 0.05], back: 0, more: 2, fine: 3, rows: 13 },
  { part: "Left", count: 8, down: [22, 50], around: [-130, -48], long: [0.4, 0.55], wide: [0.005, 0.0085], side: [-22, 22], sticks: [0, 0.05], back: 0, more: 2, fine: 3, rows: 13 },
  // From the parting to both sides. There is not much left of it, and the skull shows through.
  { part: "Right", count: 3, down: [2, 12], around: [-10, 4], long: [0.4, 0.5], wide: [0.003, 0.005], side: [-88, -52], sticks: [0, 0.05], back: 0, more: 1, fine: 2, rows: 14 },
  { part: "Right", count: 3, down: [8, 34], around: [176, 190], long: [0.38, 0.5], wide: [0.003, 0.005], side: [40, 80], sticks: [0, 0.05], back: 0, more: 1, fine: 2, rows: 14 },
  { part: "Left", count: 4, down: [2, 13], around: [-8, 8], long: [0.42, 0.55], wide: [0.0035, 0.0055], side: [50, 86], sticks: [0, 0.05], back: 0, more: 1, fine: 2, rows: 14 },
  { part: "Left", count: 3, down: [8, 34], around: [170, 186], long: [0.4, 0.5], wide: [0.0035, 0.0055], side: [-78, -40], sticks: [0, 0.05], back: 0, more: 1, fine: 2, rows: 14 },
];
/** In front of the screen every strand has its own place, because what is on it has to be seen. */
const FRONT: readonly (readonly [down: number, around: number, side: number, long: number, wide: number])[] = [
  // Beside it, right behind its upper corners.
  [55, -47, -6, 0.47, 0.0085], [50, -41, -24, 0.5, 0.008], [47, -35, -20, 0.42, 0.007], [48, 35, 30, 0.4, 0.0065], [51, 41, 26, 0.43, 0.0075], [55, 47, 8, 0.39, 0.007], [58, 53, 0, 0.44, 0.0075],
  // Across it, out of the skin that was drawn over its upper edge: they are thin, and stick to the glass.
  [54, -31, 14, 0.34, 0.0042], [49, -14, -16, 0.2, 0.0026], [47, 5, -14, 0.4, 0.0036], [49, 18, 20, 0.25, 0.0022], [53, 29, -10, 0.31, 0.003],
];

/** What it falls over. Nothing can lie on what swings itself. */
const BELOW: readonly Module[] = [skin, gown, screen, cables];
const LOOSE = ["card", "plug", "weapon"];

/** Half the width of a strip of single hairs in metres. */
const SPREAD = 0.012;

const patches = (grown: Grown): Patch[] => {
  const ground = new Ground(BELOW.flatMap((module) => module.patches(grown)), (hold) => !hold.some(([bone]) => LOOSE.includes(bone)));
  const hair = newPatch("hair", "hair");
  const random = randomFrom(214);
  const within = ([low, high]: Span) => low + (high - low) * random();
  const seed = () => Math.floor(random() * 1e6);
  const grow = ({ down, around, long, side, sticks, back }: Group, n: number, of: number) => {
    // Spread evenly, but not in rows.
    const place = around[0] + ((around[1] - around[0]) * (n + 0.1 + 0.8 * random())) / of;
    return fall(ground, { root: [within(down), place], long: within(long), side: within(side), sticks: within(sticks), back, ...(back > 0 && { over: "gown" as const }), seed: seed() });
  };
  const cut = (strand: Strand, look: Omit<Ribbon, "from" | "to" | "aside"> & Partial<Ribbon>) => ribbon(hair, ground, strand, REGIONS.hair, { from: 0, to: 1, aside: [0, 0], ...look });

  for (const group of GROUPS) {
    const { part, count, wide, more, rows } = group;
    for (let n = 0; n < count; n++) {
      const strand = grow(group, n, count);
      const half = within(wide);
      cut(strand, { part, wide: [half * 0.8, half * 1.15, half * 0.4], strip: random() < 0.6 ? LOCKS.heavy : LOCKS.split, turned: (random() - 0.5) * 0.3, columns: 2, rows });
      for (let k = 0; k < more; k++) {
        const away = (k % 2 ? -1 : 1) * half * (1.2 + 1.4 * random());
        cut(strand, { part, wide: [half * 0.5, half * 0.75, half * 0.3], aside: [away, away * 0.2 * random()], from: 0.12 * random(), to: 0.72 + 0.24 * random(), strip: LOCKS.loose, turned: (random() - 0.5) * 0.5, columns: 1, rows: Math.round(rows * 0.8) });
      }
    }
  }
  for (const [down, around, side, long, half] of FRONT) {
    const strand = fall(ground, { root: [down, around], long, side, sticks: 0, back: 0, over: "all", seed: seed() });
    const heavy = half > 0.005;
    cut(strand, { part: "Front", wide: [half * 0.8, half * 1.15, half * 0.4], strip: heavy ? LOCKS.split : LOCKS.thin, turned: (random() - 0.5) * 0.12, columns: heavy ? 2 : 1, rows: 15 });
  }
  for (const group of GROUPS) {
    for (let n = 0; n < group.fine; n++) {
      const half = SPREAD * (0.7 + 0.6 * random());
      cut(grow(group, n, group.fine), { part: group.part, wide: [half, half * 1.2, half * 0.5], strip: LOCKS.single, turned: (random() - 0.5) * 0.3, columns: 1, rows: group.rows });
    }
  }
  return [hair];
};

export default {
  files: ["hair.ts", "locks.ts", "strands.ts", "lying.ts", "body.ts"],
  uses: ["gown", "skin", "screen", "cables"],
  patches,
  paint: { hair: paintHair },
} satisfies Module;
