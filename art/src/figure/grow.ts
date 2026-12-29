// Shapes all raw parts of a figure at the same time, and keeps them until their recipe changes.
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { pack, unpack } from "../light/pack";
import { CACHE } from "../sources";
import type { Fallen } from "./clothes";
import type { Tube } from "./cloth";
import type { Shaped } from "./solid";

const FOLDER = join(CACHE, "figures");
const RECIPES = {
  cloth: ["cloth.ts", "body.ts", "garments.ts", "cloth.worker.ts"],
  solid: ["solid.ts", "body.ts", "anatomy.ts", "face.ts", "first-head.ts", "second-head.ts", "solid.worker.ts"],
};

async function make<T>(kind: keyof typeof RECIPES, name: string, quick: boolean, from: Tube | undefined, keep: (made: T) => Record<string, Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>>, read: (kept: Record<string, unknown>) => T): Promise<T> {
  const recipe = await Promise.all(RECIPES[kind].map((file) => Bun.file(join(import.meta.dir, file)).text()));
  const file = join(FOLDER, `${name}.${Bun.hash(`${recipe.join()} ${quick}`).toString(36)}.bin`);
  if (existsSync(file)) return read(unpack(await Bun.file(file).arrayBuffer()));
  const started = performance.now();
  const worker = new Worker(new URL(`./${kind}.worker.ts`, import.meta.url).href);
  const made = await new Promise<T>((resolve, reject) => {
    worker.onmessage = ({ data }) => resolve(data);
    worker.onerror = (event) => reject(new Error(`${name}: ${event.message}`));
    worker.postMessage({ name, quick, from });
  });
  worker.terminate();
  await Bun.write(file, pack(keep(made)));
  console.log(`[figures] ${name}, ${((performance.now() - started) / 1000).toFixed(0)} s`);
  return made;
}

export interface Grown extends Fallen {
  skirt: Tube;
  firstHead: Shaped;
  secondHead: Shaped;
  shoe: Shaped;
}

export async function grow(quick: boolean): Promise<Grown> {
  await mkdir(FOLDER, { recursive: true });
  const cloth = (name: string, from?: Tube) => make<Tube>("cloth", name, quick, from, ({ around, rows, at }) => ({ size: Uint32Array.of(around, rows), at: Float32Array.from(at) }), ({ size, at }) => {
    const [around, rows] = size as Uint32Array;
    return { around: around!, rows: rows!, at: at as Float32Array };
  });
  const solid = (name: string) => make<Shaped>("solid", name, quick, undefined, ({ position, normal, index }) => ({ position: Float32Array.from(position), normal: Float32Array.from(normal), index: Uint32Array.from(index) }), (kept) => kept as unknown as Shaped);
  const [shirt, sleeve, leg, skirt, firstHead, secondHead, shoe] = await Promise.all([cloth("shirt"), cloth("sleeve"), cloth("leg"), cloth("skirt"), solid("firstHead"), solid("secondHead"), solid("shoe")]);
  return { shirt, sleeve, bentSleeve: await cloth("bentSleeve", sleeve), leg, skirt, firstHead, secondHead, shoe };
}
