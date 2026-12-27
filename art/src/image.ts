import { inflateSync } from "node:zlib";

/** Pixels in rows from the top, four bytes each: red, green, blue, alpha. */
export interface Picture {
  width: number;
  height: number;
  data: Uint8Array;
}

/** Reads a picture at the given size. Bun only hands out files, so this goes through PNG. */
export async function readPicture(path: string, size: number): Promise<Picture> {
  return decodePng(await new Bun.Image(path).resize(size, size).png({ compressionLevel: 0 }).bytes());
}

export function decodePng(png: Uint8Array): Picture {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  const width = view.getUint32(16);
  const height = view.getUint32(20);
  const channels = { 0: 1, 2: 3, 4: 2, 6: 4 }[png[25]!];
  if (png[24] !== 8 || !channels || png[28] !== 0) throw new Error("unexpected kind of PNG");

  const packed: Uint8Array[] = [];
  for (let at = 8; at < png.length; ) {
    const length = view.getUint32(at);
    const type = String.fromCharCode(...png.subarray(at + 4, at + 8));
    if (type === "IDAT") packed.push(png.subarray(at + 8, at + 8 + length));
    at += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(packed));

  const stride = width * channels;
  const rows = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]!;
    const from = y * (stride + 1) + 1;
    const to = y * stride;
    for (let x = 0; x < stride; x++) {
      const left = x >= channels ? rows[to + x - channels]! : 0;
      const up = y > 0 ? rows[to + x - stride]! : 0;
      const corner = x >= channels && y > 0 ? rows[to + x - stride - channels]! : 0;
      let guess = 0;
      if (filter === 1) guess = left;
      else if (filter === 2) guess = up;
      else if (filter === 3) guess = (left + up) >> 1;
      else if (filter === 4) {
        const estimate = left + up - corner;
        const a = Math.abs(estimate - left);
        const b = Math.abs(estimate - up);
        const c = Math.abs(estimate - corner);
        guess = a <= b && a <= c ? left : b <= c ? up : corner;
      }
      rows[to + x] = raw[from + x]! + guess;
    }
  }

  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const at = i * channels;
    const grey = channels < 3;
    data[i * 4] = rows[at]!;
    data[i * 4 + 1] = rows[grey ? at : at + 1]!;
    data[i * 4 + 2] = rows[grey ? at : at + 2]!;
    data[i * 4 + 3] = channels === 4 ? rows[at + 3]! : channels === 2 ? rows[at + 1]! : 255;
  }
  return { width, height, data };
}

const TO_LINEAR = Float32Array.from({ length: 256 }, (_, i) => {
  const c = i / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});

/** Pictures store brightness the way screens show it. Mixing is only right on real light. */
export const toLinear = (byte: number): number => TO_LINEAR[byte]!;

export function toByte(linear: number): number {
  const c = linear <= 0.0031308 ? linear * 12.92 : 1.055 * linear ** (1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, Math.round(c * 255)));
}

export type Rgb = readonly [r: number, g: number, b: number];

export function hexToLinear(hex: string): Rgb {
  const value = Number.parseInt(hex.slice(1), 16);
  return [toLinear(value >> 16), toLinear((value >> 8) & 255), toLinear(value & 255)];
}

export const brightness = (r: number, g: number, b: number): number => 0.2126 * r + 0.7152 * g + 0.0722 * b;
