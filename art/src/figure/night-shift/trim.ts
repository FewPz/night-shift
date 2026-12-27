// Cuts fallen cloth out along its tears, with small triangles where it is bent and large ones where it is flat.
import { add, cross, scale, subtract, unit, type Vec2, type Vec3 } from "../../../../apps/web/src/game/building/mesh";

export interface Trim {
  /** The cloth at a place around and along it, from 0 to 1. */
  at: (u: number, v: number) => Vec3;
  /** Metres to the nearest edge of the cloth. Less than 0 where it is gone. */
  left: (u: number, v: number) => number;
  /** Both sides are joined. */
  closed: boolean;
  /** Fields on every side of the finest net, which is a power of 2. */
  size: number;
  /** About as many as there will be. */
  triangles: number;
}
export interface Trimmed {
  places: Vec2[];
  at: Vec3[];
  facing: Vec3[];
  index: number[];
  /** Pairs of corners along the edges. */
  edges: (readonly [number, number])[];
}
type Corner = readonly [x: number, y: number];

export function trimmed({ at, left, closed, size, triangles }: Trim): Trimmed {
  const wide = size + 1;
  const place = (x: number, y: number): Vec2 => [Math.min(x / size, 1 - 1e-7), y / size];
  const points = new Float32Array(wide * wide * 3);
  const room = new Float32Array(wide * wide);
  for (let i = 0; i < wide * wide; i++) {
    const [u, v] = place(i % wide, Math.floor(i / wide));
    points.set(at(u, v), i * 3);
    room[i] = left(u, v);
  }
  const faults = faultsOf(points, room, size, closed);

  // A triangle is divided at the middle of its longest side for as long as something would be wrong there.
  const divide = (limit: number, take: (a: Corner, b: Corner, c: Corner) => void) => {
    const visit = (a: Corner, b: Corner, c: Corner): void => {
      const middle: Corner = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      if (Math.abs(a[0] - c[0]) + Math.abs(a[1] - c[1]) > 1 && faults[middle[1] * wide + middle[0]]! > limit) {
        visit(c, a, middle);
        visit(b, c, middle);
      } else if ([a, b, c].some(([x, y]) => room[y * wide + x]! > 0)) take(a, b, c);
    };
    visit([0, 0], [size, size], [0, size]);
    visit([size, size], [0, 0], [size, 0]);
  };
  let [fine, coarse] = [0.00005, 0.05];
  for (let turn = 0; turn < 14; turn++) {
    const middle = Math.sqrt(fine * coarse);
    let count = 0;
    divide(middle, () => count++);
    if (count > triangles) fine = middle;
    else coarse = middle;
  }

  const made: Trimmed = { places: [], at: [], facing: [], index: [], edges: [] };
  const known = new Map<string, number>();
  const corner = (key: string, spot: () => Vec2): number => {
    let number = known.get(key);
    if (number === undefined) {
      number = made.places.length;
      known.set(key, number);
      made.places.push(spot());
      made.at.push(at(...made.places[number]!));
    }
    return number;
  };
  /** Where an edge of a triangle leaves the cloth. */
  const leaves = ([ax, ay]: Corner, [bx, by]: Corner): number => corner([ay * wide + ax, by * wide + bx].sort((p, q) => p - q).join(), () => {
    const spot = (t: number): Vec2 => place(ax + (bx - ax) * t, ay + (by - ay) * t);
    const inside = room[ay * wide + ax]! > 0;
    let [low, high] = [0, 1];
    for (let turn = 0; turn < 10; turn++) {
      const half = (low + high) / 2;
      if (left(...spot(half)) > 0 === inside) low = half;
      else high = half;
    }
    return spot(inside ? low : high);
  });
  divide(coarse, (...triangle) => {
    const outline: number[] = [];
    const cuts: number[] = [];
    triangle.forEach((from, i) => {
      const to = triangle[(i + 1) % 3]!;
      const [here, there] = [from, to].map(([x, y]) => room[y * wide + x]! > 0);
      if (here) outline.push(corner(from.join(":"), () => place(...from)));
      if (here !== there) {
        cuts.push(leaves(from, to));
        outline.push(cuts.at(-1)!);
      }
    });
    for (let i = 2; i < outline.length; i++) made.index.push(outline[0]!, outline[i - 1]!, outline[i]!);
    if (cuts.length === 2) made.edges.push([cuts[0]!, cuts[1]!]);
  });
  dropScraps(made);
  made.facing = facings(made);
  return made;
}

/** What hangs on nothing any more has fallen to the floor. */
function dropScraps(made: Trimmed): void {
  const above = made.places.map((_, i) => i);
  const top = (i: number): number => {
    let at = i;
    while (above[at] !== at) at = above[at] = above[above[at]!]!;
    return at;
  };
  made.index.forEach((corner, i) => {
    if (i % 3 > 0) above[top(corner)] = top(made.index[i - 1]!);
  });
  const sizes = new Map<number, number>();
  for (const corner of made.index) sizes.set(top(corner), (sizes.get(top(corner)) ?? 0) + 1);
  const [coat] = [...sizes].reduce((one, other) => (other[1] > one[1] ? other : one));
  made.index = made.index.filter((_, i) => top(made.index[i - (i % 3)]!) === coat);
  made.edges = made.edges.filter(([a]) => top(a) === coat);
}

/** How far the cloth is from where it would be if the side of a triangle was not divided in its middle, or if any smaller one was not. */
function faultsOf(points: Float32Array, room: Float32Array, size: number, closed: boolean): Float32Array {
  const wide = size + 1;
  const faults = new Float32Array(wide * wide);
  const look = (x: number, y: number, reach: Corner, below: readonly Corner[]) => {
    const [m, a, b] = [y * wide + x, (y - reach[1]) * wide + x - reach[0], (y + reach[1]) * wide + x + reach[0]];
    let fault = 0;
    if (Math.max(room[m]!, room[a]!, room[b]!) > 0) {
      fault = Math.hypot(...[0, 1, 2].map((k) => points[m * 3 + k]! - (points[a * 3 + k]! + points[b * 3 + k]!) / 2));
      // The edge has to be at the right place too, but nobody will measure it as closely.
      if (Math.min(room[m]!, room[a]!, room[b]!) <= 0) fault = Math.max(Math.min(fault, 0.004), 0.7 * Math.abs(room[m]! - (room[a]! + room[b]!) / 2));
    }
    for (const [i, j] of below) if (i >= 0 && j >= 0 && i <= size && j <= size) fault = Math.max(fault, faults[j * wide + i]!);
    faults[m] = fault;
  };
  for (let step = 2; step <= size; step *= 2) {
    const [half, quarter] = [step / 2, step / 4];
    const around = (x: number, y: number, by: number): Corner[] => (by < 1 ? [] : [[x - by, y - by], [x + by, y - by], [x - by, y + by], [x + by, y + by]]);
    for (let line = 0; line <= size; line += step) {
      for (let middle = half; middle < size; middle += step) {
        look(middle, line, [half, 0], around(middle, line, quarter));
        look(line, middle, [0, half], around(line, middle, quarter));
      }
    }
    if (closed) for (let y = half; y < size; y += step) faults[y * wide] = faults[y * wide + size] = Math.max(faults[y * wide]!, faults[y * wide + size]!);
    for (let y = half; y < size; y += step) {
      for (let x = half; x < size; x += step) {
        // The longest side runs one way in one square, and the other way in the next.
        const leans = ((x - half) / step + (y - half) / step) % 2 === 0 ? 1 : -1;
        look(x, y, [half, half * leans], [[x - half, y], [x + half, y], [x, y - half], [x, y + half]]);
      }
    }
  }
  return faults;
}

/** The way out of the cloth at every corner. Corners at the same place get the same. */
function facings({ at, index }: Trimmed): Vec3[] {
  const names = at.map((point) => point.map((value) => Math.round(value * 5000)).join());
  const sums = new Map<string, Vec3>();
  for (let i = 0; i < index.length; i += 3) {
    const corners = [index[i]!, index[i + 1]!, index[i + 2]!];
    const [a, b, c] = corners.map((corner) => at[corner]!) as [Vec3, Vec3, Vec3];
    const normal = cross(subtract(b, a), subtract(c, a));
    for (const corner of corners) sums.set(names[corner]!, add(sums.get(names[corner]!) ?? [0, 0, 0], normal));
  }
  return names.map((name) => {
    const sum = sums.get(name) ?? [0, 1, 0];
    return Math.hypot(...sum) > 0 ? unit(sum) : [0, 1, 0];
  });
}

/** The way out of the triangles at every place of the finest net, for painters. Where nothing is left it is what `otherwise` says. */
export function outwardsOf({ places, facing, index }: Trimmed, size: number, otherwise: (u: number, v: number) => Vec3): Vec3[] {
  const wide = size + 1;
  const net: (Vec3 | undefined)[] = Array.from({ length: wide * wide });
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i]!, index[i + 1]!, index[i + 2]!];
    const [[ax, ay], [bx, by], [cx, cy]] = [a, b, c].map((corner) => scale([...places[corner]!, 0], size)) as unknown as [Vec3, Vec3, Vec3];
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(area) < 1e-9) continue;
    for (let y = Math.ceil(Math.min(ay, by, cy) - 1); y <= Math.max(ay, by, cy) + 1; y++) {
      for (let x = Math.ceil(Math.min(ax, bx, cx) - 1); x <= Math.max(ax, bx, cx) + 1; x++) {
        if (x < 0 || y < 0 || x > size || y > size) continue;
        const s = ((x - ax) * (cy - ay) - (y - ay) * (cx - ax)) / area;
        const t = ((y - ay) * (bx - ax) - (x - ax) * (by - ay)) / area;
        const inside = s >= -1e-4 && t >= -1e-4 && s + t <= 1.0001;
        // Just beyond an edge it goes on for one field, because painters look between the places of the net.
        if (!inside && (net[y * wide + x] || s < -1.5 || t < -1.5 || s + t > 2.5)) continue;
        net[y * wide + x] = unit(add(add(scale(facing[a]!, 1 - s - t), facing[b]!, s), facing[c]!, t));
      }
    }
  }
  return net.map((way, i) => way ?? otherwise((i % wide) / size, Math.floor(i / wide) / size));
}
