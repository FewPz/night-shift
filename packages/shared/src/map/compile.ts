import type { Box, RoomLayout, Vec3 } from "../movement/layout";
import type { Column, MapData, MapRoom, Material, Opening, Point3, Ramp, Wall } from "./types";

const WALL_THICKNESS = 0.2;
const GLASS_THICKNESS = 0.06;
/** Bottom and top of each kind of opening, above the floor of its wall. */
const OPENING_HEIGHTS: Record<Opening["kind"], readonly [bottom: number, top: number]> = {
  door: [0, 2.3],
  window: [1, 2.5],
  tallWindow: [0.4, 7.6],
};
/** Server racks, which stand in the way like any other furniture. */
export const RACK_SIZE = { width: 0.8, height: 2.1, depth: 0.9 };

export interface MapBox extends Box {
  material: Material;
}

export interface CompiledMap {
  data: MapData;
  boxes: readonly MapBox[];
  /** What `MovementWorld` collides with: the same boxes, columns and ramps, and the racks. */
  layout: RoomLayout;
}

/** Turns the map file into boxes, once for the physics and once for the screen. */
export function compileMap(data: MapData): CompiledMap {
  const boxes = [
    ...data.slabs.map(({ x, z, top, thick, m }) => span(m, x[0], top - thick, z[0], x[1], top, z[1])),
    ...data.walls.flatMap(wallBoxes),
    ...data.props.flatMap(({ at, size: [w, h, d], y, m, repeat }) => {
      const { nx, dx, nz, dz } = repeat ?? { nx: 1, dx: 0, nz: 1, dz: 0 };
      return Array.from({ length: nx * nz }, (_, i) => {
        const x = at[0] + (i % nx) * dx;
        const z = at[1] + Math.floor(i / nx) * dz;
        return span(m, x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2);
      });
    }),
  ];
  const racks = data.racks.map(({ at, facing }) => {
    const turned = facing === "east" || facing === "west";
    return {
      center: { x: at[0], y: at[1] + RACK_SIZE.height / 2, z: at[2] },
      size: {
        x: turned ? RACK_SIZE.depth : RACK_SIZE.width,
        y: RACK_SIZE.height,
        z: turned ? RACK_SIZE.width : RACK_SIZE.depth,
      },
    };
  });
  return {
    data,
    boxes,
    layout: {
      solids: [...boxes, ...racks],
      columns: data.columns.map(({ at, r, y, h }: Column) => ({
        center: { x: at[0], y: y + h / 2, z: at[1] },
        radius: r,
        height: h,
      })),
      wedges: data.ramps.map(rampCorners),
      spawns: [...data.survivorSpawns, data.ghostSpawn].map(toVec3),
    },
  };
}

function span(
  material: Material,
  x0: number, y0: number, z0: number,
  x1: number, y1: number, z1: number,
): MapBox {
  return {
    material,
    center: { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2 },
    size: { x: x1 - x0, y: y1 - y0, z: z1 - z0 },
  };
}

function wallBoxes({ from, to, y, h, m, thick = WALL_THICKNESS, open = [] }: Wall): MapBox[] {
  const alongX = from[1] === to[1];
  const line = alongX ? from[1] : from[0];
  const [start, end] = alongX ? [from[0], to[0]] : [from[1], to[1]];
  const piece = (material: Material, a: number, b: number, bottom: number, top: number, t = thick) =>
    alongX
      ? span(material, a, y + bottom, line - t / 2, b, y + top, line + t / 2)
      : span(material, line - t / 2, y + bottom, a, line + t / 2, y + top, b);

  const boxes: MapBox[] = [];
  // Walls reach past their ends by half their thickness, which closes the corners.
  let cursor = start - thick / 2;
  for (const { at, w, kind } of [...open].sort((a, b) => a.at - b.at)) {
    const [bottom, top] = OPENING_HEIGHTS[kind];
    const left = at - w / 2;
    const right = at + w / 2;
    boxes.push(piece(m, cursor, left, 0, h));
    if (bottom > 0) boxes.push(piece(m, left, right, 0, bottom));
    if (top < h) boxes.push(piece(m, left, right, top, h));
    if (kind !== "door") boxes.push(piece("glass", left, right, bottom, top, GLASS_THICKNESS));
    cursor = right;
  }
  boxes.push(piece(m, cursor, end + thick / 2, 0, h));
  return boxes;
}

/** The six corners of the solid under a ramp: four on the ground and two at the top. */
export function rampCorners({ x, z, y, up }: Ramp): Vec3[] {
  const [bottom, top] = y;
  const highX = up === "east" ? [x[1]] : up === "west" ? [x[0]] : x;
  const highZ = up === "south" ? [z[1]] : up === "north" ? [z[0]] : z;
  const corners = (xs: readonly number[], zs: readonly number[], height: number) =>
    xs.flatMap((cx) => zs.map((cz) => ({ x: cx, y: height, z: cz })));
  return [...corners(x, z, bottom), ...corners(highX, highZ, top)];
}

export const toVec3 = ([x, y, z]: Point3): Vec3 => ({ x, y, z });

/** The room a player with their feet at `point` is in: the highest floor that is not above them. */
export function roomAt(data: MapData, { x, y, z }: Vec3): MapRoom | undefined {
  let best: MapRoom | undefined;
  for (const room of data.rooms) {
    const inside = x >= room.x[0] && x <= room.x[1] && z >= room.z[0] && z <= room.z[1];
    if (inside && y > room.y - 0.5 && (!best || room.y > best.y)) best = room;
  }
  return best;
}
