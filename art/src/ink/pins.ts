// What survivors pin for each other, see `packages/shared/src/pins.ts`: a few thick strokes each, because they are seen no larger than a
// thumbnail and for a few seconds. All of them have the same weight, and black behind them like everything else of the HUD.
import type { Piece } from "./pieces";
import { type Color, css, INK, PAPER } from "./plate";
import { fill, type Point, random, stroke } from "./strokes";

/** Side of each of them while it is drawn. Lines are so wide in it, and the black goes so far around them. */
const SIDE = 240;
const [LINE, RIM] = [15, 9];
const WEAR = { eaten: 0.14, shift: 1.3, stains: 0.2 };

type Brush = CanvasRenderingContext2D;
const icon = (paint: Piece["paint"]): Piece => ({ width: SIDE, height: SIDE, scale: 0.4, paint, wear: WEAR });

/** A shape of paper on black. */
function cut(brush: Brush, points: readonly Point[], color: Color = PAPER): void {
  brush.lineJoin = "round";
  brush.strokeStyle = css(INK);
  brush.lineWidth = 2 * RIM;
  brush.beginPath();
  points.forEach(([x, y], i) => brush[i ? "lineTo" : "moveTo"](x, y));
  brush.closePath();
  brush.stroke();
  fill(brush, points, css(color));
}
/** White lines on black. */
function lines(brush: Brush, ways: readonly (readonly Point[])[], wide = LINE): void {
  for (const way of ways) stroke(brush, way, wide + 2 * RIM, css(INK), -0.03, 1.03);
  for (const way of ways) stroke(brush, way, wide, css(PAPER));
}
/** A soft outline through some points. */
function round(points: readonly Point[]): Point[] {
  const at = (i: number) => points[(i + points.length) % points.length]!;
  return points.flatMap((_, i) => [0, 0.2, 0.4, 0.6, 0.8].map((u): Point => {
    const mix = (k: 0 | 1) => 0.5 * (2 * at(i)[k] + (at(i + 1)[k] - at(i - 1)[k]) * u + (2 * at(i - 1)[k] - 5 * at(i)[k] + 4 * at(i + 1)[k] - at(i + 2)[k]) * u * u + (3 * at(i)[k] - at(i - 1)[k] - 3 * at(i + 1)[k] + at(i + 2)[k]) * u ** 3);
    return [mix(0), mix(1)];
  }));
}

/** One of the students from the chest up, with the ribbon of their card. `hair` is what they have on their head, around a face that is at 0, 0. */
function student(brush: Brush, x: number, y: number, big: number, hair: { behind?: readonly Point[]; over: readonly Point[]; strands: readonly (readonly Point[])[] }): void {
  const at = ([u, v]: Point): Point => [x + u * big, y + v * big];
  const all = (points: readonly Point[]) => points.map(at);
  if (hair.behind) cut(brush, all(hair.behind));
  cut(brush, all([[-12, 20], [-14, 42], [-46, 54], [-57, 76], [-60, 122], [60, 122], [57, 76], [46, 54], [14, 42], [12, 20]]));
  for (const side of [-1, 1]) stroke(brush, all([[17 * side, 42], [12 * side, 66], [0, 92]]), 7, css(INK));
  fill(brush, all([[-9, 90], [9, 90], [9, 112], [-9, 112]]), css(INK));
  cut(brush, round(all([[-25, -20], [-25, 4], [-14, 27], [0, 33], [14, 27], [25, 4], [25, -20], [0, -34]])));
  for (const side of [-1, 1]) fill(brush, all([[6 * side, -5], [17 * side, -7], [17 * side, 2], [7 * side, 3]]), css(INK));
  fill(brush, all(hair.over), css(INK));
  for (const way of hair.strands) stroke(brush, all(way), 6, css(PAPER));
}

export const PINS: Record<string, Piece> = {
  /** The line around all of them: once around with a brush that is not quite full, and a little further. */
  "pin-ring": {
    width: 400, height: 400, scale: 0.5,
    paint: (brush) => {
      for (let i = 0; i < 7; i++) {
        const r = (k: number) => random(i * 13 + k);
        const [from, off] = [-2.2 + 0.25 * r(0), (r(1) - 0.5) * 7];
        const long = 2 * Math.PI * (0.86 + 0.2 * r(2));
        const way = Array.from({ length: 25 }, (_, k): Point => {
          const angle = from + (long * k) / 24;
          const radius = 178 + off + 3.5 * Math.sin(angle * 2 + 1) + 4 * (k / 24);
          return [200 + Math.cos(angle) * radius, 200 + Math.sin(angle) * radius];
        });
        stroke(brush, way, 3.5 + 3.5 * r(3), css(PAPER));
      }
    },
    wear: { eaten: 0.2, shift: 1.2, stains: 0 },
  },
  /** A rack with the units that it still has, seen from a little to its left. */
  "pin-server": icon((brush) => {
    const front = (u: number, v: number): Point => [56 + 98 * u, 208 + 8 * u - v * (176 + 18 * u)];
    const side = (u: number, v: number): Point => [154 + 34 * u, 216 - 18 * u - v * (194 - 30 * u)];
    const part = (at: typeof front, [a, b]: Point, [low, high]: Point): Point[] => [at(a, low), at(b, low), at(b, high), at(a, high)];
    cut(brush, [front(0, 0), front(1, 0), side(1, 0), side(1, 1), side(0, 1), front(0, 1)]);
    fill(brush, part(side, [0.16, 0.8], [0.04, 0.96]), css(INK));
    fill(brush, part(front, [0.1, 0.9], [0.05, 0.95]), css(INK));
    for (const [i, lamps] of [2, 1, 0, 2].entries()) {
      const low = 0.085 + i * 0.216;
      if (lamps === 0) continue;
      fill(brush, part(front, [0.16, 0.84], [low, low + 0.165]), css(PAPER));
      fill(brush, part(front, [0.48, 0.77], [low + 0.05, low + 0.115]), css(INK));
      for (let k = 0; k < lamps; k++) fill(brush, part(front, [0.22 + 0.11 * k, 0.29 + 0.11 * k], [low + 0.05, low + 0.115]), css(INK));
    }
  }),
  /** The screen that it has for a face, and the cables that hang out of it. */
  "pin-ghost": icon((brush) => {
    lines(brush, [
      [[70, 40], [26, 74], [36, 140], [14, 218]], [[70, 140], [46, 176], [58, 230]],
      [[172, 36], [216, 78], [202, 146], [228, 212]], [[170, 140], [194, 178], [180, 228]], [[120, 160], [112, 196], [124, 232]],
    ], 11);
    cut(brush, [[56, 26], [118, 12], [190, 30], [194, 100], [180, 178], [120, 190], [62, 172], [48, 96]]);
    for (const side of [-1, 1]) {
      const at = ([x, y]: Point): Point => [121 + x * side, 92 + y];
      // They hang down on the outside, and something runs out of them.
      fill(brush, [[7, 8], [14, -12], [34, -26], [58, -22], [63, 2], [57, 26], [38, 30], [18, 22]].map((p) => at(p as unknown as Point)), css(INK));
      stroke(brush, ([[52, 20], [50, 46], [44, 74]] as Point[]).map(at), 11, css(INK));
      fill(brush, ([[32, -5], [39, -11], [44, -3], [37, 3]] as Point[]).map(at), css(PAPER));
    }
    fill(brush, [[108, 132], [121, 124], [134, 132], [140, 158], [132, 180], [120, 184], [108, 179], [102, 156]], css(INK));
    for (const x of [113, 128]) stroke(brush, [[x, 126], [x + 1, 136], [x, 146]], 6, css(PAPER));
    // A crack in the glass.
    stroke(brush, [[166, 24], [150, 42], [160, 50], [142, 66]], 7, css(INK));
  }),
  /** A bag for whatever somebody finds. */
  "pin-item": icon((brush) => {
    lines(brush, [[[88, 50], [92, 18], [122, 10], [150, 20], [152, 50]]], 14);
    lines(brush, [[[58, 92], [26, 120], [24, 176], [52, 204]], [[184, 90], [216, 118], [218, 172], [190, 204]]], 14);
    cut(brush, [[64, 60], [88, 40], [150, 38], [178, 58], [192, 130], [190, 216], [122, 226], [52, 218], [50, 130]]);
    // Its flap with two buckles, and the pocket below it.
    stroke(brush, [[54, 104], [88, 122], [122, 126], [156, 120], [188, 102]], 10, css(INK), -0.05, 1.05);
    for (const x of [88, 142]) {
      fill(brush, [[x, 90], [x + 15, 90], [x + 15, 148], [x, 148]], css(INK));
      fill(brush, [[x + 4, 126], [x + 11, 126], [x + 11, 138], [x + 4, 138]], css(PAPER));
    }
    for (const way of [[[70, 210], [68, 186], [72, 164]], [[72, 166], [122, 172], [172, 163]], [[172, 162], [176, 186], [173, 210]]] as Point[][]) stroke(brush, way, 8, css(INK), -0.03, 1.03);
  }),
  /** Three of them who stand together. */
  "pin-here": icon((brush) => {
    student(brush, 63, 86, 0.8, {
      behind: [[-34, -30], [-16, -50], [14, -50], [34, -30], [42, 20], [46, 60], [-46, 60], [-42, 20]],
      over: [[-26, -6], [-22, -30], [0, -38], [22, -30], [26, -6], [14, -20], [0, -16], [-14, -18]],
      strands: [[[-34, 0], [-36, 30], [-38, 54]], [[34, 0], [36, 30], [38, 54]]],
    });
    student(brush, 177, 86, 0.8, {
      behind: [[-8, -66], [12, -68], [18, -50], [34, -30], [32, 4], [-32, 4], [-34, -30], [-14, -50]],
      over: [[-32, 4], [-34, -28], [-14, -46], [14, -46], [34, -28], [32, 4], [22, -18], [0, -22], [-22, -18]],
      strands: [[[-26, -18], [-10, -36], [4, -42]], [[26, -18], [14, -34], [2, -42]]],
    });
    student(brush, 120, 98, 1.02, {
      behind: [[-34, -26], [-24, -48], [0, -54], [26, -48], [35, -26], [30, 4], [-30, 4]],
      over: [[-31, 4], [-33, -26], [-22, -46], [2, -51], [25, -45], [33, -26], [31, 4], [22, -22], [6, -28], [-22, -14]],
      strands: [[[-26, -16], [-12, -34], [8, -44]], [[27, -14], [22, -32], [8, -44]]],
    });
  }),
};
