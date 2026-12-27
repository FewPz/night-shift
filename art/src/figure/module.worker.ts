// Does one slow piece of work for a module: lets cloth fall, cuts out a shape, or paints a piece.
import { letFall } from "./cloth";
import type { Grown, Module } from "./module";
import { cutOut } from "./solid";

declare const self: Worker;

export interface Job {
  folder: string;
  module: string;
  kind: "cloths" | "shapes" | "paint";
  name: string;
  quick: boolean;
  /** Only for painting. */
  grown?: Grown;
}

self.onmessage = async ({ data: { folder, module, kind, name, quick, grown } }: MessageEvent<Job>) => {
  const own = ((await import(`./${folder}/${module}.ts`)) as { default: Module }).default;
  if (kind === "cloths") {
    const cloth = own.cloths![name]!;
    self.postMessage(letFall({ ...cloth, levels: quick ? cloth.levels.slice(0, 2) : cloth.levels }));
  } else if (kind === "shapes") {
    self.postMessage(cutOut(own.shapes![name]!, quick));
  } else {
    self.postMessage(own.paint[name]!(grown!, own.patches(grown!)).piece);
  }
};
