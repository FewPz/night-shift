import type { MapData } from "@night-shift/shared/map";
import { type Cell, PROBE_SIDES, PROBES, storeyAt } from "../../../apps/web/src/game/building/light-map";
import type { Vec3 } from "../../../apps/web/src/game/building/mesh";
import { OUTSIDE, spaceAt } from "../../../apps/web/src/game/building/spaces";
import type { Places } from "./scene";

// Finds good places in the open to look at the rooms from.

/** Follows rays of eight numbers: origin, longest distance and direction. */
export type Follow = (rays: Float32Array<ArrayBuffer>) => Promise<Float32Array>;
interface Ray {
  from: Vec3;
  way: Vec3;
}
interface Found {
  /** Distance, or infinity. */
  t: number;
  back: boolean;
}

async function look(follow: Follow, rays: readonly Ray[]): Promise<Found[]> {
  const data = new Float32Array(rays.length * 8);
  rays.forEach(({ from, way }, i) => data.set([...from, 300, ...way, 0], i * 8));
  const found = await follow(data);
  return rays.map((_, i) => ({ t: found[i * 4]! < 0 ? Number.POSITIVE_INFINITY : found[i * 4]!, back: found[i * 4 + 2]! > 0 }));
}

/** Directions that are spread evenly over all sides. */
const AROUND: readonly Vec3[] = Array.from({ length: 32 }, (_, i) => {
  const y = 1 - (2 * i + 1) / 32;
  const flat = Math.sqrt(1 - y * y);
  const turn = i * 2.39996;
  return [Math.cos(turn) * flat, y, Math.sin(turn) * flat];
});

/** How far apart the places are that reflections are seen from. */
const APART = 7;
const EYE_HEIGHT = 1.6;

/** Places from which every room can be seen well, with the walls around them. */
export async function findCells(data: MapData, follow: Follow): Promise<Cell[]> {
  const spots = data.rooms.flatMap((room, i) => {
    const rows = (min: number, max: number) => {
      const count = Math.max(1, Math.round((max - min - 1) / 1.1));
      return Array.from({ length: count }, (_, k) => min + ((k + 0.5) * (max - min)) / count);
    };
    return rows(...room.x).flatMap((x) =>
      rows(...room.z).flatMap((z) => {
        const at: Vec3 = [x, room.y + EYE_HEIGHT, z];
        return spaceAt(data, ...at) === i + 1 ? [{ room: i + 1, at, middle: [(room.x[0] + room.x[1]) / 2, (room.z[0] + room.z[1]) / 2] as const }] : [];
      }),
    );
  });
  const seen = await look(follow, spots.flatMap(({ at }) => AROUND.map((way) => ({ from: at, way }))));
  const rated = spots.flatMap((spot, i) => {
    const views = seen.slice(i * AROUND.length, (i + 1) * AROUND.length);
    if (views.filter(({ back }) => back).length > 1) return [];
    const free = views.reduce((sum, { t }) => sum + Math.min(t, 5), 0) / views.length;
    return [{ ...spot, free: free - 0.08 * Math.hypot(spot.at[0] - spot.middle[0], spot.at[2] - spot.middle[1]) }];
  });

  const eyes: { room: number; at: Vec3 }[] = [];
  for (let room = 1; room <= data.rooms.length; room++) {
    const mine = rated.filter((spot) => spot.room === room);
    const chosen: Vec3[] = [];
    const { x, y, z } = data.rooms[room - 1]!;
    if (mine.length === 0) chosen.push([(x[0] + x[1]) / 2, y + EYE_HEIGHT, (z[0] + z[1]) / 2]);
    while (chosen.length < 9) {
      const far = mine
        .map((spot) => ({ ...spot, distance: Math.min(9, ...chosen.map((eye) => Math.hypot(eye[0] - spot.at[0], eye[2] - spot.at[2]))) }))
        .filter(({ distance }) => distance > APART)
        .sort((a, b) => b.free + b.distance * 0.3 - a.free - a.distance * 0.3);
      if (!far[0]) break;
      chosen.push(far[0].at);
    }
    eyes.push(...chosen.map((at) => ({ room, at })));
  }
  // One for everything outside, on the path to the doors.
  eyes.push({ room: OUTSIDE, at: [30, 2, 2] });

  const shifts = [-0.7, -0.25, 0.25, 0.7];
  const walls = await look(follow, eyes.flatMap(({ at }) =>
    PROBE_SIDES.flatMap((way) =>
      shifts.map((shift): Ray => ({ from: way[1] !== 0 ? [at[0] + shift, at[1], at[2] + shift * 0.6] : [at[0] + way[2] * shift, at[1] + shift * 0.9, at[2] + way[0] * shift], way })),
    ),
  ));
  return eyes.map(({ room, at }, i): Cell => {
    const distance = (side: number) => {
      const found = walls.slice((i * 6 + side) * shifts.length, (i * 6 + side + 1) * shifts.length);
      const sorted = found.map(({ t, back }) => (back ? 30 : Math.min(30, t))).sort((a, b) => a - b);
      return (sorted[1]! + sorted[2]!) / 2;
    };
    const round = (value: number) => Math.round(value * 1000) / 1000;
    const end = (way: number) => at.map((value, axis) => round(value + (way > 0 ? distance(axis * 2) : -distance(axis * 2 + 1)))) as unknown as Vec3;
    return { room, eye: at.map(round) as unknown as Vec3, min: end(-1), max: end(1) };
  });
}

export interface Probe {
  /** Where its record lies on the grid, and which height it belongs to. */
  record: number;
  level: number;
  room: number;
  floor: number;
  /** Its first place. The other five sides follow. */
  first: number;
}

/** Height of the floor on a storey, counting stairs. */
function floorAt(data: MapData, x: number, z: number, storey: number): number | undefined {
  const { slabs, ramps } = data;
  const heights = slabs.filter((slab) => x >= slab.x[0] && x <= slab.x[1] && z >= slab.z[0] && z <= slab.z[1]).map(({ top }) => top);
  for (const { x: xs, z: zs, y, up } of ramps) {
    if (x < xs[0] || x > xs[1] || z < zs[0] || z > zs[1]) continue;
    const along = up === "east" || up === "west" ? (x - xs[0]) / (xs[1] - xs[0]) : (z - zs[0]) / (zs[1] - zs[0]);
    heights.push(y[0] + (up === "east" || up === "south" ? along : 1 - along) * (y[1] - y[0]));
  }
  // Ceilings are slabs as well, but nobody stands on them.
  const reach = heights.filter((height) => storeyAt(height) === storey && data.rooms.some(({ x: xs, z: zs, y }) => x >= xs[0] && x <= xs[1] && z >= zs[0] && z <= zs[1] && height > y - 1.7 && height < y + 2.2));
  return reach.length > 0 ? Math.max(...reach) : undefined;
}

/** Adds places for the light around people, wherever there is room for them. */
export async function placeProbes(data: MapData, follow: Follow, places: Places, firstOwner: number): Promise<Probe[]> {
  const { x: x0, z: z0, step, columns, rows, storeys, heights } = PROBES;
  const spots: { at: Vec3; record: number; level: number; room: number; floor: number }[] = [];
  for (let storey = 0; storey < storeys; storey++) {
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const [x, z] = [x0 + column * step, z0 + row * step];
        const floor = floorAt(data, x, z, storey);
        if (floor === undefined) continue;
        const record = (storey * rows + row) * columns + column;
        heights.forEach((height, level) => spots.push({ at: [x, floor + height, z], record, level, room: spaceAt(data, x, floor + 0.3, z), floor }));
      }
    }
  }
  const seen = await look(follow, spots.flatMap(({ at }) => AROUND.map((way) => ({ from: at, way }))));
  const probes: Probe[] = [];
  spots.forEach(({ at, record, level, room, floor }, i) => {
    const views = seen.slice(i * AROUND.length, (i + 1) * AROUND.length);
    if (views.filter(({ back }) => back).length > 2) return;
    // Not closer to a wall than somebody could stand.
    const shift = PROBE_SIDES.map((way, side) => ({ way, near: Math.min(...views.filter((_, k) => dot(AROUND[k]!, PROBE_SIDES[side]!) > 0.75).map(({ t }) => t)) }));
    let place = at;
    for (const { way, near } of shift) if (near < 0.25) place = place.map((value, k) => value - way[k]! * (0.25 - near)) as unknown as Vec3;
    const first = places.count;
    for (const side of PROBE_SIDES) places.add(...place, firstOwner + probes.length, ...side);
    probes.push({ record, level, room, floor, first });
  });
  return probes;
}

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
