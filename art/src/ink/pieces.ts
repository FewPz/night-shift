// What the HUD needs besides pictures of people: scales, keys and paint. All of it is drawn with clean edges first.
import { frame, MIDDLE, REACH, SIZE } from "./frame";
import { BLOOD, type Color, css, INK, PAPER } from "./plate";
import { fill, type Point, random, stroke } from "./strokes";

export interface Piece {
  /** While it is drawn, and how much smaller it is saved. */
  width: number;
  height: number;
  scale: number;
  paint(brush: CanvasRenderingContext2D): void;
  /** How the plate has suffered, see `worn`. Without it, not at all. */
  wear?: { eaten?: number; shift?: number; stains?: number };
}

const CABLE: Color = [74, 104, 190];

/** Where something is on a circle around the middle of a frame, with 0 at the top and clockwise from there. */
const around = (angle: number, radius: number): Point => [MIDDLE[0] + Math.sin(angle) * radius, MIDDLE[1] - Math.cos(angle) * radius];

/** Strokes from side to side that together make one stroke of a wide brush, dry at its ends. */
function sweep(brush: CanvasRenderingContext2D, { width, height }: { width: number; height: number }, color: Color): void {
  for (let i = 0; i < 150; i++) {
    const r = (k: number) => random(i * 9 + k);
    const off = r(0) * 2 - 1;
    const edge = Math.abs(off) ** 3;
    const y = height / 2 + off * height * 0.34;
    const [from, to] = [0.02 + 0.17 * r(1) * (0.4 + edge), 0.98 - 0.22 * r(2) * (0.4 + edge)];
    const wave = (r(3) - 0.5) * 9;
    stroke(brush, [[0, y + wave], [width * 0.35, y - wave * 0.6], [width * 0.7, y + wave * 0.5], [width, y - wave]], height * (0.05 + 0.13 * r(4) * (1.2 - edge)), css(color), from, to);
  }
}

/** Something on a square of paint, for the servers of a match. All of it is grey, and the page gives it a colour. */
const onPatch = (paint: Piece["paint"]): Piece => ({
  width: 320, height: 320, scale: 0.5,
  paint: (brush) => {
    // It is darker at the top, and the brush went from side to side.
    const levelAt = (y: number): number => 34 + 138 * (y / 320) ** 1.8;
    const down = brush.createLinearGradient(0, 0, 0, 320);
    for (let i = 0; i <= 8; i++) down.addColorStop(i / 8, grey(levelAt(i * 40)));
    brush.fillStyle = down;
    brush.fillRect(12, 12, 296, 296);
    for (let i = 0; i < 90; i++) {
      const r = (k: number) => random(i * 7 + k);
      const [x, y] = [40 + 240 * r(0), 24 + 3.05 * i];
      const long = 60 + 120 * r(1);
      stroke(brush, [[Math.max(18, x - long), y + 5 * r(2)], [x, y], [Math.min(302, x + long), y - 5 * r(3)]], 7 + 12 * r(4), grey(levelAt(y) * (0.86 + 0.26 * r(5))));
    }
    brush.strokeStyle = grey(190);
    brush.lineWidth = 7;
    brush.strokeRect(17, 17, 286, 286);
    paint(brush);
  },
  wear: { eaten: 0.26, shift: 1.6, stains: 0.3 },
});
const grey = (level: number): string => css([level, level, level]);

/** A server rack that lost some of what was in it. */
function rack(brush: CanvasRenderingContext2D): void {
  // Its front and one of its sides, seen from a little below. `u` goes to the right and `v` up, both from 0 to 1.
  const front = (u: number, v: number): Point => [101 + 104 * u, 263 + 9 * u - v * (197 + 22 * u)];
  const side = (u: number, v: number): Point => [205 + 34 * u, 272 - 19 * u - v * (219 - 34 * u)];
  const part = (at: typeof front, [a, b]: Point, [low, high]: Point, color: string) => fill(brush, [at(a, low), at(b, low), at(b, high), at(a, high)], color);
  part(front, [-0.08, 1.04], [-0.035, 1.035], css(INK));
  part(side, [0, 1.16], [-0.035, 1.035], css(INK));
  part(side, [0.1, 0.94], [0.01, 0.99], grey(116));
  for (let i = 0; i < 9; i++) part(side, [0.3, 0.76], [0.14 + i * 0.08, 0.17 + i * 0.08], css(INK));
  part(front, [0, 1], [0, 1], css(PAPER));
  part(front, [0.08, 0.92], [0.03, 0.975], css(INK));
  for (let unit = 0; unit < 8; unit++) {
    const low = 0.055 + unit * 0.1145;
    // One of them was pulled out.
    if (unit === 3) continue;
    part(front, [0.12, 0.88], [low, low + 0.088], unit % 3 === 1 ? grey(150) : css(PAPER));
    for (const u of [0.17, 0.26]) part(front, [u, u + 0.055], [low + 0.03, low + 0.06], css(INK));
    for (let k = 0; k < 5; k++) part(front, [0.42 + k * 0.086, 0.47 + k * 0.086], [low + 0.02, low + 0.068], css(INK));
  }
  for (const [wide, color] of [[15, css(INK)], [7, css(PAPER)]] as const) {
    stroke(brush, [front(0.3, 0.45), front(0.2, 0.36), front(0.5, 0.24), front(0.42, 0.05), front(-0.2, -0.02)], wide, color);
    stroke(brush, [front(0.62, 0.45), front(0.86, 0.34), front(0.7, 0.2), front(0.94, 0.02)], wide, color);
  }
}

export const PIECES: Record<string, Piece> = {
  /** Of a skill, without a picture. */
  frame: { width: SIZE, height: SIZE, scale: 0.45, paint: (brush) => brush.drawImage(frame(1.25), 0, 0) },
  /** Runs around the upper right of a portrait. */
  gauge: {
    width: 640, height: 640, scale: 0.6,
    paint: (brush) => {
      const [inner, outer, first, last] = [REACH + 58, REACH + 98, -0.11, 1.27];
      const each = (last - first) / 5;
      brush.fillStyle = css(PAPER);
      for (let i = 0; i < 5; i++) {
        const [a, b] = [first + i * each + 0.013, first + (i + 1) * each - 0.013];
        brush.beginPath();
        // Both ends of the whole are pointed.
        if (i === 0) brush.lineTo(...around(a - 0.055, (inner + outer) / 2 - 6));
        brush.arc(...MIDDLE, outer, a - Math.PI / 2, b - Math.PI / 2);
        if (i === 4) brush.lineTo(...around(b + 0.07, outer - 8));
        brush.arc(...MIDDLE, inner, b - Math.PI / 2, a - Math.PI / 2, true);
        brush.fill();
      }
    },
    wear: { eaten: 0.22, shift: 1.6, stains: 0.45 },
  },
  /** A scrap of paper for the name of a key. */
  paper: {
    width: 260, height: 200, scale: 0.6,
    paint: (brush) => {
      const torn: Point[] = [];
      const sides: [Point, Point][] = [[[20, 20], [240, 16]], [[240, 16], [242, 182]], [[242, 182], [18, 184]], [[18, 184], [20, 20]]];
      sides.forEach(([[ax, ay], [bx, by]], side) => {
        for (let i = 0; i < 22; i++) {
          const jag = (random(side * 50 + i) - 0.5) * 13 + (random(side * 9 + Math.floor(i / 4)) - 0.5) * 10;
          torn.push([ax + ((bx - ax) * i) / 22 + (side % 2 ? jag : 0), ay + ((by - ay) * i) / 22 + (side % 2 ? 0 : jag)]);
        }
      });
      brush.shadowColor = css(INK, 0.9);
      brush.shadowBlur = 12;
      fill(brush, torn, css(PAPER));
    },
    wear: { eaten: 0.12, shift: 1, stains: 0.16 },
  },
  /** Its right button is the one that counts. */
  mouse: {
    width: 200, height: 300, scale: 0.6,
    paint: (brush) => {
      const body = (by: number) => {
        brush.beginPath();
        brush.roundRect(22 - by, 22 - by, 156 + 2 * by, 256 + 2 * by, 78 + by);
      };
      body(8);
      brush.fillStyle = css(INK, 0.9);
      brush.fill();
      body(0);
      brush.fillStyle = css(PAPER);
      brush.fill();
      brush.save();
      brush.clip();
      brush.fillStyle = css(BLOOD);
      brush.fillRect(100, 0, 100, 138);
      brush.fillStyle = css(INK);
      brush.fillRect(95, 0, 10, 138);
      brush.fillRect(0, 133, 200, 10);
      brush.restore();
      brush.beginPath();
      brush.roundRect(84, 56, 32, 54, 16);
      brush.fillStyle = css(INK);
      brush.fill();
      brush.beginPath();
      brush.roundRect(92, 64, 16, 38, 8);
      brush.fillStyle = css(PAPER);
      brush.fill();
    },
    wear: { eaten: 0.16, shift: 1.2, stains: 0.25 },
  },
  /** A drive that somebody carries, with its plug up. */
  usb: {
    width: 220, height: 320, scale: 0.4,
    paint: (brush) => {
      brush.translate(110, 160);
      brush.rotate(0.3);
      const block = (x: number, y: number, w: number, h: number, round: number, color: Color) => {
        brush.beginPath();
        brush.roundRect(x, y, w, h, round);
        brush.fillStyle = css(color);
        brush.fill();
      };
      // Black behind all of it, so that it can be seen in front of anything.
      block(-60, -40, 120, 176, 30, INK);
      block(-45, -130, 90, 104, 12, INK);
      block(-34, -119, 68, 90, 5, PAPER);
      for (const x of [-21, 5]) block(x, -98, 16, 20, 2, INK);
      block(-48, -28, 96, 152, 22, PAPER);
      block(-24, 4, 48, 11, 5, INK);
      for (const y of [44, 64, 84]) block(-30, y, 60, 7, 3, INK);
    },
    wear: { eaten: 0.14, shift: 1.2, stains: 0.2 },
  },
  /** A cable that somebody carries, wound up. */
  lan: {
    width: 300, height: 320, scale: 0.4,
    paint: (brush) => {
      const middle: Point = [150, 178];
      const turn = (from: number, length: number, radius: number): Point[] =>
        Array.from({ length: 13 }, (_, i) => {
          const angle = from + (length * i) / 12;
          const r = radius + 6 * Math.sin(i * 1.7 + from * 3);
          return [middle[0] + Math.cos(angle) * r * 1.12, middle[1] + Math.sin(angle) * r * 0.92];
        });
      const turns = [turn(0.3, 5.4, 92), turn(2.4, 5.2, 78), turn(4.2, 5.4, 104)];
      const end: Point[] = [[232, 128], [240, 96], [214, 74], [176, 62]];
      for (const [wide, color] of [[42, INK], [21, CABLE]] as const) for (const way of [...turns, end]) stroke(brush, way, wide, css(color));
      // Its plug, with the gold in it.
      brush.translate(146, 54);
      brush.rotate(-0.22);
      for (const [by, color] of [[9, INK], [0, PAPER]] as const) {
        brush.beginPath();
        brush.roundRect(-42 - by, -25 - by, 84 + 2 * by, 50 + 2 * by, 7);
        brush.fillStyle = css(color);
        brush.fill();
      }
      brush.fillStyle = css(INK);
      for (let i = 0; i < 5; i++) brush.fillRect(-34, -18 + i * 8, 26, 4);
    },
    wear: { eaten: 0.16, shift: 1.6, stains: 0.2 },
  },
  /** A server, and the cable that it is missing once it has its drive. */
  server: onPatch(rack),
  "server-lan": onPatch((brush) => {
    brush.translate(35, 14);
    brush.scale(0.86, 0.86);
    brush.filter = "grayscale(1) brightness(1.8)";
    PIECES["lan"]!.paint(brush);
  }),
  /** The switch of a server, in front of how many of them run. */
  switch: {
    width: 220, height: 220, scale: 0.4,
    paint: (brush) => {
      const arc = (radius: number, wide: number, color: Color, open = 0) => {
        brush.beginPath();
        brush.arc(110, 110, radius, open - Math.PI / 2, 1.5 * Math.PI - open);
        brush.strokeStyle = css(color);
        brush.lineWidth = wide;
        brush.stroke();
      };
      brush.fillStyle = css(INK, 0.92);
      brush.beginPath();
      brush.arc(110, 110, 104, 0, 7);
      brush.fill();
      arc(88, 13, PAPER);
      arc(42, 14, PAPER, 0.62);
      stroke(brush, [[110, 48], [110, 78], [110, 112]], 17, css(PAPER));
    },
    wear: { eaten: 0.2, shift: 1.4, stains: 0.25 },
  },
  /** Black paint under everything that has to be read. */
  strip: {
    width: 1400, height: 200, scale: 0.6,
    paint(brush) {
      sweep(brush, this, INK);
    },
    wear: { eaten: 0.2, shift: 1.5, stains: 0 },
  },
  /** Over the head of whoever is ready, with a brush that was almost dry in the end. */
  check: {
    width: 320, height: 280, scale: 0.4,
    paint: (brush) => {
      for (let i = 0; i < 40; i++) {
        const r = (k: number) => random(i * 11 + k);
        const off = r(0) * 2 - 1;
        const at = ([x, y]: Point): Point => [x + off * 11, y + off * 13 + (r(1) - 0.5) * 5];
        const way = ([[36, 132], [80, 170], [122, 236], [176, 136], [296, 28]] as Point[]).map(at);
        stroke(brush, way, 9 + 13 * r(2), css(BLOOD), 0.03 + 0.05 * r(3), 1 - 0.3 * r(4) * Math.abs(off));
      }
    },
    wear: { eaten: 0.16, shift: 1.5, stains: 0.2 },
  },
  /** Runs down over a portrait. */
  blood: {
    width: 640, height: 720, scale: 0.4,
    paint: (brush) => {
      brush.fillStyle = css(BLOOD);
      brush.fillRect(0, 0, 640, 600);
      for (let i = 0; i < 30; i++) {
        const x = 8 + i * 21.5 + (random(i) - 0.5) * 14;
        const long = 12 + 96 * random(i + 60) ** 2.4;
        const wide = 9 + 15 * random(i + 90);
        fill(brush, [[x - wide * 1.5, 590], [x - wide / 2, 604 + long * 0.4], [x - wide * 0.42, 600 + long], [x + wide * 0.42, 600 + long], [x + wide / 2, 604 + long * 0.4], [x + wide * 1.5, 590]], css(BLOOD));
        brush.beginPath();
        brush.arc(x, 600 + long, wide * 0.5, 0, 7);
        brush.fill();
      }
    },
    wear: { eaten: 0.06, shift: 2, stains: 0.34 },
  },
  /** The light that goes out: a broken bulb inside of a cable. */
  power: {
    width: 640, height: 640, scale: 0.35,
    paint: (brush) => {
      const middle: Point = [320, 320];
      brush.fillStyle = css(INK, 0.95);
      brush.beginPath();
      brush.arc(...middle, 252, 0, 7);
      brush.fill();
      // The cable goes around more than once, and its ends stand out like thorns.
      const turn = (from: number, length: number, radius: number, drift: number): Point[] =>
        Array.from({ length: 13 }, (_, i) => {
          const angle = from + (length * i) / 12;
          const r = radius + drift * (i / 12) ** 3 + 5 * Math.sin(i * 2.1 + from);
          return [middle[0] + Math.cos(angle) * r, middle[1] + Math.sin(angle) * r];
        });
      for (const [from, length, drift, wide] of [[0, 3.4, 26, 20], [2.5, 3.2, 34, 18], [4.6, 3.1, 30, 20], [1.2, 2.4, 52, 12], [3.6, 2.1, 56, 11], [5.7, 2.2, 50, 12]] as const) {
        stroke(brush, turn(from, length, 250, drift), wide, css(CABLE));
      }
      const glass: Point[] = [[262, 402], [252, 352], [214, 306], [202, 250], [216, 200], [238, 176], [262, 196], [276, 158], [300, 192], [330, 150], [344, 186], [376, 160], [402, 190], [432, 224], [438, 262], [424, 308], [388, 352], [378, 402]];
      fill(brush, glass, css(PAPER));
      fill(brush, glass.map(([x, y]) => [320 + (x - 320) * 0.87, 292 + (y - 292) * 0.86] as Point), css(INK));
      for (const crack of [[[238, 184], [268, 236], [252, 278]], [[402, 194], [372, 232], [392, 280]], [[268, 236], [292, 250], [300, 274]]] as Point[][]) stroke(brush, crack, 10, css(PAPER));
      // What is left of the wire in it.
      for (const wire of [[[296, 402], [290, 344], [270, 306]], [[344, 402], [350, 344], [372, 306]], [[270, 306], [286, 286], [300, 312]]] as Point[][]) stroke(brush, wire, 11, css(PAPER));
      for (const [i, half] of [60, 58, 54, 36].entries()) {
        brush.beginPath();
        brush.roundRect(320 - half, 410 + i * 28, half * 2, 20, 9);
        brush.fillStyle = css(PAPER);
        brush.fill();
      }
      // Glass that flew off.
      for (const [x, y] of [[196, 160], [268, 120], [352, 112], [430, 150], [462, 196]] as const) {
        const r = (k: number) => 9 + 12 * random(x + k);
        fill(brush, [[x - r(1), y], [x, y - r(2)], [x + r(3), y + r(4) * 0.5]], css(PAPER));
      }
    },
    wear: { eaten: 0.24, shift: 2, stains: 0.2 },
  },
};
