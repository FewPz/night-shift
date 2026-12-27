import { SHEET_SIZE, STAIN_ART, type StainArt, type StainName } from "../../apps/web/src/game/building/blood-sheet";
import { brightness, type Rgb } from "./image";
import { clamp, rough, step } from "./noise";
import { newTexel, readMask, readScan, SIZE, Surface, type Texel } from "./surface";

// What the years did to the building. These layers are laid over all the others by the game,
// which knows where corners are and where water comes in. Their alpha channel says in which
// order a place gives way: with 0.3 of the paint gone, everything above 0.7 is bare.

const CHANNELS = 7;

/** Replaces the values by their rank, so that a limit of 0.7 leaves out exactly 70 % of the surface. */
function ranked(values: Float32Array): Float32Array {
  const steps = 4096;
  const [low, high] = values.reduce(([a, b], value) => [Math.min(a, value), Math.max(b, value)] as const, [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY] as const);
  const slot = (value: number) => Math.min(steps - 1, Math.floor(((value - low) / (high - low || 1)) * steps));
  const below = new Float64Array(steps + 1);
  for (const value of values) below[slot(value) + 1]!++;
  for (let i = 1; i <= steps; i++) below[i]! += below[i - 1]!;
  return values.map((value) => below[slot(value)]! / values.length);
}

/** Calls `read` for every pixel and keeps one number of each. */
function measured(read: (u: number, v: number) => number): Float32Array {
  const out = new Float32Array(SIZE * SIZE);
  for (let i = 0; i < out.length; i++) out[i] = read(((i % SIZE) + 0.5) / SIZE, (Math.floor(i / SIZE) + 0.5) / SIZE);
  return out;
}

function fromNumbers(values: Float32Array): Surface {
  const surface = new Surface();
  for (let i = 0; i < values.length; i++) surface.data[i * CHANNELS] = values[i]!;
  return surface;
}

/** The colour that a share of the surface is darker than, channel by channel. */
function percentile(scan: Surface, share: number): Rgb {
  return [0, 1, 2].map((k) => {
    const list = new Float32Array(SIZE * SIZE);
    for (let i = 0; i < list.length; i++) list[i] = scan.data[i * CHANNELS + k]!;
    return list.sort()[Math.floor(list.length * share)]!;
  }) as unknown as Rgb;
}

/**
 * Cracked paint with places where it fell off. Where there is paint, the colour is how much
 * darker the cracks make it, and 0.5 stands for no change. Elsewhere it is the bare plaster.
 */
export async function peeling(): Promise<Surface> {
  const scan = await readScan("peeling_painted_wall");
  // The paint in this scan is red and everything below it grey.
  const bare = fromNumbers(measured((u, v) => {
    const texel = scan.sample(u, v, probe);
    return step(1.85, 1.4, texel[0]! / Math.max(0.001, texel[1]!));
  }));
  const mean = { paint: 0, bare: [0, 0, 0] as [number, number, number], count: 0 };
  for (let i = 0; i < SIZE * SIZE; i++) {
    const at = i * CHANNELS;
    const [r, g, b] = [scan.data[at]!, scan.data[at + 1]!, scan.data[at + 2]!];
    if (bare.data[at]! > 0.9) {
      mean.count++;
      mean.bare = [mean.bare[0] + r, mean.bare[1] + g, mean.bare[2] + b];
    } else mean.paint += brightness(r, g, b);
  }
  mean.paint /= SIZE * SIZE - mean.count;
  mean.bare = mean.bare.map((sum) => sum / mean.count) as [number, number, number];

  const order = fromNumbers(ranked(measured((u, v) => {
    const own = bare.sample(u, v, probe)[0]!;
    // It goes on where it began, and along the cracks.
    const beside = bare.sample(u, v, probe, 14)[0]! * 1.1 + bare.sample(u, v, probe, 44)[0]! * 1.4 + bare.sample(u, v, probe, 120)[0]! * 1.2;
    const flakes = rough(u * 26, v * 26, 5, 3) * 0.55 + rough(u * 7, v * 7, 6, 2) * 0.5;
    return own * 3 + beside + flakes * 0.8;
  })));
  return Surface.paint((u, v, texel) => {
    scan.sample(u, v, texel);
    const gone = bare.sample(u, v, probe)[0]!;
    const paint = clamp(brightness(texel[0]!, texel[1]!, texel[2]!) / mean.paint, 0.25, 1.25);
    for (let k = 0; k < 3; k++) texel[k] = 0.5 * (paint + (clamp(texel[k]! / mean.bare[k]!, 0.2, 1.8) - paint) * gone);
    texel[5] = order.sample(u, v, probe)[0]!;
    texel[6] = 1;
  });
}
const probe: Texel = newTexel();

/**
 * Stains of a wall that was photographed: the colour is what they leave of the light, compared
 * with a clean part of the same wall, and the alpha how strong they are.
 */
export async function stained(id: string, clean: number, strength: number): Promise<Surface> {
  const scan = await readScan(id);
  const best = percentile(scan, clean);
  return Surface.paint((u, v, texel) => {
    scan.sample(u, v, texel);
    let least = 1;
    for (let k = 0; k < 3; k++) {
      texel[k] = clamp((texel[k]! / best[k]!) * texel[6]!, 0, 1);
      least = Math.min(least, texel[k]!);
    }
    texel[5] = clamp((1 - least) * strength);
    texel[6] = 1;
  });
}

/** Chips of plaster and mortar. The alpha is their height, so that the largest show first. */
export async function chippings(): Promise<Surface> {
  const scan = await readScan("rubble");
  const height = await readMask("rubble/height.jpg");
  const order = fromNumbers(ranked(measured((u, v) => height.sample(u, v, probe)[0]! - height.sample(u, v, probe, 200)[0]! * 0.8)));
  return Surface.paint((u, v, texel) => {
    scan.sample(u, v, texel);
    const grey = brightness(texel[0]!, texel[1]!, texel[2]!);
    // Colder than in the scan, whose light was warm.
    texel[0] = (grey + (texel[0]! - grey) * 0.5) * 0.97;
    texel[1] = grey + (texel[1]! - grey) * 0.5;
    texel[2] = (grey + (texel[2]! - grey) * 0.5) * 0.97;
    texel[5] = order.sample(u, v, probe)[0]!;
  });
}

type Draw = (art: StainArt, sources: Sources) => (x: number, y: number, texel: Texel) => void;
interface Sources {
  plaster: Surface;
  mossy: Surface;
  chips: Surface;
}

/** How far a point is from the border of its stain, from 0 on it to 1 in the middle. */
const rim = ({ metres: [w, h] }: StainArt, x: number, y: number) => Math.min(x / w, 1 - x / w, y / h, 1 - y / h) * 2;

/** Bricks that show where the plaster fell off, cut out of the scan with some old plaster around them. */
const bricks = (left: number, top: number, seed: number): Draw => (art, { plaster }) => {
  const size = 1.85;
  const red = (texel: Texel) => step(1.35, 1.9, texel[0]! / Math.max(0.001, texel[1]!));
  return (x, y, texel) => {
    const [u, v] = [left + x / size, top + y / size];
    const share = (spread: number) => {
      // Sixteen points around it, because the scan itself is only blurred with its colours.
      let sum = 0;
      for (let i = 0; i < 16; i++) {
        const angle = i * 2.39996;
        const far = Math.sqrt((i + 0.5) / 16) * spread;
        sum += red(plaster.sample(u + (Math.cos(angle) * far) / size, v + (Math.sin(angle) * far) / size, probe, 4));
      }
      return sum / 16;
    };
    const near = share(0.1) * 0.65 + share(0.035) * 0.6;
    const edge = rim(art, x, y);
    const kept = near * step(0, 0.22, edge) + (rough(x * 22, y * 22, seed, 3) - 0.5) * 0.3 - 0.06;
    plaster.sample(u, v, texel, 1);
    const grey = brightness(texel[0]!, texel[1]!, texel[2]!);
    for (let k = 0; k < 3; k++) texel[k] = (grey + (texel[k]! - grey) * 0.72) * 0.72;
    texel[5] = step(0.12, 0.2, kept) * step(0, 0.05, edge);
    // The broken edge of the paint casts a small shadow.
    const lip = step(0.12, 0.2, kept) * step(0.42, 0.22, kept);
    for (let k = 0; k < 3; k++) texel[k] = texel[k]! * (1 - lip * 0.35);
  };
};

/** Dirty water that came through the ceiling and ran down the wall. */
const leak = (left: number, top: number, seed: number, wide: number): Draw => (art, { mossy }) => {
  const [w, h] = art.metres;
  return (x, y, texel) => {
    mossy.sample(left + x / 1.8, top + (y / 1.8) * 0.75, texel);
    const t = y / h;
    const sway = (rough(y * 2.4, seed, seed, 2) - 0.5) * 0.16;
    const half = w * (wide * (1 - 0.55 * t) + (rough(y * 7, 3, seed + 1, 2) - 0.5) * 0.12);
    const body = step(1, 0.35, Math.abs(x - w / 2 - sway * w) / half);
    const threads = step(0.36, 0.72, rough(x * 26 + sway * 4, y * 1.3, seed + 2, 3));
    const wet = body * (0.42 + 0.58 * threads) * step(1, 0.45, t + (rough(x * 14, 1, seed + 3, 2) - 0.5) * 0.7) * step(0, 0.03, t);
    const spots = texel[5]!;
    texel[5] = clamp(wet * (0.35 + spots * 0.9)) * step(0, 0.08, Math.min(x / w, 1 - x / w) * 2) * 0.92;
    const tone = 0.6 + rough(x * 9, y * 3, seed + 4, 3) * 0.8;
    texel[0] = 0.05 * tone;
    texel[1] = 0.041 * tone;
    texel[2] = 0.024 * tone;
    texel[3] = texel[4] = 0;
  };
};

/** Standing water, whose edge follows the hollows of the floor. */
const puddle: Draw = (art) => {
  const [w, h] = art.metres;
  return (x, y, texel) => {
    const far = Math.hypot((x - w / 2) / (w * 0.5), (y - h / 2) / (h * 0.5));
    const level = 0.62 - far + (rough(x * 1.9, y * 1.9, 71, 4) - 0.5) * 1.25 + (rough(x * 11, y * 11, 72, 2) - 0.5) * 0.08;
    const deep = step(0, 0.035, level) * step(0.02, 0.12, rim(art, x, y));
    texel[0] = 0.012;
    texel[1] = 0.014;
    texel[2] = 0.011;
    // The floor around it is damp and darker as well.
    texel[5] = Math.max(deep * 0.86, step(-0.16, 0.02, level) * 0.42 * step(0.02, 0.2, rim(art, x, y)));
    texel[3] = texel[4] = 0;
  };
};

/** What came down from a ceiling: thick in the middle, and single chips further out. */
const heap: Draw = (art, { chips }) => {
  const [w, h] = art.metres;
  return (x, y, texel) => {
    chips.sample(x / 2, y / 2, texel);
    const far = Math.hypot((x - w / 2) / (w * 0.5), (y - h / 2) / (h * 0.5));
    const share = clamp(1.02 - far * 1.02 + (rough(x * 2.6, y * 2.6, 81, 3) - 0.5) * 0.75);
    const height = texel[5]!;
    texel[5] = step(1 - share - 0.02, 1 - share + 0.05, height) * step(0, 0.06, rim(art, x, y));
  };
};

const DRAW: Partial<Record<StainName, Draw>> = {
  bricks: bricks(-0.05, 0.7, 11),
  bricksLow: bricks(0, 0.4, 12),
  bricksHigh: bricks(0.68, 0.28, 13),
  leak: leak(0.55, 0, 21, 0.42),
  leakBroad: leak(0.62, 0.35, 31, 0.5),
  puddle, heap,
};

/** One sheet of stains that are no blood. */
export async function ruinSheet(name: StainArt["sheet"]): Promise<Surface> {
  const [plaster, mossy, chips] = await Promise.all([readScan("damaged_plaster"), stained("worn_mossy_plasterwall", 0.85, 1.5), chippings()]);
  const sources: Sources = { plaster, mossy, chips };
  const surface = new Surface();
  const texel = newTexel();
  for (const [stain, art] of Object.entries(STAIN_ART) as [StainName, StainArt][]) {
    if (art.sheet !== name) continue;
    const draw = DRAW[stain]!(art, sources);
    for (let row = 0; row < art.h; row++) {
      for (let column = 0; column < art.w; column++) {
        texel.fill(0);
        texel[6] = 1;
        draw(((column + 0.5) / art.w) * art.metres[0], ((row + 0.5) / art.h) * art.metres[1], texel);
        surface.data.set(texel, ((art.y + row) * SHEET_SIZE + art.x + column) * CHANNELS);
      }
    }
  }
  return surface;
}
