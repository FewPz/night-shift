// A handful of keys that somebody has torn out of a keyboard. To the dead they are what rice from a temple was to their grandparents.
import type { Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { noise, rough, step } from "../../noise";
import { only } from "../bones";
import { base, color, over, times } from "../brushes";
import { NO_GROUND } from "../equipment-box/faces";
import { lying, toWorld } from "../general-box/parts";
import type { Module } from "../module";
import { grid, newPatch } from "../patch";
import { readPrint } from "../print";
import { Sheet } from "../sheet";
import { REGIONS } from "./atlas";

/** Half of a cap at its foot and at its top, and how high it is. */
const [FOOT, TOP, HIGH] = [0.0091, 0.0066, 0.0098];
const TONES = [["#cfc7b0", "#26241f"], ["#37383a", "#e6e2d6"], ["#a8261c", "#f6ead8"], ["#1d6f78", "#eef5f2"]] as const;
/** What is written on every cap, and its tone. */
const CAPS = [
  ["G", 0], ["H", 0], ["O", 0], ["S", 0], ["T", 0], ["Esc", 2], ["Ctrl", 1], ["Alt", 1], ["Del", 2], ["ผ", 0],
  ["W", 3], ["A", 3], ["S", 3], ["D", 3], ["F5", 1], ["ก", 0], ["Tab", 1], ["Z", 0], ["?", 0], ["ง", 0],
] as const;
const COLUMNS = 5;
const ROWS = CAPS.length / COLUMNS;
/** Where every cap of the heap lies: around the middle in two layers, and one on top. */
const HEAP: readonly (readonly [x: number, y: number, z: number, turn: number, pitch: number, roll: number])[] = [
  [0.0405, 0, 0.004, 12, 0, 0], [0.028, 0, 0.0265, 66, 0, 0], [0.004, 0, 0.0395, -20, 0, 0], [-0.0215, 0, 0.0305, 31, 0, 0], [-0.0385, 0, 0.0085, -8, 0, 0],
  [-0.0335, 0, -0.0165, 48, 0, 0], [-0.0125, 0, -0.0335, 9, 0, 0], [0.0135, 0, -0.0345, -33, 0, 0], [0.0325, 0, -0.0195, 21, 0, 0], [0.0095, 0, 0.0115, 77, 0, 0], [-0.0125, 0, -0.003, -15, 0, 0],
  [0.0205, 0.0088, 0.0135, -28, 16, 12], [-0.0035, 0.0094, 0.0215, 52, -14, 9], [-0.0235, 0.0089, 0.0065, 5, 11, -17], [-0.0135, 0.0092, -0.0185, -47, -12, -13], [0.0105, 0.0093, -0.0165, 24, 15, 10],
  [0.0035, 0.0185, 0.0035, -9, -9, 14], [0.0585, 0, -0.0315, 40, 0, 0], [-0.0555, 0, 0.0335, -62, 0, 0], [0.0145, 0.004, -0.0525, 15, 24, 58],
];

export default {
  files: [],
  prints: {
    letters: {
      size: [COLUMNS * 0.0132, ROWS * 0.0132], density: 7000,
      html: `${NO_GROUND}${CAPS.map(([text, tone], i) => `<div style="position:absolute;left:${(i % COLUMNS) * 1.32}em;top:${Math.floor(i / COLUMNS) * 1.32}em;width:1.32em;height:1.32em;background:${TONES[tone][0]};color:${TONES[tone][1]}"><span style="position:absolute;left:.16em;top:.1em;font-weight:700;line-height:1.1;font-size:${text.length > 1 ? 0.46 : 0.74}em">${text}</span></div>`).join("")}`,
    },
  },
  patches: () => {
    const patch = newPatch("caps", "plastic");
    const follow = only("keycaps");
    HEAP.forEach(([x, y, z, turn, pitch, roll], i) => {
      const where = lying([x, y, z], turn, pitch, roll);
      const place = (at: Vec3) => toWorld(where, at);
      const [column, row] = [i % COLUMNS, Math.floor(i / COLUMNS)];
      const tone = CAPS[i]![1];
      grid(patch, 1, 1, (u, v) => place([TOP * (1 - 2 * u), HIGH, TOP * (1 - 2 * v)]), { region: REGIONS.caps, follow, metres: [TOP * 2, TOP * 2], spot: (u, v) => [(column + 0.03 + 0.94 * u) / COLUMNS, (row + 0.03 + 0.94 * v) / ROWS] });
      for (let side = 0; side < 4; side++) {
        const [c, s] = [Math.round(Math.cos((side * Math.PI) / 2)), Math.round(Math.sin((side * Math.PI) / 2))];
        grid(patch, 1, 1, (u, v) => {
          const half = v < 0.5 ? TOP : FOOT;
          const [a, b] = [half * (1 - 2 * u), -half];
          return place([a * c - b * s, v < 0.5 ? HIGH : 0, a * s + b * c]);
        }, { region: REGIONS.capSides, follow, metres: [FOOT * 2, HIGH], flip: false, spot: (u, v) => [0.1 + 0.8 * u, (tone + 0.12 + 0.76 * v) / TONES.length] });
      }
    });
    return [patch];
  },
  paint: {
    caps: ({ prints }) => {
      const sheet = new Sheet();
      sheet.plain(REGIONS.caps, (u, v, dab) => {
        const [r, g, b] = readPrint(prints["letters"]!, Math.min(0.999, Math.max(0, u)), Math.min(0.999, Math.max(0, v)));
        base(dab, [r, g, b]);
        const [x, y] = [u * COLUMNS, v * ROWS];
        // Dirt in the corners, and a dish in the middle that fingers have polished.
        const far = Math.max(Math.abs((x % 1) - 0.5), Math.abs((y % 1) - 0.5)) * 2;
        times(dab, 0.9 + 0.2 * rough(x * 9, y * 9, 931) + 0.12 * step(0.8, 1, far));
        over(dab, color("#4b3d26"), 0.3 * step(0.5, 0.8, rough(x * 5, y * 5, 933)) * step(0.4, 0.9, far));
        dab.rough = 0.36 + 0.3 * step(0.5, 0.9, far);
      });
      sheet.plain(REGIONS.capSides, (u, v, dab) => {
        base(dab, color(TONES[Math.min(TONES.length - 1, Math.max(0, Math.floor(v * TONES.length)))]![0]));
        times(dab, 0.55 + 0.4 * step(1, 0, (v * TONES.length) % 1) + 0.12 * noise(u * 9, v * 40, 935));
        dab.rough = 0.62;
      });
      return sheet;
    },
  },
} satisfies Module;
