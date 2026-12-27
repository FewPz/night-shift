import { type MapData, roomAt } from "@night-shift/shared/map";

/** Rooms are numbered from 1 in the order of the map file. */
export const OUTSIDE = 0;

/** Lights are switched per zone: one for every room, and some that belong to none. */
export const zonesOf = ({ rooms }: MapData) => ({
  street: rooms.length + 1,
  screens: rooms.length + 2,
  exits: rooms.length + 3,
  count: rooms.length + 4,
});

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
