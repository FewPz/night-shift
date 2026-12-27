// Makes every texture file of the game: bun run textures [name ...]
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { availableParallelism } from "node:os";
import { join } from "node:path";
import type { LayerInfo } from "./build-layer";
import { LAYERS } from "./layers";
import { CACHE, fetchSources } from "./sources";

export const OUTPUT = join(import.meta.dir, "../../apps/web/src/assets/textures");

await fetchSources();
await mkdir(OUTPUT, { recursive: true });

const wanted = process.argv.slice(2);
// A browser draws all pages with signs together, so none of them is ever built alone.
const isSign = (name: string) => name.startsWith("signs");
const signs = wanted.length === 0 || wanted.some(isSign);
if (signs) await (await import("./signs/draw")).drawSigns();
const queue = LAYERS.map(({ name }) => name).filter((name) => wanted.length === 0 || wanted.includes(name) || (signs && isSign(name)));
const infoFile = join(OUTPUT, "layers.json");
const known: LayerInfo[] = existsSync(infoFile) ? await Bun.file(infoFile).json() : [];
const infos = new Map(known.map((info) => [info.name, info]));

const started = performance.now();
// Leaves room for whatever else runs on the computer.
const workers = Math.min(queue.length, Math.max(1, availableParallelism() - 2));
await mkdir(join(CACHE, "previews"), { recursive: true });
await Promise.all(
  Array.from({ length: workers }, async () => {
    const worker = new Worker(new URL("./build-layer.ts", import.meta.url).href);
    for (let name = queue.shift(); name; name = queue.shift()) {
      const info = await new Promise<LayerInfo>((resolve, reject) => {
        worker.onmessage = ({ data }) => resolve(data);
        worker.onerror = (event) => reject(new Error(`${name}: ${event.message}`));
        worker.postMessage(name);
      });
      infos.set(info.name, info);
      console.log(`[textures] ${info.name} ${(info.bytes / 1000).toFixed(0)} KB`);
    }
    worker.terminate();
  }),
);

const ordered = LAYERS.map(({ name }) => infos.get(name)).filter((info) => info !== undefined);
await Bun.write(infoFile, `${JSON.stringify(ordered, null, 2)}\n`);
const total = ordered.reduce((sum, { bytes }) => sum + bytes, 0);
console.log(`[textures] ${ordered.length} layers, ${(total / 1e6).toFixed(1)} MB, ${((performance.now() - started) / 1000).toFixed(0)} s`);
