// Runs in a worker: makes one layer and compresses it, unless nothing about it has changed.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import { encodeToKTX2 } from "ktx2-encoder";
import type { Rgb } from "./image";
import { LAYERS } from "./layers";
import { CACHE } from "./sources";
import { SIZE } from "./surface";

export interface LayerInfo {
  name: string;
  metres: readonly [number, number];
  tiles?: readonly [number, number];
  /** Average colour in linear light, which the game divides by to reach the colour it wants. One for drawings. */
  mean: Rgb;
  rough: number;
  /** Turns the numbers in the slope file back into slopes. */
  relief: number;
  /** Size of both files together. */
  bytes: number;
}

/** Drawn over whole walls, where the blocks of the compressed format show first. */
const FINER = new Set(["peel", "mould", "moss", "chips"]);

declare const self: Worker;
const OUTPUT = join(import.meta.dir, "../../apps/web/src/assets/textures");
// The encoder reports every step.
console.log = () => {};

self.onmessage = async ({ data: name }: MessageEvent<string>) => {
  const layer = LAYERS.find((candidate) => candidate.name === name)!;
  const surface = await layer.make();
  const color = surface.colorBytes();
  const { bytes: slope, relief } = surface.slopeBytes();
  await Promise.all([
    Bun.write(join(CACHE, "previews", `${name}.color.png`), toPng(color)),
    Bun.write(join(CACHE, "previews", `${name}.slope.png`), toPng(slope)),
  ]);
  const sizes = await Promise.all([compress(`${name}.color`, color, true, FINER.has(name)), compress(`${name}.slope`, slope, false)]);
  const round = (value: number) => Number(value.toFixed(4));
  self.postMessage({
    name,
    metres: layer.metres,
    ...(layer.tiles && { tiles: layer.tiles }),
    mean: layer.drawn ? [1, 1, 1] : (surface.mean().map(round) as unknown as Rgb),
    rough: round(surface.average(5)),
    relief: round(relief),
    bytes: sizes[0] + sizes[1],
  } satisfies LayerInfo);
};

async function compress(file: string, pixels: Uint8Array, isColor: boolean, finer = false): Promise<number> {
  const target = Bun.file(join(OUTPUT, `${file}.ktx2`));
  const stamp = Bun.file(join(CACHE, "previews", `${file}.hash`));
  const hash = `${Bun.hash(pixels).toString(36)}${finer ? " finer" : ""}`;
  if (existsSync(target.name!) && existsSync(stamp.name!) && (await stamp.text()) === hash) return target.size;

  const encoded = await encodeToKTX2(pixels, {
    isUASTC: false,
    qualityLevel: finer ? 255 : 190,
    compressionLevel: finer ? 2 : 1,
    isPerceptual: isColor,
    isSetKTX2SRGBTransferFunc: isColor,
    generateMipmap: true,
    imageDecoder: async (data) => ({ width: SIZE, height: SIZE, data }),
  });
  await Bun.write(target, encoded);
  await Bun.write(stamp, hash);
  return encoded.length;
}

/** For looking at the result. Left without its alpha channel, which would hide the colours. */
function toPng(pixels: Uint8Array): Uint8Array {
  const rows = new Uint8Array((SIZE * 3 + 1) * SIZE);
  for (let y = 0, to = 0; y < SIZE; y++) {
    to++;
    for (let x = 0; x < SIZE; x++) {
      const from = (y * SIZE + x) * 4;
      rows[to++] = pixels[from]!;
      rows[to++] = pixels[from + 1]!;
      rows[to++] = pixels[from + 2]!;
    }
  }
  const chunk = (type: string, body: Uint8Array) => {
    const bytes = Buffer.alloc(body.length + 12);
    bytes.writeUInt32BE(body.length, 0);
    bytes.write(type, 4, "latin1");
    bytes.set(body, 8);
    bytes.writeUInt32BE(Bun.hash.crc32(bytes.subarray(4, 8 + body.length)), 8 + body.length);
    return bytes;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(SIZE, 0);
  header.writeUInt32BE(SIZE, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows, { level: 1 })),
    chunk("IEND", new Uint8Array()),
  ]);
}
