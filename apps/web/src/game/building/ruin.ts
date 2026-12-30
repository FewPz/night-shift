import type { Range } from "@night-shift/shared/map";
import { type Finish, PARTS } from "./finishes";
import { GLASS, type GlassLook } from "./glass";
import { add, type Corner, cross, leaning, type MeshWriter, type Placement, scale, standing, unit, type Vec2, type Vec3 } from "./mesh";
import { box, tube } from "./shapes";
import { randomFrom } from "./spaces";

// Where the building itself has come down: holes in ceilings with what hangs out of them,
// the rubble below, and broken windows.

/** A cut-out of a ceiling, of which the edge has broken off unevenly. */
export interface Hole {
  x: Range;
  z: Range;
  /** Height of the ceiling. */
  y: number;
  /** Height of the floor below, where the rubble lies. */
  floor: number;
}

export const HOLES: readonly Hole[] = [
  // Above the middle of the hall, where it is seen from everywhere.
  { x: [21.9, 24.5], z: [19.3, 21.1], y: 8.4, floor: 0 },
  // Over the way to the steps, in sight of everybody who comes in.
  { x: [19.9, 22.1], z: [25.1, 26.7], y: 8.4, floor: 0 },
  // In front of the lifts of the second floor. The lamp that was there hangs from its cables.
  { x: [12.35, 14.05], z: [28.35, 30.05], y: 8.4, floor: 4.8 },
  // Beside the ramp, on the way to the lifts of the first floor.
  { x: [9.9, 11.3], z: [18.6, 19.9], y: 4.5, floor: 0 },
  // On the third floor, where the corridor of the labs meets the hall with the stairs, and above the old furniture.
  { x: [9.7, 11.3], z: [38.2, 39.8], y: 12, floor: 8.7 },
  { x: [14.9, 16.9], z: [43.1, 44.6], y: 12, floor: 8.7 },
  // In sight of everybody who comes out of the project room.
  { x: [22.8, 24.4], z: [20.2, 21.9], y: 12, floor: 8.7 },
];

const inside = ({ x, z }: Hole, px: number, pz: number) => px > x[0] && px < x[1] && pz > z[0] && pz < z[1];
export const holeAt = (x: number, y: number, z: number): Hole | undefined => HOLES.find((hole) => Math.abs(hole.y - y) < 0.06 && inside(hole, x, z));

const BOARD: Finish = { layer: "stone", color: "#b9b4a8", rough: 1.6 };
const BOARD_BACK: Finish = { layer: "linen", color: "#8f8674", rough: 1.2 };
const PAINTED: Finish = { layer: "paint", color: "#c9cac6", rough: 1.2 };
const SOOT: Finish = { layer: "concrete", color: "#4c4a46", rough: 1.2 };
const WOOL: Finish = { layer: "linen", color: "#6d6a62", rough: 1.3 };
export const CABLES = ["#2f4f8c", "#8a8c89", "#a5872e", "#1d1e20", "#6f7370"].map((color): Finish => ({ layer: "rubber", color, rough: 0.85 }));
const COPPER: Finish = { layer: "steel", color: "#b0673a", metal: true, rough: 0.8 };

interface Edge {
  /** On the cut-out, and where the board is broken. */
  outer: Vec2;
  inner: Vec2;
}

function brokenEdge({ x, z }: Hole): Edge[] {
  const random = randomFrom(Math.round(x[0] * 31 + z[0] * 17));
  const [cx, cz] = [(x[0] + x[1]) / 2, (z[0] + z[1]) / 2];
  const [hx, hz] = [(x[1] - x[0]) / 2, (z[1] - z[0]) / 2];
  const corner = Math.atan2(hz, hx);
  const angles = [corner, Math.PI - corner, Math.PI + corner, 2 * Math.PI - corner];
  for (let i = 0; i < 26; i++) angles.push(((i + random() * 0.8) / 26) * Math.PI * 2);
  const waves = [random() * 6, random() * 6];
  return angles.sort((a, b) => a - b).map((angle) => {
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const reach = Math.min(hx / Math.max(1e-6, Math.abs(c)), hz / Math.max(1e-6, Math.abs(s)));
    const left = 0.8 + 0.09 * Math.sin(2 * angle + waves[0]!) + 0.05 * Math.sin(5 * angle + waves[1]!) + (random() - 0.5) * 0.12;
    return { outer: [cx + c * reach, cz + s * reach], inner: [cx + c * reach * left, cz + s * reach * left] };
  });
}

/** What is left of the ceiling around a hole, as triangles that belong to the ceiling. */
export function ceilingAround(hole: Hole): { corners: Corner[]; triangles: number[] } {
  const edge = brokenEdge(hole);
  const corners = edge.flatMap(({ outer, inner }) => [outer, inner].map(([x, z]): Corner => ({ at: [x, hole.y, z], normal: [0, -1, 0], uv: [x, z] })));
  const triangles = edge.flatMap((_, i) => {
    const [a, b] = [i * 2, ((i + 1) % edge.length) * 2];
    return [a, a + 1, b + 1, a, b + 1, b];
  });
  return { corners, triangles };
}

/** The dark space above a hole, and everything that hangs out of it. */
export function buildHole(mesh: MeshWriter, hole: Hole, room: number): void {
  const { x, z, y, floor } = hole;
  const random = randomFrom(Math.round(x[0] * 53 + z[0] * 7) + 3);
  const top = y + 0.27;
  const [x0, x1, z0, z1] = [x[0] - 0.35, x[1] + 0.35, z[0] - 0.35, z[1] + 0.35];
  mesh.thing(room, () => {
    mesh.grid(SOOT, [x0, top, z0], [[1, 0, 0], [0, 0, 1], [0, -1, 0]], cut(x1 - x0), cut(z1 - z0));
    for (const [at, u, normal, length] of [
      [[x0, top, z0], [1, 0, 0], [0, 0, 1], x1 - x0], [[x0, top, z1], [1, 0, 0], [0, 0, -1], x1 - x0],
      [[x0, top, z0], [0, 0, 1], [1, 0, 0], z1 - z0], [[x1, top, z0], [0, 0, 1], [-1, 0, 0], z1 - z0],
    ] as const) mesh.grid(SOOT, at, [u, [0, -1, 0], normal], cut(length), [0, 0.27]);
    // Steel channels that carried the boards. One has come loose at an end.
    const lines = Math.max(2, Math.round((z1 - z0) / 0.6));
    for (let i = 0; i < lines; i++) {
      const at = z0 + ((i + 0.5) * (z1 - z0)) / lines;
      const loose = i === lines >> 1;
      mesh.within(loose ? leaning([x0, y + 0.07, at], 0, 0, 11) : standing([x0, y + 0.05, at]), () => {
        const length = loose ? (x1 - x0) * 0.72 : x1 - x0;
        box(mesh, PARTS.greySteel, [0, 0, -0.025], [length, 0.003, 0.025], { step: 0.5 });
        for (const side of [-0.025, 0.023]) box(mesh, PARTS.greySteel, [0, 0.003, side], [length, 0.045, side + 0.002], { step: 0.5 });
      });
    }
  });

  // The broken edge of the boards, and pieces that still hang from it by their paper.
  const edge = brokenEdge(hole);
  mesh.thing(room, () => {
    const middle: Vec2 = [(x[0] + x[1]) / 2, (z[0] + z[1]) / 2];
    edge.forEach(({ inner: a }, i) => {
      const b = edge[(i + 1) % edge.length]!.inner;
      const inwards = unit([middle[0] - (a[0] + b[0]) / 2, 0, middle[1] - (a[1] + b[1]) / 2]);
      const corner = ([px, pz]: Vec2, height: number): Corner => ({ at: [px, height, pz], normal: inwards, uv: [px + pz, height] });
      mesh.shape(BOARD, [corner(a, y), corner(b, y), corner(b, y + 0.014), corner(a, y + 0.014)], [0, 1, 2, 0, 2, 3]);
    });
    for (let i = 0; i < 4; i++) {
      const at = Math.floor(((i + random() * 0.6) / 4) * edge.length);
      flap(mesh, random, edge[at]!.inner, edge[(at + 1 + Math.floor(random() * 2)) % edge.length]!.inner, middle, y);
    }
  });

  mesh.thing(room, () => {
    const count = 6;
    for (let i = 0; i < count; i++) {
      const [px, pz] = [x[0] + (x[1] - x[0]) * (0.2 + random() * 0.6), z[0] + (z[1] - z[0]) * (0.2 + random() * 0.6)];
      const length = 0.35 + random() ** 2 * Math.min(2.6, (y - floor) * 0.7);
      hangingCable(mesh, CABLES[i % CABLES.length]!, [px, top, pz], length, random);
    }
    // A hose of insulation that has slipped out.
    const [px, pz] = [x[0] + (x[1] - x[0]) * 0.3, z[0] + 0.35];
    tube(mesh, WOOL, [[x0, y + 0.17, pz + 0.1], [px - 0.2, y + 0.15, pz + 0.05], [px + 0.1, y + 0.04, pz], [px + 0.22, y - 0.2, pz], [px + 0.2, y - 0.42, pz + 0.05]], 0.065, { sides: 9 });
  });
}

const cut = (length: number) => Array.from({ length: Math.ceil(length / 0.5) + 1 }, (_, i, all = Math.ceil(length / 0.5)) => (length * i) / all);

/** A piece of board that has swung down around its last edge. */
function flap(mesh: MeshWriter, random: () => number, a: Vec2, b: Vec2, middle: Vec2, y: number): void {
  const [ax, az] = a;
  const along = unit([b[0] - ax, 0, b[1] - az]);
  const width = Math.hypot(b[0] - ax, b[1] - az);
  const inwards = unit([middle[0] - (ax + b[0]) / 2, 0, middle[1] - (az + b[1]) / 2]);
  const angle = ((48 + random() * 36) * Math.PI) / 180;
  const down = unit(add(scale(inwards, Math.cos(angle)), [0, 1, 0], -Math.sin(angle)));
  const long = 0.16 + random() * 0.3;
  const point = (u: number, v: number): Vec3 => add(add([ax, y, az], along, u * width), down, v * long);
  const shape = [point(0, 0), point(1, 0), point(0.96 + random() * 0.1, 0.55 + random() * 0.3), point(0.6, 0.8 + random() * 0.3), point(0.25, 0.7 + random() * 0.4), point(0.02, 0.5 + random() * 0.4)];
  plate(mesh, shape, unit(cross(along, down)), 0.012);
}

/** A flat broken piece of plasterboard: painted on one side and bare on the other. */
export function plate(mesh: MeshWriter, shape: readonly Vec3[], normal: Vec3, thick: number, faces: readonly [Finish, Finish] = [PAINTED, BOARD_BACK]): void {
  const fan = shape.slice(2).flatMap((_, i) => [0, i + 1, i + 2]);
  const side = (from: Vec3, k: number) => [k ? from[2] : from[0], Math.abs(normal[1]) > 0.7 ? from[2] : from[1]] as Vec2;
  const flat = Math.abs(normal[0]) > 0.7 ? 1 : 0;
  mesh.shape(faces[0], shape.map((at) => ({ at, normal: scale(normal, -1), uv: side(at, flat) })), fan);
  mesh.shape(faces[1], shape.map((at) => ({ at: add(at, normal, thick), normal, uv: side(at, flat) })), fan);
  const corners: Corner[] = [];
  const triangles: number[] = [];
  const middle = scale(shape.reduce((sum, at) => add(sum, at), [0, 0, 0] as Vec3), 1 / shape.length);
  shape.forEach((a, i) => {
    const b = shape[(i + 1) % shape.length]!;
    const outwards = unit(add(scale(add(a, b), 0.5), middle, -1));
    const first = corners.length;
    for (const at of [a, b, add(b, normal, thick), add(a, normal, thick)]) corners.push({ at, normal: outwards, uv: [at[0] + at[2], at[1]] });
    triangles.push(first, first + 1, first + 2, first, first + 2, first + 3);
  });
  mesh.shape(BOARD, corners, triangles);
}

/** A cable that was torn off, with bare wires at its end. */
export function hangingCable(mesh: MeshWriter, finish: Finish, from: Vec3, length: number, random: () => number): void {
  const [turn, bend] = [random() * 6.28, 0.04 + random() * 0.16];
  const point = (t: number): Vec3 => [
    from[0] + Math.cos(turn) * bend * Math.sin(t * 2.6) * t, from[1] - length * t, from[2] + Math.sin(turn) * bend * Math.sin(t * 3.1) * t,
  ];
  const pieces = Math.max(5, Math.ceil(length / 0.22));
  tube(mesh, finish, Array.from({ length: pieces + 1 }, (_, i) => point(i / pieces)), 0.0036, { sides: 5 });
  const end = point(1);
  for (const [dx, dz] of [[0.012, 0.004], [-0.009, 0.011]] as const) tube(mesh, COPPER, [end, [end[0] + dx, end[1] - 0.035, end[2] + dz]], 0.0011, { sides: 4, caps: false });
}

/** Broken pieces of ceiling on a floor, the largest in the middle and crumbs around them. */
export function rubble(mesh: MeshWriter, random: () => number, [cx, y, cz]: Vec3, radius: number, count: number, largest = 0.5): void {
  for (let i = 0; i < count; i++) {
    const out = radius * random() ** 0.8;
    const turn = random() * Math.PI * 2;
    const near = 1 - out / radius;
    const size = Math.max(0.025, largest * (0.12 + 0.88 * near * random()) * (i < count * 0.18 ? 1 : 0.42));
    const corners = 4 + Math.floor(random() * 3);
    const [tilt, lean] = [(random() - 0.5) * (12 + near * 46), (random() - 0.5) * (12 + near * 46)];
    const sink = (Math.abs(Math.sin((tilt * Math.PI) / 180)) + Math.abs(Math.sin((lean * Math.PI) / 180))) * size * 0.32;
    const spot: Placement = leaning([cx + Math.cos(turn) * out, y + sink + near * near * random() * 0.08, cz + Math.sin(turn) * out], random() * 360, tilt, lean);
    const shape = Array.from({ length: corners }, (_, k): Vec3 => {
      const angle = ((k + (random() - 0.5) * 0.6) / corners) * Math.PI * 2;
      const r = size * (0.34 + random() * 0.24);
      return [Math.cos(angle) * r * 1.25, 0, Math.sin(angle) * r];
    });
    mesh.within(spot, () => plate(mesh, shape, [0, 1, 0], 0.006 + Math.min(0.012, size * 0.05), random() < 0.5 ? [BOARD_BACK, PAINTED] : [PAINTED, BOARD_BACK]));
  }
}

/** What is left of a pane in its frame. `inwards` points to where most of it fell. */
export function brokenPane(mesh: MeshWriter, look: GlassLook, origin: Vec3, u: Vec3, v: Vec3, random: () => number): void {
  const [w, h] = [Math.hypot(...u), Math.hypot(...v)];
  const at = (a: number, b: number) => add(add(origin, u, a / w), v, b / h);
  const around = 2 * (w + h);
  const onFrame = (distance: number): Vec2 => {
    const d = ((distance % around) + around) % around;
    if (d < w) return [d, 0];
    if (d < w + h) return [w, d - w];
    if (d < 2 * w + h) return [2 * w + h - d, h];
    return [0, around - d];
  };
  const marks: number[] = [];
  for (let d = 0; d < around - 0.1; d += 0.13 + random() * 0.4) marks.push(d);
  marks.forEach((from, i) => {
    const to = marks[i + 1] ?? around + marks[0]!;
    if (random() < 0.12) return;
    const [a, b] = [onFrame(from), onFrame(to)];
    const middle: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    // The largest pieces are left in the corners.
    const corner = Math.min(...[[0, 0], [w, 0], [w, h], [0, h]].map(([x, y]) => Math.hypot(middle[0] - x!, middle[1] - y!)));
    const reach = (0.06 + random() * 0.2 + 0.5 * Math.exp(-corner / 0.45) * random()) / Math.max(0.3, Math.hypot(w / 2 - middle[0], h / 2 - middle[1]));
    const tip: Vec2 = [middle[0] + (w / 2 - middle[0]) * reach + (random() - 0.5) * 0.1, middle[1] + (h / 2 - middle[1]) * reach + (random() - 0.5) * 0.1];
    mesh.shard(look, at(...a), at(...b), at(...tip));
  });
}

/** Pieces of glass on a floor. */
export function splinters(mesh: MeshWriter, random: () => number, [cx, y, cz]: Vec3, radius: Vec2, count: number): void {
  for (let i = 0; i < count; i++) {
    const [x, z] = [cx + (random() - 0.5) * 2 * radius[0], cz + (random() - 0.5) * 2 * radius[1]];
    const size = 0.03 + random() ** 3 * 0.22;
    const turn = random() * 6.28;
    const lift = () => y + 0.004 + random() * size * 0.12;
    const corner = (angle: number, r: number): Vec3 => [x + Math.cos(turn + angle) * size * r, lift(), z + Math.sin(turn + angle) * size * r];
    mesh.shard(GLASS.shard, corner(0, 1), corner(2.2 + random() * 0.5, 0.5), corner(3.6 + random() * 0.8, 0.45));
  }
}
