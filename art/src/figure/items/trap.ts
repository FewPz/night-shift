// A trap for the dead: a network cable tied into a noose, and drawn across the floor like a holy thread. It is yellow, because the
// blue ones are for the servers.
import type { Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { noise, rough, step } from "../../noise";
import { type Follow, only } from "../bones";
import { base, color, line, over, times } from "../brushes";
import { scratches } from "../equipment-box/wear";
import { block, lying, toWorld } from "../general-box/parts";
import type { Module } from "../module";
import { newPatch, type Patch } from "../patch";
import { Sheet } from "../sheet";
import { type Line, sweep, through } from "../sweep";
import { REGIONS } from "./atlas";

const THICK = 0.0036;
/** Metres of the cable that its picture shows. */
const LAID = 0.42;
const on = (degrees: number, radius: number, y: number): Vec3 => [radius * Math.cos((degrees * Math.PI) / 180), y, radius * Math.sin((degrees * Math.PI) / 180)];

/** Four turns, one after another and none like the other, and then the end that goes to its plug. */
function coil(): Vec3[] {
  const turns = [[0.071, 0.004], [0.0775, 0.0046], [0.0705, 0.0108], [0.077, 0.0118], [0.074, 0.0178]] as const;
  const points: Vec3[] = [[0.018, 0.006, 0.02], [0.044, 0.005, 0.0165]];
  for (let degrees = 18; degrees <= 4 * 360 + 20; degrees += 30) {
    const place = degrees / 360;
    const [a, b] = [turns[Math.floor(place)]!, turns[Math.min(4, Math.floor(place) + 1)]!];
    const share = step(0.75, 1, place % 1);
    points.push(on(degrees, a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share));
  }
  return [...points, on(58, 0.058, 0.0215), on(70, 0.03, 0.0225), [0.004, 0.0225, -0.012], [-0.012, 0.0215, -0.03]];
}
/** Around the feet of whoever steps in: a wide loop that nearly closes twice, and threads across it. */
const loop = (radius: number, from: number, y: number): Line => through(Array.from({ length: 13 }, (_, i) => {
  const degrees = from + i * 31;
  return on(degrees, radius * (1 + 0.055 * Math.sin(i * 2.3 + from)), y + 0.002 * Math.sin(i * 1.7));
}));
const THREADS = [[8, 196, 0.02], [68, 251, -0.05], [128, 318, 0.04], [100, 212, 0.03], [280, 32, -0.03]] as const;
const thread = ([from, to, bend]: (typeof THREADS)[number], i: number): Line => {
  const [a, b] = [on(from, 0.385, 0.008), on(to, 0.385, 0.008)];
  const middle: Vec3 = [(a[0] + b[0]) / 2 + bend, 0.0085 + i * 0.0022, (a[2] + b[2]) / 2 - bend];
  return through([a, middle, b]);
};

function plug(patch: Patch, at: Vec3, turn: number, follow: Follow): void {
  const where = lying(at, turn);
  const window = [0, 0, 1, 1] as const;
  block(patch, where, [0.0072, 0.0052, 0.0125], { top: window, bottom: window, right: [0, 0, 0.3, 1], left: [0, 0, 0.3, 1], front: [0, 0.8, 1, 0.2], back: [0, 0, 1, 0.2] }, REGIONS.plug, follow);
  // Its tongue, which breaks off first.
  block(patch, { ...where, at: toWorld(where, [0, 0.0072, -0.002]) }, [0.0026, 0.0007, 0.0095], { top: [0.4, 0.3, 0.2, 0.4], front: [0.4, 0.3, 0.2, 0.1], right: [0.4, 0.3, 0.1, 0.4], left: [0.4, 0.3, 0.1, 0.4] }, REGIONS.plug, follow);
}
/** Cable ties around everything that has to hold. */
function tie(patch: Patch, middle: Vec3, wide: number, high: number, turn: number, follow: Follow): void {
  const where = lying(middle, turn);
  sweep(patch, (t) => toWorld(where, [wide * Math.cos(t * 2 * Math.PI), high * Math.sin(t * 2 * Math.PI), 0]), { region: REGIONS.tie, follow, radius: () => [0.0008, 0.0021], sides: 4, step: 0.006, up: [0, 0, 1] });
  block(patch, { ...where, at: toWorld(where, [0, high + 0.0012, 0]) }, [0.0026, 0.002, 0.0028], { top: [0, 0, 1, 0.2], front: [0, 0, 1, 0.2], back: [0, 0, 1, 0.2], right: [0, 0, 1, 0.2], left: [0, 0, 1, 0.2] }, REGIONS.tie, follow);
}

export default {
  files: [],
  patches: () => {
    const [item, snare] = [only("trap"), only("snare")];
    const [cable, plugs, ties] = [newPatch("cable", "cable"), newPatch("plugs", "plastic"), newPatch("ties", "plastic")];
    const way = { region: REGIONS.cable, picture: LAID } as const;
    sweep(cable, through(coil()), { ...way, follow: item, radius: THICK, sides: 6, step: 0.02 });
    plug(plugs, [-0.0205, 0.021, -0.0415], 37, item);
    plug(plugs, [0.006, 0.0065, 0.021], -82, item);
    for (const degrees of [140, 262]) tie(ties, on(degrees, 0.0745, 0.0105), 0.0088, 0.0142, -degrees, item);

    sweep(cable, loop(0.4, 0, 0.0046), { ...way, follow: snare, radius: THICK + 0.0006, sides: 5, step: 0.05 });
    sweep(cable, loop(0.365, 140, 0.0075), { ...way, follow: snare, radius: THICK + 0.0006, sides: 5, step: 0.05 });
    THREADS.forEach((one, i) => sweep(cable, thread(one, i), { ...way, follow: snare, radius: THICK, sides: 5, step: 0.06 }));
    for (const degrees of [14, 74, 133, 204, 256, 322]) tie(ties, on(degrees, 0.383, 0.0075), 0.026, 0.009, -degrees, snare);
    plug(plugs, on(12, 0.45, 0.0058), 78, snare);
    plug(plugs, on(150, 0.41, 0.0058), -60, snare);
    return [cable, plugs, ties];
  },
  paint: {
    trap: () => {
      const sheet = new Sheet();
      sheet.plain(REGIONS.cable, (u, v, dab) => {
        const [around, along] = [u * 0.022, v * LAID];
        base(dab, color("#d9a514"));
        times(dab, 0.84 + 0.3 * rough(around * 90, along * 24, 951));
        dab.rough = 0.46 + 0.15 * rough(around * 60, along * 60, 953);
        // Somebody has written on it with a black pen, from one end to the other, what a monk would have said over it.
        for (const side of [0.22, 0.72]) over(dab, color("#1c160c"), 0.8 * line(u - side, 0.13) * step(0.5, 0.58, noise(along * 640, u * 26, 955)) * step(0.3, 0.4, noise(along * 60, side * 9, 957)));
        over(dab, color("#f3dc93"), 0.6 * scratches(around, along, 0.013, 959, 0.4, 80, 40));
        over(dab, color("#3b3220"), 0.5 * step(0.5, 0.82, rough(around * 70, along * 16, 961, 5)));
      });
      sheet.plain(REGIONS.plug, (u, v, dab) => {
        base(dab, color("#8b9aa0"));
        dab.rough = 0.12;
        const wire = u * 8;
        const inRow = step(0.12, 0.2, v) * step(0.9, 0.82, v);
        const tone = ["#c9793a", "#c4641f", "#4f9a63", "#2c63b0", "#7aa3cf", "#2f7a45", "#a98768", "#5f3a22"][Math.min(7, Math.max(0, Math.floor(wire)))]!;
        over(dab, color(tone), 0.85 * inRow * line((wire % 1) - 0.5, 0.5));
        over(dab, color("#c4932f"), 0.95 * step(0.72, 0.76, v) * inRow * line((wire % 1) - 0.5, 0.42));
        over(dab, color("#d3b14a"), step(0.14, 0.06, v));
        over(dab, color("#dfe7ea"), 0.4 * step(0.6, 0.8, rough(u * 12, v * 16, 963)));
      });
      sheet.plain(REGIONS.tie, (u, v, dab) => {
        base(dab, color("#17181a"));
        times(dab, 0.8 + 0.9 * step(0.3, 0.5, Math.abs(((v * 22) % 1) - 0.5)) + 0.4 * noise(u * 8, v * 30, 965));
        dab.rough = 0.42;
      });
      return sheet;
    },
  },
} satisfies Module;
