// Iced coffee from the shop on the ground floor, which has not been open for years.
import { noise, rough, step } from "../../noise";
import { only } from "../bones";
import { base, color, drops, line, over, times } from "../brushes";
import { NO_GROUND } from "../equipment-box/faces";
import { rod, tube } from "../general-box/parts";
import type { Module } from "../module";
import { newPatch } from "../patch";
import { readPrint } from "../print";
import { Sheet } from "../sheet";
import { REGIONS } from "./atlas";
import { turned } from "./turned";

const HIGH = 0.112;
const ROUND = 0.226;
/** The paper around it, in metres below the rim. */
const SLEEVE = [0.036, 0.083] as const;
const half = (left: number) => `<div style="position:absolute;left:${left}em;top:0;width:11.3em;height:4.7em;text-align:center;line-height:1">
  <svg style="position:absolute;left:1.15em;top:.95em;width:2.5em;height:2.8em" viewBox="0 0 25 28"><path d="M4 9h15v9c0 5-3 8-7.500 8S4 23 4 18Z" fill="#f7ecd8"/><path d="M19 12h2c4 0 4 7-2 7" fill="none" stroke="#f7ecd8" stroke-width="2"/><path d="M9 6c0-2-2-2-1-5M14 6c0-2-2-2-1-5" fill="none" stroke="#f7ecd8" stroke-width="1.600" stroke-linecap="round"/></svg>
  <div style="position:absolute;left:3.6em;right:.2em;top:.68em;color:#f7ecd8;font-weight:700"><span style="font-size:1.5em">กาแฟเย็น</span></div>
  <div style="position:absolute;left:3.6em;right:.2em;top:2.75em;color:#f1b451;font-weight:700"><span style="font-size:.72em">ตาสว่าง วิ่งไว</span></div></div>`;

export default {
  files: [],
  prints: {
    sleeve: { size: [ROUND, SLEEVE[1] - SLEEVE[0]], density: 3000, html: `${NO_GROUND}<div class="full" style="background:#5b2f17;box-shadow:inset 0 .22em 0 #f1b451,inset 0 -.22em 0 #f1b451"></div>${half(0)}${half(11.3)}` },
  },
  patches: () => {
    const follow = only("coffee");
    const [glass, cover, straw] = [newPatch("glass", "plastic"), newPatch("cover", "plastic"), newPatch("straw", "plastic")];
    turned(glass, [[HIGH, 0.0408], [0.003, 0.0302], [0, 0.0285], [0, 0]], { region: REGIONS.glass, follow, sides: 24, shows: [HIGH, 0] });
    turned(cover, [[0.143, 0.006], [0.143, 0.0125], [0.1405, 0.0225], [0.134, 0.0315], [0.124, 0.0382], [0.116, 0.0405], [0.115, 0.0435], [0.1115, 0.0437], [0.1105, 0.0415]], { region: REGIONS.cover, follow, sides: 24, shows: [0.143, 0.1105] });
    tube(straw, rod([[0.004, 0.128, 0.001], [-0.004, 0.182, -0.007], [-0.013, 0.206, -0.016]], 0.0037), { region: REGIONS.drinkStraw, follow, sides: 9, up: [0, 0, -1] });
    return [glass, cover, straw];
  },
  paint: {
    glass: ({ prints }) => {
      const sheet = new Sheet();
      sheet.plain(REGIONS.glass, (u, v, dab) => {
        const [x, y] = [u * ROUND, v * HIGH];
        // Milk sinks through the coffee in clouds, and ice floats on top.
        const cloudy = rough(x * 34, y * 22 + 0.6 * noise(x * 60, y * 40, 1041), 1043, 4);
        base(dab, color("#5a2e12"));
        over(dab, color("#c99a63"), step(0.15, 0.6, 0.75 - v * 0.95 + (cloudy - 0.5) * 0.9));
        over(dab, color("#2c1408"), 0.7 * step(0.6, 1, v + (cloudy - 0.5) * 0.5));
        const [a, b] = [x * 52 + 0.4 * noise(y * 30, 2, 1045), y * 52];
        const cube = step(0.46, 0.4, Math.max(Math.abs((a % 1) - 0.5), Math.abs((b % 1) - 0.5))) * step(0.42, 0.5, noise(Math.floor(a), Math.floor(b), 1047)) * step(0.42, 0.34, v);
        over(dab, color("#ecd9bd"), 0.5 * cube);
        dab.rough = 0.14;
        // Cold as it is, water runs down on its outside.
        const wet = drops(x, y, 0.0075, 1049, 0.6);
        times(dab, 1 + 0.5 * wet);
        dab.height = 0.0008 * wet;
        const at = (y - SLEEVE[0]) / (SLEEVE[1] - SLEEVE[0]);
        if (at > 0 && at < 1) {
          const [r, g, bl] = readPrint(prints["sleeve"]!, Math.min(0.999, Math.max(0, u)), at);
          base(dab, [r, g, bl]);
          times(dab, 0.86 + 0.24 * rough(x * 80, y * 80, 1051) + 0.05 * Math.sin(x * 2600));
          over(dab, color("#2e160a"), 0.45 * step(0.55, 0.8, rough(x * 26, y * 26, 1053)));
          [dab.rough, dab.height] = [0.85, 0.0012];
        }
        over(dab, color("#f4f1ea"), 0.7 * step(0.012, 0, v));
      });
      sheet.emboss(REGIONS.glass, [ROUND, HIGH]);
      sheet.plain(REGIONS.cover, (u, v, dab) => {
        base(dab, color("#dfe3e2"));
        // Foam below clear plastic.
        over(dab, color("#efe0c6"), 0.8 * step(0.12, 0.3, v) * step(0.8, 0.7, v));
        times(dab, 0.8 + 0.3 * rough(u * 22, v * 6, 1055));
        over(dab, color("#ffffff"), 0.6 * line(((u * 6) % 1) - 0.5, 0.06) * step(0.1, 0.3, v));
        over(dab, color("#5a3a1c"), 0.5 * step(0.7, 0.85, noise(u * 40, v * 9, 1057)) * step(0.2, 0.35, v) * step(0.7, 0.6, v));
        dab.rough = 0.1;
      });
      sheet.plain(REGIONS.drinkStraw, (u, v, dab) => {
        const stripe = step(0.45, 0.52, Math.abs((((u + v * 5) % 1) + 1) % 1 - 0.5) * 2);
        base(dab, color(stripe > 0.5 ? "#2f9a58" : "#f1efe6"));
        times(dab, 0.9 + 0.15 * noise(u * 5, v * 20, 1059));
        dab.rough = 0.3;
      });
      return sheet;
    },
  },
} satisfies Module;
