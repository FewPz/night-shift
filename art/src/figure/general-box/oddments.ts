// The small and flat things: two notebooks, a card on its ribbon, and cables that nobody untangled.
import { add, cross, dot, type Placement, scale, subtract, unit, type Vec2, type Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { noise, rough, step } from "../../noise";
import { only } from "../bones";
import { base, color, line, over, tideMark, times } from "../brushes";
import type { Module } from "../module";
import { grid, newPatch, type Patch, type Region } from "../patch";
import { type Print, type Printed, readPrint } from "../print";
import { type Dab, Sheet } from "../sheet";
import { clouds, DUST, MUD, rust, scratches, soiled, STEEL } from "./coat";
import { openness } from "./light";
import { block, lying, rod, toWorld, tube } from "./parts";
import { REGIONS } from "./regions";
import { BOOKS, deep, heaped, laid, slopeAt } from "./things";

const SEED = 311;
const KRAFT = color("#7d5f3e");
const NAVY = color("#20293b");
const NAVY_WORN = color("#59606c");
const RED_CLOTH = color("#5c211c");
const LEAVES = color("#b3a888");
const CARD = color("#b9b7ac");
const RIBBON = color("#2f4a68");
const RIBBON_WORN = color("#66798a");
const BLACK = color("#17181a");
const GREY = color("#8b887c");
const CORD = color("#6b675b");
const inBox = only("base");
const COVER = [0.148, 0.21] as const;

const PRINTS = {
  // The kind of notebook that every pupil in the country has had, but of no maker.
  kraft: { size: COVER, html: `<style>.item{background:none}</style>
    <div class="toner" style="position:absolute;inset:1em;border:.09em solid #35200f"></div><div class="toner" style="position:absolute;inset:1.25em;border:.04em solid #35200f"></div>
    <div class="toner b" style="position:absolute;left:0;right:0;top:3em;text-align:center;font-size:1.9em;color:#35200f;line-height:1.2">สมุดบันทึก</div>
    <div class="toner" style="position:absolute;left:2.4em;right:2.2em;top:10.6em;color:#35200f;font-size:1.05em;line-height:2.1">
      ${["ชื่อ", "วิชา", "ห้อง"].map((word) => `<div style="display:flex">${word}<span style="flex:1;border-bottom:.07em dotted #35200f;margin:0 0 .55em .3em"></span></div>`).join("")}</div>
    ${[["อรุณ", 10.55, 5.6], ["เวรดึก", 12.75, 5.2], ["203", 14.95, 6]].map(([text, top, left]) => `<div style="position:absolute;left:${left}em;top:${top}em"><div class="pen" style="position:static;font-size:1.5em;color:#142a72;-webkit-text-stroke:.03em #142a72">${text}</div></div>`).join("")}` },
  navy: { size: COVER, html: `<style>.item{background:none}</style>
    <div style="position:absolute;left:4.3em;top:3.4em;width:7.8em;height:4em;background:#b8b094;border:.06em solid #5f5a4a"></div>
    <div style="position:absolute;left:4.8em;top:3.7em"><div class="pen" style="position:static;font-size:1.06em;color:#1c1d22;-webkit-text-stroke:.02em #1c1d22">โครงสร้าง<br>ข้อมูล</div></div>` },
  // There was a photograph once. Somebody has pulled it off, and rubbed at the name.
  card: { size: [0.054, 0.086], density: 3200, html: `<div class="full" style="background:#c6c4b8"></div>
    <div style="position:absolute;left:0;right:0;top:0;height:1.4em;background:#33506e"></div>
    <div style="position:absolute;left:0;right:0;top:.2em;text-align:center"><span class="b" style="font-size:.74em;line-height:1.35;color:#dfe3e2;white-space:nowrap">บัตรเจ้าหน้าที่</span></div>
    <div style="position:absolute;left:1.5em;top:1.8em;width:2.4em;height:3.1em;background:#a8a596;border:.05em solid #7f7c70"></div>
    <svg viewBox="0 0 24 31" style="position:absolute;left:1.5em;top:1.8em;width:2.4em;height:3.1em"><path d="M2 3 L15 1 L21 9 L17 16 L22 27 L8 28 L4 19 Z" fill="#d6d3c6"/><path d="M5 8 L12 5 M9 22 L18 20" stroke="#8f8b7c" stroke-width="1.4"/></svg>
    <div style="position:absolute;left:.5em;top:5.2em"><div style="font-size:.64em;line-height:1.7;color:#23262b;white-space:nowrap">
      <div style="color:#8a877b">ชื่อ &nbsp;<span style="display:inline-block;width:5.2em;height:.7em;background:#aaa799"></span></div><div>หน้าที่ &nbsp;<b>เวรดึก</b></div><div>ห้อง &nbsp;<b>203</b></div></div></div>` },
} as const satisfies Record<string, Print>;

// The notebooks. Whoever looks at a cover has the spine on the left.
const [SOFT, HARD] = BOOKS;
/** The cover of the soft one has curled at the corner where it was opened with a thumb. */
function softCover(u: number, v: number): Vec3 {
  const [a, b] = [Math.max(0, u - 0.45) / 0.55, Math.max(0, 0.6 - v) / 0.6];
  const curl = (a * b) ** 1.3;
  return toWorld(SOFT, [SOFT.half[0] * (1 - 2 * u) + 0.012 * curl, SOFT.half[1] * (1 - 2 * v) - 0.012 * curl, -SOFT.half[2] - 0.0012 - 0.03 * curl - 0.003 * a]);
}
function books(): Patch[] {
  const patch = newPatch("books", "paper");
  const leaves = { front: [0, 0.52, 1, 0.48], back: [0, 0.52, 1, 0.48], left: [0, 0, 1, 0.48], top: [0, 0, 1, 0.48], bottom: [0, 0, 1, 0.48] } as const;
  block(patch, SOFT, add(SOFT.half, [0, 0, 0.0004], -1), leaves, REGIONS.pages, inBox);
  for (const inside of [false, true]) {
    grid(patch, 4, 4, inside ? (u, v) => add(softCover(u, v), SOFT.z, 0.0008) : softCover, { region: inside ? REGIONS.pages : REGIONS.bookA, follow: inBox, metres: COVER, flip: inside, spot: (u, v) => (inside ? [u, 0.55 + v * 0.42] : [u, v]) });
  }
  // Its fold, on the side of the spine.
  const [w, h, d] = SOFT.half;
  grid(patch, 1, 1, (u, v) => toWorld(SOFT, [w + 0.0004, h * (1 - 2 * v), d - u * (2 * d + 0.0012)]), { region: REGIONS.bookA, follow: inBox, metres: [0.02, 0.21], spot: (u, v) => [u * 0.05, v] });
  const hard = newPatch("hard", "plastic");
  // Two stiff covers stand out beyond the leaves on three sides.
  for (const side of [-1, 1]) {
    const cover: Placement = { ...HARD, at: toWorld(HARD, [0, 0, side * (HARD.half[2] - 0.0014)]) };
    block(hard, cover, [HARD.half[0], HARD.half[1], 0.0014], { front: [0, 0, 1, 1], back: [0, 0, 1, 1], left: [0.95, 0, 0.04, 1], right: [0.02, 0, 0.04, 1], top: [0.2, 0.01, 0.75, 0.01], bottom: [0.2, 0.98, 0.75, 0.01] }, REGIONS.bookB, inBox);
  }
  block(hard, HARD, [HARD.half[0], HARD.half[1], HARD.half[2] - 0.001], { right: [0.02, 0, 0.08, 1] }, REGIONS.bookB, inBox);
  block(patch, HARD, [HARD.half[0] - 0.003, HARD.half[1] - 0.0035, HARD.half[2] - 0.0026], { left: [0, 0, 1, 0.48], top: [0, 0, 1, 0.48], bottom: [0, 0, 1, 0.48] }, REGIONS.pages, inBox);
  return [patch, hard];
}

// The card in its sleeve, and the ribbon that hangs out over the edge of the box.
const SLEEVE = { ...lying([-0.018, 0.1725, -0.112], 16, -16, 13), half: [0.031, 0.0014, 0.05] as Vec3 };
const CLIP = toWorld(SLEEVE, [0, 0.003, 0.062]);
interface Strip { at: Vec3; out: Vec3 }
function ribbonLine(): Strip[] {
  const up: Vec3 = [0, 1, 0];
  const on = (spots: readonly Vec2[], count: number): Strip[] => laid(spots, 0.0022, count).map((at) => ({ at, out: unit(add(slopeAt(at[0], at[2]), up, 0.6)) }));
  const there = on([[-0.028, -0.028], [-0.085, 0.022], [-0.18, 0.05], [-0.285, 0.028], [-0.35, -0.03], [-0.358, -0.1], [-0.356, -0.15]], 19);
  const back = on([[-0.391, -0.15], [-0.394, -0.08], [-0.372, 0.0], [-0.3, 0.052], [-0.19, 0.068], [-0.1, 0.045], [-0.03, -0.018]], 19);
  const across = (x: number): Strip[] => [
    { at: [x, 0.262, -0.1925], out: [0, 0.35, 0.94] }, { at: [x, 0.301, -0.2035], out: [0, 0.2, 0.98] }, { at: [x, 0.3172, -0.2055], out: [0, 0.8, 0.6] },
    { at: [x, 0.3188, -0.2098], out: [0, 1, 0] }, { at: [x, 0.3155, -0.2146], out: [0, 0.6, -0.8] }, { at: [x, 0.306, -0.2154], out: [0, 0, -1] }, { at: [x, 0.292, -0.2158], out: [0, 0, -1] },
  ];
  // Outside it hangs like every loop of ribbon does: it twists, and stands on edge where it turns round.
  const [left, right] = [-0.357, -0.391];
  const [middle, half] = [(left + right) / 2, (left - right) / 2];
  const round = Array.from({ length: 7 }, (_, i): Strip => {
    const [c, s] = [Math.cos((i / 6) * Math.PI), Math.sin((i / 6) * Math.PI)];
    return { at: [middle + half * c, 0.209 - half * 1.15 * s, -0.2206], out: [c, -s, -0.35 * Math.abs(c)] };
  });
  const hanging: Strip[] = [
    { at: [left + 0.001, 0.264, -0.217], out: [0.2, 0, -0.98] }, { at: [left + 0.0015, 0.235, -0.2188], out: [0.62, 0, -0.78] }, ...round,
    { at: [right - 0.0015, 0.235, -0.2188], out: [-0.62, 0, -0.78] }, { at: [right - 0.001, 0.264, -0.217], out: [-0.2, 0, -0.98] },
  ];
  return [{ at: CLIP, out: up }, ...there, ...across(left), ...hanging, ...across(right).reverse(), ...back, { at: add(CLIP, [0.004, 0.0006, 0]), out: up }];
}
function ribbon(): Patch {
  const patch = newPatch("ribbon", "tie");
  const path = ribbonLine();
  const last = path.length - 1;
  const long = [0];
  for (let i = 1; i <= last; i++) long.push(long[i - 1]! + Math.hypot(...subtract(path[i]!.at, path[i - 1]!.at)));
  const rows = path.map(({ at, out }, i) => {
    const way = unit(subtract(path[Math.min(last, i + 1)]!.at, path[Math.max(0, i - 1)]!.at));
    const facing = unit(add(out, way, -dot(out, way)));
    return { at, facing, wide: scale(cross(way, facing), 0.0056) };
  });
  // Its picture is laid on again and again, there and back.
  const picture = (i: number) => { const t = (long[i]! / 0.45) % 2; return t > 1 ? 2 - t : t; };
  grid(patch, 1, last, (u, v) => {
    const { at, wide } = rows[Math.round(v * last)]!;
    return add(at, wide, u * 2 - 1);
  }, { region: REGIONS.ribbon, follow: inBox, metres: [0.011, long[last]!], spot: (u, v) => [picture(Math.round(v * last)), u] });
  return patch;
}
function sleeve(): Patch[] {
  const card = newPatch("card", "plastic");
  block(card, SLEEVE, SLEEVE.half, { top: [0, 0, 1, 1], front: [0, 0.985, 1, 0.01], back: [0, 0.005, 1, 0.01], right: [0.005, 0, 0.01, 1], left: [0.985, 0, 0.01, 1] }, REGIONS.card, inBox);
  // A clip of bent steel holds it to the ribbon.
  const clip = newPatch("clip", "coat");
  const on = (x: number, y: number, z: number) => toWorld(SLEEVE, [x, y, z]);
  tube(clip, [[0, 0.0018, 0.044], [0, 0.0032, 0.052], [0, 0.003, 0.058], [0, 0.0036, 0.066]].map(([x, y, z], i) => ({ at: on(x!, y!, z!), wide: [0.0042, 0.0046, 0.0032, 0.0052][i]!, high: 0.0012 })), { region: REGIONS.small, follow: inBox, sides: 6, spot: (around, s) => [0.02 + s * 0.2, 0.76 + around * 0.22] });
  return [card, clip];
}

// The cables.
const CORDS: readonly { spots: readonly Vec2[]; thick: number; rings: number; part: number }[] = [
  { thick: 0.0024, rings: 30, part: 0, spots: [[-0.05, 0.1], [-0.15, 0.062], [-0.25, 0.034], [-0.345, -0.004], [-0.4, 0.06], [-0.372, 0.142], [-0.336, 0.112], [-0.322, 0.05], [-0.372, -0.02], [-0.408, -0.07], [-0.392, -0.135], [-0.335, -0.153]] },
  { thick: 0.0021, rings: 16, part: 0.5, spots: [[0.37, 0.118], [0.405, 0.085], [0.408, 0.03], [0.39, -0.008], [0.35, 0.004], [0.305, 0.016]] },
];
function cords(): Patch {
  const patch = newPatch("cords", "cable");
  for (const { spots, thick, rings, part } of CORDS) {
    const places = laid(spots, thick * 0.8, rings);
    tube(patch, rod(places, thick), { region: REGIONS.cable, follow: inBox, sides: 5, spot: (around, s) => [s, part + 0.04 + around * 0.42] });
  }
  // The end of the thin one: a plug that fits into nothing that is still in use.
  const [before, end] = laid(CORDS[1]!.spots, 0.004, 16).slice(-2) as [Vec3, Vec3];
  const way = unit(subtract(end, before));
  const degrees = 180 / Math.PI;
  block(patch, lying(add(end, way, 0.012), Math.atan2(way[0], way[2]) * degrees, -Math.asin(way[1]) * degrees), [0.0052, 0.0034, 0.013], { front: [0.9, 0.55, 0.08, 0.3], back: [0.9, 0.55, 0.08, 0.3], left: [0.8, 0.55, 0.1, 0.3], right: [0.8, 0.55, 0.1, 0.3], top: [0.8, 0.55, 0.1, 0.3] }, REGIONS.cable, inBox);
  return patch;
}

/** Places on a flat side of something, from 0 to 1 to the right and down. */
const shade = (dab: Dab, at: Vec3, facing: Vec3) => {
  dab.open = openness(heaped, add(at, facing, 0.0016), facing) * deep(at[1]);
};
const printed = (dab: Dab, print: Printed, u: number, v: number, amount: number) => {
  const [r, g, b, covers] = readPrint(print, u, v);
  over(dab, [r, g, b], covers * amount);
};
/** Metres to the nearest edge of a page. */
const rimOf = (u: number, v: number) => Math.min(u * COVER[0], (1 - u) * COVER[0], v * COVER[1], (1 - v) * COVER[1]);
const whole = (region: Region, metres: Vec2, paint: (u: number, v: number, dab: Dab) => void): Sheet => {
  const sheet = new Sheet(region);
  sheet.plain(region, paint);
  sheet.emboss(region, metres);
  return sheet;
};

export default {
  files: [],
  prints: PRINTS,
  patches: () => [...books(), ribbon(), ...sleeve(), cords()],
  paint: {
    kraft: ({ prints }) => whole(REGIONS.bookA, COVER, (u, v, dab) => {
      const [x, y] = [u * COVER[0], v * COVER[1]];
      base(dab, KRAFT);
      dab.rough = 0.88;
      times(dab, 0.8 + 0.36 * rough(x * 34, y * 34, SEED, 4));
      printed(dab, prints["kraft"]!, u, v, 0.85);
      over(dab, LEAVES, 0.5 * step(0.004, 0.0006, rimOf(u, v) + 0.003 * (noise(x * 160, y * 160, SEED + 1) - 0.5)) + 0.25 * step(0.62, 0.7, clouds(x * 26, y * 26, SEED + 2)));
      over(dab, MUD, 0.55 * tideMark(x * 3.2, y * 3.2, SEED + 3, 0.42));
      // A fold in its corner, and a ring from a glass.
      const crease = line(x + y - 0.04, 0.0014);
      dab.height -= crease * 0.0006;
      over(dab, LEAVES, crease * 0.4);
      over(dab, MUD, 0.5 * line(Math.hypot(x - 0.1, y - 0.06) - 0.031, 0.0016) * step(0.3, 0.6, noise(Math.atan2(y - 0.06, x - 0.1) * 2, 3, SEED + 4)));
      shade(dab, softCover(Math.min(1, Math.max(0, u)), Math.min(1, Math.max(0, v))), scale(SOFT.z, -1));
    }),
    navy: ({ prints }) => whole(REGIONS.bookB, COVER, (u, v, dab) => {
      const [x, y] = [u * COVER[0], v * COVER[1]];
      // Dark paper on board, with a spine and corners of red cloth.
      const corner = Math.min(COVER[0] - x + y, COVER[0] - x + COVER[1] - y);
      const isCloth = x < 0.021 || corner < 0.031;
      base(dab, isCloth ? RED_CLOTH : NAVY);
      dab.rough = isCloth ? 0.85 : 0.5;
      times(dab, 0.8 + 0.4 * rough(x * 40, y * 40, SEED + 10, 3));
      if (isCloth) dab.height += 0.0004;
      printed(dab, prints["navy"]!, u, v, 0.92);
      const edge = rimOf(u, v);
      over(dab, NAVY_WORN, 0.75 * step(0.003, 0.0004, edge + 0.004 * (noise(x * 190, y * 190, SEED + 11) - 0.4)) + 0.35 * scratches(y, x, SEED + 12, 0.3));
      over(dab, DUST, 0.14 * step(0.42, 0.72, rough(x * 17, y * 17, SEED + 13, 4)));
      over(dab, MUD, 0.5 * step(0.8, 1, v + 0.12 * rough(x * 26, 1, SEED + 14, 3)));
      shade(dab, toWorld(HARD, [HARD.half[0] * (1 - 2 * u), HARD.half[1] * (1 - 2 * v), -HARD.half[2]]), scale(HARD.z, -1));
    }),
    pages: () => whole(REGIONS.pages, [0.21, 0.02], (u, v, dab) => {
      base(dab, LEAVES);
      dab.rough = 0.92;
      const isEdge = v < 0.5;
      times(dab, isEdge ? 0.55 + 0.5 * noise(u * 9, v * 74, SEED + 20) : 0.92);
      over(dab, MUD, 0.5 * step(0.4, 0.7, rough(u * 12, v * 3, SEED + 21, 4)));
      dab.open = isEdge ? 0.66 : 0.6;
    }),
    card: ({ prints }) => whole(REGIONS.card, [0.062, 0.1], (u, v, dab) => {
      const [x, y] = [u * 0.062, v * 0.1];
      const [a, b] = [(x - 0.004) / 0.054, (y - 0.007) / 0.086];
      const isCard = a > 0 && a < 1 && b > 0 && b < 1;
      base(dab, isCard ? CARD : GREY);
      if (isCard) printed(dab, prints["card"]!, a, b, 0.95);
      // It is welded shut all around, and has gone dull and yellow.
      const weld = Math.min(x, 0.062 - x, y, 0.1 - y);
      times(dab, isCard ? 0.86 : 0.5);
      over(dab, MUD, 0.2 + 0.3 * step(0.45, 0.7, rough(x * 60, y * 60, SEED + 30, 4)) + 0.5 * line(weld - 0.003, 0.0008));
      dab.rough = 0.32 + 0.3 * step(0.4, 0.7, rough(x * 80, y * 80, SEED + 31, 3));
      dab.height += 0.0003 * line(weld - 0.003, 0.0012);
      over(dab, DUST, 0.5 * scratches(y, x, SEED + 32, 0.36));
      const slot = Math.max(Math.abs(x - 0.031) - 0.007, Math.abs(y - 0.0036) - 0.0014);
      over(dab, BLACK, 0.8 * step(0.0004, -0.0004, slot));
      shade(dab, toWorld(SLEEVE, [SLEEVE.half[0] * (1 - 2 * u), SLEEVE.half[1], SLEEVE.half[2] * (1 - 2 * v)]), SLEEVE.y);
    }),
    ribbon: () => whole(REGIONS.ribbon, [0.45, 0.011], (u, v, dab) => {
      const [x, y] = [u * 0.45, v * 0.011];
      base(dab, RIBBON);
      dab.rough = 0.8;
      over(dab, RIBBON_WORN, 0.6 * step(0.4, 0.72, rough(x * 30, y * 60, SEED + 40, 3)) + 0.4 * line(Math.min(y, 0.011 - y), 0.0011));
      times(dab, 0.8 + 0.3 * noise(x * 260, y * 200, SEED + 41));
      over(dab, MUD, 0.45 * step(0.45, 0.72, rough(x * 14, 3, SEED + 42, 4)));
      dab.open = 0.86;
    }),
    clip: () => {
      const { x, y, w, h } = REGIONS.small;
      const part: Region = { x, y: y + Math.round(h * 0.7), w: Math.round(w * 0.3), h: Math.floor(h * 0.3) };
      return whole(part, [0.03, 0.02], (u, v, dab) => {
        base(dab, STEEL);
        dab.rough = 0.4;
        rust(dab, u * 0.03, v * 0.02, SEED + 50, step(0.45, 0.7, rough(u * 5, v * 5, SEED + 51, 3)) * 0.8);
        dab.open = 0.85;
      });
    },
    cords: () => whole(REGIONS.cable, [0.5, 0.03], (u, v, dab) => {
      const isBlack = v < 0.5;
      base(dab, isBlack ? BLACK : CORD);
      dab.rough = 0.62;
      if (u > 0.89 && !isBlack) base(dab, STEEL);
      times(dab, 0.75 + 0.4 * noise(u * 70, v * 4, SEED + 60));
      const up = Math.sin((((v % 0.5) - 0.04) / 0.42) * 2 * Math.PI);
      soiled(dab, DUST, 0.14 * step(0.1, 0.9, up) * step(0.3, 0.6, rough(u * 24, v * 3, SEED + 61, 3)));
      dab.open = 0.66 + 0.3 * up;
    }),
  },
} satisfies Module;
