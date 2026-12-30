import type { Role } from "../role";
import type { FixtureKind } from "./fixtures";

/**
 * The map file's format. Units are metres. x grows to the east, z to the south and y upwards,
 * and `y` is always the floor that a thing stands on. Floors, walls and furniture follow the
 * x and z axes unless they have a `turn`, which is in degrees: 0 faces south, 90 east,
 * 180 north and 270 west.
 */
export type Range = readonly [min: number, max: number];
export type Point2 = readonly [x: number, z: number];
export type Point3 = readonly [x: number, y: number, z: number];
export type Direction = "north" | "south" | "east" | "west";

export type Material =
  // Floors
  | "granite" | "blackGranite" | "blueGranite" | "creamTile" | "beigeTile" | "washTile"
  | "tealTile" | "yellowTile" | "orangeTile" | "brownTile" | "skyTile" | "grating" | "greyPlank" | "palePlank" | "woodPlank"
  | "redPlank" | "chevron" | "whiteStone" | "concrete" | "blackMat"
  // Walls
  | "wall" | "mint" | "slate" | "parapet" | "skyBlue" | "yellow" | "blue" | "brightBlue" | "orangeRed" | "brown"
  | "navy" | "steelBlue" | "brownWood" | "wainscot" | "cladding" | "blackStone" | "marble" | "orange" | "bareConcrete"
  // Ceilings
  | "ceiling" | "gridCeiling" | "darkCeiling" | "coveBlue" | "ledBlue"
  | "glass";

/** Repeats a thing along x and z. Rows can also climb, for seats on a slope. */
export interface Repeat {
  nx?: number;
  dx?: number;
  nz?: number;
  dz?: number;
  dy?: number;
}

export interface Slab {
  x: Range;
  z: Range;
  /** Height of the surface that is walked on. */
  top: number;
  thick: number;
  m: Material;
  /** What the underside and the edges look like, which is a plain ceiling by default. */
  under?: Material;
  edge?: Material;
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
  /** What the sides look like. */
  side?: Material;
  smooth?: boolean;
  /** Thickness of a flight that hangs in the air. Others are solid down to their lowest point. */
  hangs?: number;
}

export type OpeningKind =
  | "glassDoor" | "steelDoor" | "woodDoor" | "autoDoor" | "doorway" | "niche"
  /** The door of a room that nobody gets into. */
  | "shutDoor"
  /** A hole that only somebody who crouches fits through. */
  | "crawl"
  | "window" | "wideWindow" | "tallWindow" | "shopWindow" | "galleryWindow" | "colorWindow" | "clerestory";

export interface Opening {
  /** Middle of the opening, as a coordinate on the wall's own axis. */
  at: number;
  w: number;
  kind: OpeningKind;
  /** Every door has one, so that later phases can lock it. */
  id?: string;
  /** Written above a door: the name in Thai, in English and the room number. */
  label?: readonly [thai: string, english: string, number: string];
  /** The side that open door leaves stand on: 1 is south or east of the wall, -1 the other. */
  swing?: 1 | -1;
  /** Raises the opening, for walls that start below the floor next to them. */
  up?: number;
  blind?: boolean;
}

export interface Wall {
  from: Point2;
  to: Point2;
  y: number;
  h: number;
  m: Material;
  /** Material of the side that looks south or east, when it differs. */
  far?: Material;
  thick?: number;
  open?: readonly Opening[];
  /** How much higher the wall stands at its end than at its start, for the sides of stairs. */
  rise?: number;
  /** A steel handrail on top. */
  rail?: boolean;
  /** Covers the lower part of one side: 1 is the south or east side. */
  dado?: { h: number; m: Material; side: 1 | -1 };
}

/** A glass wall with a steel frame that runs along any line of points. */
export interface CurtainWall {
  points: readonly Point2[];
  y: number;
  h: number;
}

export interface Block {
  x: Range;
  y: Range;
  z: Range;
  m: Material;
}

export interface Column {
  at: Point2;
  r: number;
  y: number;
  h: number;
  m: Material;
}

export interface Fixture {
  kind: FixtureKind;
  at: Point2;
  y: number;
  turn?: number;
  repeat?: Repeat;
}

/** A coloured area laid on a floor, too thin to matter for walking. */
export interface Mark {
  x: Range;
  z: Range;
  y: number;
  m: Material;
  repeat?: Repeat;
}

/** A coloured band along a line of points, on a floor or under a ceiling. */
export interface Ribbon {
  points: readonly Point2[];
  w: number;
  y: number;
  m: Material;
  under?: boolean;
}

export type LampKind = "downlight" | "panel" | "tube" | "gridLight" | "pendant" | "flood" | "strip";

export interface LampRow {
  kind: LampKind;
  at: Point2;
  /** Height of the ceiling that the lamp hangs from. */
  y: number;
  turn?: number;
  repeat?: Repeat;
}

/** Something flat on a wall, drawn by the web app under the name `art`. */
export interface Picture {
  art: string;
  at: Point2;
  y: number;
  size: readonly [w: number, h: number];
  turn: number;
  text?: string;
}

export interface MapRoom {
  id: string;
  name: string;
  x: Range;
  z: Range;
  y: number;
  /** Large rooms must have at least two ways out. */
  large?: boolean;
  /** Colour of the room's lamps, how bright they are at night (0 to 1), and if they fail. */
  light: { tint: string; level: number; flicker?: boolean };
}

export type BoxKind = "general" | "equipment";

/** A box that players search. Its back stands against something, and the floor in front of it is free. */
export interface SearchSpot {
  id: string;
  kind: BoxKind;
  at: Point3;
  turn: number;
}

/** A place for a server rack that players bring back. A match only has racks at some of them. */
export interface RackSpot {
  id: string;
  at: Point3;
  /** Where its front looks. */
  facing: Direction;
}

/** A steel cupboard that somebody can hide in. It stands against a wall. */
export interface Closet extends Standing {
  id: string;
}

/** A way out of the building. Only some of them can be opened in a match. */
export interface Exit {
  id: string;
  name: string;
  at: Point3;
  /** Those that lead to the same stairs outside. No more than one of them is ever open. */
  stair?: string;
}

/** Where somebody stands and which way they look. */
export interface Standing {
  at: Point3;
  turn: number;
}

/** What everybody sees before a match: themselves, in front of what this map looks like. */
export interface LineUp {
  /** The first place is the one in front. All of them could be survivors until chance picks a ghost. */
  survivors: readonly Standing[];
  ghost: Standing;
  /** From where they are seen, and how much of it from top to bottom, in degrees. */
  camera: { at: Point3; look: Point3; fov: number };
  /** High above them. It shines on the side that sees it, because the others do not get to see the ghost. */
  lamp: Readonly<Record<Role, { at: Point3; look: Point3 }>>;
}

/** Where people stand in front of the door of a lift, and which floor that is. */
export interface LiftStop {
  floor: string;
  at: Point3;
}
/** It only goes between two floors, so that whoever is at one of its stops can only go to the other one. */
export interface Lift {
  id: string;
  stops: readonly [lower: LiftStop, upper: LiftStop];
}

export interface MapData {
  name: string;
  slabs: readonly Slab[];
  ramps: readonly Ramp[];
  walls: readonly Wall[];
  curtains: readonly CurtainWall[];
  blocks: readonly Block[];
  columns: readonly Column[];
  fixtures: readonly Fixture[];
  marks: readonly Mark[];
  ribbons: readonly Ribbon[];
  lamps: readonly LampRow[];
  pictures: readonly Picture[];
  /** Listed from specific to general: the first one that contains a point names it. */
  rooms: readonly MapRoom[];
  lifts: readonly Lift[];
  racks: readonly RackSpot[];
  exits: readonly Exit[];
  boxes: readonly SearchSpot[];
  closets: readonly Closet[];
  /** Where somebody can be when a match begins. Chance picks another one for everybody, so there are more than players. */
  spawns: readonly Standing[];
  lineUp: LineUp;
}
