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
const icon = (paint: Piece["paint"], scale = 0.36): Piece => ({ width: SIDE, height: SIDE, scale, paint, wear: WEAR });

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

/** The two leaves of a way out in their frame. */
function doors(brush: Brush, color: Color): void {
  cut(brush, [[24, 22], [122, 12], [216, 20], [218, 228], [22, 230]]);
  fill(brush, [[42, 40], [115, 33], [115, 228], [40, 228]], css(color));
  fill(brush, [[127, 33], [198, 38], [200, 228], [127, 228]], css(color));
  for (const way of [[[42, 228], [43, 38]], [[40, 40], [121, 33]], [[121, 33], [200, 39]], [[199, 38], [200, 228]], [[121, 32], [121, 228]]] as Point[][]) stroke(brush, way, 7, css(INK), -0.04, 1.04);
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
  }, 0.4),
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
  }, 0.4),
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
  }, 0.4),
  /** A trunk with its lid up. */
  "pin-box": icon((brush) => {
    cut(brush, [[72, 104], [50, 34], [190, 24], [218, 104]]);
    fill(brush, [[84, 104], [68, 48], [180, 40], [202, 104]], css(INK));
    cut(brush, [[22, 122], [72, 98], [220, 102], [214, 182], [170, 222], [30, 206]]);
    fill(brush, [[40, 122], [78, 106], [206, 110], [170, 134]], css(INK));
    stroke(brush, [[172, 136], [171, 180], [169, 220]], 8, css(INK), -0.02, 1.02);
    stroke(brush, [[26, 156], [98, 164], [170, 170], [216, 134]], 6, css(INK));
    for (const x of [56, 120]) {
      fill(brush, [[x, 142], [x + 22, 144], [x + 22, 180], [x, 178]], css(INK));
      fill(brush, [[x + 6, 160], [x + 16, 161], [x + 16, 173], [x + 6, 172]], css(PAPER));
    }
    stroke(brush, [[184, 168], [186, 184], [202, 172], [202, 154]], 8, css(INK));
  }),
  /** The card of a student on its ribbon, with their picture on it. */
  "pin-card": icon((brush) => {
    lines(brush, [[[118, 84], [82, 58], [72, 28], [98, 12], [128, 12], [158, 24], [152, 54], [120, 84]]], 12);
    cut(brush, [[18, 84], [214, 68], [224, 200], [28, 220]]);
    fill(brush, [[98, 82], [138, 79], [139, 91], [99, 94]], css(INK));
    fill(brush, [[36, 110], [108, 104], [114, 198], [43, 204]], css(INK));
    const at = ([x, y]: Point): Point => [75 + x, 142 + y];
    fill(brush, ([[-29, 59], [-26, 38], [-9, 30], [-8, 20], [10, 19], [11, 29], [30, 34], [34, 54]] as Point[]).map(at), css(PAPER));
    fill(brush, round(([[-17, -8], [-14, 12], [2, 24], [17, 10], [18, -10], [1, -25]] as Point[]).map(at)), css(PAPER));
    fill(brush, ([[-21, 0], [-21, -20], [-4, -31], [16, -26], [23, -10], [20, 2], [12, -12], [-4, -16], [-14, -8]] as Point[]).map(at), css(INK));
    stroke(brush, ([[-16, -20], [0, -28], [15, -22]] as Point[]).map(at), 5, css(PAPER));
    for (const [y, long] of [[112, 78], [142, 62], [170, 74]] as const) stroke(brush, [[128, y], [128 + long / 2, y - 4], [128 + long, y - 7]], y === 112 ? 16 : 10, css(INK));
  }),
  /** One of the screens, and the hand of somebody who is behind its glass and wants to come back. */
  "pin-screen": icon((brush) => {
    cut(brush, [[98, 176], [144, 176], [150, 206], [182, 212], [184, 228], [58, 230], [60, 213], [92, 206]]);
    cut(brush, [[10, 20], [120, 12], [230, 18], [232, 182], [12, 186]]);
    fill(brush, [[27, 36], [120, 29], [213, 34], [215, 166], [28, 169]], css(INK));
    const fingers: [Point[], number][] = [
      [[[104, 112], [95, 86], [90, 64]], 16], [[[117, 106], [114, 76], [113, 48]], 17], [[[131, 106], [134, 78], [137, 52]], 17],
      [[[144, 114], [153, 90], [159, 70]], 15], [[[104, 142], [84, 128], [70, 110]], 17],
    ];
    for (const [way, wide] of fingers) stroke(brush, way, wide, css(PAPER), -0.12, 1.12);
    fill(brush, [[96, 108], [122, 101], [150, 110], [151, 136], [140, 168], [108, 168], [95, 142]], css(PAPER));
    for (const [x, y, long] of [[40, 54, 26], [40, 74, 16], [178, 120, 24], [184, 140, 18]] as const) stroke(brush, [[x, y], [x + long, y - 2]], 8, css(PAPER));
  }, 0.32),
  /** A steel cupboard with its slits, and somebody who looks out of it. */
  "pin-closet": icon((brush) => {
    cut(brush, [[56, 12], [156, 8], [158, 228], [56, 226]]);
    fill(brush, [[68, 24], [148, 22], [148, 216], [68, 216]], css(INK));
    cut(brush, [[150, 18], [200, 4], [202, 238], [150, 220]]);
    for (let i = 0; i < 4; i++) stroke(brush, [[162, 42 + i * 19], [190, 35 + i * 20]], 9, css(INK));
    stroke(brush, [[163, 134], [163, 166]], 10, css(INK));
    // Only the eyes and the hand that is about to pull it shut can be seen of them.
    for (const x of [90, 122]) {
      fill(brush, round([[x - 14, 80], [x, 67], [x + 14, 78], [x, 90]]), css(PAPER));
      fill(brush, [[x - 1, 71], [x + 7, 71], [x + 7, 85], [x - 1, 85]], css(INK));
    }
    for (let i = 0; i < 4; i++) stroke(brush, [[122, 138 + i * 13], [140, 134 + i * 13], [156, 137 + i * 13]], 10, css(PAPER));
  }),
  /** A way out of which nobody knows yet whether it will open. */
  "pin-exit": icon((brush) => {
    doors(brush, PAPER);
    for (const [x, way] of [[56, 1], [186, -1]] as const) {
      fill(brush, [[x, 54], [x + way * 46, 52], [x + way * 46, 112], [x, 114]], css(INK));
      stroke(brush, [[x + way * 10, 98], [x + way * 34, 64]], 7, css(PAPER));
      // The bar that has to be pushed, and what holds it at both ends.
      fill(brush, [[x - way * 9, 141], [x + way * 56, 140], [x + way * 56, 153], [x - way * 9, 154]], css(INK));
      for (const end of [-7, 46]) fill(brush, [[x + way * end, 132], [x + way * (end + 11), 132], [x + way * (end + 11), 163], [x + way * end, 163]], css(INK));
    }
  }, 0.32),
  /** Its leaves stand open, and somebody runs out into the light. */
  "pin-exit-open": icon((brush) => {
    cut(brush, [[78, 30], [166, 26], [168, 190], [212, 234], [34, 236], [76, 190]]);
    for (const leaf of [[[78, 30], [20, 8], [16, 224], [76, 190]], [[166, 26], [222, 6], [226, 222], [168, 190]]] as Point[][]) {
      cut(brush, leaf);
      const [x, y] = [leaf.reduce((sum, p) => sum + p[0], 0) / 4, leaf.reduce((sum, p) => sum + p[1], 0) / 4];
      fill(brush, leaf.map(([u, v]): Point => [x + (u - x) * 0.66, y + (v - y) * 0.84]), css(INK));
    }
    // They are seen from behind, in the middle of a step.
    fill(brush, round([[123, 44], [134, 51], [133, 65], [123, 71], [113, 65], [112, 51]]), css(INK));
    fill(brush, [[116, 70], [130, 70], [145, 80], [140, 106], [137, 138], [108, 138], [106, 106], [101, 80]], css(INK));
    for (const [way, wide] of [
      [[[105, 82], [95, 106], [84, 122]], 11], [[[141, 82], [151, 104], [144, 124]], 11],
      [[[116, 134], [110, 168], [92, 212]], 16], [[[130, 134], [142, 164], [146, 200]], 16],
    ] as [Point[], number][]) stroke(brush, way, wide, css(INK), -0.05, 1.05);
  }, 0.32),
  /** Chains across it, and a lock on them. */
  "pin-exit-shut": icon((brush) => {
    doors(brush, INK);
    for (const [from, to] of [[[21, 50], [219, 204]], [[219, 48], [21, 206]]] as [Point, Point][]) {
      const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
      const [dx, dy] = [(to[0] - from[0]) / long, (to[1] - from[1]) / long];
      /** So far along the chain, and so far beside it. */
      const at = (along: number, beside: number): Point => [from[0] + dx * along - dy * beside, from[1] + dy * along + dx * beside];
      const link = (begin: number, end: number, wide: number, color: Color) => {
        const [half, corner] = [wide / 2, wide / 4];
        fill(brush, [at(begin, -half + corner), at(begin + corner, -half), at(end - corner, -half), at(end, -half + corner), at(end, half - corner), at(end - corner, half), at(begin + corner, half), at(begin, half - corner)], css(color));
      };
      link(-8, long + 8, 46, INK);
      // Every other link stands on its edge.
      for (let along = 0; along < long - 20; along += 48) {
        link(along + 24, along + 58, 11, PAPER);
        link(along, along + 32, 29, PAPER);
        link(along + 10, along + 22, 9, INK);
      }
    }
    lines(brush, [[[98, 128], [98, 98], [120, 82], [142, 98], [142, 128]]], 14);
    cut(brush, [[82, 120], [158, 118], [161, 180], [120, 188], [80, 182]]);
    fill(brush, round([[120, 132], [131, 142], [126, 153], [129, 171], [112, 171], [114, 153], [109, 142]]), css(INK));
  }, 0.32),
};
