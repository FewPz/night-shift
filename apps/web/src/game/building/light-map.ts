import type { Chart, Vec3 } from "./mesh";

// How the light of the building is stored. The tool in `art` writes these files and the game
// reads them, so both use the same numbers.

/** Size of the light map in texels. */
export const LIGHT_MAP = [2048, 1152] as const;
/** Brightest light of lamps and of the sky that can be stored, in lux, both as square roots. */
export const LIGHT_RANGE = 160;
export const SKY_RANGE = 44;
/** Dirt collects where the surfaces around a place are nearer than about this, in metres. */
export const CORNER = 0.9;
/** Every piece starts on a block of the compressed format, so that neighbours do not mix. */
export const BLOCK = 4;
/** three.js units for one lux. */
export const LUX = 0.045;

const [azimuth, height] = [68, 34].map((degrees) => (degrees * Math.PI) / 180) as [number, number];
/** Towards the moon. North is -z and east is +x. */
export const MOON: Vec3 = [Math.sin(azimuth) * Math.cos(height), Math.sin(height), -Math.cos(azimuth) * Math.cos(height)];
/** Colour of all light that comes from outside. */
export const SKY_TINT: Vec3 = [0.62, 0.76, 1];

/** Brightest reflection that can be stored. It is kept as a cube root. */
export const REFLECTION_RANGE = 64;
/** Side of a reflection picture, of which every coarser step is blurred for rougher surfaces. */
export const REFLECTION_SIZE = 128;
export const REFLECTION_STEPS = 5;

/** A part of a room with a picture of what can be seen from its middle, for reflections. */
export interface Cell {
  room: number;
  eye: Vec3;
  /** The walls around it. */
  min: Vec3;
  max: Vec3;
}

/** The pictures are stored on one sheet, every one with its steps beside it. */
const SHEET_COLUMNS = 10;
const PICTURE = [REFLECTION_SIZE * 1.5, REFLECTION_SIZE] as const;
export const sheetSize = (cells: number): [w: number, h: number] => [SHEET_COLUMNS * PICTURE[0], Math.ceil(cells / SHEET_COLUMNS) * PICTURE[1]];

/** Where a step of a picture lies on the sheet. */
export function stepOnSheet(cell: number, step: number): { x: number; y: number; size: number } {
  const size = REFLECTION_SIZE >> step;
  let y = 0;
  for (let k = 1; k < step; k++) y += REFLECTION_SIZE >> k;
  return { x: (cell % SHEET_COLUMNS) * PICTURE[0] + (step === 0 ? 0 : REFLECTION_SIZE), y: Math.floor(cell / SHEET_COLUMNS) * PICTURE[1] + y, size };
}

/** A chart's place on the light map, in texels. Its corners lie on the middles of the outer ones. */
export interface Spot {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function texelsOf({ size, density }: Chart): [w: number, h: number] {
  const fit = (length: number) => Math.max(2, Math.ceil(length * density) + 1);
  return [fit(size[0]), fit(size[1])];
}

/** Finds a place for every chart: tall ones first, side by side in rows. */
export function packCharts(charts: readonly Chart[]): Spot[] {
  const [width, height] = LIGHT_MAP;
  const spots = charts.map((chart): Spot => {
    const [w, h] = texelsOf(chart);
    return { x: 0, y: 0, w, h };
  });
  const order = spots.map((_, i) => i).sort((a, b) => spots[b]!.h - spots[a]!.h || spots[b]!.w - spots[a]!.w || a - b);
  const pad = (length: number) => Math.ceil(length / BLOCK) * BLOCK;

  interface Row { y: number; h: number; x: number }
  const rows: Row[] = [];
  let bottom = 0;
  for (const i of order) {
    const spot = spots[i]!;
    const [w, h] = [pad(spot.w), pad(spot.h)];
    // The row that wastes the least height.
    let best: Row | undefined;
    for (const row of rows) if (row.h >= h && row.x + w <= width && (!best || row.h < best.h)) best = row;
    if (!best || (best.h > h * 1.6 && bottom + h <= height)) {
      best = { y: bottom, h, x: 0 };
      rows.push(best);
      bottom += h;
    }
    spot.x = best.x;
    spot.y = best.y;
    best.x += w;
  }
  if (bottom > height) throw new Error(`the light map is too small: ${bottom} rows`);
  return spots;
}

/**
 * The directions that the light map gives the way to the light in: along the surface and down
 * it. The shader finds them from the normal in the same way.
 */
export function lightFrame(normal: Vec3): [along: Vec3, downwards: Vec3] {
  return [Math.abs(normal[0]) > 0.7 ? [0, 0, 1] : [1, 0, 0], Math.abs(normal[1]) > 0.6 ? [0, 0, 1] : [0, -1, 0]];
}


/**
 * Light around the people in the building, on a grid over all storeys. Every place has a
 * record: the height of the floor, its room, its three zones, and for two heights above the
 * floor how much light every zone and the sky send from each of six sides.
 */
export const PROBES = { x: -13.5, z: 0.5, step: 1.5, columns: 32, rows: 42, storeys: 3, heights: [0.35, 1.45] } as const;
/** From which height on somebody counts as on the second and on the third of these storeys, halfway up the stairs to it. */
const STOREYS = [2.95, 6.8] as const;
/** The storey of the grid that belongs to a height. */
export const storeyAt = (y: number): number => STOREYS.filter((start) => y >= start).length;
export const PROBE_BYTES = 2 + 4 + PROBES.heights.length * 6 * 4;
/** The six sides, in the order in which they are stored. */
export const PROBE_SIDES: readonly Vec3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
/** Heights are stored in centimetres above this. */
export const PROBE_FLOOR = -2;
