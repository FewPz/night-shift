// The appliance that kept strangers out of the network, with a talisman on it, because a rule set alone did not feel safe at night.
import type { Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { noise, rough, step } from "../../noise";
import { only } from "../bones";
import { base, color, line, over, times } from "../brushes";
import { NO_GROUND } from "../equipment-box/faces";
import { chipped, scratches } from "../equipment-box/wear";
import { block, lying, rod, tube, type Window } from "../general-box/parts";
import type { Module } from "../module";
import { grid, newPatch } from "../patch";
import { type Print, readPrint } from "../print";
import { type Dab, Sheet } from "../sheet";
import { brick, type Distance } from "../solid";
import { REGIONS } from "./atlas";

const HALF: Vec3 = [0.1, 0.021, 0.064];
const MIDDLE = 0.025;
const PAPER = [0.052, 0.1] as const;
const FULL: Window = [0, 0, 1, 1];
const shape: Distance = (x, y, z) => brick(x, y, z, [0, MIDDLE, 0], HALF, 0.0035);

const printed = (size: readonly [number, number], html: string, density = 2600): Print => ({ size, density, html: `${NO_GROUND}${html}` });
const FLAME = `<path d="M10 1c1 4 6 6 6 12a6.500 6.500 0 0 1-13 0c0-3 1.500-5 3-6 0 2 .8 3 2 3.500C7.500 7 8 3.500 10 1Z" fill="#f08a1c"/><path d="M10 9c.5 2 3 3 3 6a3.200 3.200 0 0 1-6.400 0c0-2 2-3 3.400-6Z" fill="#ffd65a"/>`;
/** A talisman, drawn the way a network is: nodes, lines and gates. */
const YANT = `<g fill="none" stroke="#a3180f" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round">
  <path d="M26 6 44 24 26 42 8 24ZM26 13 37 24 26 35 15 24ZM26 2v4M26 42v5M4 24h4M44 24h4"/><circle cx="26" cy="24" r="4.500"/>
  <path d="M8 24v26M44 24v26M26 47v7M14 54h24M14 54v18M38 54v18M20 54v12h12V54M8 50h6M44 50h-6M20 72h12M26 66v12"/>
  <path d="M12 78c3-4 5 4 8 0s5 4 8 0 5 4 8 0 3 2 4 0"/></g><g fill="#a3180f"><circle cx="8" cy="50" r="2"/><circle cx="44" cy="50" r="2"/><circle cx="26" cy="78" r="2.200"/><circle cx="26" cy="24" r="1.600"/></g>`;

/** Black sheet metal. `long` is how far it goes to each side of its middle, in metres. */
function metal(dab: Dab, u: number, v: number, [wide, high]: readonly [number, number], seed: number): void {
  const [x, y] = [u * wide, v * high];
  base(dab, color("#24282d"));
  times(dab, 0.8 + 0.4 * rough(x * 70, y * 70, seed));
  dab.rough = 0.44;
  const rim = Math.min(x, wide - x, y, high - y);
  over(dab, color("#aeb1b2"), chipped(x, y, 0.75 * step(0.006, 0, rim) + 0.25 * step(0.65, 0.9, rough(x * 18, y * 18, seed + 1, 3)), seed + 2));
  over(dab, color("#7d8284"), 0.5 * scratches(x, y, 0.018, seed + 3, 0.4, 20, 70));
  over(dab, color("#857d6c"), 0.35 * step(0.45, 0.85, rough(x * 32, y * 32, seed + 4, 5)));
}

export default {
  files: [],
  prints: {
    front: printed([HALF[0] * 2, HALF[1] * 2], `
      <svg style="position:absolute;left:.7em;top:.55em;width:3em;height:3em" viewBox="0 0 20 20"><path d="M1 6h18v13H1Z" fill="#8e2a1a"/><path d="M1 10.300h18M1 14.700h18M7 6v4.300M14 6v4.300M4 10.300v4.400M10.500 10.300v4.400M17 10.300v4.400M7 14.700V19M14 14.700V19" stroke="#24282d" stroke-width=".9"/>${FLAME}</svg>
      <div style="position:absolute;left:4.2em;top:.95em;color:#f3efe4;font-weight:700;line-height:1;letter-spacing:.05em"><span style="font-size:1.5em">FIREWALL</span></div>
      <div style="position:absolute;left:4.25em;top:2.65em;color:#d3a64c;font-weight:700;line-height:1"><span style="font-size:.74em">กันแฮกเกอร์ · กันผี</span></div>
      ${[0, 1, 2, 3].map((i) => `<div style="position:absolute;left:${13.6 + i * 1.45}em;top:1.9em;width:1.15em;height:1.35em;background:#07080a;border:.09em solid #8f9396"><div style="position:absolute;left:.3em;top:0;width:.4em;height:.22em;background:#8f9396"></div></div>`).join("")}`),
    back: printed([HALF[0] * 2, HALF[1] * 2], `<div style="position:absolute;left:2em;top:1em;width:2.4em;height:2em;background:#050607;border:.1em solid #777"></div><div style="position:absolute;left:8em;top:.9em;color:#cfcabc;font-size:.7em;line-height:1.3">12V ⎓ 2A<br>ห้ามถอดปลั๊ก<br>แม้มีคนเรียก</div>`, 1500),
    paper: printed(PAPER, `<div class="full" style="background:#e3b63a"></div><div class="full" style="box-shadow:inset 0 0 0 .14em #a3180f, inset 0 0 0 .26em #e3b63a, inset 0 0 0 .32em #a3180f"></div>
      <svg style="position:absolute;left:.35em;top:.5em;width:4.5em;height:7.1em" viewBox="0 0 52 82">${YANT}</svg><div style="position:absolute;left:0;right:0;top:7.75em;text-align:center;color:#a3180f;font-weight:700;line-height:1"><span style="font-size:.78em">DENY ALL<br>ผีห้ามผ่าน</span></div>`, 3600),
  },
  patches: () => {
    const follow = only("firewall");
    const [box, lamps, paper, antennas] = [newPatch("box", "coat"), newPatch("lamps", "glow"), newPatch("paper", "paper"), newPatch("antennas", "plastic")];
    const where = lying([0, MIDDLE, 0], 0);
    block(box, where, HALF, { front: FULL }, REGIONS.front, follow, shape);
    block(box, where, HALF, { back: FULL }, REGIONS.back, follow, shape);
    block(box, where, HALF, { top: FULL, bottom: FULL }, REGIONS.top, follow, shape);
    block(box, where, HALF, { right: FULL, left: FULL }, REGIONS.side, follow, shape);
    for (const x of [-0.085, 0.085]) for (const z of [-0.05, 0.05]) block(antennas, lying([x, 0.002, z], 0), [0.008, 0.002, 0.008], { front: FULL, back: FULL, right: FULL, left: FULL }, REGIONS.antenna, follow);
    // Four lamps over the sockets, seen from in front from the left to the right.
    for (let i = 0; i < 4; i++) {
      const x = 0.1 - 0.1417 - i * 0.0145;
      grid(lamps, 1, 1, (u, v): Vec3 => [x + 0.0021 * (1 - 2 * u), MIDDLE + 0.0125 + 0.0016 * (1 - 2 * v), -HALF[2] - 0.0004], { region: REGIONS.lamps, follow, metres: [0.004, 0.003], spot: (u, v) => [(i + 0.2 + 0.6 * u) / 4, 0.2 + 0.6 * v] });
    }
    for (const side of [1, -1]) {
      const [x, y, z] = [side * 0.082, 0.032, HALF[2] + 0.003];
      tube(antennas, rod([[x, y, z], [x, y + 0.014, z]], 0.0052), { region: REGIONS.antenna, follow, sides: 8, up: [0, 0, 1] });
      tube(antennas, [{ at: [x, y + 0.012, z], wide: 0 }, { at: [x, y + 0.012, z], wide: 0.0045 }, { at: [x + side * 0.02, y + 0.1, z + 0.004], wide: 0.0036 }, { at: [x + side * 0.0203, y + 0.102, z + 0.004], wide: 0 }], { region: REGIONS.antenna, follow, sides: 8, up: [0, 0, 1] });
    }
    // The talisman lies on the lid, and its end is bent down over the edge.
    const [wide, long] = PAPER;
    const top = MIDDLE + HALF[1] + 0.0006;
    const rows = [0, 0.45, 0.88, 0.925, 0.965, 1];
    grid(paper, 2, rows.length - 1, (u, v): Vec3 => {
      const down = rows[Math.round(v * (rows.length - 1))]! * long;
      const edge = 0.0925;
      const curled = 0.004 * Math.abs(u - 0.5) * (v > 0.95 ? 2 : 0.3);
      const x = -0.026 + wide * (0.5 - u) + (0.03 * (down - 0.05));
      if (down <= edge) return [x, top + (v === 0 ? 0.0035 : 0) + 0.0008 * (1 - v), -HALF[2] + (edge - down) - 0.0004];
      return [x, top - (down - edge), -HALF[2] - 0.0014 - curled];
    }, { region: REGIONS.paper, follow, metres: PAPER, spot: (u, v) => [u, rows[Math.round(v * (rows.length - 1))]!] });
    return [box, lamps, paper, antennas];
  },
  paint: {
    box: ({ prints }) => {
      const sheet = new Sheet();
      const size = (a: number, b: number) => [a * 2, b * 2] as const;
      const side = (name: "front" | "back", seed: number) => sheet.plain(REGIONS[name], (u, v, dab) => {
        metal(dab, u, v, size(HALF[0], HALF[1]), seed);
        const [r, g, b, covers] = readPrint(prints[name]!, Math.min(0.999, Math.max(0, u)), Math.min(0.999, Math.max(0, v)));
        over(dab, [r, g, b], covers * (1 - 0.5 * step(0.6, 0.85, rough(u * 40, v * 9, seed + 9))));
      });
      side("front", 971);
      side("back", 977);
      sheet.plain(REGIONS.top, (u, v, dab) => {
        metal(dab, u, v, size(HALF[0], HALF[2]), 983);
        // Slots for the air on the right.
        const slot = line(((u * 34) % 1) - 0.5, 0.42) * step(0.12, 0.14, v) * step(0.88, 0.86, v) * step(0.72, 0.725, u) * step(0.95, 0.945, u);
        over(dab, color("#020203"), 0.95 * slot);
      });
      sheet.plain(REGIONS.side, (u, v, dab) => {
        metal(dab, u, v, size(HALF[2], HALF[1]), 989);
        over(dab, color("#020203"), 0.9 * line(((u * 16) % 1) - 0.5, 0.5) * line(((v * 5) % 1) - 0.5, 0.5) * step(0.2, 0.22, u) * step(0.8, 0.78, u) * step(0.15, 0.2, v) * step(0.85, 0.8, v));
      });
      sheet.plain(REGIONS.lamps, (u, _, dab) => base(dab, color(u < 0.75 ? "#35ff7a" : "#ffb02e")));
      sheet.plain(REGIONS.antenna, (u, v, dab) => {
        base(dab, color("#141518"));
        times(dab, 0.8 + 0.6 * noise(u * 6, v * 20, 991));
        over(dab, color("#6d675a"), 0.35 * step(0.5, 0.85, rough(u * 7, v * 16, 993)));
        dab.rough = 0.55;
      });
      return sheet;
    },
    paper: ({ prints }) => {
      const sheet = new Sheet(REGIONS.paper);
      sheet.plain(REGIONS.paper, (u, v, dab) => {
        const [r, g, b] = readPrint(prints["paper"]!, Math.min(0.999, Math.max(0, u)), Math.min(0.999, Math.max(0, v)));
        base(dab, [r, g, b]);
        const [x, y] = [u * PAPER[0], v * PAPER[1]];
        times(dab, 0.84 + 0.26 * rough(x * 110, y * 110, 995));
        const rim = Math.min(u, 1 - u) * PAPER[0];
        over(dab, color("#6d4b1c"), 0.5 * step(0.004, 0, rim) * rough(x * 300, y * 300, 997) + 0.4 * step(0.55, 0.8, rough(x * 60, y * 60, 999, 5)));
        dab.rough = 0.9;
      });
      return sheet;
    },
  },
} satisfies Module;
