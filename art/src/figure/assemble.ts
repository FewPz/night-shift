// Builds a figure that is made of modules.
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { ATLAS } from "../../../apps/web/src/game/figure/format";
import { type Packed, pack, unpack } from "../light/pack";
import { CACHE } from "../sources";
import type { Tube } from "./cloth";
import type { Picture } from "./encode";
import { packFigure } from "./file";
import type { Grown, Module, Plan } from "./module";
import type { Job } from "./module.worker";
import { drawPrints, type Printed } from "./print";
import { type Piece, Sheet } from "./sheet";
import type { Shaped } from "./solid";
import { inWorker } from "./worker";

/** More at the same time would only slow each other down, and everything else on this computer. */
const WORKERS = Math.max(2, Math.floor(navigator.hardwareConcurrency / 2));
/** Files that all modules grow with. */
const ENGINE = { cloths: ["cloth.ts"], shapes: ["solid.ts"] } as const;

export interface Options {
  quick: boolean;
  /** Only these modules, to try something out. */
  only?: readonly string[] | undefined;
  say: (text: string) => void;
}

export async function assemble(folder: string, { quick, only, say }: Options): Promise<{ file: Uint8Array; color: Uint8Array; slope: Uint8Array; triangles: number }> {
  const here = join(import.meta.dir, folder);
  const plan = ((await import(join(here, "plan.ts"))) as { default: Plan }).default;
  const names = only ?? plan.modules;
  const read = async (name: string) => ((await import(join(here, `${name}.ts`))) as { default: Module }).default;
  const modules = new Map(await Promise.all(names.map(async (name) => [name, await read(name)] as const)));
  for (const name of [...modules.values()].flatMap(({ uses = [] }) => uses)) if (!modules.has(name)) modules.set(name, await read(name));

  const free = limited(WORKERS);
  const grown = new Map<string, Grown>();
  await Promise.all([...modules].map(async ([module, { files, cloths = {}, shapes = {}, prints = {} }]) => {
    const text = (list: readonly string[], from: string) => Promise.all(list.map((file) => Bun.file(join(from, file)).text()));
    const own = await text(files, here);
    const growAll = async <Part>(kind: "cloths" | "shapes", parts: object, keep: (made: Part) => Record<string, Packed>, load: (kept: Record<string, Packed>) => Part) => {
      const recipe = Bun.hash([...own, ...(await text(ENGINE[kind], import.meta.dir)), quick].join("\n")).toString(36);
      return Object.fromEntries(await Promise.all(Object.keys(parts).map(async (name) => {
        const file = join(CACHE, "figures", folder, `${module}.${name}.${recipe}.bin`);
        if (existsSync(file)) return [name, load(unpack(await Bun.file(file).arrayBuffer()))] as const;
        const made = await free(() => inWorker<Job, Part>("module.worker", { folder, module, kind, name, quick }));
        await mkdir(join(CACHE, "figures", folder), { recursive: true });
        await Bun.write(file, pack(keep(made)));
        say(`${module}: ${name}`);
        return [name, made] as const;
      })));
    };
    const [drawn, fallen, cut] = await Promise.all([
      labels(folder, module, prints),
      growAll<Tube>("cloths", cloths, ({ around, rows, at }) => ({ size: Uint32Array.of(around, rows), at: Float32Array.from(at) }), ({ size, at }) => ({ around: size![0]!, rows: size![1]!, at: at as Float32Array })),
      growAll<Shaped>("shapes", shapes, ({ position, normal, index }) => ({ position: Float32Array.from(position), normal: Float32Array.from(normal), index: Uint32Array.from(index) }), (kept) => kept as unknown as Shaped),
    ]);
    grown.set(module, { cloths: fallen, shapes: cut, prints: drawn });
  }));

  const seenBy = (name: string): Grown => {
    const all = [...(modules.get(name)!.uses ?? []), name].map((other) => grown.get(other)!);
    const together = <Kind extends keyof Grown>(kind: Kind): Grown[Kind] => Object.assign({}, ...all.map((one) => one[kind]));
    return { cloths: together("cloths"), shapes: together("shapes"), prints: together("prints") };
  };
  const patches = names.flatMap((name) => modules.get(name)!.patches(seenBy(name)));
  const whole = new Sheet();
  const pieces = names.flatMap((module) => Object.keys(modules.get(module)!.paint).map((name) => ({ module, name })));
  await Promise.all(pieces.map(async ({ module, name }) => {
    whole.add(await free(() => inWorker<Job, Piece>("module.worker", { folder, module, kind: "paint", name, quick, grown: seenBy(module) })));
  }));
  say("painted");
  const sheet = whole.bytes();
  const { file, triangles } = packFigure(patches, sheet.relief, plan.bones);
  const [color, slope] = await Promise.all([[sheet.color, true] as const, [sheet.slope, false] as const].map(([pixels, isColor]) =>
    inWorker<Picture, Uint8Array>("encode", { width: ATLAS[0], height: ATLAS[1], pixels, isColor, quick })));
  return { file, color: color!, slope: slope!, triangles };
}

/** Everything that is printed on the parts of a module. Keeps it until its text or its size changes. */
async function labels(folder: string, module: string, prints: NonNullable<Module["prints"]>): Promise<Record<string, Printed>> {
  if (Object.keys(prints).length === 0) return {};
  const file = join(CACHE, "figures", folder, `${module}.prints.${Bun.hash(JSON.stringify(prints)).toString(36)}.bin`);
  if (existsSync(file)) {
    const kept = unpack(await Bun.file(file).arrayBuffer());
    return Object.fromEntries(Object.keys(prints).map((name) => {
      const [width, height] = kept[`${name}.size`]!;
      return [name, { width: width!, height: height!, data: kept[name] as Uint8Array }];
    }));
  }
  const drawn = await drawPrints(prints);
  await Bun.write(file, pack(Object.fromEntries(Object.entries(drawn).flatMap(([name, { width, height, data }]) => [[`${name}.size`, Uint32Array.of(width, height)], [name, Uint8Array.from(data)]]))));
  return drawn;
}

/** Lets only so many jobs run at the same time. */
function limited(places: number): <Made>(job: () => Promise<Made>) => Promise<Made> {
  let running = 0;
  const waiting: (() => void)[] = [];
  return async (job) => {
    if (running >= places) await new Promise<void>((go) => waiting.push(go));
    running++;
    try {
      return await job();
    } finally {
      running--;
      waiting.shift()?.();
    }
  };
}
