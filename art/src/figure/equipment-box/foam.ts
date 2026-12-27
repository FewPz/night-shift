// The foam that fills the body. Everything has a hole of its own shape, and its lower layer has another colour,
// so that one glance shows what is missing.
import type { Vec2, Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { noise, rough, step } from "../../noise";
import { only } from "../bones";
import { base, color, drops, line, over, times } from "../brushes";
import type { Module } from "../module";
import { grid, newPatch, onSheet, type Patch } from "../patch";
import { type Print, type Printed, readPrint } from "../print";
import { type Dab, Sheet } from "../sheet";
import { REGIONS } from "./atlas";
import { metresOf, NO_GROUND } from "./faces";
import { circle, type Corner, distanceTo, filled, rounded } from "./outline";
import { COIL, DRIVES, FOAM } from "./size";
import { chipped, film, scratches } from "./wear";

const BLACK = color("#17181a");
const CUT = color("#4b4c4e");
const BELOW = color("#9a7f2c");
const DUST = color("#857d6c");
const DENSITY = 1300;

interface Hole {
  outline: Vec2[];
  /** What stays in its middle. */
  core?: Vec2[];
  depth: number;
}
/** A slot along x or z that is wider in its middle, for the fingers. */
const slot = (x: number, z: number, wide: number, deep: number, cut: number, [half, out]: readonly [half: number, out: number]): Vec2[] => {
  const [a, b] = [wide / 2, deep / 2];
  const corners: Corner[] = deep > wide
    ? [[-a, -b, cut], [a, -b, cut], [a, -half, 0.003], [a + out, -half + out, 0.004], [a + out, half - out, 0.004], [a, half, 0.003], [a, b, cut], [-a, b, cut], [-a, half, 0.003], [-a - out, half - out, 0.004], [-a - out, -half + out, 0.004], [-a, -half, 0.003]]
    : [[-a, -b, cut], [-half, -b, 0.003], [-half + out, -b - out, 0.004], [half - out, -b - out, 0.004], [half, -b, 0.003], [a, -b, cut], [a, b, cut], [half, b, 0.003], [half - out, b + out, 0.004], [-half + out, b + out, 0.004], [-half, b, 0.003], [-a, b, cut]];
  return rounded(corners.map(([dx, dz, round]): Corner => [x + dx, z + dz, round]), 1);
};
/** Its end in front is a little longer, so that the string finds its way out. */
const forDrive = ([x, , z]: Vec3): Hole => ({ outline: slot(x, z - 0.003, 0.0245, 0.0835, 0.005, [0.018, 0.005]), depth: 0.0105 });
const HOLES: readonly Hole[] = [
  { outline: circle(COIL[0], COIL[2], 0.0835, 30), core: circle(COIL[0], COIL[2], 0.0425, 24), depth: 0.019 },
  ...DRIVES.map(forDrive),
  // The tester, the screwdriver, and the torch that has never come back.
  { outline: slot(0.094, -0.102, 0.124, 0.061, 0.007, [0.02, 0.008]), depth: 0.022 },
  { outline: rounded([[0.012, -0.066, 0.01], [-0.076, -0.066, 0.006], [-0.084, -0.0555, 0.003], [-0.155, -0.0555, 0.002], [-0.155, -0.0475, 0.002], [-0.084, -0.0475, 0.003], [-0.076, -0.037, 0.006], [0.012, -0.037, 0.01]], 2), depth: 0.018 },
  { outline: rounded([[0.006, -0.1385, 0.008], [-0.028, -0.1385, 0.006], [-0.042, -0.131, 0.004], [-0.152, -0.131, 0.006], [-0.152, -0.103, 0.006], [-0.042, -0.103, 0.004], [-0.028, -0.0955, 0.006], [0.006, -0.0955, 0.008]], 2), depth: 0.02 },
];
const EDGE = rounded([[-0.1675, -0.1535, 0.02], [0.1675, -0.1535, 0.02], [0.1675, 0.1355, 0.02], [-0.1675, 0.1355, 0.02]], 3);

/** The foam as somebody sees it who stands in front and looks down. */
const METRES = metresOf(REGIONS.foam, DENSITY);
const CORNER: Vec2 = [0.168, 0.136];
const onFoam = (x: number, z: number): Vec2 => onSheet(REGIONS.foam, (CORNER[0] - x) / METRES[0], (CORNER[1] - z) / METRES[1]);

/** A flat piece of foam at some height. */
function sheetOf(patch: Patch, loops: readonly (readonly Vec2[])[], height: number): void {
  const first = patch.at.length;
  for (const [x, z] of loops.flat()) {
    patch.at.push([x, height, z]);
    patch.facing.push([0, 1, 0]);
    patch.spot.push(onFoam(x, z));
    patch.metres.push([x, z]);
    patch.hold.push([["base", 1]]);
  }
  // Seen from above, x and z run the other way around.
  const index = filled(loops);
  for (let i = 0; i < index.length; i += 3) patch.index.push(first + index[i]!, first + index[i + 2]!, first + index[i + 1]!);
}

function patches(): Patch[] {
  const [flat, walls] = [newPatch("foam", "foam"), newPatch("walls", "foam")];
  sheetOf(flat, [EDGE, ...HOLES.map(({ outline }) => outline)], FOAM);
  for (const { outline, core, depth } of HOLES) {
    sheetOf(flat, core ? [outline, core] : [outline], FOAM - depth);
    if (core) sheetOf(flat, [core], FOAM);
    for (const [loop, flip] of [[outline, false], [core, true]] as const) {
      if (!loop) continue;
      const count = loop.length;
      grid(walls, count, 1, (u, v): Vec3 => {
        const [x, z] = loop[Math.round(u * count) % count]!;
        return [x, FOAM - v * depth, z];
      }, { region: REGIONS.foamWall, follow: only("base"), metres: [0.3, depth], closed: true, flip });
    }
  }
  return [flat, walls];
}

/** A strip from a label printer, by the place of its middle. */
const strip = (x: number, z: number, wide: number, lean: number, text: string) =>
  `<div style="position:absolute;left:${(CORNER[0] - x - wide / 2) * 100}em;top:${(CORNER[1] - z) * 100 - 0.48}em;width:${wide * 100}em;height:.96em;background:#aba798;color:#0b0c0d;transform:rotate(${lean}deg)">
    <div style="font-size:.78em;font-weight:700;line-height:1.26;text-align:center;white-space:nowrap">${text}</div></div>`;
const LABELS: Print = {
  size: METRES, density: DENSITY,
  html: [
    NO_GROUND, strip(-0.087, 0.1275, 0.05, 0.6, "USB กู้ระบบ"), strip(0.046, -0.0545, 0.041, -1.2, "สาย LAN"), strip(0.137, -0.0545, 0.034, 0.8, "เทสสาย"),
    strip(-0.127, -0.0215, 0.034, -0.7, "ไขควง"), strip(-0.1355, -0.0805, 0.031, 1.1, "ไฟฉาย"),
    // Whoever took the torch wrote it on a piece of masking tape.
    `<div style="position:absolute;left:${(CORNER[0] + 0.024) * 100}em;top:${(CORNER[1] + 0.0815) * 100 - 0.85}em;width:8.2em;height:1.65em;background:#a7976c;transform:rotate(-1.8deg)"></div>
     <div class="pen" style="left:${((CORNER[0] + 0.024) * 100 + 0.3) / 1.04}em;top:${((CORNER[1] + 0.0815) * 100 - 0.86) / 1.04}em;font-size:1.04em;transform:rotate(-1.8deg);color:#12236b;-webkit-text-stroke:.02em #12236b">อรุณยืม 13 ธ.ค.</div>`,
  ].join(""),
};

/** Black foam between the holes. `inside` is negative, and tells how far the next hole is. */
function upperLayer(dab: Dab, x: number, z: number, inside: number): void {
  base(dab, BLACK);
  times(dab, 0.75 + 0.5 * rough(x * 30, z * 30, 601));
  // It is cut from a block, and every cut shows its pores.
  over(dab, CUT, 0.75 * step(-0.0019, -0.0004, inside) + 0.1 * noise(x * 900, z * 900, 603));
  dab.height -= 0.00022 * step(0.55, 0.85, noise(x * 620, z * 620, 605)) + 0.0006 * step(-0.0012, 0, inside);
  const torn = chipped(x, z, 0.6 * step(-0.005, -0.0005, inside) * step(0.62, 0.8, noise(x * 31, z * 31, 607)), 609);
  over(dab, CUT, torn * 0.6);
  dab.height -= torn * 0.0008;
  // Crumbs that have gathered here and there, and lint, which sticks to foam for ever.
  over(dab, DUST, 0.1 * film(x, z, 611) + 0.45 * drops(x, z, 0.0075, 613, 0.3 * step(0.55, 0.8, noise(x * 17, z * 17, 615))) + 0.4 * scratches(x, z, 0.021, 617, 0.3, 0, 180));
  dab.rough = 0.95;
}
/** The lower layer, on which everything has left its mark. */
function lowerLayer(dab: Dab, x: number, z: number, inside: number): void {
  base(dab, BELOW);
  times(dab, 0.8 + 0.3 * rough(x * 40, z * 40, 621));
  const wound = Math.hypot(x - COIL[0], z - COIL[2]);
  const turns = wound < 0.0835 ? Math.max(...[0.058, 0.0655, 0.073].map((radius) => line(wound - radius, 0.0034))) : 0;
  const drives = Math.max(...DRIVES.map(([dx, , dz]) => step(0.0008, -0.0008, Math.max(Math.abs(x - dx) - 0.0104, Math.abs(z - dz) - 0.034))));
  const pressed = Math.max(turns * 0.8, drives);
  times(dab, 1 - 0.3 * pressed, 1 - 0.32 * pressed, 1 - 0.26 * pressed);
  dab.height -= 0.0005 * pressed + 0.00018 * step(0.5, 0.85, noise(x * 620, z * 620, 623)) * (1 - pressed);
  over(dab, DUST, 0.45 * step(0.012, 0.002, inside) * rough(x * 60, z * 60, 625) + 0.4 * drops(x, z, 0.0095, 627, 0.3));
  dab.open = 0.32 + 0.68 * step(0, 0.013, inside);
  dab.rough = 0.95;
}

function paintFoam(labels: Printed): Sheet {
  const sheet = new Sheet(REGIONS.foam);
  sheet.plain(REGIONS.foam, (u, v, dab) => {
    const [x, z] = [CORNER[0] - u * METRES[0], CORNER[1] - v * METRES[1]];
    const inside = Math.max(...HOLES.map(({ outline, core }) => Math.min(-distanceTo(outline, x, z), core ? distanceTo(core, x, z) : 1)));
    if (inside > 0) lowerLayer(dab, x, z, inside);
    else upperLayer(dab, x, z, inside);
    const [r, g, b, covers] = readPrint(labels, u, v);
    if (covers === 0) return;
    over(dab, [r, g, b], covers);
    times(dab, 1 - 0.22 * covers * rough(x * 90, z * 90, 631));
    dab.height += 0.0002 * covers;
    dab.rough = 0.85;
  });
  sheet.emboss(REGIONS.foam, METRES);
  return sheet;
}
function paintWalls(): Sheet {
  const sheet = new Sheet(REGIONS.foamWall);
  sheet.plain(REGIONS.foamWall, (u, v, dab) => {
    base(dab, BLACK);
    over(dab, CUT, 0.7 * step(0.16, 0, v) + 0.12 * noise(u * 260, v * 22, 641));
    // The two layers are glued to each other.
    over(dab, BELOW, 0.8 * step(0.86, 0.9, v + 0.05 * (noise(u * 60, 1, 643) - 0.5)));
    dab.open = 1 - 0.68 * v;
    dab.rough = 0.95;
  });
  return sheet;
}

export default {
  files: [],
  prints: { labels: LABELS },
  patches,
  paint: { foam: ({ prints }) => paintFoam(prints["labels"]!), walls: paintWalls },
} satisfies Module;
