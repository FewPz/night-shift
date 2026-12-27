// Exact triangles for things that are made of rings, such as the walls of a case or a plug: every ring is joined with the next one.
import { add, dot, scale, unit, type Vec2, type Vec3 } from "../../../../apps/web/src/game/building/mesh";
import type { Shaped } from "../solid";
import { filled } from "./outline";
import type { Outline } from "./size";

/** Triangles around a corner, if nothing else is said. */
const BEND = 4;

/** One ring: an outline that is `out` wider on all sides, at some height. */
export interface Ring {
  outline: Outline;
  out: number;
  y: number;
  /** What leads up to it is only the round edge between its neighbours, and takes its light from them. */
  bevel?: boolean;
}
interface Corner {
  at: Vec3;
  /** Which way is out, seen from above. */
  way: Vec3;
}
function corners({ outline: { wide, front, back, corner, x = 0 }, out, y }: Ring, bend: number): Corner[] {
  return ([[1, 1], [-1, 1], [-1, -1], [1, -1]] as const).flatMap(([sideX, sideZ], quarter) => Array.from({ length: bend + 1 }, (_, i): Corner => {
    const angle = ((quarter + i / bend) * Math.PI) / 2;
    const way: Vec3 = [Math.cos(angle), 0, Math.sin(angle)];
    return { way, at: add([x + sideX * (wide - corner), y, sideZ > 0 ? back - corner : front + corner], way, corner + out) };
  }));
}

export class Skin {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly index: number[] = [];

  private corner(at: Vec3, facing: Vec3): number {
    this.position.push(...at);
    return this.normal.push(...facing) / 3 - 1;
  }

  /** Joins rings one after another. Whoever walks along them has the outside on his right. `ends` are what lies before the first and after the last. */
  loft(rings: readonly Ring[], bend = BEND, ends: readonly [before?: Vec3 | undefined, after?: Vec3 | undefined] = []): this {
    const all = rings.map((ring) => corners(ring, bend));
    const count = all[0]!.length;
    /** Which way the strip that leads up to a ring faces. */
    const facing = (ring: number, i: number): Vec3 => {
      const [from, to] = [all[ring - 1]![i]!, all[ring]![i]!];
      const along = add(to.at, from.at, -1);
      return unit(add(scale(to.way, along[1]), [0, 1, 0], -dot(along, to.way)));
    };
    for (let ring = 1; ring < rings.length; ring++) {
      const soft = rings[ring]!.bevel;
      /** At a ring, a round edge faces halfway to a round neighbour, and just like a flat one. */
      const end = (other: number, outside: Vec3 | undefined, i: number): Vec3 => {
        if (!soft) return facing(ring, i);
        if (other < 1 || other >= rings.length) return outside ?? facing(ring, i);
        return rings[other]!.bevel ? unit(add(facing(ring, i), facing(other, i))) : facing(other, i);
      };
      const lower = all[ring - 1]!.map(({ at }, i) => this.corner(at, end(ring - 1, ends[0], i)));
      const upper = all[ring]!.map(({ at }, i) => this.corner(at, end(ring + 1, ends[1], i)));
      for (let i = 0; i < count; i++) {
        const next = (i + 1) % count;
        this.index.push(lower[i]!, upper[i]!, lower[next]!, lower[next]!, upper[i]!, upper[next]!);
      }
    }
    return this;
  }

  /** Closes a ring, but not where others lie in it. */
  cover(rings: readonly Ring[], up: 1 | -1, bends: readonly number[] = []): this {
    const loops = rings.map((ring, i) => corners(ring, bends[i] ?? BEND));
    const numbers = loops.flat().map(({ at }) => this.corner(at, [0, up, 0]));
    const index = filled(loops.map((loop) => loop.map(({ at: [x, , z] }): Vec2 => [x, z])));
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [numbers[index[i]!]!, numbers[index[i + 1]!]!, numbers[index[i + 2]!]!];
      this.index.push(a, ...(up > 0 ? [c, b] : [b, c]));
    }
    return this;
  }

  /** A closed rod from side to side, for the hinges. */
  rod(from: number, to: number, { y, z, radius }: { y: number; z: number; radius: number }, sides = 8): this {
    const ways = Array.from({ length: sides }, (_, i): Vec3 => [0, Math.cos((i / sides) * 2 * Math.PI), Math.sin((i / sides) * 2 * Math.PI)]);
    const [low, high] = [from, to].map((x) => ways.map((way) => this.corner(add([x, y, z], way, radius), way))) as [number[], number[]];
    ways.forEach((_, i) => {
      const next = (i + 1) % sides;
      this.index.push(low[i]!, low[next]!, high[i]!, high[i]!, low[next]!, high[next]!);
      if (i > 0 && i < sides - 1) this.index.push(low[0]!, low[next]!, low[i]!, high[0]!, high[i]!, high[next]!);
    });
    return this;
  }

  get shaped(): Shaped {
    return { position: Float32Array.from(this.position), normal: Float32Array.from(this.normal), index: Uint32Array.from(this.index) };
  }
}

/** Lays something down that was made upright: what was its top points to +z then, and its front points up. */
export function lyingDown({ position, normal, index }: Shaped): Shaped {
  const laid = (list: Float32Array) => list.map((_, i) => (i % 3 === 0 ? list[i]! : i % 3 === 1 ? -list[i + 1]! : list[i - 1]!));
  return { position: laid(position), normal: laid(normal), index };
}
