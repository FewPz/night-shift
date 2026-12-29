// Runs in a worker: makes one layer and compresses it, unless nothing about it has changed.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import { encodeToKTX2 } from "ktx2-encoder";
import type { Rgb } from "./image";
import { LAYERS } from "./layers";
import { CACHE } from "./sources";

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
/** Quality from 1 to 255 and effort of the encoder. The relief is half as wide already, so it stays finer than the colours. */
const ENCODED = { finer: [255, 2], color: [128, 3], slope: [190, 1] } as const;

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
  const sizes = await Promise.all([compress(`${name}.color`, color, FINER.has(name) ? "finer" : "color"), compress(`${name}.slope`, slope, "slope")]);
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

async function compress(file: string, pixels: Uint8Array, kind: keyof typeof ENCODED): Promise<number> {
  const target = Bun.file(join(OUTPUT, `${file}.ktx2`));
  const stamp = Bun.file(join(CACHE, "previews", `${file}.hash`));
  const [qualityLevel, compressionLevel] = ENCODED[kind];
  const hash = `${Bun.hash(pixels).toString(36)} ${ENCODED[kind]}`;
  if (existsSync(target.name!) && existsSync(stamp.name!) && (await stamp.text()) === hash) return target.size;

  const size = Math.sqrt(pixels.length / 4);
  const encoded = await encodeToKTX2(pixels, {
    isUASTC: false,
    qualityLevel,
    compressionLevel,
    isPerceptual: kind !== "slope",
    isSetKTX2SRGBTransferFunc: kind !== "slope",
    generateMipmap: true,
    imageDecoder: async (data) => ({ width: size, height: size, data }),
  });
  await Bun.write(target, encoded);
  await Bun.write(stamp, hash);
  return encoded.length;
}

/** For looking at the result. Left without its alpha channel, which would hide the colours. */
function toPng(pixels: Uint8Array): Uint8Array {
  const size = Math.sqrt(pixels.length / 4);
  const rows = new Uint8Array((size * 3 + 1) * size);
  for (let y = 0, to = 0; y < size; y++) {
    to++;
    for (let x = 0; x < size; x++) {
      const from = (y * size + x) * 4;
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
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows, { level: 1 })),
    chunk("IEND", new Uint8Array()),
  ]);
}
