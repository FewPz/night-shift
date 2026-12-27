// A figure can be made of modules. Every module grows its own parts, lays out its own triangles and
// paints its own pieces of the pictures, so that it can be worked on without waiting for the others.
import type { Bone } from "../../../apps/web/src/game/figure/format";
import type { Cloth, Tube } from "./cloth";
import type { Patch } from "./patch";
import type { Print, Printed } from "./print";
import type { Sheet } from "./sheet";
import type { Recipe, Shaped } from "./solid";

/** The slow parts by name: cloth that has fallen, shapes that were cut out of space, and labels. */
export interface Grown {
  cloths: Readonly<Record<string, Tube>>;
  shapes: Readonly<Record<string, Shaped>>;
  prints: Readonly<Record<string, Printed>>;
}

export interface Module {
  /** Files beside it that decide what grows. When one of them changes, its parts grow again. */
  files: readonly string[];
  /** Other modules whose grown parts this one has to see. */
  uses?: readonly string[];
  cloths?: Readonly<Record<string, Cloth>>;
  shapes?: Readonly<Record<string, Recipe>>;
  prints?: Readonly<Record<string, Print>>;
  patches: (grown: Grown) => Patch[];
  /** What is painted, by the name of the piece. Every piece gets a worker of its own. */
  paint: Readonly<Record<string, (grown: Grown, patches: readonly Patch[]) => Sheet>>;
}

/** The default export of `plan.ts` in the folder of a figure. */
export interface Plan {
  bones: readonly Bone[];
  modules: readonly string[];
}
