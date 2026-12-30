import type { CompiledMap } from "@night-shift/shared/map";
import { type AirData, airOf } from "./air-map";
import { type Building, buildBuilding } from "./build";
import type { GlassLook } from "./glass";
import { hexToLinear } from "./finishes";
import { type Cell, LIGHT_MAP, packCharts } from "./light-map";
import { add, cross, type OnItsOwn, type Pane, scale, unit, type Vec3 } from "./mesh";
import { damage } from "./damage";
import { STAINS } from "./haunting";
import { spaceAt } from "./spaces";
import { spill } from "./stains";

// Turns the building and its light into the numbers that the graphics card reads.

/** One draw call: everything of one room that is lit in the same way, or what is drawn on its own. */
export interface DrawData extends OnItsOwn {
  room: number;
  charted: boolean;
  position: Float32Array;
  /** Direction, and how much the vertex is in a corner. */
  normal: Int16Array;
  uv: Float32Array;
  tint: Uint8Array;
  look: Uint8Array;
  /** The three zones that light it, and the view that it reflects. */
  zones: Uint8Array;
  /** Position on the light map, for charted parts, or how much light each zone gives. */
  light: Uint16Array | Uint8Array;
  index: Uint16Array | Uint32Array;
}

export interface GlassData {
  position: Float32Array;
  normal: Int16Array;
  uv: Float32Array;
  /** Colour, and how dark it is. */
  tint: Uint8Array;
  /** The views in front and behind, and how dirty it is. */
  look: Uint8Array;
  index: Uint16Array | Uint32Array;
}

export interface Prepared {
  meshes: DrawData[];
  glass: GlassData;
  /** Water and blood, which are drawn over everything else. */
  stains: DrawData[];
  air: AirData;
}

/** What `bun run light` writes next to the light map. */
export interface StoredLight {
  /** Tells for which building the light was worked out. */
  mark: readonly number[];
  /** Three zones for every chart, then for every thing. */
  charts: Uint8Array;
  things: Uint8Array;
  /** Light of the three zones and the sky for every vertex that is not on a chart, and how much it is in a corner. */
  vertices: Uint8Array;
  corners: Uint8Array;
}

/** How much there is of the building, and where its middle lies. */
export function markOf({ charts, things, meshes }: Building): [charts: number, things: number, vertices: number, x: number, y: number, z: number] {
  let count = 0;
  let all = 0;
  const middle = [0, 0, 0];
  for (const { charted, position } of meshes) {
    if (!charted) count += position.length / 3;
    all += position.length / 3;
    for (let i = 0; i < position.length; i++) middle[i % 3]! += position[i]!;
  }
  return [charts.length, things, count, middle[0]! / all, middle[1]! / all, middle[2]! / all];
}

const MARK_BYTES = 24;
/** Numbers for every vertex: light of the three zones and the sky. */
const AMOUNTS = 4;

/** `zones` has the three zones of every chart, and then of every thing. */
export function writeLight(mark: readonly number[], zones: Uint8Array, vertices: Uint8Array, corners: Uint8Array): Uint8Array {
  const file = new Uint8Array(MARK_BYTES + zones.length + vertices.length + corners.length);
  new Float32Array(file.buffer, 0, 6).set(mark);
  file.set(zones, MARK_BYTES);
  // All numbers of one kind stand together, because they pack better that way.
  const [first, count] = [MARK_BYTES + zones.length, corners.length];
  for (let k = 0; k < AMOUNTS; k++) for (let i = 0; i < count; i++) file[first + k * count + i] = vertices[i * AMOUNTS + k]!;
  file.set(corners, first + vertices.length);
  return file;
}

export function readLight(file: ArrayBuffer): StoredLight {
  const mark = [...new Float32Array(file, 0, 6)];
  const [charts, things, count] = mark as [number, number, number];
  let at = MARK_BYTES;
  const next = (length: number) => new Uint8Array(file, (at += length) - length, length);
  const zones = { charts: next(charts * 3), things: next(things * 3) };
  const vertices = new Uint8Array(count * AMOUNTS);
  for (let k = 0; k < AMOUNTS; k++) {
    const amounts = next(count);
    for (let i = 0; i < count; i++) vertices[i * AMOUNTS + k] = amounts[i]!;
  }
  return { mark, ...zones, vertices, corners: next(count) };
}

/** Light only fits the building that it was made for. */
export function fits(building: Building, { mark }: StoredLight): boolean {
  return markOf(building).every((value, i) => Math.abs(value - mark[i]!) < 1e-4 * Math.max(1, Math.abs(value)));
}

/** The view of a room that was taken nearest to a point. */
function cellAt(cells: readonly Cell[], room: number, [x, y, z]: Vec3): number {
  let best = 0;
  let nearest = Number.POSITIVE_INFINITY;
  cells.forEach(({ room: other, eye }, i) => {
    const distance = Math.hypot(eye[0] - x, (eye[1] - y) * 0.5, eye[2] - z) + (other === room ? 0 : 1000);
    if (distance < nearest) [nearest, best] = [distance, i];
  });
  return best;
}

export function prepare(map: CompiledMap, light: StoredLight, cells: readonly Cell[]): Prepared {
  const building = buildBuilding(map);
  const spots = packCharts(building.charts);
  if (!fits(building, light)) throw new Error("the light is out of date: run `bun run light`");
  const chartCells = building.charts.map(({ origin, u, v, size, room, normal }) =>
    cellAt(cells, room, add(add(add(origin, u, size[0] / 2), v, size[1] / 2), normal, 0.5)),
  );

  let vertex = 0;
  const meshes = building.meshes.map((mesh): DrawData => {
    const { room, charted, rack, leaf, chain, lift, position, normal, uv, tint, look, owner, place, index } = mesh;
    const count = owner.length;
    const zones = new Uint8Array(count * 4);
    const from = charted ? light.charts : light.things;
    // Every thing goes by its first corner.
    const thingCells = new Map<number, number>();
    for (let i = 0; i < count; i++) {
      const id = owner[i]!;
      let cell = charted ? chartCells[id] : thingCells.get(id);
      if (cell === undefined) {
        cell = cellAt(cells, room, [position[i * 3]!, position[i * 3 + 1]!, position[i * 3 + 2]!]);
        thingCells.set(id, cell);
      }
      zones[i * 4] = from[id * 3]!;
      zones[i * 4 + 1] = from[id * 3 + 1]!;
      zones[i * 4 + 2] = from[id * 3 + 2]!;
      zones[i * 4 + 3] = cell;
    }
    let stored: Uint16Array | Uint8Array;
    if (charted) {
      stored = new Uint16Array(count * 2);
      for (let i = 0; i < count; i++) {
        const chart = building.charts[owner[i]!]!;
        const spot = spots[owner[i]!]!;
        for (const k of [0, 1] as const) {
          const [start, texels] = k === 0 ? [spot.x, spot.w] : [spot.y, spot.h];
          const along = Math.min(1, Math.max(0, place[i * 2 + k]! / chart.size[k]));
          stored[i * 2 + k] = Math.round(((start + 0.5 + along * (texels - 1)) / LIGHT_MAP[k]) * 65535);
        }
      }
    } else {
      stored = light.vertices.slice(vertex * 4, (vertex + count) * 4);
      for (let i = 0; i < count; i++) normal[i * 4 + 3] = Math.round((light.corners[vertex + i]! / 255) * 32767);
      vertex += count;
    }
    return {
      room, charted, rack, leaf, chain, lift, position, normal, uv, tint, look, zones, light: stored,
      index: count < 65536 ? Uint16Array.from(index) : index,
    };
  });
  const spilled = [...damage(map.data), ...STAINS];
  const [still, sliding] = [meshes.filter(({ rack, leaf, chain, lift }) => (rack ?? leaf ?? chain ?? lift) === undefined), meshes.filter(({ lift }) => lift !== undefined)];
  return {
    meshes,
    glass: prepareGlass(map, building.panes, cells),
    // Nothing is spilled on what is not always there, because it would hang in the air then. What is on the leaves of the lifts slides aside with them.
    stains: [...spill(spilled, still, building.panes), ...sliding.flatMap((mesh) => spill(spilled, [mesh], []).map((stain) => ({ ...stain, lift: mesh.lift })))],
    air: airOf(map, building.lamps, building.panes),
  };
}

function prepareGlass({ data }: CompiledMap, panes: readonly Pane[], cells: readonly Cell[]): GlassData {
  const glass: GlassData = {
    position: new Float32Array(panes.length * 12),
    normal: new Int16Array(panes.length * 16),
    uv: new Float32Array(panes.length * 8),
    tint: new Uint8Array(panes.length * 16),
    look: new Uint8Array(panes.length * 16),
    index: new Uint16Array(panes.length * 6),
  };
  const colors = new Map<GlassLook, Vec3>();
  const cellBeside = (point: Vec3) => cellAt(cells, spaceAt(data, ...point), point);
  panes.forEach(({ look, origin, u, v, shard }, i) => {
    const normal = unit(cross(u, v));
    const middle = add(add(origin, u, 0.5), v, 0.5);
    const views = [cellBeside(add(middle, normal, 0.4)), cellBeside(add(middle, normal, -0.4))] as const;
    const size = [Math.hypot(...u), Math.hypot(...v)] as const;
    let color = colors.get(look);
    if (!color) {
      color = hexToLinear(look.tint);
      colors.set(look, color);
    }
    for (const [k, [a, b]] of ([[0, 0], [1, 0], shard ? [0, 1] : [1, 1], [0, 1]] as const).entries()) {
      const at = i * 4 + k;
      glass.position.set(add(add(origin, scale(u, a)), scale(v, b)), at * 3);
      glass.normal.set([normal[0] * 32767, normal[1] * 32767, normal[2] * 32767, 0], at * 4);
      // Every pane shows other smears.
      glass.uv.set([a * size[0] + ((i * 0.37) % 1) * 2, b * size[1] + ((i * 0.73) % 1) * 2], at * 2);
      glass.tint.set([...color.map((value) => Math.round(Math.sqrt(value) * 255)), Math.round(look.dark * 255)], at * 4);
      glass.look.set([views[0], views[1], Math.round(look.smears * 255), 0], at * 4);
    }
    glass.index.set([0, 1, 2, 0, 2, 3].map((corner) => i * 4 + corner), i * 6);
  });
  return glass;
}

