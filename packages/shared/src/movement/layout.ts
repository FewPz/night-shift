export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** An axis-aligned solid box. Units are metres, y is up. */
export interface Box {
  center: Vec3;
  size: Vec3;
}

/** An upright cylinder. */
export interface Cylinder {
  center: Vec3;
  radius: number;
  height: number;
}

export interface RoomLayout {
  solids: readonly Box[];
  columns?: readonly Cylinder[];
  /** Convex solids given by their corners, for ramps and stairs. */
  wedges?: readonly (readonly Vec3[])[];
  /** What fills a doorway while it is locked. They are all open at first. */
  doors?: readonly { id: string; box: Box }[];
  /** What only stands there in some matches. Nothing of it does at first. */
  racks?: readonly { id: string; box: Box }[];
  spawns: readonly Vec3[];
}

const HALF_SIZE = 12;
const WALL_HEIGHT = 4;
const WALL_THICKNESS = 0.5;

const wall = (x: number, z: number, width: number, depth: number): Box => ({
  center: { x, y: WALL_HEIGHT / 2, z },
  size: { x: width, y: WALL_HEIGHT, z: depth },
});

const outer = HALF_SIZE + WALL_THICKNESS / 2;
const span = HALF_SIZE * 2 + WALL_THICKNESS * 2;

/** A bare room for testing movement on its own. Matches are played on the map. */
export const EMPTY_ROOM: RoomLayout = {
  solids: [
    { center: { x: 0, y: -0.5, z: 0 }, size: { x: span, y: 1, z: span } },
    wall(0, -outer, span, WALL_THICKNESS),
    wall(0, outer, span, WALL_THICKNESS),
    wall(-outer, 0, WALL_THICKNESS, span),
    wall(outer, 0, WALL_THICKNESS, span),
  ],
  spawns: [
    { x: 0, y: 0, z: 0 },
    { x: -3, y: 0, z: 2 },
    { x: 3, y: 0, z: 2 },
    { x: -3, y: 0, z: -3 },
    { x: 3, y: 0, z: -3 },
  ],
};
