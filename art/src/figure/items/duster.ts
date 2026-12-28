// Compressed air for the dust in a server. What it does to the dead, nobody has ever tried.
import { noise, rough, step } from "../../noise";
import { only } from "../bones";
import { base, color, line, over, times } from "../brushes";
import { NO_GROUND } from "../equipment-box/faces";
import { chipped, scratches } from "../equipment-box/wear";
import { rod, tube } from "../general-box/parts";
import type { Module } from "../module";
import { newPatch } from "../patch";
import { readPrint } from "../print";
import { Sheet } from "../sheet";
import { REGIONS } from "./atlas";
import { turned } from "./turned";

const RADIUS = 0.0325;
const HIGH = 0.156;
const ROUND = 2 * Math.PI * RADIUS;
/** A line of text in the middle, so many centimetres from above. */
const words = (top: number, size: number, color: string, text: string) => `<div style="position:absolute;left:0;right:0;top:${top}em;font-weight:700;color:${color}"><span style="font-size:${size}em">${text}</span></div>`;
/** The label is printed twice around it. */
const half = (left: number) => `<div style="position:absolute;left:${left}em;top:0;width:10.21em;height:100%;text-align:center;line-height:1">
  <div style="position:absolute;left:1.1em;right:1.1em;top:2.1em;height:4.5em;background:#f4c51c;border-radius:.5em"></div>
  ${words(2.5, 1.95, "#0b2233", "ลมเป่าฝุ่น")}${words(5.1, 0.95, "#0b2233", "AIR DUSTER")}${words(7.3, 1.08, "#eef6fb", "ไล่ฝุ่น · ไล่ผี*")}
  <svg style="position:absolute;left:3.1em;top:9.2em;width:4em;height:2.6em" viewBox="0 0 40 26"><g fill="none" stroke="#dff3ff" stroke-width="2.4" stroke-linecap="round"><path d="M2 7h22c7 0 7-6 2.500-6-3 0-4 2-3.500 4M2 13h31c7 0 6 8 1 7.500-3-.3-3.300-3-2-4M2 19h17c5 0 5 6 1 6-2 0-2.600-1.500-2-3"/></g></svg>
  ${words(12.3, 0.5, "#cfe3ee", "*ยังไม่มีผลวิจัยรองรับ")}${words(13.4, 0.62, "#cfe3ee", "400 มล. · เขย่าก่อนหนี")}
</div>`;

export default {
  files: [],
  prints: {
    label: {
      size: [ROUND, HIGH], density: 2600,
      html: `${NO_GROUND}<div class="full" style="background:linear-gradient(#e9eef1 0,#e9eef1 9%,#1b6f9c 9.500%,#0d3f63 58%,#0a2a44)"></div>${half(0)}${half(10.21)}`,
    },
  },
  patches: () => {
    const follow = only("duster");
    const [can, dome, nozzle, straw] = [newPatch("can", "coat"), newPatch("dome", "steel"), newPatch("nozzle", "plastic"), newPatch("straw", "plastic")];
    turned(can, [[HIGH, RADIUS], [0.0035, RADIUS], [0, RADIUS - 0.002], [0, 0]], { region: REGIONS.can, follow, sides: 24, shows: [HIGH, 0] });
    turned(dome, [[0.1745, 0.0125], [0.1725, 0.0135], [0.17, 0.0165], [0.1655, 0.0258], [0.16, 0.0322], [0.1555, 0.0337], [0.1545, RADIUS]], { region: REGIONS.dome, follow, sides: 24, shows: [0.175, 0.1545] });
    turned(nozzle, [[0.2, 0], [0.2, 0.0095], [0.1965, 0.0115], [0.18, 0.0118], [0.173, 0.0125]], { region: REGIONS.nozzle, follow, sides: 14, shows: [0.2, 0.173] });
    // It blows to the front, through a straw that somebody always loses.
    tube(nozzle, rod([[0, 0.1885, -0.006], [0, 0.1885, -0.02]], 0.0052), { region: REGIONS.nozzle, follow, sides: 8 });
    tube(straw, rod([[0, 0.1885, -0.018], [0, 0.189, -0.075], [0.001, 0.1872, -0.132]], 0.0019), { region: REGIONS.straw, follow, sides: 6 });
    return [can, dome, nozzle, straw];
  },
  paint: {
    can: ({ prints }) => {
      const sheet = new Sheet();
      sheet.plain(REGIONS.can, (u, v, dab) => {
        const [x, y] = [u * ROUND, v * HIGH];
        const [r, g, b] = readPrint(prints["label"]!, Math.min(0.999, Math.max(0, u)), Math.min(0.999, Math.max(0, v)));
        base(dab, [r, g, b]);
        dab.rough = 0.32;
        times(dab, 0.88 + 0.2 * rough(x * 60, y * 60, 901));
        // Its rims have knocked against everything in the trunk.
        const worn = 0.95 * step(0.007, 0, Math.min(y, HIGH - y)) + 0.3 * step(0.6, 0.85, rough(x * 24, y * 24, 903, 3));
        over(dab, color("#c3c6c6"), chipped(x, y, worn, 905));
        over(dab, color("#c8ccce"), 0.5 * scratches(x, y, 0.016, 907, 0.4, 70, 60));
        over(dab, color("#4a4436"), 0.45 * step(0.5, 0.85, rough(x * 45, y * 30, 909, 5)) + 0.5 * step(0.985, 1, v));
        dab.rough += 0.25 * step(0.5, 0.85, rough(x * 45, y * 30, 909, 5));
      });
      sheet.plain(REGIONS.dome, (u, v, dab) => {
        base(dab, color("#c4c7c8"));
        times(dab, 0.72 + 0.3 * noise(u * 60, v * 5, 911) + 0.2 * step(0.3, 0.5, v));
        over(dab, color("#5a4a38"), 0.4 * step(0.55, 0.85, rough(u * 26, v * 9, 913)) + 0.6 * line(v - 0.12, 0.09));
        dab.rough = 0.26;
      });
      sheet.plain(REGIONS.nozzle, (u, v, dab) => {
        base(dab, color("#d8d6cd"));
        times(dab, 0.85 + 0.2 * rough(u * 12, v * 12, 915) - 0.18 * step(0.35, 0.5, Math.abs(((u * 26) % 1) - 0.5)) * step(0.3, 0.5, v));
        over(dab, color("#6b5f4a"), 0.4 * step(0.5, 0.8, rough(u * 9, v * 9, 917)));
        dab.rough = 0.5;
      });
      sheet.plain(REGIONS.straw, (u, v, dab) => {
        base(dab, color("#c5261c"));
        times(dab, 0.85 + 0.3 * noise(u * 3, v * 30, 919));
        dab.rough = 0.3;
      });
      return sheet;
    },
  },
} satisfies Module;
