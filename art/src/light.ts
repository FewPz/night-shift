// Works out the light of the whole building with the graphics card: bun run light [quick]
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { chromium } from "@playwright/test";
import { IT_BUILDING } from "@night-shift/shared/map";
import { buildBuilding } from "../../apps/web/src/game/building/build";
import {
  type Cell, CORNER, LIGHT_MAP, LIGHT_RANGE, lightFrame, packCharts, PROBE_BYTES, PROBE_FLOOR, REFLECTION_RANGE, REFLECTION_SIZE,
  REFLECTION_STEPS, sheetSize, SKY_RANGE, stepOnSheet,
} from "../../apps/web/src/game/building/light-map";
import { markOf, writeLight } from "../../apps/web/src/game/building/prepare";
import type { Picture } from "./light/encode";
import { type Packed, unpack } from "./light/pack";

const OUTPUT = join(import.meta.dir, "../../apps/web/src/assets/light");
const started = performance.now();
const say = (text: string) => console.log(`[light] ${text}`);

const quick = process.argv.includes("quick");
const result = await calculate();
say(`calculated after ${((performance.now() - started) / 1000).toFixed(0)} s`);
const building = buildBuilding(IT_BUILDING);
const spots = packCharts(building.charts);
const light = result["light"]!;
const way = result["way"]!;

/** Rounds up as often as the rest asks for, so that slow changes do not turn into steps. */
const round = (value: number) => Math.max(0, Math.min(255, Math.floor(value * 255 + Math.random())));
/** To the nearest step. What changes evenly from corner to corner hides those, and packs into two thirds of the bytes. */
const coarsely = (value: number, step: number) => Math.min(255, Math.round((value * 255) / step) * step);
const space = result["space"]!;
/** 1 in a corner where dirt collects, and 0 in the open. */
const corner = (place: number) => Math.exp(-Math.max(0, space[place]!) / CORNER);
const share = (value: number, slot: number) => Math.sqrt(Math.max(0, value) / (slot === 3 ? SKY_RANGE : LIGHT_RANGE));
const amount = (value: number, slot: number) => round(share(value, slot));

const [width, height] = LIGHT_MAP;
const amounts = new Uint8Array(width * height * 4);
const ways = new Uint8Array(width * height * 4).fill(128);
let first = 0;
spots.forEach(({ x, y, w, h }, chart) => {
  const { normal } = building.charts[chart]!;
  const axes = [...lightFrame(normal), normal];
  // The compressed format works in blocks of four texels, which the last row and column fill up.
  for (let j = 0; j < Math.ceil(h / 4) * 4; j++) {
    for (let i = 0; i < Math.ceil(w / 4) * 4; i++) {
      const at = (first + Math.min(h - 1, j) * w + Math.min(w - 1, i)) * 4;
      const to = ((y + j) * width + x + i) * 4;
      const lux = Math.max(1e-6, light[at]! + light[at + 1]! + light[at + 2]! + light[at + 3]!);
      for (let k = 0; k < 4; k++) amounts[to + k] = amount(light[at + k]!, k);
      axes.forEach((axis, k) => {
        const part = (way[at]! * axis[0] + way[at + 1]! * axis[1] + way[at + 2]! * axis[2]) / lux;
        ways[to + k] = round(k === 2 ? part : part * 0.5 + 0.5);
      });
      ways[to + 3] = round(corner(at / 4));
    }
  }
  first += w * h;
});

const mark = markOf(building);
if (mark.some((value, i) => Math.abs(value - result["mark"]![i]!) > 1e-3)) throw new Error("the browser makes another building than Bun does");
const zones = Uint8Array.from([...result["zones"]!].flatMap((packed) => [0, 8, 16].map((shift) => (packed >> shift) & 255)));
const pointOf = result["pointOf"]!;
const vertices = new Uint8Array(mark[2] * 4);
const corners = new Uint8Array(mark[2]);
let to = 0;
let vertex = 0;
for (const { charted, owner } of building.meshes) {
  for (let i = 0; !charted && i < owner.length; i++) {
    const place = pointOf[vertex + i]!;
    corners[to / 4] = coarsely(corner(place), 8);
    for (let k = 0; k < 4; k++) vertices[to++] = coarsely(share(light[place * 4 + k]!, k), 2);
  }
  vertex += owner.length;
}
const file = writeLight(mark, zones, vertices, corners);

// Views of the rooms, side by side.
const cells = JSON.parse(new TextDecoder().decode(result["cells"] as Uint8Array)) as Cell[];
const [sheetWidth, sheetHeight] = sheetSize(cells.length);
const sheet = new Uint8Array(sheetWidth * sheetHeight * 4).fill(255);
for (let step = 0; step < REFLECTION_STEPS; step++) {
  const picture = result[`mirror${step}`]!;
  const texels = (REFLECTION_SIZE >> step) ** 2;
  cells.forEach((_, cell) => {
    const { x, y, size } = stepOnSheet(cell, step);
    for (let i = 0; i < texels; i++) {
      const at = ((y + Math.floor(i / size)) * sheetWidth + x + (i % size)) * 4;
      for (let k = 0; k < 3; k++) sheet[at + k] = round(Math.cbrt(picture[(cell * texels + i) * 4 + k]! / REFLECTION_RANGE));
    }
  });
}

// Light around the characters.
const records = result["probes"]!;
const fields = 5 + (PROBE_BYTES - 6);
const probes = new Uint8Array((records.length / fields) * PROBE_BYTES);
for (let i = 0; i < records.length / fields; i++) {
  const [floor, ...rest] = records.subarray(i * fields, (i + 1) * fields) as Float32Array;
  const at = i * PROBE_BYTES;
  // Nobody can stand where the height is zero.
  if (rest[0]! < 0) continue;
  new DataView(probes.buffer).setUint16(at, Math.round((floor! - PROBE_FLOOR) * 100), true);
  probes.set(rest.slice(0, 4), at + 2);
  for (let k = 4; k < rest.length; k++) probes[at + 2 + k] = amount(rest[k]!, k % 4);
}

await mkdir(OUTPUT, { recursive: true });
const pictures = await Promise.all([
  compress({ width, height, pixels: amounts, quick }), compress({ width, height, pixels: ways, quick }),
  compress({ width: sheetWidth, height: sheetHeight, pixels: sheet, quick }),
]);
const files = { "amounts.ktx2": pictures[0]!, "way.ktx2": pictures[1]!, "views.ktx2": pictures[2]!, "light.bin": gzipSync(file, { level: 9 }), "probes.bin": gzipSync(probes, { level: 9 }) };
for (const [name, content] of Object.entries(files)) await Bun.write(join(OUTPUT, name), content);
await Bun.write(join(OUTPUT, "views.json"), `${JSON.stringify(cells)}\n`);
const megabytes = Object.entries(files).map(([name, { length }]) => `${name} ${(length / 1e6).toFixed(2)} MB`).join(", ");
say(`${megabytes}, ${((performance.now() - started) / 1000).toFixed(0)} s`);

/** Opens a page without a window, which does the work and sends back what it found. */
async function calculate(): Promise<Record<string, Packed>> {
  const bundle = await Bun.build({ entrypoints: [join(import.meta.dir, "light/page.ts")], target: "browser" });
  if (!bundle.success) throw new AggregateError(bundle.logs, "the page cannot be built");
  const script = await bundle.outputs[0]!.text();
  const answer = Promise.withResolvers<ArrayBuffer>();
  const server = Bun.serve({
    port: 0,
    hostname: "127.0.0.1",
    maxRequestBodySize: 1e9,
    idleTimeout: 0,
    routes: {
      "/": () => new Response("<!doctype html><title>Light</title><script type=module src=/page.js></script>", { headers: { "content-type": "text/html" } }),
      "/page.js": () => new Response(script, { headers: { "content-type": "text/javascript" } }),
      "/result": async (request) => {
        answer.resolve(await request.arrayBuffer());
        return new Response();
      },
      "/failed": async (request) => {
        answer.reject(new Error(await request.text()));
        return new Response();
      },
    },
  });
  const browser = await chromium.launch({ channel: "msedge", args: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist"] });
  try {
    const page = await browser.newPage();
    page.on("console", (message) => say(message.text()));
    page.on("pageerror", (error) => answer.reject(error));
    page.on("crash", () => answer.reject(new Error("the page crashed")));
    // The page only counts as loaded once it has built all of the building, and nobody knows how long that takes.
    await page.goto(`${server.url.href}${quick ? "?quick" : ""}`, { waitUntil: "commit" });
    return unpack(await answer.promise);
  } finally {
    await browser.close();
    server.stop(true);
  }
}

function compress(picture: Picture): Promise<Uint8Array> {
  const worker = new Worker(new URL("./light/encode.ts", import.meta.url).href);
  return new Promise<Uint8Array>((resolve, reject) => {
    worker.onmessage = ({ data }) => resolve(data);
    worker.onerror = (event) => reject(new Error(event.message));
    worker.postMessage(picture);
  }).finally(() => worker.terminate());
}
