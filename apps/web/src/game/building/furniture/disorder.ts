import type { Finish } from "../finishes";
import { add, cross, dot, leaning, MeshWriter, type Placement, scale, standing, subtract, unit, type Vec2, type Vec3 } from "../mesh";
import { box } from "../shapes";
import { drawing } from "../signs";

// Nobody has cleaned up here for years. What fell over lies the way it would really come to
// rest: on the points that touch the floor, with its weight between them.

export type Draw = (mesh: MeshWriter) => void;

/** How far something was tipped when it was let go: degrees that its top went to the front and to its right. */
export interface Tip {
  front?: number;
  right?: number;
}

interface Body {
  /** Corners, seen from the middle of its weight. */
  points: Vec3[];
  middle: Vec3;
}
const bodies = new Map<Draw, Body>();
const poses = new Map<Draw, Map<string, Placement>>();

function bodyOf(draw: Draw): Body {
  let body = bodies.get(draw);
  if (!body) {
    const { position, index } = MeshWriter.model(draw);
    const at = (i: number): Vec3 => [position[i * 3]!, position[i * 3 + 1]!, position[i * 3 + 2]!];
    let weight = 0;
    let sum: Vec3 = [0, 0, 0];
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [at(index[i]!), at(index[i + 1]!), at(index[i + 2]!)];
      const area = Math.hypot(...cross(subtract(b, a), subtract(c, a)));
      sum = add(sum, add(add(a, b), c), area / 3);
      weight += area;
    }
    const middle = scale(sum, 1 / weight);
    body = { points: Array.from({ length: position.length / 3 }, (_, i) => subtract(at(i), middle)), middle };
    bodies.set(draw, body);
  }
  return body;
}

function rotated(v: Vec3, axis: Vec3, angle: number): Vec3 {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  return add(add(scale(v, c), cross(axis, v), s), axis, dot(axis, v) * (1 - c));
}

/** Points closer to the floor than this touch it. */
const TOUCH = 2e-5;

/** Corners of the area that a body stands on, in order. */
function footprint(points: readonly Vec3[], floor: number): Vec3[] {
  const low = points
    .filter(([, y]) => y < floor + TOUCH * 5)
    .sort((a, b) => a[0] - b[0] || a[2] - b[2])
    .filter(([x, , z], i, all) => i === 0 || Math.hypot(x - all[i - 1]![0], z - all[i - 1]![2]) > 1e-5);
  const turn = (o: Vec3, a: Vec3, b: Vec3) => (a[0] - o[0]) * (b[2] - o[2]) - (a[2] - o[2]) * (b[0] - o[0]);
  const half = (list: readonly Vec3[]) => {
    const out: Vec3[] = [];
    for (const point of list) {
      while (out.length > 1 && turn(out[out.length - 2]!, out[out.length - 1]!, point) <= 1e-9) out.pop();
      out.push(point);
    }
    return out.slice(0, -1);
  };
  return low.length < 3 ? low : [...half(low), ...half([...low].reverse())];
}

/**
 * Lets something go in a tipped position and returns how it lies when it has come to rest,
 * with the middle of its weight above the origin.
 */
export function rest(draw: Draw, { front = 0, right = 0 }: Tip): Placement {
  let known = poses.get(draw);
  if (!known) poses.set(draw, (known = new Map()));
  const key = `${front} ${right}`;
  const found = known.get(key);
  if (found) return found;

  const { points: own, middle } = bodyOf(draw);
  const start = (v: Vec3) => rotated(rotated(v, [1, 0, 0], (front * Math.PI) / 180), [0, 0, 1], (-right * Math.PI) / 180);
  let points = own.map(start);
  let axes = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as const).map(start);
  const lowest = () => points.reduce((low, [, y]) => Math.min(low, y), 9);

  /** Tips over a line on the floor until another corner touches down. */
  const roll = (pivot: Vec3, axis: Vec3) => {
    let least = Math.PI;
    for (const point of points) {
      const v = subtract(point, pivot);
      const side = cross(axis, v)[1];
      const reach = Math.hypot(v[1], side);
      if (reach < 1e-4) continue;
      // Corners that touch already hold it back when they would go down.
      const angle = v[1] < TOUCH * 4 && side >= 0 ? Math.PI : Math.max(0, Math.atan2(side, v[1]) + Math.PI / 2);
      if (angle < least) least = angle;
    }
    points = points.map((point) => rotated(point, axis, least));
    axes = axes.map((way) => rotated(way, axis, least));
  };

  for (let turns = 0; turns < 40; turns++) {
    const corners = footprint(points, lowest());
    if (corners.length === 1) {
      const [pivot] = corners as [Vec3];
      // Falls towards the side that its weight is on.
      const way = Math.hypot(pivot[0], pivot[2]) < 1e-6 ? ([1, 0, 0] as Vec3) : unit([-pivot[2], 0, pivot[0]]);
      roll(pivot, way);
      continue;
    }
    // The edge that its weight hangs over the furthest.
    let worst = corners.length === 2 ? -1 : 1e-5;
    let edge: [Vec3, Vec3] | undefined;
    corners.forEach((a, i) => {
      const b = corners[(i + 1) % corners.length]!;
      const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
      const over = (dx * a[2] - dz * a[0]) / Math.hypot(dx, dz);
      const beyond = corners.length === 2 ? Math.abs(over) : over;
      if (beyond > worst) [worst, edge] = [beyond, [a, b]];
    });
    if (!edge) break;
    const [a, b] = edge;
    let axis = unit([b[0] - a[0], 0, b[2] - a[2]]);
    // The way that brings the weight down.
    if (axis[0] * -a[2] + axis[2] * a[0] < 0) axis = scale(axis, -1);
    roll(a, axis);
  }

  const [x, y, z] = axes as [Vec3, Vec3, Vec3];
  const shift = add(add(scale(x, middle[0]), y, middle[1]), z, middle[2]);
  const placement = { x, y, z, at: [-shift[0], -lowest() - shift[1], -shift[2]] as Vec3 };
  known.set(key, placement);
  return placement;
}

/** Something that fell over there, turned by so many degrees. `at` is below the middle of its weight. */
export function fallen(mesh: MeshWriter, draw: Draw, tip: Tip, at: Vec3, turn = 0): void {
  mesh.within(standing(at, turn), () => mesh.within(rest(draw, tip), () => draw(mesh)));
}

/** Something flat on a wall that lost its hold on one side and swings from a point of it. Turns clockwise, in degrees. */
export function swung(mesh: MeshWriter, pivot: Vec3, degrees: number, draw: Draw): void {
  const angle = (degrees * Math.PI) / 180;
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  mesh.within({ x: [c, -s, 0], y: [s, c, 0], z: [0, 0, 1], at: pivot }, () => draw(mesh));
}

/** A leaf that hangs on an upright edge and stands open by so many degrees. It is drawn from the hinge towards `hand`. */
export function hinged(mesh: MeshWriter, hinge: Vec3, hand: 1 | -1, degrees: number, draw: Draw): void {
  mesh.within(standing(hinge, -hand * degrees), () => draw(mesh));
}

/** Sheets that turned yellow. */
export const PAPER: Finish = { layer: "plastic", color: "#ada287", rough: 1.5, wear: 1.6 };
const CRACK: Finish = { layer: "plastic", color: "#8b9497", rough: 0.9 };
const COVERS = ["#6b3530", "#2f4a63", "#48604a", "#9c8557", "#bdb8aa", "#3a3b40", "#5d4c66", "#8a5636"].map((color): Finish => ({ layer: "linen", color }));

/** What is on the loose sheets. As many again are empty, or lie on their face. */
const PRINTED = ["paper-exam", "paper-log", "paper-exam", "paper-blank"];
const EMPTY = ["#cfcaba", "#bbb39c", "#a59b82", "#c4beac"].map((color): Finish => ({ layer: "plastic", color, rough: 1.5, wear: 0.9 }));

/** A sheet that somebody was not happy with. */
function crumpled(mesh: MeshWriter, random: () => number, finish: Finish): void {
  const [rings, sides] = [4, 6];
  const point = Array.from({ length: (rings + 1) * sides }, (_, i): Vec3 => {
    const [up, around] = [(Math.floor(i / sides) / rings) * Math.PI, ((i % sides) / sides) * Math.PI * 2];
    const radius = 0.026 + random() * 0.013;
    return [Math.sin(up) * Math.cos(around) * radius, 0.03 - Math.cos(up) * radius * 0.85, Math.sin(up) * Math.sin(around) * radius];
  });
  for (let ring = 0; ring < rings; ring++) {
    for (let side = 0; side < sides; side++) {
      const [a, b] = [ring * sides + side, ring * sides + ((side + 1) % sides)];
      // Every piece is flat, which makes the edges sharp.
      for (const corners of [[a, a + sides, b + sides], [a, b + sides, b]].map((three) => three.map((k) => point[k]!) as [Vec3, Vec3, Vec3])) {
        const normal = cross(subtract(corners[1], corners[0]), subtract(corners[2], corners[0]));
        if (Math.hypot(...normal) < 1e-7) continue;
        mesh.shape(finish, corners.map((at) => ({ at, normal: unit(normal), uv: [at[0], at[2]] as Vec2 })), [0, 1, 2]);
      }
    }
  }
}

/** Loose sheets that slid over each other, on whatever is `at` height. They lie above the coloured tiles of a floor. */
export function papers(mesh: MeshWriter, random: () => number, at: Vec3, count: number, spread: number): void {
  for (let i = 0; i < count; i++) {
    const place: Vec3 = [at[0] + (random() - 0.5) * spread, at[1] + 0.0042 + i * 0.0006, at[2] + (random() - 0.5) * spread * 0.7];
    const turn = random() * 360;
    const kind = Math.floor(random() * (PRINTED.length + EMPTY.length));
    const page = PRINTED[kind];
    const empty = EMPTY[kind % EMPTY.length]!;
    mesh.within(standing(place, turn), () => {
      if (!page && random() < 0.2) return crumpled(mesh, random, empty);
      // One corner never lies flat.
      const lift = 0.004 + random() * 0.022;
      const { finish, on } = page ? drawing(page, { wear: 0.8 }) : { finish: empty, on: (right: number, down: number): Vec2 => [right * 0.21, down * 0.297] };
      const corner = (x: number, z: number, y: number) => ({ at: [x, y, z] as Vec3, normal: [0, 1, 0] as Vec3, uv: on(x / 0.21 + 0.5, z / 0.297 + 0.5) });
      mesh.shape(finish, [corner(-0.105, -0.148, 0), corner(0.105, -0.148, 0), corner(0.105, 0.05, 0), corner(-0.105, 0.148, 0), corner(0.02, 0.148, 0), corner(0.105, 0.148, lift)], [0, 1, 2, 0, 2, 4, 0, 4, 3, 2, 5, 4]);
    });
  }
}

/** Cracks that run out from where something hit a pane. The pane looks to the front and reaches from x0 to x1 and from y0 to y1. */
export function cracks(mesh: MeshWriter, random: () => number, [x, y, z]: Vec3, [x0, x1]: Vec2, [y0, y1]: Vec2, size = 1): void {
  const line = (from: Vec2, to: Vec2, start: number, end: number) => {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const [nx, ny] = [-(to[1] - from[1]) / length, (to[0] - from[0]) / length];
    const corner = ([a, b]: Vec2, side: number) => ({ at: [a + nx * side, b + ny * side, z] as Vec3, normal: [0, 0, 1] as Vec3, uv: [a, b] as Vec2 });
    mesh.shape(CRACK, [corner(from, -start), corner(to, -end), corner(to, end), corner(from, start)], [0, 1, 2, 0, 2, 3]);
  };
  const count = 10;
  const rays = Array.from({ length: count }, (_, i) => {
    let angle = ((i + random() * 0.6) / count) * Math.PI * 2;
    let [stride, width] = [(0.018 + random() * 0.022) * size, 0.0015];
    const ray: Vec2[] = [[x, y]];
    while (ray.length < 6) {
      angle += (random() - 0.5) * 0.45;
      const [a, b] = ray[ray.length - 1]!;
      const next: Vec2 = [a + Math.cos(angle) * stride, b + Math.sin(angle) * stride];
      if (next[0] < x0 || next[0] > x1 || next[1] < y0 || next[1] > y1) break;
      line([a, b], next, width, width * 0.75);
      ray.push(next);
      stride *= 1.7;
      width *= 0.75;
    }
    return ray;
  });
  // Shorter ones join them around the middle.
  for (const ring of [1, 2, 3]) {
    rays.forEach((ray, i) => {
      const [a, b] = [ray[ring], rays[(i + 1) % count]![ring]];
      if (a && b && random() < 0.75) line(a, b, 0.0008, 0.0008);
    });
  }
}

/** Books in a pile, each put down in a hurry. */
export function pile(mesh: MeshWriter, random: () => number, at: Vec3, count: number): void {
  let y = at[1];
  for (let i = 0; i < count; i++) {
    const [w, h, d] = [0.15 + random() * 0.06, 0.014 + random() * 0.03, 0.21 + random() * 0.05];
    mesh.within(standing([at[0] + (random() - 0.5) * 0.03, y, at[2] + (random() - 0.5) * 0.03], random() * 40 - 20 + (random() < 0.2 ? 90 : 0)), () => {
      box(mesh, COVERS[Math.floor(random() * COVERS.length)]!, [-w / 2, 0, -d / 2], [w / 2, h, d / 2], { skip: ["bottom"] });
    });
    y += h;
  }
}

/** Books that slid over when one was taken out: the last leans on the side of the shelf, and the others on each other. */
export function slumped(mesh: MeshWriter, random: () => number, [x0, x1]: Vec2, y: number, z: number, depth: number, height: number): void {
  const lean = 20 + random() * 16;
  const angle = (lean * Math.PI) / 180;
  const h = Math.min(height * 0.9, 0.29) * (0.85 + random() * 0.15);
  let x = x1 - h * Math.sin(angle) - 0.002;
  while (x > x0 + 0.05) {
    const w = 0.016 + random() * 0.034;
    const d = depth * (0.62 + random() * 0.25);
    // Each stands on its lower right edge.
    mesh.within(leaning([x, y, z], 0, 0, lean), () => {
      box(mesh, COVERS[Math.floor(random() * COVERS.length)]!, [-w, 0, -d / 2], [0, h * (0.88 + random() * 0.12), d / 2], { skip: ["back"] });
    });
    x -= w / Math.cos(angle) + 0.001;
  }
}
