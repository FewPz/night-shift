import { type MapData, roomAt } from "@night-shift/shared/map";
import { hexToLinear } from "./finishes";
import type { Vec3 } from "./mesh";

/** Rooms are numbered from 1 in the order of the map file. */
export const OUTSIDE = 0;

/** Lights are switched per zone: one for every room, and some that belong to none. */
export const zonesOf = ({ rooms }: MapData) => ({
  street: rooms.length + 1,
  screens: rooms.length + 2,
  exits: rooms.length + 3,
  count: rooms.length + 4,
});

/** Colour of the lamps of every zone, in linear light. */
export function zoneColors(data: MapData): Vec3[] {
  const { street, screens, exits, count } = zonesOf(data);
  const colors = Array.from({ length: count }, (): Vec3 => [1, 1, 1]);
  data.rooms.forEach(({ light }, i) => (colors[i + 1] = hexToLinear(light.tint)));
  colors[street] = [1, 0.62, 0.3];
  colors[screens] = [0.72, 0.86, 1];
  colors[exits] = [0.16, 1, 0.42];
  return colors;
}

/** Number of the room that a point is in, going by the floor below it, so that halls count up to their ceiling. */
export function spaceAt(data: MapData, x: number, y: number, z: number): number {
  let floor = Number.NEGATIVE_INFINITY;
  for (const slab of data.slabs) {
    const under = x >= slab.x[0] && x <= slab.x[1] && z >= slab.z[0] && z <= slab.z[1] && slab.top <= y + 0.05;
    if (under && slab.top > floor) floor = slab.top;
  }
  const room = floor === Number.NEGATIVE_INFINITY ? undefined : roomAt(data, { x, y: floor, z });
  return room ? data.rooms.indexOf(room) + 1 : OUTSIDE;
}

/** Rooms that people pass through, where the signs of other rooms hang. */
const PUBLIC = new Set([
  "lobby", "passage", "foyer", "atrium", "north-corridor", "m-corridors", "corridors-2", "lift-hall", "balcony", "creative",
]);
export const isPublic = (data: MapData, room: number): boolean => PUBLIC.has(data.rooms[room - 1]?.id ?? "");

/** Numbers that look random but are the same on every computer. */
export function randomFrom(seed: number): () => number {
  let state = (seed * 2654435761) >>> 0 || 1;
  return () => {
    state ^= state << 13;
    state >>>= 0;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 4294967296;
  };
}

/** In another order. Sorting by chance would come out differently in every browser. */
export function shuffled<T>(list: readonly T[], random: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const other = Math.floor(random() * (i + 1));
    [out[i], out[other]] = [out[other]!, out[i]!];
  }
  return out;
}
