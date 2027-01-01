import type { Box, RoomLayout, Vec3 } from "../movement/layout";
import type { MovementWorld } from "../movement/movement-world";
import { doorsOf } from "./doors";
import { FIXTURES, type FixtureKind } from "./fixtures";
import { FOOTPRINTS, type Footprint } from "./footprints";
import type {
  BoxKind,
  Closet,
  CurtainWall,
  Fixture,
  MapData,
  MapRoom,
  Opening,
  OpeningKind,
  Point2,
  Point3,
  RackSpot,
  Ramp,
  Repeat,
  SearchSpot,
  Standing,
  Wall,
} from "./types";

export const WALL_THICKNESS = 0.2;
export const GLASS_THICKNESS = 0.06;
/** Server racks, which stand in the way like any other furniture. */
export const RACK_SIZE = { width: 0.8, height: 2.1, depth: 0.9 };
/** Cupboards to hide in. */
export const CLOSET_SIZE = { width: 0.95, height: 2, depth: 0.6 };
/** Metres between a rack and the wall behind it. */
export const RACK_GAP = 0.2;
/** Width, height and depth of the boxes that players search, with their lids closed. */
export const BOX_SIZES: Record<BoxKind, readonly [w: number, h: number, d: number]> = {
  general: [0.9, 0.42, 0.46],
  equipment: [0.44, 0.6, 0.36],
};

/**
 * Bottom and top of each kind of opening above the floor of its wall. An opening is free to
 * walk through up to `free`, and glass fills the rest.
 */
export const OPENINGS: Record<OpeningKind, { bottom: number; top: number; free: number }> = {
  glassDoor: { bottom: 0, top: 2.95, free: 2.3 },
  steelDoor: { bottom: 0, top: 2.25, free: 2.25 },
  woodDoor: { bottom: 0, top: 2.7, free: 2.7 },
  autoDoor: { bottom: 0, top: 2.4, free: 2.4 },
  doorway: { bottom: 0, top: 2.25, free: 2.25 },
  niche: { bottom: 0, top: 2.7, free: 2.7 },
  shutDoor: { bottom: 0, top: 2.95, free: 0 },
  crawl: { bottom: 0, top: 1.15, free: 1.15 },
  window: { bottom: 1, top: 2.6, free: 0 },
  wideWindow: { bottom: 0.9, top: 2.95, free: 0 },
  tallWindow: { bottom: 0.25, top: 2.95, free: 0 },
  shopWindow: { bottom: 0, top: 2.95, free: 0 },
  galleryWindow: { bottom: 0.3, top: 4.6, free: 0 },
  colorWindow: { bottom: 1, top: 1.7, free: 0 },
  clerestory: { bottom: 2.4, top: 3, free: 0 },
};

/** A niche is only a hollow in a wall, and nothing closes a hole to crawl through. Everything else that lets somebody pass is a door. */
export const isDoor = ({ kind }: Opening): boolean => OPENINGS[kind].free > 0 && kind !== "niche" && kind !== "crawl";

export interface CompiledMap {
  data: MapData;
  /** Everything that `MovementWorld` collides with. */
  layout: RoomLayout;
  /** Only what stops light: the building without its glass and furniture. */
  opaque: RoomLayout;
}

/** Turns the map file into solids for the physics. The web app draws the same file. */
export function compileMap(data: MapData): CompiledMap {
  const parts = data.walls.filter(({ rise }) => !rise).flatMap(wallBoxes);
  const masonry = [
    ...data.slabs.map(({ x, z, top, thick }) => boxOf(x, [top - thick, top], z)),
    ...data.blocks.map(({ x, y, z }) => boxOf(x, y, z)),
    ...parts.filter(({ glass }) => !glass).map(({ box }) => box),
  ];
  const slopes = [...data.ramps.map(rampCorners), ...data.walls.filter(({ rise }) => rise).map(slopedWallCorners)];
  const columns = data.columns.map(({ at, r, y, h }) => ({
    center: { x: at[0], y: y + h / 2, z: at[1] },
    radius: r,
    height: h,
  }));

  const searched = data.boxes.map(({ kind, at, turn }) => turnedBox(at, BOX_SIZES[kind], turn));
  const closets = data.closets.map(({ at, turn }) => turnedBox(at, [CLOSET_SIZE.width, CLOSET_SIZE.height, CLOSET_SIZE.depth], turn));
  const boxes: Box[] = [];
  const hulls: Vec3[][] = [];
  for (const solid of [...furnitureSolids(data.fixtures), ...searched, ...closets]) {
    if (Array.isArray(solid)) hulls.push(solid);
    else boxes.push(solid);
  }
  return {
    data,
    layout: {
      solids: [
        ...masonry,
        ...parts.filter(({ glass }) => glass).map(({ box }) => box),
        ...boxes,
      ],
      columns,
      wedges: [...slopes, ...data.curtains.flatMap(curtainCorners), ...hulls],
      doors: doorsOf(data),
      racks: data.racks.map(({ id, at, facing }) => ({ id, box: turnedBox(at, [RACK_SIZE.width, RACK_SIZE.height, RACK_SIZE.depth], TURNS[facing]) as Box })),
    },
    opaque: { solids: masonry, columns, wedges: slopes },
  };
}

export const TURNS = { south: 0, east: 90, north: 180, west: 270 } as const;

function boxOf(x: readonly [number, number], y: readonly [number, number], z: readonly [number, number]): Box {
  return {
    center: { x: (x[0] + x[1]) / 2, y: (y[0] + y[1]) / 2, z: (z[0] + z[1]) / 2 },
    size: { x: x[1] - x[0], y: y[1] - y[0], z: z[1] - z[0] },
  };
}

/** Every place that a repeated thing stands at. */
export function places({ at, y, repeat }: { at: Point2; y: number; repeat?: Repeat }): Point3[] {
  const { nx = 1, dx = 0, nz = 1, dz = 0, dy = 0 } = repeat ?? {};
  return Array.from({ length: nx * nz }, (_, i) => {
    const row = Math.floor(i / nx);
    return [at[0] + (i % nx) * dx, y + row * dy, at[1] + row * dz];
  });
}

/** One rectangle of a wall, measured along the wall from its start and up from its floor. */
export interface WallPart {
  from: number;
  to: number;
  bottom: number;
  top: number;
  glass: boolean;
  /** The opening that this glass belongs to. */
  opening?: Opening;
}

/** Cuts the openings out of a wall. */
export function wallParts({ from, to, h, m, open = [], thick = WALL_THICKNESS }: Wall): WallPart[] {
  const start = isAlongX(from, to) ? from[0] : from[1];
  const length = (isAlongX(from, to) ? to[0] : to[1]) - start;
  if (m === "glass") return [{ from: 0, to: length, bottom: 0, top: h, glass: true }];

  const parts: WallPart[] = [];
  const add = (a: number, b: number, bottom: number, top: number, opening?: Opening) => {
    if (b > a && top > bottom) {
      parts.push({ from: a, to: b, bottom, top, glass: opening !== undefined, ...(opening && { opening }) });
    }
  };
  // Walls reach past their ends by half their thickness, which closes the corners.
  let cursor = -thick / 2;
  for (const opening of [...open].sort((a, b) => a.at - b.at)) {
    const shape = OPENINGS[opening.kind];
    const up = opening.up ?? 0;
    const left = opening.at - opening.w / 2 - start;
    const right = left + opening.w;
    add(cursor, left, 0, h);
    add(left, right, 0, shape.bottom + up);
    add(left, right, shape.top + up, h);
    add(left, right, Math.max(shape.bottom, shape.free) + up, shape.top + up, opening);
    cursor = right;
  }
  add(cursor, length + thick / 2, 0, h);
  return parts;
}

export const isAlongX = (from: Point2, to: Point2): boolean => from[1] === to[1];

function wallBoxes(wall: Wall): { box: Box; glass: boolean }[] {
  const { from, to, y, thick = WALL_THICKNESS } = wall;
  return wallParts(wall).map((part) => {
    const half = (part.glass ? GLASS_THICKNESS : thick) / 2;
    const height = [y + part.bottom, y + part.top] as const;
    const box = isAlongX(from, to)
      ? boxOf([from[0] + part.from, from[0] + part.to], height, [from[1] - half, from[1] + half])
      : boxOf([from[0] - half, from[0] + half], height, [from[1] + part.from, from[1] + part.to]);
    return { box, glass: part.glass };
  });
}

/** The corners of the solid that carries a ramp or a flight of stairs. */
export function rampCorners({ x, z, y, up, hangs }: Ramp): Vec3[] {
  const [bottom, top] = y;
  const highX = up === "east" ? [x[1]] : up === "west" ? [x[0]] : x;
  const highZ = up === "south" ? [z[1]] : up === "north" ? [z[0]] : z;
  const corners = (xs: readonly number[], zs: readonly number[], height: number) =>
    xs.flatMap((cx) => zs.map((cz) => ({ x: cx, y: height, z: cz })));
  if (!hangs) return [...corners(x, z, bottom), ...corners(highX, highZ, top)];

  const lowX = up === "east" ? [x[0]] : up === "west" ? [x[1]] : x;
  const lowZ = up === "south" ? [z[0]] : up === "north" ? [z[1]] : z;
  return [bottom, bottom - hangs]
    .flatMap((height) => corners(lowX, lowZ, height))
    .concat([top, top - hangs].flatMap((height) => corners(highX, highZ, height)));
}

function slopedWallCorners({ from, to, y, h, rise = 0, thick = WALL_THICKNESS }: Wall): Vec3[] {
  const half = thick / 2;
  const ends = [
    { at: from, base: y },
    { at: to, base: y + rise },
  ];
  return ends.flatMap(({ at, base }) =>
    [-half, half].flatMap((side) =>
      [base, base + h].map((height) =>
        isAlongX(from, to)
          ? { x: at[0], y: height, z: at[1] + side }
          : { x: at[0] + side, y: height, z: at[1] },
      ),
    ),
  );
}

/** One thin solid for every straight piece of a glass wall. */
function curtainCorners({ points, y, h }: CurtainWall): Vec3[][] {
  return points.slice(1).map((to, i) => {
    const from = points[i]!;
    const length = Math.sqrt((to[0] - from[0]) ** 2 + (to[1] - from[1]) ** 2);
    const acrossX = ((to[1] - from[1]) / length) * GLASS_THICKNESS;
    const acrossZ = ((to[0] - from[0]) / length) * GLASS_THICKNESS;
    return [from, to].flatMap(([x, z]) =>
      [-1, 1].flatMap((side) =>
        [y, y + h].map((height) => ({ x: x + side * acrossX, y: height, z: z - side * acrossZ })),
      ),
    );
  });
}

/** Whether something is the one that `at` picks out from the others of its kind. */
export const isSamePlace = (at: Point2, [x, , z]: Point3): boolean => Math.hypot(x - at[0], z - at[1]) < 0.05;

function furnitureSolids(fixtures: readonly Fixture[]): (Box | Vec3[])[] {
  const counts = new Map<FixtureKind, number>();
  return fixtures.flatMap((fixture) => {
    const { kind, turn = 0 } = fixture;
    const { size, solid } = FIXTURES[kind];
    if (!solid) return [];
    const shape = FOOTPRINTS[kind];
    return places(fixture).flatMap((at) => {
      if (!shape) return [turnedBox(at, size, turn)];
      // They take turns in the same order as what the web app draws.
      const count = counts.get(kind) ?? 0;
      counts.set(kind, count + 1);
      const parts = shape.odd?.find((other) => isSamePlace(other.at, at))?.parts ?? shape.variants[count % shape.variants.length]!;
      return parts.map((part) => turnedPrism(at, part, turn));
    });
  });
}

// Whole millimetres, because the last digits of a turned corner differ between JavaScript engines.
const millimetres = (value: number) => Math.round(value * 1000) / 1000;

/** The corners of something that goes straight up from its footprint. */
function turnedPrism([x, y, z]: Point3, { top, corners }: Footprint, turn: number): Vec3[] {
  const angle = (turn * Math.PI) / 180;
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  return corners.flatMap(([right, front]) =>
    [y, y + top].map((height) => ({ x: millimetres(x + right * cos + front * sin), y: height, z: millimetres(z - right * sin + front * cos) })),
  );
}

/** A box for quarter turns, which are the cheapest to collide with, and corners for the rest. */
function turnedBox([x, y, z]: Point3, [w, h, d]: readonly [number, number, number], turn: number): Box | Vec3[] {
  if (turn % 90 === 0) {
    const [sizeX, sizeZ] = turn % 180 === 0 ? [w, d] : [d, w];
    return { center: { x, y: y + h / 2, z }, size: { x: sizeX, y: h, z: sizeZ } };
  }
  const angle = (turn * Math.PI) / 180;
  return [-w / 2, w / 2].flatMap((right) =>
    [-d / 2, d / 2].flatMap((front) =>
      [y, y + h].map((height) => ({
        x: millimetres(x + right * Math.cos(angle) + front * Math.sin(angle)),
        y: height,
        z: millimetres(z - right * Math.sin(angle) + front * Math.cos(angle)),
      })),
    ),
  );
}

export const toVec3 = ([x, y, z]: Point3): Vec3 => ({ x, y, z });

/** Which way somebody looks who stands like this. The map counts from the south, and players from the north. */
export const yawOf = ({ turn }: Standing): number => ((turn - 180) * Math.PI) / 180;

/** Metres from the front of a box, and of a rack, to the middle of whoever kneels or stands at it. */
const [KNEELING_DISTANCE, STANDING_DISTANCE] = [0.5, 0.5];

/** Where somebody kneels to search a box. They look at it when they are turned by as much as the box is. */
export const placeAtBox = ({ kind, at, turn }: SearchSpot): Vec3 => inFrontOf(at, turn, BOX_SIZES[kind][2] / 2 + KNEELING_DISTANCE);

/** Where somebody stands who is about to hide in a closet, and where they are again when they come out. */
export const placeAtCloset = ({ at, turn }: Closet): Vec3 => inFrontOf(at, turn, CLOSET_SIZE.depth / 2 + STANDING_DISTANCE);

/** A place where somebody works, and how much they are turned there, in degrees. */
export interface WorkPlace extends Vec3 {
  turn: number;
}
/** Those who help at a rack kneel so far to the left or right of its middle and in front of it, turned to it by so many degrees. */
const BESIDE = { aside: 0.72, far: 0.32, turn: 45 };

/** Where up to three people work on a rack at the same time: one stands at its keys, one kneels to the left of them, and one to the right. */
export function placesAtRack({ at, facing }: RackSpot): readonly [WorkPlace, WorkPlace, WorkPlace] {
  const turn = TURNS[facing];
  const place = (right: number, far: number, more: number) => ({ ...inFrontOf(at, turn, RACK_SIZE.depth / 2 + far, right), turn: turn + more });
  return [place(0, STANDING_DISTANCE, 0), place(-BESIDE.aside, BESIDE.far, -BESIDE.turn), place(BESIDE.aside, BESIDE.far, BESIDE.turn)];
}

/** Whether somebody fits in there. What stands beside a rack, such as a wall or a table, takes a place away. */
export const hasRoom = (world: Pick<MovementWorld, "isClear">, { x, y, z }: Vec3): boolean => world.isClear({ x, y: y + 0.04, z });

/** `right` is as seen by somebody who looks at what is there. */
function inFrontOf([x, y, z]: Point3, turn: number, far: number, right = 0): Vec3 {
  const angle = (turn * Math.PI) / 180;
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  return { x: x + sin * far + cos * right, y, z: z + cos * far - sin * right };
}

/** How many storeys the building has. */
export const STOREYS = 4;
/** The storey of a floor at this height: 0 at the front of the building, 1 for the mezzanine, and 2 and 3 upstairs. The foyer and the auditorium lie a little higher than the rest of the ground floor. */
export const storeyOf = (y: number): 0 | 1 | 2 | 3 => (y < 1 ? 0 : y < 3 ? 1 : y < 6.8 ? 2 : 3);

/** The room a player with their feet at `point` is in: the highest floor that is not above them. */
export function roomAt(data: MapData, { x, y, z }: Vec3): MapRoom | undefined {
  let best: MapRoom | undefined;
  for (const room of data.rooms) {
    const inside = x >= room.x[0] && x <= room.x[1] && z >= room.z[0] && z <= room.z[1];
    if (inside && y > room.y - 0.5 && (!best || room.y > best.y)) best = room;
  }
  return best;
}
