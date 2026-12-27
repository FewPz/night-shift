// Cloth that is torn from its hem upwards into strips. Works for everything that hangs around something:
// a place on it is a turn around it, and a height in metres.
import { clamp, noise, step } from "../../noise";

/** A tear, and the strip that hangs between it and the next one. */
export interface Rag {
  /** Where the tear is at its top, and how high that is. */
  at: number;
  top: number;
  /** How far it has turned when it arrives at the lowest place. */
  lean: number;
  /** Half of what is missing there, in metres. */
  gap: number;
  /** How low the strip reaches at both of its sides. */
  low: readonly [number, number];
  /** How much is gone of its corners. */
  blunt: number;
  /** Cut by a tailor, and not torn. */
  straight?: boolean;
}
export const rag = (at: number, top: number, lean: number, gap: number, low: readonly [number, number], blunt: number, straight = false): Rag => ({ at, top, lean, gap, low, blunt, straight });

/** From a turn to another one, the short way. */
export const turnFrom = (from: number, to: number): number => to - from - Math.round(to - from);

export interface Rags {
  /** Above this it is whole. */
  highest: number;
  /** Metres to the nearest edge. Less than 0 where the cloth is gone. */
  left: (u: number, y: number) => number;
  /** Which strip a place belongs to, how far across it is from 0 to 1, and how far below the top of its tear in metres. */
  strip: (u: number, y: number) => { number: number; across: number; below: number };
  /** Whether a tear runs between two places. */
  between: (u0: number, y0: number, u1: number, y1: number) => boolean;
}

/** `girth` is how many metres one turn is, and below `lowest` nothing is left. */
export function rags(list: readonly Rag[], girth: number, lowest: number): Rags {
  const highest = Math.max(...list.map(({ top }) => top));
  // Where every tear runs, looked up instead of worked out again for every thread.
  const steps = 512;
  const table = list.map(({ at, top, lean, straight }) => Float64Array.from({ length: steps + 2 }, (_, i) => {
    const y = Math.min(top, lowest + ((highest - lowest) * i) / steps);
    return straight ? at : at + (lean * (top - y)) / (top - lowest) + (0.0072 * (noise(y * 21, at * 900, 3) - 0.5) + 0.0042 * (noise(y * 70, at * 900, 4) - 0.5)) / girth;
  }));
  const runs = (tear: number, y: number): number => {
    const place = clamp((y - lowest) / (highest - lowest)) * steps;
    const i = Math.floor(place);
    const way = table[tear]!;
    return way[i]! + (way[i + 1]! - way[i]!) * (place - i);
  };
  /** No tear wanders further than this. */
  const near = Math.max(...list.map(({ lean, gap }) => Math.abs(lean) + gap / girth)) + 0.012 / girth;

  const strip = (u: number, y: number) => {
    // Only a tear close by has to be known exactly.
    const from = list.map(({ at }, i) => (u - (Math.abs(turnFrom(at, u)) < near ? runs(i, y) : at) + 2) % 1);
    const number = from.indexOf(Math.min(...from));
    const next = (number + 1) % list.length;
    const ahead = (runs(next, y) - u + 2) % 1;
    return { number, across: from[number]! / (from[number]! + ahead), below: Math.max(0, Math.min(list[number]!.top, list[next]!.top) - y) };
  };
  const left = (u: number, y: number) => {
    if (y > highest + 0.05) return 1;
    let room = 1;
    for (const [i, tear] of list.entries()) {
      if (Math.abs(turnFrom(tear.at, u)) > near + 0.03 / girth) continue;
      const across = Math.abs(turnFrom(runs(i, y), u)) * girth;
      const below = tear.top - y;
      // Two threads are missing even where it only just begins.
      const gap = 0.0033 * clamp(below / 0.012) ** 0.5 + tear.gap * Math.max(0, below / (tear.top - lowest)) ** 0.8;
      room = Math.min(room, below > 0 ? across - gap : Math.hypot(across, below));
    }
    if (room < -0.01) return room;
    const { number, across } = strip(u, y);
    const { low, blunt } = list[number]!;
    const frayed = 0.016 * (noise(u * girth * 80, number, 5) - 0.5) + 0.009 * (noise(u * girth * 215, number, 6) - 0.5);
    return Math.min(room, y - (low[0] + (low[1] - low[0]) * across + blunt * Math.abs(2 * across - 1) ** 1.6 + frayed));
  };
  return {
    highest, left, strip,
    between: (u0, y0, u1, y1) => Math.min(y0, y1) < highest && list.some(({ at, top }, i) =>
      Math.max(y0, y1) < top && Math.abs(turnFrom(at, u0)) < near + Math.abs(turnFrom(u0, u1))
      && turnFrom(runs(i, y0), u0) >= 0 !== turnFrom(runs(i, y1), u1) >= 0),
  };
}

/** No strip hangs like the one beside it: some turn, and some drift away. Returns a share of its weight, outwards and to the side. */
export function drift({ strip }: Rags, u: number, y: number): readonly [out: number, aside: number] {
  const { number, across, below } = strip(u, y);
  const [out, aside, twist] = [11, 12, 13].map((seed) => (noise(number * 3.7, 1, seed) - 0.5) * 2) as [number, number, number];
  const loose = step(0, 0.2, below);
  return [loose * (0.16 * out + 0.3 * twist * (across - 0.5)), loose * 0.1 * aside];
}
