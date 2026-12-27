import type { Finish } from "./finishes";
import { add, type Corner, cross, dot, type MeshWriter, steps, subtract, unit, type Vec3 } from "./mesh";

// The simple solids that everything in the building is put together from.

const AXES: readonly Vec3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

/** Texture position on a face that looks along `axis`, so that grain and joints stand upright. */
function flat(at: Vec3, axis: number): [number, number] {
  if (axis === 0) return [at[2], -at[1]];
  if (axis === 1) return [at[0], at[2]];
  return [at[0], -at[1]];
}

export type Side = "left" | "right" | "bottom" | "top" | "back" | "front";
const SIDES: readonly Side[] = ["left", "right", "bottom", "top", "back", "front"];

interface BoxOptions {
  soft?: number;
  skip?: readonly Side[];
  /** Large sides are cut into squares of this size, because light is stored at their corners. */
  step?: number;
}

/**
 * A box between two corners. `soft` rounds its edges by that many metres, which catches the
 * light the way real edges do. `skip` leaves out sides that nobody can see.
 */
export function box(
  mesh: MeshWriter,
  finish: Finish,
  min: Vec3,
  max: Vec3,
  { soft = 0, skip = [], step = 0.9 }: BoxOptions = {},
): void {
  const corners: Corner[] = [];
  const triangles: number[] = [];
  const r = Math.min(soft, ...[0, 1, 2].map((k) => (max[k]! - min[k]!) * 0.49));
  // Four corners per side, pulled in from the edges by the rounding.
  const found: number[][] = SIDES.map((side, i) => {
    const axis = i >> 1;
    const outwards = i % 2 === 0 ? -1 : 1;
    if (skip.includes(side)) return [];
    const [p, q] = [(axis + 1) % 3, (axis + 2) % 3];
    const start = corners.length;
    for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) {
      const at: [number, number, number] = [0, 0, 0];
      at[axis] = outwards > 0 ? max[axis]! : min[axis]!;
      at[p] = a ? max[p]! - r : min[p]! + r;
      at[q] = b ? max[q]! - r : min[q]! + r;
      const normal: [number, number, number] = [0, 0, 0];
      normal[axis] = outwards;
      corners.push({ at, normal, uv: flat(at, axis) });
    }
    const [w, h] = [max[p]! - min[p]! - 2 * r, max[q]! - min[q]! - 2 * r];
    if (w <= step && h <= step) {
      triangles.push(start, start + 1, start + 2, start, start + 2, start + 3);
    } else {
      const { at, normal } = corners[start]!;
      const [us, vs] = [steps(w, step), steps(h, step)];
      const first = corners.length;
      vs.forEach((b, j) => {
        us.forEach((a, i) => {
          const point: [number, number, number] = [...at];
          point[p] = at[p]! + a;
          point[q] = at[q]! + b;
          corners.push({ at: point, normal, uv: flat(point, axis) });
          const here = first + j * us.length + i;
          if (i > 0 && j > 0) triangles.push(here, here - 1, here - 1 - us.length, here, here - 1 - us.length, here - us.length);
        });
      });
    }
    return [start, start + 1, start + 2, start + 3];
  });

  if (r > 0) {
    // Looks up the corner of a side that lies at the given end of every axis.
    const at = (side: number, ends: readonly number[]) => {
      const axis = side >> 1;
      const list = found[side]!;
      if (list.length === 0) return -1;
      const a = ends[(axis + 1) % 3]!;
      const b = ends[(axis + 2) % 3]!;
      return list[a ? (b ? 2 : 1) : b ? 3 : 0]!;
    };
    const join = (...points: number[]) => {
      if (points.includes(-1)) return;
      for (let i = 2; i < points.length; i++) triangles.push(points[0]!, points[i - 1]!, points[i]!);
    };
    for (let axis = 0; axis < 3; axis++) {
      const [p, q] = [(axis + 1) % 3, (axis + 2) % 3];
      for (const a of [0, 1]) {
        for (const b of [0, 1]) {
          const ends = (end: number) => {
            const all = [0, 0, 0];
            all[axis] = end;
            all[p] = a;
            all[q] = b;
            return all;
          };
          join(at(p * 2 + a, ends(0)), at(p * 2 + a, ends(1)), at(q * 2 + b, ends(1)), at(q * 2 + b, ends(0)));
        }
      }
    }
    for (let i = 0; i < 8; i++) {
      const ends = [i & 1, (i >> 1) & 1, i >> 2];
      join(at(ends[0]!, ends), at(2 + ends[1]!, ends), at(4 + ends[2]!, ends));
    }
  }
  mesh.shape(finish, corners, triangles);
}

/** A box given by its middle on the floor, its size and its height above the floor. */
export function block(
  mesh: MeshWriter,
  finish: Finish,
  [x, y, z]: Vec3,
  [w, h, d]: Vec3,
  options?: BoxOptions,
): void {
  box(mesh, finish, [x - w / 2, y, z - d / 2], [x + w / 2, y + h, z + d / 2], options);
}

/** Two directions at right angles to `along` and to each other. */
function across(along: Vec3): [Vec3, Vec3] {
  const steady = Math.abs(along[1]) < 0.9 ? AXES[1]! : AXES[0]!;
  const side = unit(cross(steady, along));
  return [side, cross(along, side)];
}

/** A round bar that follows a line of points, such as a handrail or the legs of a chair. */
export function tube(
  mesh: MeshWriter,
  finish: Finish,
  points: readonly Vec3[],
  radius: number,
  { sides = 8, caps = true }: { sides?: number; caps?: boolean } = {},
): void {
  const corners: Corner[] = [];
  const triangles: number[] = [];
  const directions = points.map((point, i) => {
    const before = i > 0 ? unit(subtract(point, points[i - 1]!)) : undefined;
    const after = i < points.length - 1 ? unit(subtract(points[i + 1]!, point)) : undefined;
    return unit(add(before ?? after!, after ?? before!));
  });
  let [side] = across(directions[0]!);
  let travelled = 0;
  points.forEach((point, i) => {
    const along = directions[i]!;
    // Carries the ring along without twisting it.
    side = unit(subtract(side, [along[0] * dot(side, along), along[1] * dot(side, along), along[2] * dot(side, along)]));
    const up = cross(along, side);
    if (i > 0) travelled += Math.hypot(...subtract(point, points[i - 1]!));
    // Wider in a bend, so that the bar keeps its thickness.
    const next = points[i + 1];
    const bend = next && i > 0 ? 1 / Math.max(0.5, dot(along, unit(subtract(next, point)))) : 1;
    for (let k = 0; k <= sides; k++) {
      const angle = (k / sides) * Math.PI * 2;
      const normal = add([side[0] * Math.cos(angle), side[1] * Math.cos(angle), side[2] * Math.cos(angle)], up, Math.sin(angle));
      corners.push({ at: add(point, normal, radius * bend), normal, uv: [travelled, angle * radius] });
      if (i > 0 && k > 0) {
        const at = corners.length - 1;
        const row = sides + 1;
        triangles.push(at, at - 1, at - row - 1, at, at - row - 1, at - row);
      }
    }
  });
  if (caps) {
    for (const end of [0, points.length - 1]) {
      const way = end === 0 ? -1 : 1;
      const normal = directions[end]!.map((value) => value * way) as unknown as Vec3;
      const start = corners.length;
      for (let k = 0; k < sides; k++) {
        const { at } = corners[end * (sides + 1) + k]!;
        corners.push({ at, normal, uv: [at[0], at[2]] });
        if (k > 1) triangles.push(start, start + k - 1, start + k);
      }
    }
  }
  mesh.shape(finish, corners, triangles);
}

/** Turns an outline of radius and height around an upright axis. Corners sharper than 40° stay sharp. */
export function lathe(
  mesh: MeshWriter,
  finish: Finish,
  outline: readonly (readonly [radius: number, y: number])[],
  { at = [0, 0, 0], sides = 20 }: { at?: Vec3; sides?: number } = {},
): void {
  const corners: Corner[] = [];
  const triangles: number[] = [];
  const slopes = outline.slice(1).map(([r, y], i) => {
    const [r0, y0] = outline[i]!;
    const length = Math.hypot(r - r0, y - y0) || 1;
    return [(y - y0) / length, -(r - r0) / length] as const;
  });
  let travelled = 0;
  const ring = (radius: number, y: number, [out, up]: readonly [number, number]) => {
    const first = corners.length;
    for (let k = 0; k <= sides; k++) {
      const angle = (k / sides) * Math.PI * 2;
      const [c, s] = [Math.cos(angle), Math.sin(angle)];
      corners.push({
        at: [at[0] + c * radius, at[1] + y, at[2] + s * radius],
        normal: unit([c * out, up, s * out]),
        uv: [angle * Math.max(radius, 0.05), travelled],
      });
    }
    return first;
  };
  slopes.forEach((slope, i) => {
    const [r0, y0] = outline[i]!;
    const [r1, y1] = outline[i + 1]!;
    const blend = (other: readonly [number, number] | undefined) => {
      if (!other || slope[0] * other[0] + slope[1] * other[1] < 0.77) return slope;
      const sum = [slope[0] + other[0], slope[1] + other[1]] as const;
      const length = Math.hypot(...sum);
      return [sum[0] / length, sum[1] / length] as const;
    };
    const low = ring(r0, y0, blend(slopes[i - 1]));
    travelled += Math.hypot(r1 - r0, y1 - y0);
    const high = ring(r1, y1, blend(slopes[i + 1]));
    for (let k = 0; k < sides; k++) {
      if (r0 > 0) triangles.push(low + k, low + k + 1, high + k);
      if (r1 > 0) triangles.push(high + k, low + k + 1, high + k + 1);
    }
  });
  mesh.shape(finish, corners, triangles);
}

/** An upright cylinder with closed ends. */
export function cylinder(mesh: MeshWriter, finish: Finish, at: Vec3, radius: number, height: number, sides = 16): void {
  lathe(mesh, finish, [[0, 0], [radius, 0], [radius, height], [0, height]], { at, sides });
}

/**
 * An upholstered block: rounded all over and bulging a little in the middle of its sides,
 * more at the top.
 */
export function cushion(
  mesh: MeshWriter,
  finish: Finish,
  min: Vec3,
  max: Vec3,
  { round = 0.05, puff = 0.012, steps = 6 }: { round?: number; puff?: number; steps?: number } = {},
): void {
  const middle = [0, 1, 2].map((k) => (min[k]! + max[k]!) / 2);
  const half = [0, 1, 2].map((k) => (max[k]! - min[k]!) / 2);
  const r = Math.min(round, ...half);
  // Closer together near the edges, where the surface bends.
  const lines = (size: number) => {
    const inner = Math.max(0, size - r);
    const list = [-size, -size + r * 0.3, -size + r * 0.7];
    for (let i = 0; i <= steps; i++) list.push(-inner + (2 * inner * i) / steps);
    return [...list, size - r * 0.7, size - r * 0.3, size];
  };
  for (let side = 0; side < 6; side++) {
    const axis = side >> 1;
    const way = side % 2 === 0 ? -1 : 1;
    const [p, q] = [(axis + 1) % 3, (axis + 2) % 3];
    const [us, vs] = [lines(half[p]!), lines(half[q]!)];
    const corners: Corner[] = [];
    const triangles: number[] = [];
    us.forEach((u, i) => {
      vs.forEach((v, j) => {
        const raw = [0, 0, 0];
        raw[axis] = way * half[axis]!;
        raw[p] = u;
        raw[q] = v;
        // Nearest point of the box that is smaller by the rounding, then outwards again.
        const inner = raw.map((value, k) => Math.max(-half[k]! + r, Math.min(half[k]! - r, value)));
        const normal = unit([raw[0]! - inner[0]!, raw[1]! - inner[1]!, raw[2]! - inner[2]!]);
        const bulge = (1 - (u / half[p]!) ** 2) * (1 - (v / half[q]!) ** 2) * puff * (axis === 1 && way > 0 ? 1.6 : 1);
        const at = [0, 1, 2].map((k) => middle[k]! + inner[k]! + normal[k]! * (r + bulge)) as unknown as Vec3;
        const lean: [number, number, number] = [...normal];
        lean[p] = lean[p]! + (2 * u * (1 - (v / half[q]!) ** 2) * puff) / half[p]! ** 2;
        lean[q] = lean[q]! + (2 * v * (1 - (u / half[p]!) ** 2) * puff) / half[q]! ** 2;
        corners.push({ at, normal: unit(lean), uv: flat(at, axis) });
        if (i > 0 && j > 0) {
          const here = corners.length - 1;
          const row = vs.length;
          triangles.push(here, here - 1, here - row - 1, here, here - row - 1, here - row);
        }
      });
    });
    mesh.shape(finish, corners, triangles);
  }
}

/** A sheet with a thickness that is bent along a line, such as the shell of a chair. */
export function shell(
  mesh: MeshWriter,
  finish: Finish,
  /** The bent line, seen from the side: distance to the front and height. */
  line: readonly (readonly [z: number, y: number])[],
  width: number,
  thick: number,
  /** How far the sides curve towards the person sitting in it. */
  dish = 0,
): void {
  const across = 6;
  const corners: Corner[] = [];
  const triangles: number[] = [];
  const directions = line.map((_, i) => {
    const [z0, y0] = line[Math.max(0, i - 1)]!;
    const [z1, y1] = line[Math.min(line.length - 1, i + 1)]!;
    const length = Math.hypot(z1 - z0, y1 - y0) || 1;
    return [(z1 - z0) / length, (y1 - y0) / length] as const;
  });
  let travelled = 0;
  for (const face of [1, -1]) {
    const start = corners.length;
    travelled = 0;
    line.forEach(([z, y], i) => {
      const [dz, dy] = directions[i]!;
      if (i > 0) travelled += Math.hypot(z - line[i - 1]![0], y - line[i - 1]![1]);
      for (let k = 0; k <= across; k++) {
        const s = (k / across) * 2 - 1;
        const lift = dish * s * s + (face * thick) / 2;
        const lean = (-2 * dish * s) / (width / 2);
        corners.push({
          at: [(s * width) / 2, y + dz * -lift * -1, z + dy * -lift],
          normal: unit([lean * face, dz * face, -dy * face]),
          uv: [(s * width) / 2, travelled],
        });
        if (i > 0 && k > 0) {
          const here = corners.length - 1;
          const row = across + 1;
          triangles.push(here, here - 1, here - row - 1, here, here - row - 1, here - row);
        }
      }
    });
    if (face === 1) continue;
    // The rim that joins both faces.
    const row = across + 1;
    const count = line.length;
    const rim: number[] = [];
    for (let k = 0; k <= across; k++) rim.push(k);
    for (let i = 1; i < count; i++) rim.push(i * row + across);
    for (let k = across - 1; k >= 0; k--) rim.push((count - 1) * row + k);
    for (let i = count - 2; i >= 1; i--) rim.push(i * row);
    rim.forEach((index, i) => {
      const next = rim[(i + 1) % rim.length]!;
      const [a, b] = [corners[index]!.at, corners[next]!.at];
      const [c, d] = [corners[start + next]!.at, corners[start + index]!.at];
      const normal = unit(cross(subtract(b, a), subtract(d, a)));
      const outwards = dot(normal, subtract(a, [0, line[count >> 1]![1], line[count >> 1]![0]])) < 0 ? -1 : 1;
      const facing = normal.map((value) => value * outwards) as unknown as Vec3;
      const at = corners.length;
      for (const point of [a, b, c, d]) corners.push({ at: point, normal: facing, uv: [point[0], point[1]] });
      triangles.push(at, at + 1, at + 2, at, at + 2, at + 3);
    });
  }
  mesh.shape(finish, corners, triangles);
}
