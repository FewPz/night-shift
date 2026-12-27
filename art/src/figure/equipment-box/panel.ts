// What is in front besides the label: a socket to test cables with, its two link lamps, and a clear pocket with
// the card on which everybody signs who has checked the case.
import type { Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { signature } from "../../signs/kit";
import { noise, rough, step } from "../../noise";
import { only } from "../bones";
import { base, color, edge, line, over, times } from "../brushes";
import type { Module } from "../module";
import { grid, newPatch, type Patch, type Region } from "../patch";
import { type Print, type Printed, readPrint } from "../print";
import { type Painter, Sheet } from "../sheet";
import { brick, carve, type Distance } from "../solid";
import { REGIONS } from "./atlas";
import { frontAt } from "./case";
import { NO_GROUND, paintShape, seen, takeApart } from "./faces";
import { AMBER, POCKET } from "./size";
import { chipped, film, oldMetal, scratches } from "./wear";

const BLACK = color("#1c1e21");
const GOLD = color("#c89a3c");
const WORN = color("#7d8184");
const DUST = color("#857d6c");
const GRIME = color("#2a261f");
/** Middle of the panel, half of its size, and its face. */
const [MIDDLE, WIDE, HIGH, FACE] = [0.406, 0.05, 0.0185, -0.1722];
/** The socket is as much larger than life as the plugs in the foam. */
const SOCKET = { x: 0.027, y: MIDDLE + 0.0002, deep: 0.005 };
const CONTACT = 0.0015;
/** Where the lamps are, seen from the middle. */
const LAMPS = { green: -0.006, amber: AMBER[0] } as const;

/** What the panel looks like from afar: a plate with the opening of its socket. */
const plate: Distance = (x, y, z) => {
  const frame = brick(x, y, z, [SOCKET.x, SOCKET.y, FACE], [0.0125, 0.0125, 0.0016], 0.001);
  const opening = brick(x, y, z, [SOCKET.x, SOCKET.y + 0.0012, FACE], [0.0081, 0.0064, SOCKET.deep], 0.0003);
  return carve(Math.min(brick(x, y, z, [0, MIDDLE, FACE + 0.004], [WIDE, HIGH, 0.004], 0.0022), frame), opening, 0.0004);
};
/** With what is only painted: room for the tongue of a plug, and four screws. */
const panel: Distance = (x, y, z) => {
  const tongue = brick(x, y, z, [SOCKET.x, SOCKET.y - 0.0062, FACE], [0.0037, 0.0036, SOCKET.deep], 0.0003);
  return Math.max(carve(plate(x, y, z), tongue, 0.0003), 0.0021 - Math.hypot(screwX(x), screwY(y)) - Math.max(0, z - FACE - 0.0007) * 4);
};
const screwX = (x: number) => Math.abs(x) - 0.0448;
const screwY = (y: number) => Math.abs(y - MIDDLE) - 0.0132;
const PANEL = seen("front", REGIONS.panel, 2200, [WIDE + 0.002, MIDDLE + 0.0205, 0]);

/** Ems are centimetres, and the panel starts at its own corner. */
const WORDS: Print = {
  size: [2 * WIDE, 2 * HIGH], density: 2200,
  html: `${NO_GROUND}<div style="position:absolute;color:#c4c7c3;font-weight:700;font-size:.36em;line-height:1;white-space:nowrap" class="faint">
    <span style="position:absolute;left:15.55em;top:6.1em;transform:translateX(-50%)">LINK</span>
    <span style="position:absolute;left:23.35em;top:6.1em;transform:translateX(-50%)">ACT</span>
    <span style="position:absolute;left:19.4em;top:8.1em;transform:translateX(-50%);font-size:1.05em">ช่องทดสอบสาย</span></div>`,
};

/** `x` runs from the middle of the panel to the left of somebody who looks at it. */
const black = (words: Printed): Painter => ({ at, facing }, dab) => {
  const [x, y, z] = at;
  base(dab, BLACK);
  times(dab, 0.8 + 0.4 * rough(x * 70, y * 70, 501));
  dab.rough = 0.66 + 0.18 * rough(x * 90, y * 90, 503);
  const deep = step(FACE + 0.002, FACE + 0.0035, z) * step(0.0105, 0.0095, Math.max(Math.abs(x - SOCKET.x), Math.abs(y - SOCKET.y)));
  if (deep === 0) {
    const [r, g, b, covers] = readPrint(words, 0.5 - x / (2 * WIDE), 0.5 - (y - MIDDLE) / (2 * HIGH));
    over(dab, [r, g, b], covers * 0.9);
    over(dab, WORN, 0.8 * chipped(x, y, 0.8 * edge(panel, at, facing, 0.0016), 505) + 0.5 * scratches(x, y, 0.014, 507, 0.35, 10, 60));
    over(dab, DUST, 0.3 * film(x, y, 509) + 0.6 * step(0.4, 0.9, facing[1]) + 0.4 * step(0.35, 0.8, 1 - dab.open));
  }
  const screw = Math.hypot(screwX(x), screwY(y)) - 0.0021;
  if (screw < 0.0002) {
    oldMetal(dab, x, y, 511, 0.45);
    times(dab, 1 - 0.75 * Math.max(line(screwX(x), 0.0004), line(screwY(y), 0.0004)) * step(-0.0005, -0.0009, screw));
  }
  // Eight springs of gilded wire lie at the back of the socket.
  const place = (x - SOCKET.x) / CONTACT + 4;
  if (deep > 0 && place > 0 && place < 8 && y > SOCKET.y - 0.002) {
    const wire = line((place % 1) - 0.5, 0.36);
    over(dab, GOLD, wire * (0.55 + 0.45 * step(SOCKET.y - 0.002, SOCKET.y + 0.004, y)));
    dab.open = Math.max(dab.open, 0.75 * wire);
    dab.rough = 0.3;
  }
};

/** A lens that stands out of the panel. */
function lens(patch: Patch, middle: readonly [x: number, y: number], out: number, region: Region, bone: string): void {
  const steps = [-1, -0.72, 0.72, 1];
  grid(patch, 3, 3, (u, v): Vec3 => {
    const [a, b] = [steps[Math.round(u * 3)]!, steps[Math.round(v * 3)]!];
    const inside = Math.max(Math.abs(a), Math.abs(b)) < 1;
    return [middle[0] - a * 0.0052, middle[1] - b * 0.0031, FACE - (inside ? out : -0.0005)];
  }, { region, follow: only(bone), metres: [0.011, 0.007] });
}
function paintLamps(): Sheet {
  const sheet = new Sheet();
  for (const [region, middle, side] of [[REGIONS.lampOff, "#3a2c14", "#1a130a"], [REGIONS.green, "#c9ffd8", "#18d25c"], [REGIONS.amber, "#ffe3a0", "#ff8f12"]] as const) {
    sheet.plain(region, (u, v, dab) => {
      base(dab, color(side));
      over(dab, color(middle), step(0.5, 0.08, Math.hypot((u - 0.5) * 0.8, v - 0.5)));
      dab.rough = 0.18;
    });
  }
  return sheet;
}

/** How far the seam of the pocket reaches in, and how far its card looks out on top. */
const [SEAM, LOOKS_OUT] = [0.0036, 0.0042];
const CHECKS: readonly (readonly [day: string, note: string, hand: string])[] = [
  ["27 พ.ย.", "ครบ", signature(12, 2)], ["4 ธ.ค.", "ครบ", signature(3, 2.1)], ["11 ธ.ค.", "ครบ", signature(12, 2)],
  ...["13 ธ.ค.", "14 ธ.ค.", "15 ธ.ค.", "16 ธ.ค."].map((day) => [day, "02:14", "อรุณ"] as const),
];
/** After the night in which Arun vanished, only he has signed. */
const CARD: Print = {
  size: [POCKET.wide, POCKET.high], density: 2000,
  html: `<div class="full" style="background:#c4beac"></div>
    <div class="full" style="top:.62em;text-align:center;font-weight:700;font-size:.62em;line-height:1;color:#0b0d10">บันทึกตรวจของในชุด</div>
    <svg class="full" viewBox="0 0 10.5 7.2" stroke="#1d2024" stroke-width=".035" fill="none">${CHECKS.map((_, i) => `<path d="M.5 ${2.02 + i * 0.74}H10"/>`).join("")}<path d="M.5 1.28H10M3 1.28V6.5M6.6 1.28V6.5"/></svg>
    ${CHECKS.map(([day, note, hand], i) => {
    const row = (left: number, turn: number) => `left:${left}em;top:${(1.36 + i * 0.74) / 0.52}em;font-size:.52em;transform:rotate(${turn}deg)`;
    const lean = (noise(i * 1.7, 2, 9) - 0.5) * 5;
    const ink = `;color:${i < 3 ? "#12236b" : "#101114"}`;
    return `<div class="pen" style="${row(1.2, lean)}${ink}">${day}</div><div class="pen" style="${row(6.2, -lean * 0.6)}${ink}">${note}</div><div class="pen" style="${row(13.6, lean * 0.5)}${ink}">${hand}</div>`;
  }).join("")}`,
};

function pocket(): Patch {
  const patch = newPatch("pocket", "plastic");
  const steps = [-1, -0.955, 0.955, 1];
  grid(patch, 3, 3, (u, v): Vec3 => {
    const [a, b] = [steps[Math.round(u * 3)]!, steps[Math.round(v * 3)]!];
    const y = POCKET.y - (b * POCKET.high) / 2;
    return [POCKET.x - (a * POCKET.wide) / 2, y, frontAt(y) - (Math.max(Math.abs(a), Math.abs(b)) < 1 ? 0.0019 : 0)];
  }, {
    region: REGIONS.pocket, follow: only("base"), metres: [POCKET.wide, POCKET.high],
    spot: (u, v) => [0.5 + steps[Math.round(u * 3)]! / 2, 0.5 + steps[Math.round(v * 3)]! / 2],
  });
  return patch;
}
function paintPocket(card: Printed): Sheet {
  const sheet = new Sheet(REGIONS.pocket);
  sheet.plain(REGIONS.pocket, (u, v, dab) => {
    const [x, y] = [u * POCKET.wide, v * POCKET.high];
    base(dab, readPrint(card, u, v).slice(0, 3) as [number, number, number]);
    over(dab, color("#8a6a3a"), 0.4 * step(0.5, 0.72, rough(x * 34 + 2, y * 34, 521, 5)) * step(0.03, 0.07, y));
    dab.rough = 0.85;
    // A thumb was meant to push the card out here.
    const notch = Math.hypot(x - POCKET.wide / 2, y - LOOKS_OUT) - 0.0095;
    const sleeve = Math.min(y - LOOKS_OUT, notch);
    const seam = Math.min(x, POCKET.wide - x, POCKET.high - y) - SEAM;
    const under = step(-0.0004, 0.0004, sleeve);
    times(dab, 1 - 0.13 * under, 1 - 0.09 * under, 1 - 0.12 * under);
    dab.rough -= under * (0.66 - 0.14 * rough(x * 80, y * 50, 523));
    // Beyond the card there is only film on film, welded in small squares.
    const welded = step(0.0003, -0.0003, seam);
    over(dab, color("#5d7482"), welded * 0.9);
    dab.height += welded * 0.0002 * Math.sin(x * 4200) * Math.sin(y * 4200) + 0.0003 * under;
    over(dab, GRIME, 0.5 * line(seam, 0.0009) + 0.45 * line(sleeve, 0.0009) + 0.4 * welded * step(0.4, 0.8, rough(x * 120, y * 120, 525)));
    over(dab, color("#a9b1b4"), under * 0.6 * scratches(x, y, 0.017, 527, 0.55, 20, 90));
    over(dab, DUST, 0.4 * film(x, y, 529) * step(0.01, 0.07, y));
  });
  sheet.emboss(REGIONS.pocket, [POCKET.wide, POCKET.high]);
  return sheet;
}

export default {
  files: ["panel.ts", "size.ts"],
  shapes: { panel: { shape: plate, low: [-0.054, MIDDLE - 0.022, FACE - 0.004], high: [0.054, MIDDLE + 0.022, FACE + 0.012], cell: 0.0013, triangles: 120 } },
  prints: { words: WORDS, card: CARD },
  patches: ({ shapes }) => {
    const [dark, green, amber] = [newPatch("dark", "plastic"), newPatch("green", "glow"), newPatch("amber", "glow")];
    const height = AMBER[1];
    lens(dark, [LAMPS.amber, height], 0.0008, REGIONS.lampOff, "base");
    lens(green, [LAMPS.green, height], 0.0014, REGIONS.green, "base");
    lens(amber, [LAMPS.amber, height], 0.0014, REGIONS.amber, "amber");
    // Nobody ever sees its back.
    return [...takeApart(shapes["panel"]!, { panel: PANEL }, (facing) => (facing[2] > 0.7 ? undefined : "panel"), "plastic", only("base")), dark, green, amber, pocket()];
  },
  paint: {
    panel: ({ prints }, patches) => paintShape(new Sheet(REGIONS.panel), patches.find(({ name }) => name === "panel")!, REGIONS.panel, PANEL.metres, panel, black(prints["words"]!)),
    lamps: paintLamps,
    pocket: ({ prints }) => paintPocket(prints["card"]!),
  },
} satisfies Module;
