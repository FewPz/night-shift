// What else lies in the foam: a tester for cables, and a screwdriver.
import type { Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { rough, step } from "../../noise";
import { only } from "../bones";
import { base, color, edge, line, over, times } from "../brushes";
import type { Module } from "../module";
import { newPatch, type Patch } from "../patch";
import { type Print, type Printed, readPrint } from "../print";
import { type Painter, Sheet } from "../sheet";
import { brick, carve, type Distance, type Shaped } from "../solid";
import { sweep } from "../sweep";
import { REGIONS } from "./atlas";
import { evenly, type Face, metresOf, NO_GROUND, paintShape, takeApart } from "./faces";
import { FOAM, type Outline } from "./size";
import { type Ring, Skin } from "./skin";
import { chipped, film, oldMetal, scratches } from "./wear";

const [X, Y, Z] = [0.094, FOAM - 0.009, -0.102];
const HIGH = 0.013;
/** The tester and its switch, seen from above. */
const BOX: Outline = { x: X, wide: 0.059, front: Z - 0.0275, back: Z + 0.0275, corner: 0.0055 };
const SWITCH: Outline = { x: X + 0.043, wide: 0.0045, front: Z - 0.0145, back: Z - 0.0015, corner: 0.001 };
/** Its display lies a little deeper, which is only painted. */
const tester: Distance = (x, y, z) => {
  const box = brick(x, y, z, [X, Y, Z], [BOX.wide, HIGH, 0.0275], 0.0042);
  const shown = carve(box, brick(x, y, z, [X - 0.012, Y + HIGH, Z + 0.002], [0.041, 0.0011, 0.0195], 0.0009), 0.0006);
  return Math.min(shown, brick(x, y, z, [X + 0.043, Y + HIGH, Z - 0.008], [SWITCH.wide, 0.0022, 0.0065], 0.0008));
};
function testerSkin(): Shaped {
  const [low, high] = [FOAM - 0.02, Y + HIGH];
  const [top, pressed]: Ring[] = [{ outline: BOX, out: -0.0032, y: high, bevel: true }, { outline: SWITCH, out: -0.0008, y: high + 0.0022, bevel: true }];
  return new Skin()
    .loft([{ outline: BOX, out: 0, y: low }, { outline: BOX, out: 0, y: high - 0.0032 }, top!], 2, [undefined, [0, 1, 0]]).cover([top!], 1, [2])
    .loft([{ outline: SWITCH, out: 0, y: high - 0.0005 }, { outline: SWITCH, out: 0, y: high + 0.0014 }, pressed!], 1, [undefined, [0, 1, 0]]).cover([pressed!], 1, [1]).shaped;
}
/** Seen from above, with its sides folded out around it. */
const TESTER: Face = (() => {
  const metres = metresOf(REGIONS.tester, 1600);
  return {
    region: REGIONS.tester, metres, around: false,
    spot: ([x, y, z]) => {
      const down = Math.max(0, Math.min(0.0085, Y + HIGH - y));
      const out = ([value, half]: readonly [number, number]) => value + (Math.abs(value) > half - 0.0045 ? Math.sign(value) * down : 0);
      return [(0.0685 - out([x - X, 0.059])) / metres[0], (0.037 - out([z - Z, 0.0275])) / metres[1]];
    },
  };
})();

/** How thick the screwdriver is along its length, in metres from its end. */
const PROFILE: readonly (readonly [along: number, radius: number])[] = [[0, 0.0005], [0.001, 0.0075], [0.006, 0.0118], [0.03, 0.0125], [0.056, 0.0118], [0.068, 0.0088], [0.076, 0.0094], [0.083, 0.0062], [0.084, 0.0031], [0.146, 0.0031], [0.153, 0.0012]];
const DRIVER = PROFILE.at(-1)![0];
function driver(): Patch {
  const patch = newPatch("driver", "steel");
  const rows = PROFILE.length - 1;
  sweep(patch, (t): Vec3 => {
    const i = Math.min(rows - 1, Math.floor(t * rows));
    return [0.0065 - (PROFILE[i]![0] + (PROFILE[i + 1]![0] - PROFILE[i]![0]) * (t * rows - i)), FOAM - 0.0052, -0.0515];
  }, {
    region: REGIONS.driver, follow: only("base"), sides: 8, step: (1.0001 * DRIVER) / rows,
    radius: (t) => {
      const radius = PROFILE[Math.round(t * rows)]![1];
      return [radius, radius];
    },
  });
  return evenly(patch, REGIONS.driver, PROFILE.map(([along]) => along / DRIVER));
}

/** What is printed on the tester: nine lamps, one for every wire and one for the shield. */
const DISPLAY = [0.0815, 0.0385] as const;
const WORDS: Print = {
  size: DISPLAY, density: 1700,
  html: `${NO_GROUND}<svg class="full" viewBox="0 0 8.15 3.85">${Array.from({ length: 9 }, (_, i) => `<circle cx="${0.82 + i * 0.81}" cy=".95" r=".24" fill="${i === 8 ? "#5a2320" : "#2f4a30"}" stroke="#0c0d0e" stroke-width=".09"/><circle cx="${0.75 + i * 0.81}" cy=".87" r=".07" fill="#8f9a8c"/>`).join("")}</svg>
    <div class="full" style="color:#c8cbc6;font-weight:700;line-height:1;white-space:nowrap">${[1, 2, 3, 4, 5, 6, 7, 8, "G"].map((name, i) => `<span style="position:absolute;font-size:.42em;left:${(0.82 + i * 0.81) / 0.42}em;top:3.2em;transform:translateX(-50%)">${name}</span>`).join("")}
      <span class="faint" style="position:absolute;font-size:.72em;left:.75em;top:3.35em">เครื่องตรวจสาย LAN</span></div>`,
};
const testerPaint = (words: Printed): Painter => ({ at, facing }, dab) => {
  const [x, y, z] = at;
  const [along, up] = [x + y, z - y];
  const inside = Math.min(0.0407 - Math.abs(x - X + 0.012), 0.0192 - Math.abs(z - Z - 0.002));
  const onTop = facing[1] > 0.6;
  base(dab, color("#777b75"));
  over(dab, color("#89856f"), 0.6 * rough(along * 22, up * 22, 901));
  dab.rough = 0.7;
  over(dab, color("#a8aba8"), 0.6 * chipped(along, up, 0.7 * edge(tester, at, facing, 0.0018), 903) + 0.4 * scratches(along, up, 0.016, 905, 0.4, 30, 80));
  over(dab, color("#2a261f"), 0.65 * step(0.3, 0.8, 1 - dab.open) + 0.35 * film(along, up, 907));
  if (onTop && inside > 0) {
    base(dab, color("#15181b"));
    dab.rough = 0.2 + 0.14 * rough(x * 80, z * 80, 909);
    const [r, g, b, covers] = readPrint(words, 0.5 - (x - X + 0.012) / DISPLAY[0], 0.5 - (z - Z - 0.002) / DISPLAY[1]);
    over(dab, [r, g, b], covers);
    over(dab, color("#6d7376"), 0.5 * scratches(x, z, 0.012, 911, 0.45, 60, 90));
    over(dab, color("#857d6c"), 0.24 * film(x, z, 913));
  }
  // The switch.
  if (onTop && Math.abs(x - X - 0.043) < 0.0052 && Math.abs(z - Z + 0.008) < 0.0072) over(dab, y > Y + HIGH + 0.0006 ? color("#7e2119") : color("#141516"), 0.95);
};

/** The handle of the screwdriver is dull red plastic with grooves, and its shaft is steel. */
function paintDriver(): Sheet {
  const sheet = new Sheet();
  sheet.plain(REGIONS.driver, (u, v, dab) => {
    const along = v * DRIVER;
    if (along > 0.0835) {
      oldMetal(dab, u * 0.02, along, 921, 0.08 + 0.5 * step(0.095, 0.0835, along));
      over(dab, color("#1d1d1c"), 0.85 * step(0.14, 0.1445, along));
      return;
    }
    base(dab, color("#7c1c14"));
    times(dab, 0.75 + 0.45 * rough(u * 6, along * 60, 923));
    const groove = step(0.35, 0.75, Math.abs(((u * 6) % 1) - 0.5) * 2) * step(0.008, 0.013, along) * step(0.066, 0.06, along);
    times(dab, 1 - 0.55 * groove);
    over(dab, color("#b0503c"), 0.6 * step(0.6, 0.8, rough(u * 9, along * 150, 925)) * (1 - groove));
    over(dab, color("#c59a2a"), 0.9 * line(along - 0.0725, 0.0021));
    over(dab, color("#2a261f"), 0.5 * step(0.5, 0.8, rough(u * 5, along * 70, 927, 5)));
    dab.rough = 0.36;
  });
  return sheet;
}

export default {
  files: [],
  prints: { words: WORDS },
  patches: () => [...takeApart(testerSkin(), { tester: TESTER }, () => "tester", "plastic", only("base")), driver()],
  paint: {
    tester: ({ prints }, patches) => paintShape(new Sheet(REGIONS.tester), patches.find(({ name }) => name === "tester")!, REGIONS.tester, TESTER.metres, tester, testerPaint(prints["words"]!)),
    driver: paintDriver,
  },
} satisfies Module;
