import type { CompiledMap } from "@night-shift/shared/map";
import { type Building, buildBuilding } from "./build";
import { type GlassLook } from "./glass";
import { hexToLinear } from "./finishes";
import { LIGHT_MAP_SIZE, packCharts } from "./light-map";
import { add, cross, type MeshData, type Pane, scale, unit, type Vec3 } from "./mesh";
import { spaceAt, zonesOf } from "./spaces";

// Turns the building and its light into the numbers that the graphics card reads.

/** One draw call: everything of one room that is lit in the same way. */
export interface DrawData {
  room: number;
  charted: boolean;
  position: Float32Array;
  normal: Int16Array;
  uv: Float32Array;
  tint: Uint8Array;
  look: Uint8Array;
  /** The three zones that light it, and its own room. */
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
  /** The rooms in front and behind, and how dirty it is. */
  look: Uint8Array;
  index: Uint16Array | Uint32Array;
}

export interface Prepared {
  meshes: DrawData[];
  glass: GlassData;
}

/** What `art/src/light.ts` writes next to the light map. */
export interface StoredLight {
  /** Three zones for every chart, then for every thing. */
  charts: Uint8Array;
  things: Uint8Array;
  /** Light of the three zones and the sky for every vertex that is not on a chart. */
  vertices: Uint8Array;
}

export function readLight(file: ArrayBuffer): StoredLight {
  const [charts, things, vertices] = new Uint32Array(file, 0, 3);
  let at = 12;
  const next = (length: number) => new Uint8Array(file, (at += length) - length, length);
  return { charts: next(charts! * 3), things: next(things! * 3), vertices: next(vertices! * 4) };
}

export function prepare(map: CompiledMap, light?: StoredLight): Prepared {
  const building = buildBuilding(map);
  const spots = packCharts(building.charts);
  if (light) checkLight(building, light);

  let vertex = 0;
  const meshes = building.meshes.map((mesh): DrawData => {
    const { room, charted, position, normal, uv, tint, look, owner, place, index } = mesh;
    const count = owner.length;
    const zones = new Uint8Array(count * 4);
    const from = charted ? light?.charts : light?.things;
    for (let i = 0; i < count; i++) {
      const at = owner[i]! * 3;
      zones[i * 4] = from ? from[at]! : room;
      zones[i * 4 + 1] = from ? from[at + 1]! : room;
      zones[i * 4 + 2] = from ? from[at + 2]! : room;
      zones[i * 4 + 3] = room;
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
          stored[i * 2 + k] = Math.round(((start + 0.5 + along * (texels - 1)) / LIGHT_MAP_SIZE) * 65535);
        }
      }
    } else {
      stored = light ? light.vertices.slice(vertex * 4, (vertex + count) * 4) : new Uint8Array(count * 4).fill(40);
      vertex += count;
    }
    return {
      room, charted, position, normal, uv, tint, look, zones, light: stored,
      index: count < 65536 ? Uint16Array.from(index) : index,
    };
  });
  return { meshes, glass: prepareGlass(map, building.panes) };
}

/** The light only fits the building that it was made for. */
function checkLight({ charts, things, meshes }: Building, light: StoredLight): void {
  const vertices = meshes.reduce((sum, mesh: MeshData) => sum + (mesh.charted ? 0 : mesh.owner.length), 0);
  const fits = light.charts.length === charts.length * 3 && light.things.length === things * 3 && light.vertices.length === vertices * 4;
  if (!fits) throw new Error("the light is out of date: run `bun run light`");
}

function prepareGlass({ data }: CompiledMap, panes: readonly Pane[]): GlassData {
  const glass: GlassData = {
    position: new Float32Array(panes.length * 12),
    normal: new Int16Array(panes.length * 16),
    uv: new Float32Array(panes.length * 8),
    tint: new Uint8Array(panes.length * 16),
    look: new Uint8Array(panes.length * 16),
    index: new Uint16Array(panes.length * 6),
  };
  const colors = new Map<GlassLook, Vec3>();
  const roomAt = (point: Vec3) => spaceAt(data, ...point);
  panes.forEach(({ look, origin, u, v }, i) => {
    const normal = unit(cross(u, v));
    const middle = add(add(origin, u, 0.5), v, 0.5);
    const rooms = [roomAt(add(middle, normal, 0.4)), roomAt(add(middle, normal, -0.4))] as const;
    const size = [Math.hypot(...u), Math.hypot(...v)] as const;
    let color = colors.get(look);
    if (!color) {
      color = hexToLinear(look.tint);
      colors.set(look, color);
    }
    for (const [k, [a, b]] of ([[0, 0], [1, 0], [1, 1], [0, 1]] as const).entries()) {
      const at = i * 4 + k;
      glass.position.set(add(add(origin, scale(u, a)), scale(v, b)), at * 3);
      glass.normal.set([normal[0] * 32767, normal[1] * 32767, normal[2] * 32767, 0], at * 4);
      // Every pane shows other smears.
      glass.uv.set([a * size[0] + ((i * 0.37) % 1) * 2, b * size[1] + ((i * 0.73) % 1) * 2], at * 2);
      glass.tint.set([...color.map((value) => Math.round(Math.sqrt(value) * 255)), Math.round(look.dark * 255)], at * 4);
      glass.look.set([rooms[0], rooms[1], Math.round(look.smears * 255), 0], at * 4);
    }
    glass.index.set([0, 1, 2, 0, 2, 3].map((corner) => i * 4 + corner), i * 6);
  });
  return glass;
}

export { zonesOf };
