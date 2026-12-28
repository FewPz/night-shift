import { readPicture, type Rgb, brightness, toByte, toLinear } from "./image";
import { sourcePath } from "./sources";

/** Width and height of every texture, in pixels. The relief is stored half as wide. */
export const SIZE = 1024;
const TEXELS = SIZE * SIZE;

/** Channels of a texel: linear colour, slope to the right and down, roughness, hollows. */
const CHANNELS = 7;
export type Texel = Float32Array;
export const newTexel = (): Texel => new Float32Array(CHANNELS);

/** A square piece of material: a scan as it was downloaded, or a texture being made. */
export class Surface {
  readonly data: Float32Array;
  private smaller: Surface | undefined;

  constructor(readonly size = SIZE) {
    this.data = new Float32Array(size * size * CHANNELS);
  }

  /** Calls `paint` for every pixel, with its position from 0 to 1. */
  static paint(paint: (u: number, v: number, texel: Texel) => void): Surface {
    const surface = new Surface();
    for (let y = 0, i = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++, i += CHANNELS) {
        const texel = surface.data.subarray(i, i + CHANNELS);
        texel[5] = 0.6;
        texel[6] = 1;
        paint((x + 0.5) / SIZE, (y + 0.5) / SIZE, texel);
      }
    }
    return surface;
  }

  /** Reads between pixels, and repeats past the edges. `spread` is how many pixels one step covers. */
  sample(u: number, v: number, out: Texel, spread = 1): Texel {
    if (spread >= 1.5 && this.size > 16) return this.half().sample(u, v, out, spread / 2);
    const { data, size } = this;
    const x = u * size - 0.5;
    const y = v * size - 0.5;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const wrap = size - 1;
    const row0 = (y0 & wrap) * size;
    const row1 = ((y0 + 1) & wrap) * size;
    const a = (row0 + (x0 & wrap)) * CHANNELS;
    const b = (row0 + ((x0 + 1) & wrap)) * CHANNELS;
    const c = (row1 + (x0 & wrap)) * CHANNELS;
    const d = (row1 + ((x0 + 1) & wrap)) * CHANNELS;
    for (let k = 0; k < CHANNELS; k++) {
      const top = data[a + k]! + (data[b + k]! - data[a + k]!) * fx;
      const bottom = data[c + k]! + (data[d + k]! - data[c + k]!) * fx;
      out[k] = top + (bottom - top) * fy;
    }
    return out;
  }

  private half(): Surface {
    if (this.smaller) return this.smaller;
    const half = new Surface(this.size / 2);
    const row = this.size * CHANNELS;
    for (let y = 0, to = 0; y < half.size; y++) {
      for (let x = 0; x < half.size; x++) {
        for (let k = 0; k < CHANNELS; k++, to++) {
          const from = y * 2 * row + x * 2 * CHANNELS + k;
          half.data[to] =
            (this.data[from]! + this.data[from + CHANNELS]! + this.data[from + row]! + this.data[from + row + CHANNELS]!) / 4;
        }
      }
    }
    this.smaller = half;
    return half;
  }

  /** Average of a channel. */
  average(channel: number): number {
    let sum = 0;
    for (let i = channel; i < this.data.length; i += CHANNELS) sum += this.data[i]!;
    return sum / (this.size * this.size);
  }

  mean(): Rgb {
    return [this.average(0), this.average(1), this.average(2)];
  }

  /** Red, green and blue as seen on a screen, with roughness as the alpha channel. */
  colorBytes(): Uint8Array {
    const bytes = new Uint8Array(TEXELS * 4);
    for (let i = 0; i < TEXELS; i++) {
      const at = i * CHANNELS;
      const hollow = this.data[at + 6]!;
      for (let k = 0; k < 3; k++) bytes[i * 4 + k] = toByte(this.data[at + k]! * hollow);
      bytes[i * 4 + 3] = Math.max(0, Math.min(255, Math.round(this.data[at + 5]! * 255)));
    }
    return bytes;
  }

  /**
   * The slope of every point, stretched to use all 256 steps, with the factor that undoes it.
   * Right-left is in the colour and up-down in the alpha, because the compressed format keeps
   * those two apart best.
   */
  slopeBytes(): { bytes: Uint8Array; relief: number } {
    // Half as wide as the colours: nobody sees the difference, and it is a quarter of the download.
    const { data, size } = this.half();
    const texels = size * size;
    const steepest = new Float32Array(texels);
    for (let i = 0; i < texels; i++) {
      const at = i * CHANNELS;
      steepest[i] = Math.max(Math.abs(data[at + 3]!), Math.abs(data[at + 4]!));
    }
    // The few steepest points are cut off, so that they do not use up the range.
    const relief = Math.max(0.02, steepest.sort()[Math.floor(texels * 0.997)]!);
    const bytes = new Uint8Array(texels * 4);
    const pack = (slope: number) => Math.round(Math.max(0, Math.min(255, (slope / relief) * 127.5 + 127.5)));
    for (let i = 0; i < texels; i++) {
      bytes.fill(pack(data[i * CHANNELS + 3]!), i * 4, i * 4 + 3);
      bytes[i * 4 + 3] = pack(data[i * CHANNELS + 4]!);
    }
    return { bytes, relief };
  }
}

/** A scan from Poly Haven. */
export async function readScan(id: string): Promise<Surface> {
  const [color, normal, arm] = await Promise.all(
    ["color", "normal", "arm"].map((map) => readPicture(sourcePath(`${id}/${map}.jpg`), SIZE)),
  );
  if (!color || !normal || !arm) throw new Error(`cannot use ${id}`);
  const surface = new Surface();
  for (let i = 0; i < TEXELS; i++) {
    const at = i * CHANNELS;
    const up = Math.max(0.2, normal.data[i * 4 + 2]! / 127.5 - 1);
    surface.data[at] = toLinear(color.data[i * 4]!);
    surface.data[at + 1] = toLinear(color.data[i * 4 + 1]!);
    surface.data[at + 2] = toLinear(color.data[i * 4 + 2]!);
    surface.data[at + 3] = (normal.data[i * 4]! / 127.5 - 1) / up;
    // Green points up in these files, and our rows go down.
    surface.data[at + 4] = -(normal.data[i * 4 + 1]! / 127.5 - 1) / up;
    surface.data[at + 5] = arm.data[i * 4 + 1]! / 255;
    surface.data[at + 6] = arm.data[i * 4]! / 255;
  }
  return surface;
}

/** A photo of stains or smears, as amounts from 0 to 1 in the red channel. */
export async function readMask(file: string): Promise<Surface> {
  const picture = await readPicture(sourcePath(file), SIZE);
  const surface = new Surface();
  for (let i = 0; i < TEXELS; i++) surface.data[i * CHANNELS] = picture.data[i * 4 + 1]! / 255;
  return surface;
}

export interface Grade {
  /** The average colour that the result should have. */
  to: Rgb;
  /** How much of the scan's light and dark, and of its colour differences, is kept. */
  contrast?: number;
  saturation?: number;
}

/** Moves colours to a new average while keeping the scan's variation around it. */
export function grader(mean: Rgb, { to, contrast = 1, saturation = 1 }: Grade): (texel: Texel) => void {
  const middle = brightness(...mean);
  return (texel) => {
    const light = brightness(texel[0]!, texel[1]!, texel[2]!) / middle;
    for (let k = 0; k < 3; k++) {
      const own = texel[k]! / mean[k]!;
      const mixed = light + (own - light) * saturation;
      texel[k] = Math.max(0, to[k]! * (1 + (mixed - 1) * contrast));
    }
  };
}

/**
 * Takes stains and shades that are wider than a hand out of a scan, so that only its fine
 * structure is left. What the game adds instead does not repeat with every copy of the texture.
 */
export function evened(scan: Surface, amount: number, spread = 48): Surface {
  const wide = newTexel();
  const mean = scan.mean();
  const rough = scan.average(5);
  return Surface.paint((u, v, texel) => {
    scan.sample(u, v, texel);
    scan.sample(u, v, wide, spread);
    for (let k = 0; k < 3; k++) texel[k] = texel[k]! * (1 + (mean[k]! / Math.max(1e-4, wide[k]!) - 1) * amount);
    texel[3] = texel[3]! - wide[3]! * amount;
    texel[4] = texel[4]! - wide[4]! * amount;
    texel[5] = texel[5]! + (rough - wide[5]!) * amount;
  });
}

/** Repeatable random numbers from 0 to 1. */
export function randomFrom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
