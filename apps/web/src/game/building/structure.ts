import {
  type CompiledMap,
  isAlongX,
  type MapData,
  type Material,
  OPENINGS,
  places,
  type Ramp,
  type Range,
  WALL_THICKNESS,
  type Wall,
  wallParts,
} from "@night-shift/shared/map";
import { type Finish, FINISHES, PARTS } from "./finishes";
import { GLASS } from "./glass";
import { add, type Corner, type MeshWriter, type Placement, scale, standing, steps, unit, type Vec2, type Vec3 } from "./mesh";
import { opening } from "./openings";
import { spotlightOn } from "./lamps";
import { brokenPane, buildHole, ceilingAround, HOLES, splinters } from "./ruin";
import { LIFT_DOOR, liftDoorsOf } from "./lifts";
import { box, lathe, tube } from "./shapes";
import { isPublic, OUTSIDE, randomFrom, SHUT, spaceAt, zonesOf } from "./spaces";

// Floors, walls, stairs and everything that is part of the building itself.

const SKIRTING = { height: 0.1, depth: 0.012 };
/** Floors that people never see from above. */
const ROOF = 12;
/** Heights between two storeys, where what passes through them is cut because the light differs: the ceiling below and the floor above. */
const BETWEEN: readonly number[] = [4.5, 4.8, 8.4, 8.7];
const STEP_RISE = 0.17;
/** Only three lamps' zones can light one piece of the light map, so long floors get several. */
const LONGEST_CHART = 8;

const finishOf = (material: Material): Finish => (material === "glass" ? PARTS.steel : FINISHES[material]);

export interface Builder {
  map: CompiledMap;
  mesh: MeshWriter;
}

export function buildStructure(builder: Builder): void {
  const { data } = builder.map;
  for (const slab of data.slabs) buildSlab(builder, slab);
  for (const hole of HOLES) buildHole(builder.mesh, hole, spaceBelow(data, hole));
  for (const wall of data.walls) {
    if (wall.rise) buildSlope(builder, wall);
    else if (wall.m === "glass") buildBalustrade(builder, wall);
    else buildWall(builder, wall);
  }
  for (const block of data.blocks) buildBlock(builder, block);
  for (const ramp of data.ramps) ramp.smooth ? buildSmoothRamp(builder, ramp) : buildStairs(builder, ramp);
  for (const curtain of data.curtains) buildCurtain(builder, curtain);
  for (const column of data.columns) buildColumn(builder, column);
}

/** Texels per metre of the light on walls. Polished floors in the hall get more. */
function density(data: MapData, room: number, kind: "floor" | "wall" | "ceiling"): number {
  if (room === OUTSIDE) return 3;
  const id = data.rooms[room - 1]?.id;
  if (kind === "ceiling") return id === "lobby" ? 7 : 5;
  if (kind === "wall") return id === "lobby" || id === "lift-hall" ? 11 : 8;
  return id === "lobby" ? 18 : 10;
}

/** Sorted, without doubles, and only what lies within the range. */
function cuts([min, max]: Range, values: readonly number[]): number[] {
  const inside = values.filter((value) => value > min + 0.001 && value < max - 0.001);
  return [min, ...[...new Set(inside)].sort((a, b) => a - b), max];
}

const within = (value: number, [min, max]: Range) => value > min && value < max;

/** Cuts the range that the values span into equal pieces that are short enough for one chart. */
function pieces(values: readonly number[]): Range[] {
  const [min, max] = [Math.min(...values), Math.max(...values)];
  const lines = steps(max - min, LONGEST_CHART).map((distance) => min + distance);
  return lines.slice(1).map((line, i): Range => [lines[i]!, line]);
}

function overlap(a: Range, b: Range): Range | undefined {
  const [from, to] = [Math.max(a[0], b[0]), Math.min(a[1], b[1])];
  return to - from > 0.002 ? [from, to] : undefined;
}

const spaceBelow = (data: MapData, { x, z, y }: (typeof HOLES)[number]) => spaceAt(data, (x[0] + x[1]) / 2, y - 0.4, (z[0] + z[1]) / 2);

type Slab = MapData["slabs"][number];

function buildSlab({ map: { data }, mesh }: Builder, slab: Slab): void {
  const { x, z, top, thick, m, under = "ceiling", edge = "wall" } = slab;
  const bottom = top - thick;
  const holes = HOLES.filter((hole) => Math.abs(hole.y - bottom) < 0.06 && overlap(x, hole.x) && overlap(z, hole.z));
  const roomEdges = (key: "x" | "z") => data.rooms.flatMap((room) => [...room[key]]);

  /** Lays one side of the slab, with a chart for every room that looks at it. */
  const lay = (finish: Finish, y: number, up: 1 | -1, xs: number[], zs: number[], hidden: (cx: number, cz: number) => boolean) => {
    const byRoom = new Map<number, [x: number, z: number][]>();
    for (let i = 1; i < xs.length; i++) {
      for (let j = 1; j < zs.length; j++) {
        const cx = (xs[i - 1]! + xs[i]!) / 2;
        const cz = (zs[j - 1]! + zs[j]!) / 2;
        if (hidden(cx, cz)) continue;
        const room = spaceAt(data, cx, up > 0 ? y + 0.5 : y - 0.4, cz);
        if (room === SHUT) continue;
        const cells = byRoom.get(room);
        if (cells) cells.push([i, j]);
        else byRoom.set(room, [[i, j]]);
      }
    }
    const directions = [[1, 0, 0], [0, 0, 1], [0, up, 0]] as const;
    for (const [room, cells] of byRoom) {
      const left = pieces(cells.flatMap(([i]) => [xs[i - 1]!, xs[i]!]));
      const back = pieces(cells.flatMap(([, j]) => [zs[j - 1]!, zs[j]!]));
      for (const across of left) {
        for (const down of back) {
          const parts = cells.flatMap(([i, j]) => {
            const [partX, partZ] = [overlap(across, [xs[i - 1]!, xs[i]!]), overlap(down, [zs[j - 1]!, zs[j]!])];
            return partX && partZ ? [[partX, partZ] as const] : [];
          });
          if (parts.length === 0) continue;
          const chart = mesh.chart({
            origin: [across[0], y, down[0]], u: [1, 0, 0], v: [0, 0, 1], normal: [0, up, 0],
            size: [across[1] - across[0], down[1] - down[0]], density: density(data, room, up > 0 ? "floor" : "ceiling"), room,
          });
          for (const [partX, partZ] of parts) {
            const [x0, z0] = [partX[0], partZ[0]];
            mesh.grid(finish, [x0, y, z0], directions, [0, partX[1] - x0], [0, partZ[1] - z0], { chart, uv: [x0, z0] });
            if (up > 0) layMarks(data, mesh, chart, y, partX, partZ);
            if (up > 0) layRibbons(data, mesh, chart, y, partX, partZ);
          }
          for (const hole of up < 0 ? holes : []) {
            const { corners, triangles } = ceilingAround(hole);
            if (spaceBelow(data, hole) === room) trimmed(mesh, finish, corners, triangles, { chart, x: across, z: down });
          }
        }
      }
    }
  };

  if (top < ROOF && thick > 0.1) {
    lay(finishOf(m), top, 1, cuts(x, roomEdges("x")), cuts(z, roomEdges("z")), () => false);
  }
  if (bottom > 0.2) {
    // A hung ceiling covers part of the slab above it.
    const covers = data.slabs.filter((other) => other !== slab && other.top <= bottom + 0.01 && other.top > bottom - 1);
    const gone = [...covers, ...holes];
    const xs = cuts(x, [...roomEdges("x"), ...gone.flatMap((other) => [...other.x])]);
    const zs = cuts(z, [...roomEdges("z"), ...gone.flatMap((other) => [...other.z])]);
    lay(finishOf(under), bottom, -1, xs, zs, (cx, cz) => gone.some((other) => within(cx, other.x) && within(cz, other.z)));
  }
  if (thick <= 0.1) return;

  // The edges show wherever no other floor continues and no wall stands in front.
  const middle = (top + Math.max(bottom, 0)) / 2;
  const blocked = (px: number, pz: number) =>
    data.slabs.some((other) => other !== slab && within(middle, [other.top - other.thick, other.top]) && within(px, other.x) && within(pz, other.z)) ||
    data.blocks.some((block) => within(middle, block.y) && within(px, block.x) && within(pz, block.z));
  const others = (key: "x" | "z") => [...data.slabs, ...data.blocks].flatMap((other) => [...other[key]]);
  for (const axis of ["x", "z"] as const) {
    const [along, plane] = axis === "x" ? [x, z] : [z, x];
    for (const facing of [-1, 1] as const) {
      const at = facing < 0 ? plane[0] : plane[1];
      const lines = cuts(along, others(axis));
      for (let i = 1; i < lines.length; i++) {
        const [from, to] = [lines[i - 1]!, lines[i]!];
        const beside = at + facing * 0.03;
        const mid = (from + to) / 2;
        if (axis === "x" ? blocked(mid, beside) : blocked(beside, mid)) continue;
        const low = Math.max(bottom, -0.4);
        side(data, mesh, { axis, at, facing, from, to, bottom: low, top, look: top - 0.05, layers: [{ finish: finishOf(edge), parts: [{ from, to, bottom: low, top }] }] });
      }
    }
  }
}

/** Coloured tiles that are laid into a floor. */
function layMarks(data: MapData, mesh: MeshWriter, chart: number, y: number, x: Range, z: Range): void {
  data.marks.forEach((mark, i) => {
    if (Math.abs(mark.y - y) > 0.02) return;
    const size = [mark.x[1] - mark.x[0], mark.z[1] - mark.z[0]] as const;
    for (const [px, , pz] of places({ at: [mark.x[0], mark.z[0]], y: mark.y, ...(mark.repeat && { repeat: mark.repeat }) })) {
      const [x0, x1] = [Math.max(px, x[0]), Math.min(px + size[0], x[1])];
      const [z0, z1] = [Math.max(pz, z[0]), Math.min(pz + size[1], z[1])];
      if (x1 - x0 < 0.01 || z1 - z0 < 0.01) continue;
      // Narrow strips are cut from whole tiles, so their joints start where the strip does.
      const narrow = Math.min(...size) < 1.2;
      const uv: Vec2 = narrow ? [x0 - px, z0 - pz] : [x0, z0];
      const lift = 0.0015 + (mark.y - y) + (i % 4) * 0.0003;
      mesh.grid(finishOf(mark.m), [x0, y + lift, z0], [[1, 0, 0], [0, 0, 1], [0, 1, 0]], [0, x1 - x0], [0, z1 - z0], { chart, uv });
    }
  });
}

function layRibbons(data: MapData, mesh: MeshWriter, chart: number, y: number, x: Range, z: Range): void {
  for (const { points, w, y: height, m, under } of data.ribbons) {
    if (under || Math.abs(height - y) > 0.02) continue;
    band(mesh, finishOf(m), points, w, y + 0.0032, 1, { chart, x, z });
  }
}

/** The piece of a floor or ceiling that has a chart of its own. */
interface FloorPart {
  chart: number;
  x: Range;
  z: Range;
}

/** A band that follows a smooth curve through the points. */
export function band(
  mesh: MeshWriter,
  finish: Finish,
  points: readonly Vec2[],
  width: number,
  y: number,
  up: 1 | -1,
  part?: FloorPart,
): void {
  const line = smooth(points, 12);
  const corners: { at: Vec3; normal: Vec3; uv: Vec2 }[] = [];
  const triangles: number[] = [];
  let travelled = 0;
  line.forEach(([x, z], i) => {
    const [ax, az] = line[Math.max(0, i - 1)]!;
    const [bx, bz] = line[Math.min(line.length - 1, i + 1)]!;
    const length = Math.hypot(bx - ax, bz - az) || 1;
    const [sx, sz] = [-(bz - az) / length, (bx - ax) / length];
    if (i > 0) travelled += Math.hypot(x - line[i - 1]![0], z - line[i - 1]![1]);
    for (const end of [-0.5, 0.5]) {
      corners.push({ at: [x + sx * width * end, y, z + sz * width * end], normal: [0, up, 0], uv: [travelled, (end + 0.5) * width] });
    }
    if (i > 0) {
      const at = i * 2;
      triangles.push(at, at + 1, at - 1, at, at - 1, at - 2);
    }
  });
  if (part) trimmed(mesh, finish, corners, triangles, part);
  else mesh.shape(finish, corners, triangles);
}

/** Writes only what lies on this piece of the floor. */
function trimmed(mesh: MeshWriter, finish: Finish, corners: readonly Corner[], triangles: readonly number[], part: FloorPart): void {
  const kept: Corner[] = [];
  const fans: number[] = [];
  for (let i = 0; i < triangles.length; i += 3) {
    let shape: Corner[] = triangles.slice(i, i + 3).map((corner) => corners[corner]!);
    for (const [k, [min, max]] of [[0, part.x], [2, part.z]] as const) {
      shape = clip(shape, (at) => at[k] - min);
      shape = clip(shape, (at) => max - at[k]);
    }
    for (let k = 2; k < shape.length; k++) fans.push(kept.length, kept.length + k - 1, kept.length + k);
    kept.push(...shape);
  }
  if (fans.length > 0) mesh.shape(finish, kept, fans, part.chart);
}

/** Cuts off the part of a shape where the distance is negative. */
function clip(shape: readonly Corner[], distance: (at: Vec3) => number): Corner[] {
  return shape.flatMap((corner, i) => {
    const next = shape[(i + 1) % shape.length]!;
    const [a, b] = [distance(corner.at), distance(next.at)];
    const kept = a >= 0 ? [corner] : [];
    if (a >= 0 === b >= 0) return kept;
    const t = a / (a - b);
    const uv: Vec2 = [corner.uv[0] + (next.uv[0] - corner.uv[0]) * t, corner.uv[1] + (next.uv[1] - corner.uv[1]) * t];
    return [...kept, { at: add(scale(corner.at, 1 - t), next.at, t), normal: corner.normal, uv }];
  });
}

/** More points along a Catmull-Rom curve. */
export function smooth(points: readonly Vec2[], pieces: number): Vec2[] {
  const at = (i: number) => points[Math.max(0, Math.min(points.length - 1, i))]!;
  const out: Vec2[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < pieces; k++) {
      const t = k / pieces;
      const mix = (p: number, q: number, r: number, s: number) =>
        0.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t * t + (3 * q - p - 3 * r + s) * t * t * t);
      out.push([mix(a[0], b[0], c[0], d[0]), mix(a[1], b[1], c[1], d[1])]);
    }
  }
  return [...out, at(points.length - 1)];
}

interface Rect {
  from: number;
  to: number;
  bottom: number;
  top: number;
}

interface SideOptions extends Rect {
  /** The axis that the wall runs along, and the coordinate of its surface on the other one. */
  axis: "x" | "z";
  at: number;
  /** 1 when it looks south or east. */
  facing: 1 | -1;
  /** Height at which to find out which room looks at it. */
  look: number;
  /** What it consists of. `out` moves a layer off the wall. */
  layers: readonly { finish: Finish; parts: readonly Rect[]; out?: number }[];
}

/** One side of a wall. Every room that looks at it gets a piece of the light map. */
function side(data: MapData, mesh: MeshWriter, options: SideOptions): void {
  const { axis, at, facing, from, to, bottom, top, look, layers } = options;
  const point = (along: number, y: number, out = 0): Vec3 =>
    axis === "x" ? [along, y, at + facing * out] : [at + facing * out, y, along];
  const u: Vec3 = axis === "x" ? [1, 0, 0] : [0, 0, 1];
  const v: Vec3 = [0, -1, 0];
  const normal: Vec3 = axis === "x" ? [0, 0, facing] : [facing, 0, 0];

  const roomAtPoint = (along: number) => {
    const [x, y, z] = point(along, look, 0.35);
    return spaceAt(data, x, y, z);
  };
  const lines = cuts([from, to], data.rooms.flatMap((room) => [...room[axis]]));
  const stretches: { from: number; to: number; room: number }[] = [];
  for (let i = 1; i < lines.length; i++) {
    const room = roomAtPoint((lines[i - 1]! + lines[i]!) / 2);
    const last = stretches[stretches.length - 1];
    if (last?.room === room) last.to = lines[i]!;
    else stretches.push({ from: lines[i - 1]!, to: lines[i]!, room });
  }

  const seen = stretches.filter(({ room }) => room !== SHUT);
  const short = seen.flatMap(({ from: start, to: end, room }) => pieces([start, end]).map(([a, b]) => ({ from: a, to: b, room })));
  for (const stretch of short) {
    const chart = mesh.chart({
      origin: point(stretch.from, top), u, v, normal,
      size: [stretch.to - stretch.from, top - bottom], density: density(data, stretch.room, "wall"), room: stretch.room,
    });
    for (const { finish, parts, out = 0 } of layers) {
      const heights = parts.flatMap((part) => [part.bottom, part.top]);
      for (const part of parts) {
        const a = Math.max(part.from, stretch.from);
        const b = Math.min(part.to, stretch.to);
        if (b - a < 0.002) continue;
        // Neighbours are cut at the same heights, so that no gaps open between them.
        const rows = cuts([part.bottom, part.top], heights).map((y) => part.top - y).reverse();
        mesh.grid(finish, point(a, part.top, out), [u, v, normal], [0, b - a], rows, { chart, uv: [a, -part.top] });
      }
    }
  }
}

/** Everything of a straight wall that is not an opening or its glass. */
function solidParts(wall: Wall): Rect[] {
  const start = isAlongX(wall.from, wall.to) ? wall.from[0] : wall.from[1];
  return wallParts(wall)
    .filter((part) => !part.glass)
    .map((part) => ({ from: start + part.from, to: start + part.to, bottom: wall.y + part.bottom, top: wall.y + part.top }));
}

/** What the covers leave of the parts, in as few pieces as possible along the wall. */
function uncovered(parts: readonly Rect[], covers: readonly Rect[]): Rect[] {
  return parts.flatMap((part) => {
    const near = covers.filter((cover) => overlap([part.from, part.to], [cover.from, cover.to]) && overlap([part.bottom, part.top], [cover.bottom, cover.top]));
    const rows = cuts([part.bottom, part.top], near.flatMap((cover) => [cover.bottom, cover.top]));
    return rows.slice(1).flatMap((top, i) => {
      const bottom = rows[i]!;
      const beside = near.filter((cover) => within((bottom + top) / 2, [cover.bottom, cover.top]));
      const lines = cuts([part.from, part.to], beside.flatMap((cover) => [cover.from, cover.to]));
      return lines.slice(1)
        .map((to, k) => ({ from: lines[k]!, to, bottom, top }))
        .filter(({ from, to }) => !beside.some((cover) => within((from + to) / 2, [cover.from, cover.to])));
    });
  });
}

function buildWall({ map, mesh }: Builder, wall: Wall): void {
  const { data } = map;
  const { from, to, y, h, m, far = m, thick = WALL_THICKNESS, dado, rail } = wall;
  const axis = isAlongX(from, to) ? "x" : "z";
  const [start, end] = axis === "x" ? [from[0], to[0]] : [from[1], to[1]];
  const plane = axis === "x" ? from[1] : from[0];
  // Where walls overlap, such as those of two storeys, only the later one is drawn. Two surfaces in one place flicker.
  const later = data.walls.slice(data.walls.indexOf(wall) + 1).filter(
    (other) => !other.rise && other.m !== "glass" && (other.thick ?? WALL_THICKNESS) === thick &&
      (axis === "x" ? isAlongX(other.from, other.to) && other.from[1] === plane : other.from[0] === plane && other.to[0] === plane),
  );
  const parts = uncovered(solidParts(wall), later.flatMap(solidParts));
  const low = h < 2;

  for (const facing of [-1, 1] as const) {
    const material = facing > 0 ? far : m;
    const layers: { finish: Finish; parts: readonly Rect[]; out?: number }[] = [{ finish: finishOf(material), parts }];
    const clad = dado?.side === facing ? dado : undefined;
    if (clad) {
      const lower = parts
        .filter((part) => part.bottom < y + clad.h - 0.01)
        .map((part) => ({ ...part, top: Math.min(part.top, y + clad.h) }));
      layers.push({ finish: finishOf(clad.m), parts: lower, out: 0.03 });
      mesh.thing(spaceAt(data, ...onSide(axis, (start + end) / 2, plane, facing, 0.4, y + 1)), () => {
        for (const part of lower.filter(({ top }) => top > y + clad.h - 0.01)) {
          ledge(mesh, finishOf(clad.m), axis, part.from, part.to, plane, facing, y + clad.h - 0.03, y + clad.h + 0.01, 0.045);
        }
      });
    }
    const bare = m === "washTile" || material === "washTile" || material === "cladding" || material === "blackStone" || clad;
    if (!low && !bare) {
      const strips = parts.filter((part) => part.bottom < y + 0.01).map((part) => ({ ...part, top: y + SKIRTING.height }));
      layers.push({ finish: PARTS.skirting, parts: strips, out: SKIRTING.depth });
    }
    side(data, mesh, {
      axis, at: plane + (facing * thick) / 2, facing, from: start - thick / 2, to: end + thick / 2, bottom: y, top: y + h,
      look: y + Math.min(1, h / 2), layers,
    });
  }

  // Ends that no other wall covers.
  for (const [along, way] of [[start - thick / 2, -1], [end + thick / 2, 1]] as const) {
    const inwards = axis === "x" ? ([along - way * 0.04, plane] as const) : ([plane, along - way * 0.04] as const);
    if (data.walls.some((other) => other !== wall && !other.rise && covers(other, inwards, y + h / 2)) || insideBlock(data, inwards, y + h / 2)) continue;
    const other = axis === "x" ? "z" : "x";
    side(data, mesh, {
      axis: other, at: along, facing: way, from: plane - thick / 2, to: plane + thick / 2, bottom: y, top: y + h,
      look: y + Math.min(1, h / 2), layers: [{ finish: finishOf(m), parts: [{ from: plane - thick / 2, to: plane + thick / 2, bottom: y, top: y + h }] }],
    });
  }

  if (low) {
    mesh.thing(spaceAt(data, ...onSide(axis, (start + end) / 2, plane, 1, 0.4, y + 1)), () =>
      coping(mesh, finishOf(m), axis, [start - thick / 2, end + thick / 2], plane, thick, y + h),
    );
  }
  if (rail) {
    const [a, b] = [onSide(axis, start, plane, 1, 0, y + h), onSide(axis, end, plane, 1, 0, y + h)];
    handrail(data, mesh, a, b);
  }

  for (const hole of wall.open ?? []) {
    opening({
      mesh, hole, shape: OPENINGS[hole.kind], thick, wall: { near: finishOf(m), far: finishOf(far) },
      // Turned so that the front of a door is the side that its leaves stand on.
      at: (turnedTo: 1 | -1) => standing(onSide(axis, hole.at, plane, 1, 0, y + (hole.up ?? 0)), (axis === "x" ? 0 : 90) + (turnedTo > 0 ? 0 : 180)),
      room: (facing: 1 | -1) => spaceAt(data, ...onSide(axis, hole.at, plane, facing, 0.6, y + (hole.up ?? 0) + 0.8)),
      isPublic: (room: number) => isPublic(data, room),
    });
  }
}

function onSide(axis: "x" | "z", along: number, plane: number, facing: 1 | -1, out: number, y: number): [number, number, number] {
  return axis === "x" ? [along, y, plane + facing * out] : [plane + facing * out, y, along];
}

function covers({ from, to, y, h, thick = WALL_THICKNESS }: Wall, [x, z]: Vec2, height: number): boolean {
  const half = thick / 2;
  return (
    within(x, [Math.min(from[0], to[0]) - half, Math.max(from[0], to[0]) + half]) &&
    within(z, [Math.min(from[1], to[1]) - half, Math.max(from[1], to[1]) + half]) &&
    within(height, [y, y + h])
  );
}
const insideBlock = (data: MapData, [x, z]: Vec2, y: number) =>
  data.blocks.some((block) => within(x, block.x) && within(z, block.z) && within(y, block.y));

/** A strip that sticks out of a wall. */
function ledge(mesh: MeshWriter, finish: Finish, axis: "x" | "z", from: number, to: number, plane: number, facing: 1 | -1, low: number, high: number, out: number): void {
  const [a, b] = facing > 0 ? [plane + WALL_THICKNESS / 2, plane + WALL_THICKNESS / 2 + out] : [plane - WALL_THICKNESS / 2 - out, plane - WALL_THICKNESS / 2];
  if (axis === "x") box(mesh, finish, [from, low, a], [to, high, b], { soft: 0.006 });
  else box(mesh, finish, [a, low, from], [b, high, to], { soft: 0.006 });
}

/** The top of a low wall. */
function coping(mesh: MeshWriter, finish: Finish, axis: "x" | "z", [from, to]: Range, plane: number, thick: number, y: number): void {
  const half = thick / 2 + 0.012;
  if (axis === "x") box(mesh, finish, [from, y - 0.03, plane - half], [to, y + 0.012, plane + half], { soft: 0.008 });
  else box(mesh, finish, [plane - half, y - 0.03, from], [plane + half, y + 0.012, to], { soft: 0.008 });
}

/** A steel rail on flat posts, along the top of a low wall. */
function handrail(data: MapData, mesh: MeshWriter, a: Vec3, b: Vec3, height = 0.32): void {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const along = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
  const flat = unit([along[0], 0, along[2]]);
  const count = Math.max(2, Math.round(length / 1.3) + 1);
  const inset = Math.min(0.18, length / 4);
  mesh.thing(spaceAt(data, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 0.5, (a[2] + b[2]) / 2), () => {
    tube(mesh, PARTS.steel, steps(length, 1.1).map((d) => add(add(a, along, d), [0, 1, 0], height)), 0.026, { sides: 10 });
    for (let i = 0; i < count; i++) {
      const foot = add(a, along, inset + ((length - 2 * inset) * i) / (count - 1));
      const turn = Math.abs(flat[0]) > 0.5 ? 0 : 90;
      mesh.within(standing(foot, turn), () => {
        box(mesh, PARTS.creamSteel, [-0.03, -0.02, -0.006], [0.03, height - 0.02, 0.006], { soft: 0.003 });
        box(mesh, PARTS.creamSteel, [-0.05, 0.004, -0.04], [0.05, 0.02, 0.04], { soft: 0.003 });
      });
    }
  });
}

/** The low wall beside a flight of stairs, which climbs along with it. */
function buildSlope({ map: { data }, mesh }: Builder, wall: Wall): void {
  const { from, to, y, h, m, far = m, rise = 0, thick = WALL_THICKNESS, rail } = wall;
  const axis = isAlongX(from, to) ? "x" : "z";
  const [start, end] = axis === "x" ? [from[0], to[0]] : [from[1], to[1]];
  const plane = axis === "x" ? from[1] : from[0];
  const length = end - start;
  const peak = y + h + Math.max(0, rise);
  const base = y + Math.min(0, rise);
  const u: Vec3 = axis === "x" ? [1, 0, 0] : [0, 0, 1];

  for (const facing of [-1, 1] as const) {
    const middle = onSide(axis, (start + end) / 2, plane, facing, 0.4, y + rise / 2 + h / 2);
    const room = spaceAt(data, ...middle);
    const normal: Vec3 = axis === "x" ? [0, 0, facing] : [facing, 0, 0];
    const chart = mesh.chart({
      origin: onSide(axis, start, plane, facing, thick / 2, peak), u, v: [0, -1, 0], normal,
      size: [length, peak - base], density: density(data, room, "wall"), room,
    });
    const corner = (along: number, height: number) => ({
      at: onSide(axis, start + along, plane, facing, thick / 2, height), normal, uv: [start + along, -height] as Vec2,
    });
    mesh.shape(finishOf(facing > 0 ? far : m), [corner(0, y + h), corner(length, y + rise + h), corner(length, y + rise), corner(0, y)], [0, 1, 2, 0, 2, 3], chart);
  }

  const slope = unit(add(scale(u, length), [0, rise, 0]));
  const across: Vec3 = axis === "x" ? [0, 0, 1] : [1, 0, 0];
  const run = Math.hypot(length, rise);
  mesh.thing(spaceAt(data, ...onSide(axis, (start + end) / 2, plane, 1, 0.4, y + rise / 2 + h + 0.3)), () => {
    const origin = add(onSide(axis, start, plane, 1, 0, y + h + 0.006), across, -thick / 2 - 0.012);
    const up = unit([-slope[0] * slope[1], slope[0] ** 2 + slope[2] ** 2, -slope[2] * slope[1]]);
    mesh.grid(finishOf(m), origin, [slope, across, up], steps(run, 0.9), [0, thick + 0.024]);
    for (const end of [0, thick + 0.024]) {
      const out: Vec3 = end === 0 ? scale(across, -1) : across;
      mesh.grid(finishOf(m), add(origin, across, end), [slope, scale(up, -1), out], steps(run, 0.9), [0, 0.035]);
    }
  });
  if (rail) {
    handrail(data, mesh, onSide(axis, start, plane, 1, 0, y + h), onSide(axis, end, plane, 1, 0, y + h + rise));
  }
}

/** Glass panels between steel posts, with a rail on top. */
function buildBalustrade({ map: { data }, mesh }: Builder, { from, to, y, h }: Wall): void {
  const a: Vec3 = [from[0], y, from[1]];
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const along = unit([to[0] - from[0], 0, to[1] - from[1]]);
  const marks = steps(length, 1.25);
  mesh.thing(spaceAt(data, (from[0] + to[0]) / 2 - 0.3, y + 0.5, (from[1] + to[1]) / 2 - 0.3), () => {
    tube(mesh, PARTS.steel, marks.map((d) => add(add(a, along, d), [0, 1, 0], h - 0.026)), 0.026, { sides: 10 });
    for (const d of marks) {
      mesh.within(standing(add(a, along, d), Math.abs(along[0]) > 0.5 ? 0 : 90), () => {
        box(mesh, PARTS.steel, [-0.02, 0, -0.006], [0.02, h - 0.04, 0.006], { soft: 0.003, step: 0.4 });
        box(mesh, PARTS.steel, [-0.045, 0, -0.045], [0.045, 0.012, 0.045], { soft: 0.004 });
      });
    }
  });
  for (let i = 1; i < marks.length; i++) {
    const gap = 0.035;
    mesh.pane(GLASS.railing, add(add(a, along, marks[i - 1]! + gap), [0, 1, 0], 0.09), scale(along, marks[i]! - marks[i - 1]! - 2 * gap), [0, h - 0.18, 0]);
  }
}

function buildBlock({ map: { data }, mesh }: Builder, { x, y, z, m }: MapData["blocks"][number]): void {
  // Where a lift opens, there is only a cabin behind the front.
  const doors = liftDoorsOf(data).filter(({ at, opens }) => opens && at[2] === z[1] && within(at[0], x))
    .map(({ at }) => ({ from: at[0] - LIFT_DOOR.width / 2, to: at[0] + LIFT_DOOR.width / 2, bottom: at[1], top: at[1] + LIFT_DOOR.height }));
  for (const axis of ["x", "z"] as const) {
    const [along, plane] = axis === "x" ? [x, z] : [z, x];
    for (const facing of [-1, 1] as const) {
      const part = { from: along[0], to: along[1], bottom: y[0], top: y[1] };
      // Upper floors look at their own part of it.
      const levels = cuts(y, BETWEEN);
      for (let i = 1; i < levels.length; i++) {
        const [bottom, top] = [levels[i - 1]!, levels[i]!];
        side(data, mesh, {
          axis, at: facing < 0 ? plane[0] : plane[1], facing, from: along[0], to: along[1], bottom, top, look: bottom + 0.5,
          layers: [{ finish: finishOf(m), parts: uncovered([{ ...part, bottom, top }], axis === "x" && facing > 0 ? doors : []) }],
        });
      }
    }
  }
  if (y[1] < 4) {
    mesh.thing(spaceAt(data, x[0] - 0.4, y[1], (z[0] + z[1]) / 2), () =>
      box(mesh, finishOf(m), [x[0] - 0.015, y[1] - 0.03, z[0] - 0.015], [x[1] + 0.015, y[1] + 0.015, z[1] + 0.015], { soft: 0.006 }),
    );
  }
}

/** The direction in which a flight climbs. */
const CLIMB = { north: [0, 0, -1], south: [0, 0, 1], east: [1, 0, 0], west: [-1, 0, 0] } as const;

function buildSmoothRamp({ map: { data }, mesh }: Builder, { x, z, y, up, m, side: edge = "wall" }: Ramp): void {
  const along = CLIMB[up];
  const alongX = along[0] !== 0;
  const [run, width] = alongX ? [x[1] - x[0], z[1] - z[0]] : [z[1] - z[0], x[1] - x[0]];
  const rise = y[1] - y[0];
  const across: Vec3 = alongX ? [0, 0, 1] : [1, 0, 0];
  const origin: Vec3 = [along[0] < 0 ? x[1] : x[0], y[0], along[2] < 0 ? z[1] : z[0]];
  const slope = unit(add(along, [0, rise / run, 0]));
  const normal = unit(add([0, 1, 0], along, -rise / run));
  const length = Math.hypot(run, rise);
  const room = spaceAt(data, (x[0] + x[1]) / 2, y[1] + 0.2, (z[0] + z[1]) / 2);
  const chart = mesh.chart({ origin, u: across, v: slope, normal, size: [width, length], density: density(data, room, "floor"), room });
  mesh.grid(finishOf(m), origin, [across, slope, normal], [0, width], [0, length], { chart });

  mesh.thing(room, () => {
    for (const end of [0, width]) {
      const out = scale(across, end === 0 ? -1 : 1);
      const corners = steps(run, 0.8).flatMap((d) => {
        const foot = add(add(origin, across, end), along, d);
        return [foot, add(foot, [0, 1, 0], (rise * d) / run)].map((at) => ({ at, normal: out, uv: [d, at[1]] as Vec2 }));
      });
      const triangles = steps(run, 0.8).slice(1).flatMap((_, i) => [i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2]);
      mesh.shape(finishOf(edge), corners, triangles);
    }
  });
}

function buildStairs({ map: { data }, mesh }: Builder, { x, z, y, up, m, side: edge = m, hangs }: Ramp): void {
  const along = CLIMB[up];
  const alongX = along[0] !== 0;
  const [run, width] = alongX ? [x[1] - x[0], z[1] - z[0]] : [z[1] - z[0], x[1] - x[0]];
  const [bottom, top] = y;
  const count = Math.round((top - bottom) / STEP_RISE);
  const depth = run / count;
  const height = (top - bottom) / count;
  const across: Vec3 = alongX ? [0, 0, 1] : [1, 0, 0];
  const origin: Vec3 = [along[0] < 0 ? x[1] : x[0], 0, along[2] < 0 ? z[1] : z[0]];
  const tread = finishOf(m);
  const back = scale(along, -1);
  const columns = steps(width, 0.55);
  // The slope that people walk on passes through the middle of every step.
  const levelOf = (i: number) => bottom + (i + 0.6) * height;

  // A flight that stands on the floor is closed at its back as well, unless another floor begins there.
  const head = add(add(origin, along, run), across, width / 2);
  const [bx, , bz] = add(head, along, 0.05);
  if (!hangs && !data.slabs.some((slab) => within(bx, slab.x) && within(bz, slab.z) && within((bottom + top) / 2, [slab.top - slab.thick, slab.top]))) {
    const [axis, at, [from, to]] = alongX ? (["z", head[0], z] as const) : (["x", head[2], x] as const);
    side(data, mesh, {
      axis, at, facing: along[0] + along[2] > 0 ? 1 : -1, from, to, bottom, top, look: bottom + 1,
      layers: [{ finish: finishOf(edge), parts: [{ from, to, bottom, top }] }],
    });
  }

  for (let i = 0; i < count; i++) {
    const level = levelOf(i);
    const foot = add(origin, along, i * depth);
    const front = add(foot, [0, 1, 0], level);
    const rise = i === 0 ? level - bottom : height;
    const room = spaceAt(data, foot[0] + along[0] * 0.1 + across[0] * width * 0.5, level + 0.4, foot[2] + along[2] * 0.1 + across[2] * width * 0.5);
    mesh.thing(room, () => {
      mesh.grid(tread, front, [across, along, [0, 1, 0]], columns, [0, depth], { uv: [0, i * 0.31] });
      mesh.grid(PARTS.nosing, add(front, [0, 1, 0], 0.0015), [across, along, [0, 1, 0]], columns, [0.004, 0.045]);
      mesh.grid(tread, front, [across, [0, -1, 0], back], columns, [0, rise], { uv: [0, i * 0.31 + depth] });
      for (const end of [0, width]) {
        const out = scale(across, end === 0 ? -1 : 1);
        const start = add(front, across, end);
        if (hangs) {
          // The side of a hanging flight follows the slope below.
          const low = (k: number) => bottom + (k * (top - bottom)) / count - hangs;
          const corners = ([[0, level], [depth, level], [depth, low(i + 1)], [0, low(i)]] as const).map(([d, h]) => ({
            at: add([start[0], h, start[2]], along, d), normal: out, uv: [i * depth + d, -h] as Vec2,
          }));
          mesh.shape(finishOf(edge), corners, [0, 1, 2, 0, 2, 3]);
        } else {
          mesh.grid(finishOf(edge), start, [along, [0, -1, 0], out], [0, depth], steps(level - bottom, 0.8), { uv: [i * depth, -level] });
        }
      }
      if (hangs) {
        const under = add(foot, [0, 1, 0], bottom + i * height - hangs);
        const slope = unit(add(along, [0, height / depth, 0]));
        mesh.grid(finishOf("ceiling"), under, [across, slope, unit(add([0, -1, 0], along, height / depth))], columns, [0, Math.hypot(depth, height)]);
      }
    });
  }
}

/** The wall of glass around the hall. */
function buildCurtain({ map: { data }, mesh }: Builder, { points, y, h }: MapData["curtains"][number]): void {
  const rows = [0.12, 2.9, 5.65, h - 0.12].filter((level) => level <= h);
  points.slice(1).forEach((to, i) => {
    const from = points[i]!;
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const along = unit([to[0] - from[0], 0, to[1] - from[1]]);
    const a: Vec3 = [from[0], y, from[1]];
    const turn = (-Math.atan2(along[2], along[0]) * 180) / Math.PI;
    const marks = steps(length, 1.45);
    const inside = spaceAt(data, (from[0] + to[0]) / 2, y + 1, (from[1] + to[1]) / 2);
    mesh.thing(inside, () => {
      marks.forEach((d, k) => {
        if (k === marks.length - 1 && i < points.length - 2) return;
        mesh.within(standing(add(a, along, d), turn), () =>
          box(mesh, PARTS.whiteFrame, [-0.032, 0, -0.09], [0.032, h, 0.09], { soft: 0.006, step: 0.7 }),
        );
      });
      mesh.within(standing(a, turn), () => {
        for (const level of rows) box(mesh, PARTS.whiteFrame, [0, level - 0.035, -0.055], [length, level + 0.035, 0.055], { soft: 0.005, step: 0.7 });
        box(mesh, PARTS.skirting, [0, 0, -0.07], [length, 0.09, 0.07], { soft: 0.005, step: 0.7 });
      });
    });
    const { z: across } = standing(a, turn);
    const middle = add(add(a, along, length / 2), [0, 1, 0], 1);
    const inwards = spaceAt(data, ...add(middle, across, 0.6)) === OUTSIDE ? -1 : 1;
    for (let k = 1; k < marks.length; k++) {
      for (let j = 1; j < rows.length; j++) {
        const [low, high] = [rows[j - 1]! + 0.035, rows[j]! - 0.035];
        const [corner, w] = [add(add(a, along, marks[k - 1]! + 0.032), [0, 1, 0], low), marks[k]! - marks[k - 1]! - 0.064];
        const random = randomFrom(i * 131 + k * 17 + j * 5 + 9);
        if (random() > 0.11) {
          mesh.pane(GLASS.facade, corner, scale(along, w), [0, high - low, 0]);
          continue;
        }
        brokenPane(mesh, GLASS.facade, corner, scale(along, w), [0, high - low, 0], random);
        const foot = add(add([a[0], y, a[2]], along, (marks[k - 1]! + marks[k]!) / 2), across, inwards * 0.55);
        splinters(mesh, random, foot, [0.8, 0.8], j === 1 ? 34 : 20);
        if (j === 1) mesh.thing(inside, () => boardUp(mesh, standing(add(add(corner, along, w / 2), across, inwards * 0.105), turn), w, high - low, random));
      }
    }
  });
}

const PLANK: Finish = { layer: "plank", color: "#7d6446", rough: 1.2 };

/** Planks that somebody nailed over a broken pane in a hurry. */
function boardUp(mesh: MeshWriter, place: Placement, w: number, h: number, random: () => number): void {
  mesh.within(place, () => {
    const count = 4;
    for (let i = 0; i < count; i++) {
      if (i === 1 && random() < 0.7) continue;
      const at: Vec3 = [(random() - 0.5) * 0.1, h * (0.16 + (0.72 * i) / (count - 1)) + (random() - 0.5) * 0.12, i * 0.004];
      const half = w / 2 + 0.1 + random() * 0.14;
      const angle = (random() - 0.5) * 0.3;
      const [c, s] = [Math.cos(angle), Math.sin(angle)];
      mesh.within({ x: [c, s, 0], y: [-s, c, 0], z: [0, 0, 1], at }, () => {
        box(mesh, PLANK, [-half, -0.085, -0.011], [half, 0.085, 0.011], { soft: 0.003, step: 0.5 });
        for (const side of [-1, 1]) for (const nail of [-0.04, 0.04]) box(mesh, PARTS.steel, [side * (w / 2 + 0.01) - 0.004, nail - 0.004, 0.011], [side * (w / 2 + 0.01) + 0.004, nail + 0.004, 0.0135]);
      });
    }
  });
}

function buildColumn({ map: { data }, mesh }: Builder, { at, r, y, h, m }: MapData["columns"][number]): void {
  const lines = steps(h, 0.6);
  const bare = m === "bareConcrete";
  // One thing for every floor that it passes, because the light differs.
  const floors = cuts([0, h], y < 4.8 && y + h > 6 ? [4.65 - y] : []);
  for (let i = 1; i < floors.length; i++) {
    const [low, high] = [floors[i - 1]!, floors[i]!];
    mesh.thing(spaceAt(data, at[0] + r + 0.3, y + low + 1, at[1]), () => {
      const inner = lines.filter((line) => line > low + 0.05 && line < high - 0.05);
      lathe(mesh, finishOf(m), [low, ...inner, high].map((line) => [r, line] as const), { at: [at[0], y, at[1]], sides: 32 });
      if (i === 1) lathe(mesh, PARTS.skirting, [[r + 0.012, 0], [r + 0.012, 0.09], [r, 0.1]], { at: [at[0], y, at[1]], sides: 32 });
      if (i === 1 && bare && h > 8) {
        // The steel ring that carries the spotlights.
        lathe(mesh, PARTS.steel, [[r, 2.52], [r + 0.02, 2.53], [r + 0.02, 2.66], [r, 2.67]], { at: [at[0], y, at[1]], sides: 32 });
        const spot = spotlightOn(at, r, y + 2.6);
        const head = () => lathe(mesh, PARTS.steel, [[0, -0.09], [0.045, -0.085], [0.062, 0.06], [0.055, 0.06], [0.045, 0.02], [0, 0.02]], { sides: 14 });
        for (let k = 0; k < 4; k++) {
          const usual = 45 + k * 90;
          const works = spot && Math.cos(((usual - spot.turn) * Math.PI) / 180) > 0.75;
          mesh.within(standing([at[0], y + 2.6, at[1]], works ? spot.turn : usual), () => {
            box(mesh, PARTS.steel, [-0.02, -0.02, r + 0.01], [0.02, 0.02, r + 0.12], { soft: 0.004 });
            // Those that are dead droop.
            const nod = [0.94, 0.2, 0.75, -0.3][k]!;
            if (!works) mesh.within({ x: [1, 0, 0], y: [0, nod, Math.sqrt(1 - nod * nod)], z: [0, -Math.sqrt(1 - nod * nod), nod], at: [0, 0.02, r + 0.17] }, head);
          });
          if (!works) continue;
          mesh.within(spot.place, () => {
            head();
            lathe(mesh, { layer: "plastic", color: "#fff6e6", glow: 5, zone: zonesOf(data).spotlight }, [[0.05, 0.035], [0, 0.038]], { sides: 14 });
          });
        }
      }
    });
  }
}
