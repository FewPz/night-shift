import { IT_BUILDING } from "@night-shift/shared/map";
import { type Building, buildBuilding } from "../../../apps/web/src/game/building/build";
import { LAYERS } from "../../../apps/web/src/game/building/finishes";
import { packCharts, type Spot } from "../../../apps/web/src/game/building/light-map";
import { GLOW_RANGE, type MeshData, TINT_RANGE } from "../../../apps/web/src/game/building/mesh";
import { type Bvh, buildBvh } from "./bvh";

// The building as lists of numbers, in the form that the graphics card reads.

/** A place where the light is worked out: a texel, a corner of a thing or one side of a probe. */
export interface Place {
  at: readonly number[];
  normal: readonly number[];
  owner: number;
}

export interface World {
  building: Building;
  spots: Spot[];
  /** Owners are the charts, then the things, then the probes. */
  charts: Uint32Array<ArrayBuffer>;
  firstPoint: number;
  /** Which place gives every corner of a thing its light, in the order of the meshes. */
  pointOf: Uint32Array;
  places: Places;
  /** What light can hit. `all` also has the thin layers that lie on floors and walls. */
  solid: Triangles;
  all: Triangles;
}

export interface Triangles {
  bvh: Bvh;
  /** Per triangle: a corner, two sides, its owner, how light its colour is and how much it glows. */
  shapes: Float32Array<ArrayBuffer>;
  /** Per triangle: where its corners find their light, and its colour. */
  infos: Uint32Array<ArrayBuffer>;
}

/** A growing list of places, eight numbers each. */
export class Places {
  private store = new Float32Array(1 << 23);
  private words = new Uint32Array(this.store.buffer);
  count = 0;

  add(x: number, y: number, z: number, owner: number, nx: number, ny: number, nz: number): number {
    const at = this.count * 8;
    if (at + 8 > this.store.length) {
      const bigger = new Float32Array(this.store.length * 2);
      bigger.set(this.store);
      this.store = bigger;
      this.words = new Uint32Array(bigger.buffer);
    }
    this.store[at] = x;
    this.store[at + 1] = y;
    this.store[at + 2] = z;
    this.words[at + 3] = owner;
    this.store[at + 4] = nx;
    this.store[at + 5] = ny;
    this.store[at + 6] = nz;
    return this.count++;
  }

  get values(): Float32Array<ArrayBuffer> {
    return this.store.subarray(0, this.count * 8);
  }
}

/** Texel positions on a chart are kept in 1/64 of a texel. */
export const TEXEL_STEPS = 64;

export function makeWorld(): World {
  const building = buildBuilding(IT_BUILDING);
  const { charts, meshes } = building;
  const spots = packCharts(charts);
  const places = new Places();

  // Every texel, just above its surface and never exactly in a corner of the room.
  const chartData = new Float32Array(charts.length * 12);
  const chartWords = new Uint32Array(chartData.buffer);
  charts.forEach(({ origin, u, v, normal, size, room }, i) => {
    const { w, h } = spots[i]!;
    chartWords.set([w, h, places.count, room], i * 12);
    chartData.set(u.map((value) => (value * size[0]) / (w - 1)), i * 12 + 4);
    chartData.set(v.map((value) => (value * size[1]) / (h - 1)), i * 12 + 8);
    for (let b = 0; b < h; b++) {
      const down = Math.min(size[1] - 0.012, Math.max(0.012, (b / (h - 1)) * size[1]));
      for (let a = 0; a < w; a++) {
        const along = Math.min(size[0] - 0.012, Math.max(0.012, (a / (w - 1)) * size[0]));
        places.add(
          origin[0] + u[0] * along + v[0] * down + normal[0] * 0.006,
          origin[1] + u[1] * along + v[1] * down + normal[1] * 0.006,
          origin[2] + u[2] * along + v[2] * down + normal[2] * 0.006,
          i, normal[0], normal[1], normal[2],
        );
      }
    }
  });

  const firstPoint = places.count;
  const pointOf = new Uint32Array(meshes.reduce((sum, { owner }) => sum + owner.length, 0));
  let vertex = 0;
  for (const mesh of meshes) {
    if (!mesh.charted) addPoints(mesh, charts.length, places, pointOf.subarray(vertex));
    vertex += mesh.owner.length;
  }

  return {
    building, spots, charts: chartWords, firstPoint, pointOf, places,
    solid: triangles(building, spots, pointOf, false), all: triangles(building, spots, pointOf, true),
  };
}

/** Corners of a thing that nearly share place and direction share their light. */
function addPoints({ owner, position, normal }: MeshData, firstThing: number, places: Places, pointOf: Uint32Array): void {
  const known = new Map<number, number>();
  let last = -1;
  for (let i = 0; i < owner.length; i++) {
    if (owner[i] !== last) {
      known.clear();
      last = owner[i]!;
    }
    let key = 0;
    for (let k = 0; k < 3; k++) key = key * 6000 + Math.round((position[i * 3 + k]! + 60) / 0.025);
    for (let k = 0; k < 3; k++) key = key * 9 + Math.round((normal[i * 4 + k]! / 32767 + 1) * 4);
    let place = known.get(key);
    if (place === undefined) {
      const [nx, ny, nz] = [normal[i * 4]! / 32767, normal[i * 4 + 1]! / 32767, normal[i * 4 + 2]! / 32767];
      place = places.add(
        position[i * 3]! + nx * 0.005, position[i * 3 + 1]! + ny * 0.005, position[i * 3 + 2]! + nz * 0.005,
        firstThing + last, nx, ny, nz,
      );
      known.set(key, place);
    }
    pointOf[i] = place;
  }
}

function triangles({ meshes, charts, flat }: Building, spots: readonly Spot[], pointOf: Uint32Array, layers: boolean): Triangles {
  const corners: number[] = [];
  const kept: [mesh: MeshData, index: number, vertex: number][] = [];
  let vertex = 0;
  for (const mesh of meshes) {
    const { position, index } = mesh;
    for (let i = 0; i < index.length; i += 3) {
      if (mesh.charted && !layers) {
        // Strips of other tiles and skirtings lie on top of the surface that is lit.
        const first = index[i]!;
        const { origin, normal } = charts[mesh.owner[first]!]!;
        const off = [0, 1, 2].reduce((sum, k) => sum + (position[first * 3 + k]! - origin[k]!) * normal[k]!, 0);
        if (Math.abs(off) > 0.0012) continue;
      } else if (!layers && flat.has(mesh.owner[index[i]!]!)) continue;
      for (let k = 0; k < 3; k++) {
        const at = index[i + k]! * 3;
        corners.push(position[at]!, position[at + 1]!, position[at + 2]!);
      }
      kept.push([mesh, i, vertex]);
    }
    vertex += mesh.owner.length;
  }

  const bvh = buildBvh(Float32Array.from(corners));
  const shapes = new Float32Array(kept.length * 12);
  const shapeWords = new Uint32Array(shapes.buffer);
  const infos = new Uint32Array(kept.length * 4);
  for (let to = 0; to < kept.length; to++) {
    const from = bvh.order[to]!;
    const [mesh, i, start] = kept[from]!;
    const first = mesh.index[i]!;
    const color = [0, 1, 2].map((k) => Math.min(0.92, (mesh.tint[first * 4 + k]! / 255) ** 2 * TINT_RANGE * LAYERS[mesh.tint[first * 4 + 3]!]!.mean[k]!));
    for (let k = 0; k < 3; k++) {
      shapes[to * 12 + k] = corners[from * 9 + k]!;
      shapes[to * 12 + 4 + k] = corners[from * 9 + 3 + k]! - corners[from * 9 + k]!;
      shapes[to * 12 + 8 + k] = corners[from * 9 + 6 + k]! - corners[from * 9 + k]!;
      const corner = mesh.index[i + k]!;
      if (mesh.charted) {
        const id = mesh.owner[corner]!;
        const [a, b] = ([0, 1] as const).map((n) => {
          const share = Math.min(1, Math.max(0, mesh.place[corner * 2 + n]! / charts[id]!.size[n]));
          return Math.round(share * ((n === 0 ? spots[id]!.w : spots[id]!.h) - 1) * TEXEL_STEPS);
        });
        infos[to * 4 + k] = a! | (b! << 16);
      } else infos[to * 4 + k] = pointOf[start + corner]!;
    }
    shapeWords[to * 12 + 3] = mesh.charted ? mesh.owner[first]! : charts.length + mesh.owner[first]!;
    shapes[to * 12 + 7] = 0.3 * color[0]! + 0.6 * color[1]! + 0.1 * color[2]!;
    shapes[to * 12 + 11] = (mesh.look[first * 4 + 3]! / 255) ** 2 * GLOW_RANGE;
    const always = mesh.look[first * 4 + 3]! > 0 && mesh.look[first * 4 + 1]! > 0 ? 1 : 0;
    infos[to * 4 + 3] = (color.reduce((sum, value, k) => sum | (Math.round(Math.sqrt(value) * 255) << (k * 8)), 0) | (always << 24)) >>> 0;
  }
  return { bvh, shapes, infos };
}
