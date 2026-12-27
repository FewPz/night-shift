// Thin lines that follow the skin: veins that branch, blood that ran down, and scratches.
import { add, cross, dot, scale, subtract, unit, type Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { noise } from "../../noise";
import { type Distance, outwards } from "../solid";

/** Points on the skin, and half the width of the line there. */
export interface Strand { points: readonly Vec3[]; thick: readonly number[] }
interface Way {
  from: Vec3;
  /** Where it wants to go. */
  way: Vec3;
  long: number;
  /** Half its width at the start and at the end. */
  thick: readonly [number, number];
  /** How much it turns to the sides: 0 is straight. */
  winding: number;
  seed: number;
}

/** Metres between two points. */
const PACE = 0.0025;
const onto = (shape: Distance, at: Vec3): Vec3 => [0, 1, 2].reduce<Vec3>((now) => add(now, outwards(shape, ...now), -shape(...now)), at);

/** Walks over the skin. */
export function walk(shape: Distance, { from, way, long, thick, winding, seed }: Way): Strand {
  const steps = Math.max(2, Math.round(long / PACE));
  const points = [onto(shape, from)];
  let heading = unit(way);
  while (points.length <= steps) {
    const at = points.at(-1)!;
    const out = outwards(shape, ...at);
    const flat = unit(subtract(heading, scale(out, dot(heading, out))));
    const turn = (noise(points.length * 0.31, seed * 3.7, 311) - 0.5) * winding;
    heading = unit(add(add(flat, cross(out, flat), turn), way, 0.1));
    points.push(onto(shape, add(at, heading, PACE)));
  }
  return { points, thick: points.map((_, i) => thick[0] + ((thick[1] - thick[0]) * i) / steps) };
}

/** A vein with everything that it branches into. */
export function branching(shape: Distance, way: Way, turns = 3): Strand[] {
  const own = walk(shape, way);
  if (turns === 0) return [own];
  const branches = [0.24, 0.5, 0.74].flatMap((share, k) => {
    const chance = noise(way.seed * 5.3 + k * 11.7, k * 3.1, 317);
    if (chance < 0.38) return [];
    const i = Math.floor(share * (own.points.length - 2));
    const [at, next] = [own.points[i]!, own.points[i + 1]!];
    const ahead = unit(subtract(next, at));
    const aside = cross(outwards(shape, ...at), ahead);
    // They leave to both sides in turn.
    const angle = (k % 2 === Math.floor(way.seed) % 2 ? 1 : -1) * (0.45 + 0.5 * chance);
    return branching(shape, {
      from: at, way: add(scale(ahead, Math.cos(angle)), aside, Math.sin(angle)), long: way.long * (0.3 + 0.4 * chance),
      thick: [own.thick[i]! * 0.72, own.thick[i]! * 0.3], winding: way.winding * 1.15, seed: way.seed + 1.9 + k * 2.3,
    }, turns - 1);
  });
  return [own, ...branches];
}

const CELL = 0.008;
const OFFSET = 512;
const NUMBERS = 9;
/** How deep a place lies inside of the lines: less than nothing beside them, and never less than -`reach`. */
export function insideOf(strands: readonly Strand[], reach: number): Distance {
  const cells = new Map<number, number[]>();
  // Start, way, thickness and size of every piece in one long list, because they are asked for at every pixel.
  const pieces: number[] = [];
  for (const { points, thick } of strands) {
    for (let i = 1; i < points.length; i++) {
      const [a, b, ra, rb] = [points[i - 1]!, points[i]!, thick[i - 1]!, thick[i]!];
      const way = subtract(b, a);
      const number = pieces.push(...a, ...way, ra, rb - ra, 1 / (dot(way, way) + 1e-12)) - NUMBERS;
      const far = reach + Math.max(ra, rb);
      const [low, high] = [0, 1, 2].reduce<[number[], number[]]>(([least, most], k) => [
        [...least, Math.floor((Math.min(a[k]!, b[k]!) - far) / CELL) + OFFSET], [...most, Math.floor((Math.max(a[k]!, b[k]!) + far) / CELL) + OFFSET],
      ], [[], []]);
      for (let z = low[2]!; z <= high[2]!; z++) for (let y = low[1]!; y <= high[1]!; y++) for (let x = low[0]!; x <= high[0]!; x++) {
        const key = (z * 1024 + y) * 1024 + x;
        const cell = cells.get(key);
        if (cell) cell.push(number);
        else cells.set(key, [number]);
      }
    }
  }
  const list = Float64Array.from(pieces);
  return (x, y, z) => {
    const cell = cells.get(((Math.floor(z / CELL) + OFFSET) * 1024 + Math.floor(y / CELL) + OFFSET) * 1024 + Math.floor(x / CELL) + OFFSET);
    if (!cell) return -reach;
    let deep = -reach;
    for (let n = 0; n < cell.length; n++) {
      const i = cell[n]!;
      const px = x - list[i]!;
      const py = y - list[i + 1]!;
      const pz = z - list[i + 2]!;
      const lx = list[i + 3]!;
      const ly = list[i + 4]!;
      const lz = list[i + 5]!;
      const t = Math.min(1, Math.max(0, (px * lx + py * ly + pz * lz) * list[i + 8]!));
      const dx = px - lx * t;
      const dy = py - ly * t;
      const dz = pz - lz * t;
      deep = Math.max(deep, list[i + 6]! + list[i + 7]! * t - Math.sqrt(dx * dx + dy * dy + dz * dz));
    }
    return deep;
  };
}
