import type { CompiledMap } from "@night-shift/shared/map";
import { GLASS } from "./glass";
import type { Lamp } from "./lamps";
import { LUX, MOON } from "./light-map";
import { add, cross, dot, type Pane, scale, subtract, unit, type Vec3 } from "./mesh";
import { zonesOf } from "./spaces";

// Dust and damp hang in the air of the building, and light shows in it: as a glow around lamps, as cones
// below them, and as beams where the moon shines through windows. This finds out where, while the building loads.

/** A lamp and the walls around it, which its glow ends at. */
export interface AirLamp {
  at: Vec3;
  facing: Vec3;
  focus: number;
  /** Straight ahead, in the unit of three.js. */
  strength: number;
  zone: number;
  low: Vec3;
  high: Vec3;
}

/** What the moon sends through a row of windows: a slanted box from the glass to where the building stops it. */
export interface AirBeam {
  /** From a place to its share of the way across the windows, up the windows, and along the light. */
  rows: readonly [Row, Row, Row];
  middle: Vec3;
  /** How many panes lie side by side, whose frames cut the light into stripes. */
  panes: number;
}
type Row = readonly [x: number, y: number, z: number, shift: number];

export interface AirData {
  lamps: AirLamp[];
  beams: AirBeam[];
}

/** Lamps that are weaker than this do not show in the air, in candela. */
const FAINTEST = 9;
/** No glow reaches further than this, in metres. */
const FARTHEST = 11;

export function airOf(map: CompiledMap, lamps: readonly Lamp[], panes: readonly Pane[]): AirData {
  const walls = map.opaque.solids.map(({ center: { x, y, z }, size }): Walls => [
    [x - size.x / 2, y - size.y / 2, z - size.z / 2],
    [x + size.x / 2, y + size.y / 2, z + size.z / 2],
  ]);
  // The haze is in the building. Lamps of the street only shine in from outside.
  const { street } = zonesOf(map.data);
  return {
    lamps: lamps.filter(({ candela, zone }) => candela >= FAINTEST && zone !== street).map(({ at, facing, focus, candela, zone, u, v }) => {
      const [low, high] = around(walls, at, facing);
      const sides = [Math.hypot(...u), Math.hypot(...v)] as const;
      return { at: subtract(at, scale(facing, Math.min(0.12, Math.max(...sides) * 0.2))), facing, focus, strength: candela * LUX, zone, low, high };
    }),
    beams: beams(walls, panes),
  };
}

type Walls = readonly [low: Vec3, high: Vec3];

/** How far one can go from a place before a wall is in the way. */
function clear(walls: readonly Walls[], from: Vec3, way: Vec3, most: number): number {
  let nearest = most;
  for (const [low, high] of walls) {
    let [enter, leave] = [0, nearest];
    for (let k = 0; k < 3 && enter < leave; k++) {
      if (Math.abs(way[k]!) < 1e-6) {
        if (from[k]! <= low[k]! || from[k]! >= high[k]!) leave = -1;
        continue;
      }
      const [a, b] = [(low[k]! - from[k]!) / way[k]!, (high[k]! - from[k]!) / way[k]!];
      enter = Math.max(enter, Math.min(a, b));
      leave = Math.min(leave, Math.max(a, b));
    }
    if (enter < leave) nearest = enter;
  }
  return nearest;
}

/** The box of free space around a lamp. Doors and pillars do not count: the middle one of several looks decides. */
function around(building: readonly Walls[], at: Vec3, facing: Vec3): Walls {
  const near = FARTHEST + 2;
  const walls = building.filter((wall) => wall[0].every((value, k) => value < at[k]! + near && wall[1][k]! > at[k]! - near));
  const low = [...at] as [number, number, number];
  const high = [...at] as [number, number, number];
  // Lamps in a ceiling look around from below its beams, and those on a wall from a little in front of it.
  const from = add(at, facing, facing[1] < -0.5 && clear(walls, add(at, facing, 0.05), facing, 2) > 1.2 ? 0.9 : 0.08);
  for (const axis of [0, 1, 2] as const) {
    for (const side of [-1, 1] as const) {
      const way = [0, 0, 0].map((_, k) => (k === axis ? side : 0)) as unknown as Vec3;
      const looks = [-1.1, -0.5, 0, 0.55, 1.2].map((aside) => {
        const start = [...from] as [number, number, number];
        if (axis !== 1) start[2 - axis]! += aside;
        return clear(walls, start, way, FARTHEST);
      }).sort((a, b) => a - b);
      const far = looks[2]! + 0.02;
      if (side < 0) low[axis] = from[axis] - far;
      else high[axis] = from[axis] + far;
    }
  }
  return [low, high];
}

/** Rows of windows that the moon shines through, each with the panes that lie in one plane next to each other. */
function beams(walls: readonly Walls[], panes: readonly Pane[]): AirBeam[] {
  const rows = new Map<string, { out: Vec3; along: Vec3; plane: number; panes: { from: number; to: number; low: number; high: number }[] }>();
  for (const { look, origin, u, v, shard } of panes) {
    if (shard || (look !== GLASS.facade && look !== GLASS.window)) continue;
    let out = unit(cross(u, v));
    if (dot(out, MOON) < 0) out = scale(out, -1);
    if (dot(out, MOON) < 0.12 || Math.abs(out[1]) > 0.1) continue;
    const middle = add(add(origin, u, 0.5), v, 0.5);
    if (clear(walls, add(middle, out, 0.35), MOON, 40) < 40) continue;
    const along = unit(cross([0, 1, 0], out));
    const plane = dot(out, middle);
    const corners = [origin, add(origin, u), add(origin, v), add(add(origin, u), v)];
    const reach = corners.map((corner) => dot(corner, along));
    const heights = corners.map((corner) => corner[1]);
    const key = [...out, plane].map((value) => value.toFixed(1)).join(" ");
    let row = rows.get(key);
    if (!row) rows.set(key, (row = { out, along, plane, panes: [] }));
    row.panes.push({ from: Math.min(...reach), to: Math.max(...reach), low: Math.min(...heights), high: Math.max(...heights) });
  }

  return [...rows.values()].flatMap(({ out, along, plane, panes: list }) => {
    list.sort((a, b) => a.from - b.from);
    const groups: (typeof list)[] = [];
    let end = Number.NEGATIVE_INFINITY;
    for (const pane of list) {
      // A pier between two windows is wide enough to be seen as a gap.
      if (pane.from > end + 0.3) groups.push([]);
      groups.at(-1)!.push(pane);
      end = Math.max(end, pane.to);
    }
    return groups.map((group): AirBeam => {
      const [from, to] = [group[0]!.from, Math.max(...group.map((pane) => pane.to))];
      const [low, high] = [Math.min(...group.map((pane) => pane.low)), Math.max(...group.map((pane) => pane.high))];
      const at = (across: number, height: number): Vec3 => [out[0] * plane + along[0] * across, height, out[2] * plane + along[2] * across];
      const middle = at((from + to) / 2, (low + high) / 2);
      const down = scale(MOON, -1);
      // It ends where most of its light does.
      const deep = clear(walls, add(at((from + to) / 2, low + (high - low) * 0.8), out, -0.4), down, 16) + 0.4;
      const panes = new Set(group.map((pane) => pane.from.toFixed(1))).size;
      return { rows: solve(at(from, low), scale(along, to - from), [0, high - low, 0], scale(down, deep)), middle: add(middle, down, deep * 0.4), panes };
    });
  });
}

/** Turns a corner and three sides into rows that tell how far along each of the sides a place is. */
function solve(corner: Vec3, a: Vec3, b: Vec3, c: Vec3): [Row, Row, Row] {
  const size = dot(a, cross(b, c));
  return [cross(b, c), cross(c, a), cross(a, b)].map((way): Row => {
    const [x, y, z] = scale(way, 1 / size);
    return [x, y, z, -dot([x, y, z], corner)];
  }) as [Row, Row, Row];
}
