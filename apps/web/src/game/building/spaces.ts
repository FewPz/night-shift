import { type MapData, roomAt } from "@night-shift/shared/map";
import { hexToLinear } from "./finishes";
import type { Vec3 } from "./mesh";

/** Rooms are numbered from 1 in the order of the map file. */
export const OUTSIDE = 0;
/** Behind a door that stays shut for good. Nobody ever sees it, so nothing of it is built. */
export const SHUT = -1;
/** A floor that lies higher than this above that of a room belongs to another storey. */
const HIGHEST_STAGE = 1.5;

/** Lights are switched per zone: one for every room, and some that belong to none. */
export const zonesOf = ({ rooms, racks }: MapData) => ({
  street: rooms.length + 1,
  screens: rooms.length + 2,
  exits: rooms.length + 3,
  candles: rooms.length + 4,
  spotlight: rooms.length + 5,
  emergency: rooms.length + 6,
  /** The first of the server racks, each of which has a zone of its own. */
  racks: rooms.length + 7,
  count: rooms.length + 7 + racks.length,
});

/** The light of a server rack that waits for somebody, and of one that runs, in linear light. */
export const RACK_COLORS: Readonly<Record<"waits" | "runs", Vec3>> = { waits: [1, 0.36, 0.05], runs: [0.1, 1, 0.34] };

/** Colour of the lamps of every zone, in linear light. */
export function zoneColors(data: MapData): Vec3[] {
  const { street, screens, exits, candles, spotlight, emergency, racks, count } = zonesOf(data);
  const colors = Array.from({ length: count }, (): Vec3 => [1, 1, 1]);
  data.rooms.forEach(({ light }, i) => (colors[i + 1] = hexToLinear(light.tint)));
  colors[street] = [1, 0.62, 0.3];
  colors[screens] = [0.72, 0.86, 1];
  colors[exits] = [0.16, 1, 0.42];
  colors[candles] = [1, 0.36, 0.085];
  colors[spotlight] = [1, 0.88, 0.7];
  colors[emergency] = [0.74, 0.9, 1];
  // Racks only give light where one stands.
  colors.fill([0, 0, 0], racks);
  return colors;
}

type Beat = "tube" | "contact" | "candle";
/**
 * How bright something is right now that does not burn steadily, from 0 to 1. Nothing flashes more
 * than three times a second, because more of it can cause seizures.
 */
const BEATS: Record<Beat, (seconds: number, hash: (step: number) => number) => number> = {
  // Burns quietly for a while, and then goes out and on in quick succession.
  tube: (seconds, hash) => (hash(Math.floor(seconds / 1.7)) < 0.72 ? 0.97 + 0.03 * Math.sin(seconds * 60) : Math.floor(seconds * 6) % 2 ? 0.95 : [0.06, 0.95, 0.35][Math.floor(hash(Math.floor(seconds * 6) + 900) * 3)]!),
  // A loose contact: dark for a moment every now and then.
  contact: (seconds, hash) => (hash(Math.floor(seconds / 0.9)) < 0.86 ? 1 : Math.floor(seconds * 6) % 2 ? 0.8 : 0.04),
  candle: (seconds, hash) => {
    const at = seconds * 5;
    const [a, b] = [hash(Math.floor(at)), hash(Math.floor(at) + 1)];
    const t = at % 1;
    return 0.78 + 0.22 * (a + (b - a) * t * t * (3 - 2 * t)) + 0.04 * Math.sin(seconds * 23);
  },
};

/** The zones that do not burn steadily, each with its brightness for a moment. */
export function flickering(data: MapData): { zone: number; at: (seconds: number) => number }[] {
  const { candles, spotlight } = zonesOf(data);
  const beating: [zone: number, beat: Beat][] = data.rooms.flatMap(({ light }, i) => (light.flicker ? [[i + 1, "tube"] as [number, Beat]] : []));
  beating.push([candles, "candle"], [spotlight, "contact"]);
  return beating.map(([zone, beat]) => {
    const hash = (step: number) => {
      const value = Math.sin(step * 127.1 + zone * 311.7) * 43758.5453;
      return value - Math.floor(value);
    };
    return { zone, at: (seconds) => BEATS[beat](seconds, hash) };
  });
}

/** Number of the room that a point is in, going by the floor below it, so that halls count up to their ceiling. */
export function spaceAt(data: MapData, x: number, y: number, z: number): number {
  let floor = Number.NEGATIVE_INFINITY;
  for (const slab of data.slabs) {
    const under = x >= slab.x[0] && x <= slab.x[1] && z >= slab.z[0] && z <= slab.z[1] && slab.top <= y + 0.05;
    if (under && slab.top > floor) floor = slab.top;
  }
  const room = floor === Number.NEGATIVE_INFINITY ? undefined : roomAt(data, { x, y: floor, z });
  if (!room) return OUTSIDE;
  if (floor - room.y < HIGHEST_STAGE) return data.rooms.indexOf(room) + 1;
  // No room is on this floor. It is either a roof, or has a ceiling itself.
  return data.slabs.some((slab) => slab.top > floor + 2 && x >= slab.x[0] && x <= slab.x[1] && z >= slab.z[0] && z <= slab.z[1]) ? SHUT : OUTSIDE;
}

/** Rooms that people pass through, where the signs of other rooms hang. */
const PUBLIC = new Set([
  "lobby", "passage", "foyer", "atrium", "north-corridor", "m-corridors", "corridors-2", "lift-hall", "balcony", "creative",
  "corridors-3", "lift-hall-3", "foyer-3", "322",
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
