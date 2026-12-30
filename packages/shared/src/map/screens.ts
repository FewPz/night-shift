import type { Vec3 } from "../movement/layout";
import type { FixtureKind } from "./fixtures";
import type { MapData } from "./types";

/** A screen that the ghost can come out of. It has the id of its room. */
export interface Screen {
  id: string;
  /** Name of the room. */
  name: string;
  /** Middle of the picture, its size, and the side that it looks to, in degrees like everything on the map. */
  middle: Vec3;
  size: readonly [width: number, height: number];
  turn: number;
  /** Where the ghost stands when it has come out. */
  place: Vec3;
}

/**
 * Height and size of the picture of each kind, how far it is in front of its middle, and how far the ghost steps out. That is far
 * enough for the eyes of its player, who looks over its shoulder: with a wall right behind it, they would not see it come up.
 */
const PICTURES = {
  tvWall: { height: 1.6, size: [1.46, 0.84], front: 0.08, step: 2.43 },
  tvStand: { height: 1.34, size: [1.36, 0.78], front: 0.02, step: 2.2 },
  digitalBoard: { height: 1.45, size: [1.64, 0.92], front: 0.05, step: 2.6 },
  projectorScreen: { height: 1.95, size: [2, 1.5], front: 0.12, step: 2.32 },
  stageScreen: { height: 2.4, size: [3.4, 1.9], front: 0.14, step: 2.35 },
} as const satisfies Partial<Record<FixtureKind, object>>;

/** At most nine, because each of them has a digit on the keyboard. `aside` is the way around what stands in front. */
const CHOICE: readonly { room: string; kind: keyof typeof PICTURES; aside?: number }[] = [
  { room: "lobby", kind: "digitalBoard" },
  { room: "common", kind: "tvWall", aside: -0.6 },
  { room: "auditorium", kind: "stageScreen", aside: 0.95 },
  { room: "m03", kind: "projectorScreen" },
  { room: "m21", kind: "projectorScreen", aside: 0.95 },
  { room: "207", kind: "projectorScreen", aside: 1.15 },
  { room: "227", kind: "tvStand" },
  { room: "304", kind: "projectorScreen" },
  { room: "pb4", kind: "projectorScreen" },
];

export const screensOf = ({ rooms, fixtures }: MapData): Screen[] => CHOICE.map(({ room: id, kind, aside = 0 }) => {
  const room = rooms.find((other) => other.id === id);
  const fixture = room && fixtures.find(({ kind: other, at: [x, z], y }) =>
    other === kind && x > room.x[0] && x < room.x[1] && z > room.z[0] && z < room.z[1] && Math.abs(y - room.y) < 1);
  if (!room || !fixture) throw new Error(`There is no ${kind} in ${id}`);
  const { at: [x, z], y, turn = 0 } = fixture;
  const { height, size, front, step } = PICTURES[kind];
  const [sin, cos] = [Math.sin((turn * Math.PI) / 180), Math.cos((turn * Math.PI) / 180)];
  return {
    id, name: room.name, size, turn,
    middle: { x: x + sin * front, y: y + height, z: z + cos * front },
    place: { x: x + sin * step + cos * aside, y, z: z + cos * step - sin * aside },
  };
});
