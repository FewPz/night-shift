// Turns a shape that is given as "how far is this point from its surface" into triangles, and
// takes away the triangles that nobody would miss.
import { dot, subtract, type Vec3 } from "../../../apps/web/src/game/building/mesh";

export type Distance = (x: number, y: number, z: number) => number;

export interface Solid {
  position: Float32Array;
  index: Uint32Array;
}
/** With the exact way out at every corner. */
export interface Shaped extends Solid {
  normal: Float32Array;
}

/** A shape in a box of space, what to look at it with, and how many triangles are left in the end. */
export interface Recipe {
  shape: Distance;
  low: Vec3;
  high: Vec3;
  /** Metres between two looks. */
  cell: number;
  triangles: number;
  /** Makes some places more important than others. */
  keep?: (x: number, y: number, z: number) => number;
}

/** Cuts a shape out of space. */
export function cutOut({ shape, low, high, cell, triangles, keep }: Recipe, quick: boolean): Shaped {
  const { position, index } = simplify(skin(shape, low, high, quick ? cell * 1.3 : cell), triangles, keep);
  const normal = new Float32Array(position.length);
  for (let i = 0; i < position.length; i += 3) normal.set(outwards(shape, position[i]!, position[i + 1]!, position[i + 2]!), i);
  return { position, normal, index };
}

/** Joins two shapes with a soft fillet of about `k`. */
export function blend(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - (h * h * h * k) / 6;
}
/** Takes `b` out of `a`, with a soft edge. */
export const carve = (a: number, b: number, k: number): number => -blend(-a, b, k);

// These run millions of times, so they do without taking lists apart.
const root = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z);

export const ball = (x: number, y: number, z: number, c: Vec3, r: number): number => root(x - c[0], y - c[1], z - c[2]) - r;

/** An egg with three radii. Good enough near its surface. */
export function egg(x: number, y: number, z: number, c: Vec3, r: Vec3): number {
  const px = (x - c[0]) / r[0];
  const py = (y - c[1]) / r[1];
  const pz = (z - c[2]) / r[2];
  const k0 = root(px, py, pz);
  const k1 = root(px / r[0], py / r[1], pz / r[2]);
  return k1 < 1e-9 ? -Math.min(r[0], r[1], r[2]) : (k0 * (k0 - 1)) / k1;
}
/** A block: its middle, half of its size, and how round its edges are. */
export function brick(x: number, y: number, z: number, c: Vec3, half: Vec3, round: number): number {
  const px = Math.abs(x - c[0]) - half[0] + round;
  const py = Math.abs(y - c[1]) - half[1] + round;
  const pz = Math.abs(z - c[2]) - half[2] + round;
  return root(Math.max(px, 0), Math.max(py, 0), Math.max(pz, 0)) + Math.min(0, Math.max(px, py, pz)) - round;
}
/** A line with a thickness that changes from one end to the other. */
export function limb(x: number, y: number, z: number, a: Vec3, b: Vec3, ra: number, rb: number): number {
  const lx = b[0] - a[0];
  const ly = b[1] - a[1];
  const lz = b[2] - a[2];
  const px = x - a[0];
  const py = y - a[1];
  const pz = z - a[2];
  const t = Math.min(1, Math.max(0, (px * lx + py * ly + pz * lz) / (lx * lx + ly * ly + lz * lz)));
  return root(px - lx * t, py - ly * t, pz - lz * t) - (ra + (rb - ra) * t);
}

/** The way out of a shape. */
export function outwards(shape: Distance, x: number, y: number, z: number, h = 0.0004): Vec3 {
  const [a, b, c] = [
    shape(x + h, y, z) - shape(x - h, y, z), shape(x, y + h, z) - shape(x, y - h, z), shape(x, y, z + h) - shape(x, y, z - h),
  ];
  const long = Math.hypot(a, b, c) || 1;
  return [a / long, b / long, c / long];
}

/** One corner for every cell that the surface passes through, joined with its neighbours. */
export function skin(shape: Distance, low: Vec3, high: Vec3, cell: number): Solid {
  const [nx, ny, nz] = [0, 1, 2].map((k) => Math.ceil((high[k]! - low[k]!) / cell) + 1) as [number, number, number];
  // Looks closely only where the surface can be.
  const values = new Float32Array(nx * ny * nz);
  const block = 5;
  const reach = Math.sqrt(3) * (block / 2) * cell * 1.6;
  for (let bz = 0; bz < nz; bz += block) {
    for (let by = 0; by < ny; by += block) {
      for (let bx = 0; bx < nx; bx += block) {
        const half = (block - 1) / 2;
        const far = shape(low[0] + (bx + half) * cell, low[1] + (by + half) * cell, low[2] + (bz + half) * cell);
        for (let k = bz; k < Math.min(nz, bz + block); k++) {
          for (let j = by; j < Math.min(ny, by + block); j++) {
            for (let n = bx; n < Math.min(nx, bx + block); n++) {
              values[(k * ny + j) * nx + n] = Math.abs(far) > reach ? far : shape(low[0] + n * cell, low[1] + j * cell, low[2] + k * cell);
            }
          }
        }
      }
    }
  }
  const strides = [1, nx, nx * ny] as const;
  const corner = new Int32Array(values.length).fill(-1);
  const position: number[] = [];
  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let n = 0; n < nx - 1; n++) {
        const i = k * strides[2] + j * strides[1] + n;
        let [x, y, z, count] = [0, 0, 0, 0];
        const slope: [number, number, number] = [0, 0, 0];
        for (let axis = 0; axis < 3; axis++) {
          for (let edge = 0; edge < 4; edge++) {
            const [p, q] = [edge & 1, edge >> 1];
            const from: [number, number, number] = axis === 0 ? [0, p, q] : axis === 1 ? [p, 0, q] : [p, q, 0];
            const a = values[i + from[0] * strides[0] + from[1] * strides[1] + from[2] * strides[2]]!;
            const b = values[i + from[0] * strides[0] + from[1] * strides[1] + from[2] * strides[2] + strides[axis]!]!;
            slope[axis] = slope[axis]! + b - a;
            if (a < 0 === b < 0) continue;
            const t = a / (a - b);
            from[axis] = t;
            x += from[0];
            y += from[1];
            z += from[2];
            count++;
          }
        }
        if (count === 0) continue;
        corner[i] = position.length / 3;
        // Slides onto the surface itself, which keeps edges crisp.
        let at: Vec3 = [low[0] + (n + x / count) * cell, low[1] + (j + y / count) * cell, low[2] + (k + z / count) * cell];
        const long = Math.hypot(...slope) || 1;
        for (let turn = 0; turn < 2; turn++) {
          const far = shape(...at) / long;
          at = [at[0] - slope[0] * far, at[1] - slope[1] * far, at[2] - slope[2] * far];
        }
        position.push(...at);
      }
    }
  }
  const index: number[] = [];
  for (let k = 1; k < nz - 1; k++) {
    for (let j = 1; j < ny - 1; j++) {
      for (let n = 1; n < nx - 1; n++) {
        const i = k * strides[2] + j * strides[1] + n;
        for (let axis = 0; axis < 3; axis++) {
          const inside = values[i]! < 0;
          if (inside === values[i + strides[axis]!]! < 0) continue;
          const [s, t] = [strides[(axis + 1) % 3]!, strides[(axis + 2) % 3]!];
          const [a, b, c, d] = [corner[i - s - t]!, corner[i - t]!, corner[i]!, corner[i - s]!];
          if (inside) index.push(a, b, c, a, c, d);
          else index.push(a, c, b, a, d, c);
        }
      }
    }
  }
  return outermost({ position: Float32Array.from(position), index: Uint32Array.from(index) });
}

/** Only the largest surface. Shapes that are put together can have hollows inside, which nobody sees. */
function outermost({ position, index }: Solid): Solid {
  const leader = Int32Array.from({ length: position.length / 3 }, (_, i) => i);
  const find = (i: number) => {
    let at = i;
    while (leader[at] !== at) at = leader[at] = leader[leader[at]!]!;
    return at;
  };
  for (let i = 0; i < index.length; i += 3) {
    leader[find(index[i + 1]!)] = find(index[i]!);
    leader[find(index[i + 2]!)] = find(index[i]!);
  }
  const sizes = new Map<number, number>();
  for (let i = 0; i < index.length; i += 3) sizes.set(find(index[i]!), (sizes.get(find(index[i]!)) ?? 0) + 1);
  const [largest] = [...sizes].sort((a, b) => b[1] - a[1])[0] ?? [0];
  const kept: number[] = [];
  for (let i = 0; i < index.length; i += 3) if (find(index[i]!) === largest) kept.push(index[i]!, index[i + 1]!, index[i + 2]!);
  return { position, index: Uint32Array.from(kept) };
}

/**
 * Pulls edges together, those first that change the shape the least, until so many triangles
 * are left. `keep` makes places more expensive, such as eyes and lips.
 */
export function simplify({ position, index }: Solid, triangles: number, keep: (x: number, y: number, z: number) => number = () => 1): Solid {
  const count = position.length / 3;
  const at = Float64Array.from(position);
  const faces: ([number, number, number] | undefined)[] = [];
  const around: Set<number>[] = Array.from({ length: count }, () => new Set());
  for (let i = 0; i < index.length; i += 3) {
    const face: [number, number, number] = [index[i]!, index[i + 1]!, index[i + 2]!];
    if (face[0] === face[1] || face[1] === face[2] || face[0] === face[2]) continue;
    for (const corner of face) around[corner]!.add(faces.length);
    faces.push(face);
  }
  const point = (i: number): Vec3 => [at[i * 3]!, at[i * 3 + 1]!, at[i * 3 + 2]!];
  const plane = (a: Vec3, b: Vec3, c: Vec3) => {
    const [ux, uy, uz, vx, vy, vz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2], c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n: Vec3 = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const area = Math.hypot(...n);
    return { n: (area > 0 ? [n[0] / area, n[1] / area, n[2] / area] : [0, 0, 0]) as Vec3, area };
  };
  // Squared distances from the planes around every corner, as ten numbers.
  const errors = new Float64Array(count * 10);
  for (const face of faces) {
    const [a, b, c] = face!.map(point) as [Vec3, Vec3, Vec3];
    const { n, area } = plane(a, b, c);
    const d = -dot(n, a);
    const weight = area * keep(...a);
    const terms = [n[0] * n[0], n[0] * n[1], n[0] * n[2], n[0] * d, n[1] * n[1], n[1] * n[2], n[1] * d, n[2] * n[2], n[2] * d, d * d];
    for (const corner of face!) for (let k = 0; k < 10; k++) errors[corner * 10 + k] = errors[corner * 10 + k]! + terms[k]! * weight;
  }
  const cost = (a: number, b: number, [x, y, z]: Vec3) => {
    const e = (k: number) => errors[a * 10 + k]! + errors[b * 10 + k]!;
    return e(0) * x * x + 2 * e(1) * x * y + 2 * e(2) * x * z + 2 * e(3) * x + e(4) * y * y + 2 * e(5) * y * z + 2 * e(6) * y + e(7) * z * z + 2 * e(8) * z + e(9);
  };
  interface Edge { a: number; b: number; cost: number; at: Vec3; born: number }
  const changed = new Uint32Array(count);
  const heap: Edge[] = [];
  const swap = (i: number, j: number) => ([heap[i], heap[j]] = [heap[j]!, heap[i]!]);
  const push = (edge: Edge) => {
    let i = heap.push(edge) - 1;
    while (i > 0 && heap[(i - 1) >> 1]!.cost > heap[i]!.cost) {
      swap(i, (i - 1) >> 1);
      i = (i - 1) >> 1;
    }
  };
  const pop = (): Edge | undefined => {
    if (heap.length === 0) return undefined;
    swap(0, heap.length - 1);
    const top = heap.pop()!;
    for (let i = 0; ; ) {
      let least = i;
      for (const child of [i * 2 + 1, i * 2 + 2]) if (child < heap.length && heap[child]!.cost < heap[least]!.cost) least = child;
      if (least === i) return top;
      swap(i, least);
      i = least;
    }
  };
  const offer = (a: number, b: number) => {
    const [pa, pb] = [point(a), point(b)];
    const half: Vec3 = [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2, (pa[2] + pb[2]) / 2];
    const long = Math.hypot(pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]);
    let best: Edge | undefined;
    for (const place of [half, pa, pb]) {
      const price = Math.max(0, cost(a, b, place)) + long * long * 1e-9;
      if (!best || price < best.cost) best = { a, b, cost: price, at: place, born: changed[a]! + changed[b]! };
    }
    push(best!);
  };
  const neighbours = (i: number) => {
    const found = new Set<number>();
    for (const face of around[i]!) for (const corner of faces[face]!) if (corner !== i) found.add(corner);
    return found;
  };
  for (let i = 0; i < count; i++) for (const j of neighbours(i)) if (j > i) offer(i, j);

  let left = faces.length;
  const gone = new Uint8Array(count);
  for (let edge = pop(); edge && left > triangles; edge = pop()) {
    const { a, b, at: place, born } = edge;
    if (gone[a] || gone[b] || born !== changed[a]! + changed[b]!) continue;
    // Nothing may fold over, and the skin has to stay in one piece.
    const shared = [...neighbours(a)].filter((i) => neighbours(b).has(i));
    if (shared.length !== 2) continue;
    const flips = [a, b].some((moved) => [...around[moved]!].some((id) => {
      const face = faces[id]!;
      if (face.includes(a) && face.includes(b)) return false;
      const before = face.map(point) as [Vec3, Vec3, Vec3];
      const after = face.map((corner) => (corner === moved ? place : point(corner))) as [Vec3, Vec3, Vec3];
      const [p, q] = [plane(...before), plane(...after)];
      // Long thin splinters make ugly light.
      const edges = after.reduce((sum, corner, i) => sum + dot(subtract(corner, after[(i + 1) % 3]!), subtract(corner, after[(i + 1) % 3]!)), 0);
      return q.area < edges * 0.045 || dot(p.n, q.n) < 0.5;
    }));
    if (flips) continue;
    at.set(place, a * 3);
    for (let k = 0; k < 10; k++) errors[a * 10 + k] = errors[a * 10 + k]! + errors[b * 10 + k]!;
    for (const id of around[b]!) {
      const face = faces[id]!;
      if (face.includes(a)) {
        for (const corner of face) around[corner]!.delete(id);
        faces[id] = undefined;
        left--;
      } else {
        face[face.indexOf(b)] = a;
        around[a]!.add(id);
      }
    }
    gone[b] = 1;
    changed[a]!++;
    for (const j of neighbours(a)) offer(a, j);
  }

  const names = new Map<number, number>();
  const out: number[] = [];
  const corners: number[] = [];
  for (const face of faces) {
    if (!face) continue;
    for (const corner of face) {
      let name = names.get(corner);
      if (name === undefined) {
        name = names.size;
        names.set(corner, name);
        out.push(...point(corner));
      }
      corners.push(name);
    }
  }
  return { position: Float32Array.from(out), index: Uint32Array.from(corners) };
}
