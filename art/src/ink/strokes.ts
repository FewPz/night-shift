// Strokes of a brush: hair that falls in strands, and lines that begin and end thin.

export type Point = readonly [x: number, y: number];

/** Where a soft curve through some points is, with `t` from 0 to 1. */
function along(points: readonly Point[], t: number): Point {
  const last = points.length - 1;
  const at = Math.min(last - 1e-6, Math.max(0, t * last));
  const i = Math.floor(at);
  const u = at - i;
  const [a, b, c, d] = [points[Math.max(0, i - 1)]!, points[i]!, points[Math.min(last, i + 1)]!, points[Math.min(last, i + 2)]!];
  const mix = (k: 0 | 1) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u ** 3);
  return [mix(0), mix(1)];
}

/** Looks random from 0 to 1, but is always the same. */
export const random = (n: number): number => {
  const value = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
};

/** One stroke that is `wide` in the middle, from one part of a curve to another. */
export function stroke(brush: CanvasRenderingContext2D, points: readonly Point[], wide: number, color: string, from = 0, to = 1): void {
  const [left, right]: [Point[], Point[]] = [[], []];
  const pieces = 22;
  for (let i = 0; i <= pieces; i++) {
    const t = from + ((to - from) * i) / pieces;
    const [[x, y], [nx, ny]] = [along(points, t), along(points, t + 0.01)];
    const long = Math.hypot(nx - x, ny - y) || 1;
    const half = (wide / 2) * Math.sin(Math.PI * Math.min(1, 0.06 + (0.94 * i) / pieces)) ** 0.6;
    left.push([x - ((ny - y) / long) * half, y + ((nx - x) / long) * half]);
    right.push([x + ((ny - y) / long) * half, y - ((nx - x) / long) * half]);
  }
  fill(brush, [...left, ...right.reverse()], color);
}

export function fill(brush: CanvasRenderingContext2D, points: readonly Point[], color: string): void {
  brush.fillStyle = color;
  brush.beginPath();
  points.forEach(([x, y], i) => brush[i ? "lineTo" : "moveTo"](x, y));
  brush.fill();
}

interface Hair {
  base: string;
  /** Lines between the strands, how many there are, how wide, and between which parts of the way they lie. */
  line: string;
  count: number;
  wide?: number;
  from?: number;
  to?: number;
  /** How far single strands leave the others at their tips, in pixels. */
  loose?: number;
  seed?: number;
}
/** Hair between two strands that lead it. All of it goes the same way, a little more of one or of the other. */
export function hair(brush: CanvasRenderingContext2D, one: readonly Point[], other: readonly Point[], { base, line, count, wide = 4, from = 0, to = 1, loose = 10, seed = 1 }: Hair): void {
  const between = (t: number, tip = 0): Point[] =>
    one.map(([x, y], i) => {
      const [u, v] = other[i]!;
      const out = (i / (one.length - 1)) ** 2 * tip;
      return [x + (u - x) * t + out, y + (v - y) * t + Math.abs(out) * 0.4];
    });
  const strands = 16;
  // Ragged at the tips, because every strand has a length of its own.
  for (let i = 0; i <= strands; i++) {
    const [a, b] = [between(i / (strands + 1)), between((i + 1.25) / (strands + 1))];
    const end = 0.9 + 0.1 * random(seed * 31 + i);
    const side = (points: readonly Point[]) => Array.from({ length: 18 }, (_, k) => along(points, (k / 17) * end));
    const tip = along(between((i + 0.6) / (strands + 1)), 1);
    fill(brush, [...side(a), tip, ...side(b).reverse()], base);
  }
  for (let i = 0; i < count; i++) {
    const r = (k: number) => random(seed * 97 + i * 5 + k);
    const begin = from + (to - from) * 0.55 * r(1);
    stroke(brush, between((i + 0.2 + 0.6 * r(0)) / count, (r(2) - 0.5) * loose), wide * (0.55 + 0.9 * r(3)), line, begin, Math.min(1, begin + (to - from) * (0.35 + 0.6 * r(4))));
  }
}
