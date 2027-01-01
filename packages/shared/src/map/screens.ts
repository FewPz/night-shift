import type { Vec3 } from "../movement/layout";
import type { FixtureKind } from "./fixtures";
import type { MapData } from "./types";

/** A screen that the ghost can come out of, and where survivors bring a friend back. It has the id of its room. */
export interface Screen {
  id: string;
  /** Name of the room. */
  name: string;
  /** Middle of the picture, its size, and the side that it looks to, in degrees like everything on the map. */
  middle: Vec3;
  size: readonly [width: number, height: number];
  turn: number;
  /** Where the ghost stands when it has come out, or a friend who was brought back. */
  place: Vec3;
  /** Where somebody stands who brings a friend back: beside their way, with the picture in front of them. */
  aid: Vec3;
  /** Which way they look there, in radians. */
  faces: number;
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

/**
 * At most nine, because each of them has a digit on the keyboard. `aside` is the way around what stands in front.
 * `aid` is the place of whoever brings a friend back: how many metres in front of the picture, and to its left for whoever looks at it.
 */
const CHOICE: readonly { room: string; kind: keyof typeof PICTURES; aside?: number; aid?: readonly [ahead: number, aside: number] }[] = [
  { room: "lobby", kind: "digitalBoard" },
  { room: "common", kind: "tvWall", aside: -0.6, aid: [2.6, 0.15] },
  { room: "auditorium", kind: "stageScreen", aside: 0.95, aid: [1.8, 1.85] },
  { room: "m03", kind: "projectorScreen" },
  { room: "m21", kind: "projectorScreen", aside: 0.95, aid: [1.4, 1.75] },
  { room: "207", kind: "projectorScreen", aside: 1.15, aid: [1.55, 0.2] },
  { room: "227", kind: "tvStand" },
  { room: "304", kind: "projectorScreen", aid: [2.2, 1] },
  { room: "pb4", kind: "projectorScreen" },
];

export const screensOf = ({ rooms, fixtures }: MapData): Screen[] => CHOICE.map(({ room: id, kind, aside = 0, aid: [off, beside] = [1.9, 1] }) => {
  const room = rooms.find((other) => other.id === id);
  const fixture = room && fixtures.find(({ kind: other, at: [x, z], y }) =>
    other === kind && x > room.x[0] && x < room.x[1] && z > room.z[0] && z < room.z[1] && Math.abs(y - room.y) < 1);
  if (!room || !fixture) throw new Error(`There is no ${kind} in ${id}`);
  const { at: [x, z], y, turn = 0 } = fixture;
  const { height, size, front, step } = PICTURES[kind];
  const [sin, cos] = [Math.sin((turn * Math.PI) / 180), Math.cos((turn * Math.PI) / 180)];
  const middle = { x: x + sin * front, y: y + height, z: z + cos * front };
  const aid = { x: middle.x + sin * off + cos * beside, y, z: middle.z + cos * off - sin * beside };
  return {
    id, name: room.name, size, turn, middle, aid,
    faces: Math.atan2(aid.x - middle.x, aid.z - middle.z),
    place: { x: x + sin * step + cos * aside, y, z: z + cos * step - sin * aside },
  };
});

/** Metres from the place in front of a screen where somebody can still begin to bring a friend back. They walk there first. */
const REACH = 1.9;
export const isAtScreen = ({ aid }: Screen, at: Vec3): boolean => Math.hypot(at.x - aid.x, at.z - aid.z) < REACH && Math.abs(at.y - aid.y) < 1;
/** The screen in front of which somebody is, or nothing. */
export const screenAt = (screens: readonly Screen[], at: Vec3): Screen | undefined => screens.find((screen) => isAtScreen(screen, at));
