// The jacket at the bottom of the trunk: dark cloth with a zip, on which everything else came to lie.
import { noise, rough, step } from "../../noise";
import { only } from "../bones";
import { base, color, line, over, tideMark, times } from "../brushes";
import type { Module } from "../module";
import { grid, newPatch, type Patch } from "../patch";
import { type Painter, Sheet } from "../sheet";
import { DUST, MUD } from "./coat";
import { light } from "./light";
import { metresOf, type View } from "./panels";
import { REGIONS } from "./regions";
import { deep, heaped, jacket, jacketTop, SPREAD } from "./things";

const SEED = 131;
const CLOTH = color("#4a5567");
const FADED = color("#7a8492");
const LINING = color("#7a4632");
const TEETH = color("#75736a");
const TAPE = color("#1d2026");

/** Seen by somebody who stands in front of the open box. */
const VIEW: View = { region: REGIONS.cloth, size: [SPREAD.wide, SPREAD.deep], corner: [SPREAD.x, 0, SPREAD.z], right: [-1, 0, 0], down: [0, 0, -1] };

function cloth(): Patch {
  const patch = newPatch("jacket", "tie");
  grid(patch, SPREAD.columns, SPREAD.rows, (u, v) => {
    const [x, z] = [SPREAD.x - u * SPREAD.wide, SPREAD.z - v * SPREAD.deep];
    return [x, jacketTop(x, z), z];
  }, { region: REGIONS.cloth, follow: only("base"), metres: VIEW.size });
  return patch;
}

/** The zip runs across the heap, wherever the folds have carried it. */
const zipAt = (z: number) => 0.075 - 0.42 * (z - 0.02) + 0.02 * Math.sin(z * 21) + 0.008 * (noise(z * 30, 2, SEED) - 0.5);

const painter: Painter = ({ at: [x, y, z], facing }, dab) => {
  const open = zipAt(z) - x;
  base(dab, CLOTH);
  dab.rough = 0.86;
  over(dab, FADED, 0.5 * step(0.42, 0.7, rough(x * 7, z * 7, SEED + 1, 4)) * step(0.3, 0.9, facing[1]));
  // Beside the zip the front of the jacket has fallen open, and its lining looks out.
  const inside = step(0.03, 0.034, open) * step(0.13, 0.12, open + 0.02 * rough(z * 12, 3, SEED + 2, 2));
  over(dab, LINING, inside * 0.85);
  dab.rough -= 0.25 * inside;
  times(dab, 0.86 + 0.28 * rough(x * 60, z * 60, SEED + 3, 3));
  // Tape on both sides of it, and one tooth every three millimetres.
  over(dab, TAPE, line(open - 0.0165, 0.0155) * 0.7);
  const tooth = step(0.35, 0.65, Math.abs((((z * 1.08) / 0.0056) % 1) - 0.5) * 2);
  const teeth = line(open - 0.0165, 0.0034);
  over(dab, TEETH, teeth * (0.35 + 0.65 * tooth));
  dab.rough -= teeth * 0.4;
  dab.height += teeth * (0.0004 + 0.0009 * tooth) + 0.0006 * line(open - 0.0165, 0.016);
  // A seam that was sewn twice.
  const seamAt = Math.abs(x + 0.19 + 0.3 * (z - 0.1) + 0.012 * noise(z * 14, 5, SEED + 4)) - 0.0028;
  dab.height -= 0.0008 * line(seamAt, 0.0013);
  times(dab, 1 - 0.35 * line(seamAt, 0.0013));

  // Dust and mould settled on what looks up, and damp left its rings.
  const up = step(0.55, 0.98, facing[1]);
  const dusty = up * step(0.4, 0.72, rough(x * 9 + 4, z * 9, SEED + 5, 4));
  over(dab, DUST, 0.18 * dusty * (0.6 + 0.4 * noise(x * 170, z * 170, SEED + 6)));
  over(dab, MUD, 0.4 * tideMark(x * 1.3, z * 1.3, SEED + 7, 0.4) + 0.3 * step(0.09, 0.05, y));
  over(dab, DUST, 0.75 * step(0.71, 0.77, rough(x * 34, z * 34, SEED + 8, 4)) * step(0.5, 0.62, rough(x * 6, z * 6, SEED + 9, 2)));
  dab.open *= deep(y);
};

export default {
  files: [],
  patches: () => [cloth()],
  paint: {
    jacket: (_, patches) => {
      const sheet = new Sheet(REGIONS.cloth);
      sheet.patch(patches[0]!, REGIONS.cloth, painter, light(jacket, heaped), () => 0);
      sheet.soften(REGIONS.cloth, 2);
      sheet.emboss(REGIONS.cloth, metresOf(VIEW));
      return sheet;
    },
  },
} satisfies Module;
