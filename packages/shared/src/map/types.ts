/**
 * The map file's format. Units are metres. x grows to the east, z to the south and y upwards,
 * and `y` is always the floor that a thing stands on. Every edge follows the x or z axis.
 */
export type Range = readonly [min: number, max: number];
export type Point2 = readonly [x: number, z: number];
export type Point3 = readonly [x: number, y: number, z: number];
export type Direction = "north" | "south" | "east" | "west";

export type Material =
  | "granite" | "creamTile" | "tealTile" | "paleTile" | "wood" | "darkWood" | "concrete"
  | "ceiling" | "wall" | "slate" | "parapet" | "orange" | "whiteStone" | "blackStone"
  | "liftDoor" | "gate" | "seat" | "desk" | "screen" | "locker" | "glass";

export interface Slab {
  x: Range;
  z: Range;
  /** Height of the surface that is walked on. */
  top: number;
  thick: number;
  m: Material;
}

/** Drawn as steps unless `smooth`, but always walked on as a slope. */
export interface Ramp {
  id: string;
  x: Range;
  z: Range;
  y: Range;
  /** The direction that leads up. */
  up: Direction;
  m: Material;
  smooth?: boolean;
}

export interface Opening {
  /** Middle of the opening, as a coordinate on the wall's own axis. */
  at: number;
  w: number;
  kind: "door" | "window" | "tallWindow";
  /** Every door has one, so that later phases can lock it. */
  id?: string;
}

export interface Wall {
  from: Point2;
  to: Point2;
  y: number;
  h: number;
  m: Material;
  thick?: number;
  open?: readonly Opening[];
}

export interface Column {
  at: Point2;
  r: number;
  y: number;
  h: number;
  m: Material;
}

export interface Prop {
  at: Point2;
  size: Point3;
  y: number;
  m: Material;
  repeat?: { nx: number; dx: number; nz: number; dz: number };
}

export interface MapRoom {
  id: string;
  name: string;
  x: Range;
  z: Range;
  y: number;
  /** Large rooms must have at least two ways out. */
  large?: boolean;
}

export interface MapData {
  name: string;
  slabs: readonly Slab[];
  ramps: readonly Ramp[];
  walls: readonly Wall[];
  columns: readonly Column[];
  props: readonly Prop[];
  /** Listed from specific to general: the first one that contains a point names it. */
  rooms: readonly MapRoom[];
  elevator: { stops: readonly { floor: string; at: Point3 }[] };
  racks: readonly { id: string; at: Point3; facing: Direction }[];
  exits: readonly { id: string; name: string; at: Point3 }[];
  itemSpawns: readonly Point3[];
  survivorSpawns: readonly Point3[];
  ghostSpawn: Point3;
}
