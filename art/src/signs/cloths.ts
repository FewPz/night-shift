import { randomFrom } from "../surface";
import type { Item } from "./kit";

// Cloths that somebody hung up against what walks here. The diagrams are our own and follow no
// real tradition: whoever drew them knew more about networks than about spells, so there are
// sockets and waves between the rings. Their signs are letters of no script.

type Random = () => number;
type Point = readonly [x: number, y: number];
const n = (value: number) => value.toFixed(1);

/** Signs that nobody can read, about eight units wide. */
const MARKS = [
  "M0 0 C1 -1.6 3 0 1.6 1.8 C0 3.6 -3.4 2 -2.6 -1 C-1.8 -4 2.6 -4.4 4 -1.4",
  "M-3.8 -1.6 Q-1.9 -4.4 0 -1.6 T3.8 -1.6 M-3.8 2 Q-1.9 -.8 0 2 T3.8 2",
  "M-3.6 1.4 A3.8 3.8 0 0 1 3.6 1.4 M-1.7 2.6 A1.9 1.9 0 0 1 1.7 2.6 M0 -4.2 h.1",
  "M-3.8 -3 L-1.3 3 L1.3 -3 L3.8 3",
  "M0 -1.7 a1.7 1.7 0 1 0 .1 0 M0 -4.4 V-3.2 M0 3.2 V4.4 M-4.4 0 H-3.2 M3.2 0 H4.4",
  "M-3.6 -3.2 Q0 4.4 3.6 -3.2 M-3.6 3.2 Q0 -4.4 3.6 3.2",
  "M-3.4 -3 Q4 -4 2.8 .8 Q1.8 4 -1.8 3 M-2 .2 h.1",
  "M0 -4 V4 M-3 -2.4 Q0 0 3 -2.4 M-3 1.4 Q0 3.8 3 1.4",
] as const;
const put = (path: string, [x, y]: Point, turn = 0, size = 1) => `<path transform="translate(${n(x)} ${n(y)}) rotate(${n(turn)}) scale(${size.toFixed(2)})" d="${path}"/>`;
const marks = (random: Random, places: readonly (readonly [at: Point, turn: number])[], size: number) =>
  places.map(([at, turn]) => put(MARKS[Math.floor(random() * MARKS.length)]!, at, turn + (random() - 0.5) * 12 + (random() < 0.5 ? 180 : 0), size)).join("");

const row = (count: number, from: Point, to: Point, turn = 0) =>
  Array.from({ length: count }, (_, i): readonly [Point, number] => [[from[0] + ((to[0] - from[0]) * i) / (count - 1), from[1] + ((to[1] - from[1]) * i) / (count - 1)], turn]);
const around = (count: number, [cx, cy]: Point, r: number, first = 0) =>
  Array.from({ length: count }, (_, i): readonly [Point, number] => {
    const angle = ((i + first) / count) * Math.PI * 2;
    return [[cx + Math.sin(angle) * r, cy - Math.cos(angle) * r], (angle * 180) / Math.PI];
  });

/** A closed line as a hand draws it, which never quite meets its own beginning. */
function loop(random: Random, points: readonly Point[], shake: number): string {
  const start = Math.floor(random() * points.length);
  const order = [...points.slice(start), ...points.slice(0, start + 1)];
  return `<path d="M${order.map(([x, y]) => `${n(x + (random() - 0.5) * shake)} ${n(y + (random() - 0.5) * shake)}`).join(" L")}"/>`;
}
const circle = (random: Random, middle: Point, r: number) => loop(random, around(40, middle, r).map(([at]) => at), 0.9);
function box(random: Random, [cx, cy]: Point, half: number, tall = half, turn = 0): string {
  const [c, s] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
  const corners: readonly Point[] = [[-half, -tall], [half, -tall], [half, tall], [-half, tall]];
  const points = corners.flatMap(([x, y], i) => {
    const [nextX, nextY] = corners[(i + 1) % 4]!;
    return [0, 0.33, 0.66].map((t): Point => [x + (nextX - x) * t, y + (nextY - y) * t]);
  });
  return loop(random, points.map(([x, y]): Point => [cx + x * c - y * s, cy + x * s + y * c]), 1.1);
}
/** A square of cells with a sign in each. */
function cells(random: Random, [cx, cy]: Point, count: number, cell: number): string {
  const half = (count * cell) / 2;
  const near = (value: number) => n(value + (random() - 0.5) * 1.5);
  const lines = Array.from({ length: count + 1 }, (_, i) => {
    const p = i * cell - half;
    return `M${near(cx + p)} ${near(cy - half - 1)} L${near(cx + p)} ${near(cy + half + 1)} M${near(cx - half - 1)} ${near(cy + p)} L${near(cx + half + 1)} ${near(cy + p)}`;
  });
  const middles = Array.from({ length: count * count }, (_, i): readonly [Point, number] => [[cx - half + ((i % count) + 0.5) * cell, cy - half + (Math.floor(i / count) + 0.5) * cell], 0]);
  return `<path d="${lines.join(" ")}"/>${marks(random, middles, cell / 14.5)}`;
}
const SOCKET = "M-6 -5 H6 V3 H3 V5.5 H-3 V3 H-6 Z M-3.6 -5 V-2 M-1.2 -5 V-2 M1.2 -5 V-2 M3.6 -5 V-2";
const WAVES = "M0 -7 A7 7 0 0 1 7 0 M0 -13 A13 13 0 0 1 13 0 M0 -19 A19 19 0 0 1 19 0 M1 -1 h.8";

interface Cloth {
  color: string;
  ink: string;
  seed: number;
  burns: readonly (readonly [x: number, y: number, size: number])[];
  /** Everything that is painted on it, in millimetres. */
  drawing: (random: Random) => readonly string[];
}
function cloth(name: string, { color, ink, seed, burns, drawing }: Cloth): Item {
  const random = randomFrom(seed);
  // Threads that came loose along the four edges, in front of the shadow behind them.
  const fringe = ([["top", 240], ["bottom", 240], ["left", 320], ["right", 320]] as const).map(([side, length]) => {
    const point = (along: number, depth: number) => ({ top: [along, depth], bottom: [along, 320 - depth], left: [depth, along], right: [240 - depth, along] })[side].map(n).join(" ");
    let threads = "";
    for (let p = 0.6; p < length; p += 0.9 + random() * 1.3) threads += `M${point(p + (random() - 0.5) * 2.6, random() ** 1.6 * 5.5)} L${point(p, 8)} `;
    return threads;
  });
  const burnt = burns.map(([x, y, size]) => `<div style="position:absolute;left:${(x - size) / 10}em;top:${(y - size) / 10}em;width:${size / 5}em;height:${size / 5}em;background:radial-gradient(#070504 26%,#1c100a 36%,rgba(58,32,14,.85) 46%,rgba(96,58,24,.4) 58%,rgba(96,58,24,0) 70%);filter:url(#stain)"></div>`);
  const layer = (style: string, content = "") => `<svg viewBox="0 0 240 320" class="full" style="width:100%;height:100%;${style}" fill="none">${content}</svg>`;
  return {
    name, size: [0.24, 0.32], density: 960, rough: 0.92, relief: "cloth",
    html: `<div class="full" style="background:${color}">
      ${layer("", `<path d="M0 0 H240 V320 H0 Z M7 7 V313 H233 V7 Z" fill="#0d0a08" fill-rule="evenodd"/><path d="${fringe.join("")}" stroke="${color}" stroke-width=".95"/>`)}
      ${layer("filter:url(#brush)", `<g stroke="${ink}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${drawing(random).join("")}</g>`)}
      <div class="full" style="background:var(--cloth) 0 0 / 20em 20em;mix-blend-mode:multiply;filter:grayscale(1) brightness(1.5) contrast(1.7)"></div>
      <div class="full" style="background:linear-gradient(90deg,rgba(0,0,0,0) 48.6%,rgba(0,0,0,.24) 49.7%,rgba(255,240,215,.2) 50.6%,rgba(0,0,0,0) 52%),linear-gradient(rgba(0,0,0,0) 32.2%,rgba(0,0,0,.24) 33.2%,rgba(255,240,215,.2) 34%,rgba(0,0,0,0) 35.2%,rgba(0,0,0,0) 65.4%,rgba(255,240,215,.18) 66.4%,rgba(0,0,0,.24) 67.2%,rgba(0,0,0,0) 68.4%)"></div>
      <div class="full" style="background:radial-gradient(ellipse at 40% 38%,rgba(70,40,12,0) 45%,rgba(52,30,10,.42))"></div>${burnt.join("")}</div>`,
  };
}

const MIDDLE: Point = [120, 152];
const cotton = cloth("yantra-1", {
  color: "#c9b68d", ink: "#17110d", seed: 77,
  burns: [[222, 296, 26], [47, 236, 9], [201, 60, 6]],
  drawing: (random) => [
    box(random, [120, 160], 101, 141), box(random, [120, 160], 96, 136),
    marks(random, row(11, [36, 36], [204, 36]), 1.05), marks(random, row(11, [36, 286], [204, 286]), 1.05),
    ...[84, 80, 62].map((r) => circle(random, MIDDLE, r)), marks(random, around(26, MIDDLE, 71), 0.95),
    box(random, MIDDLE, 43.5, 43.5, 45), box(random, MIDDLE, 43.5), box(random, MIDDLE, 40.5), cells(random, MIDDLE, 5, 15),
    put(WAVES, [31, 77], 90), put(WAVES, [209, 77], 180), put(WAVES, [31, 227]), put(WAVES, [209, 227], 270),
    ...row(9, [44, 260], [196, 260]).map(([at]) => put(SOCKET, at, 0, 1.15)), `<path d="M34 249 H206 M34 271 H206"/>`,
  ],
});

const HEART: Point = [120, 160];
const red = cloth("yantra-2", {
  color: "#8a342b", ink: "#120a09", seed: 131,
  burns: [[22, 24, 24], [170, 214, 11], [98, 306, 15], [214, 150, 5]],
  drawing: (random) => [
    box(random, HEART, 102, 142), box(random, HEART, 88, 128),
    marks(random, [...row(12, [30, 25], [210, 25]), ...row(12, [30, 295], [210, 295]), ...row(15, [25, 50], [25, 271], -90), ...row(15, [215, 50], [215, 271], 90)], 0.95),
    ...[86, 82, 58, 40, 37].map((r) => circle(random, HEART, r)),
    ...around(12, HEART, 40).map(([[x, y]], i) => { const [[farX, farY]] = around(12, HEART, 82)[i]!; return `<path d="M${n(x)} ${n(y)} L${n(farX)} ${n(farY)}"/>`; }),
    marks(random, around(12, HEART, 70, 0.5), 1.35), marks(random, around(12, HEART, 49, 0.5), 0.85),
    box(random, HEART, 25.5), box(random, HEART, 25.5, 25.5, 45), put(SOCKET, HEART, 0, 1.9),
    ...([[54, 56], [186, 56], [54, 264], [186, 264]] as const).map((at) => cells(random, at, 3, 14)),
    put(WAVES, [120, 60], -45), put(WAVES, [120, 260], 135),
  ],
});

export const CLOTHS: readonly Item[] = [cotton, red];
