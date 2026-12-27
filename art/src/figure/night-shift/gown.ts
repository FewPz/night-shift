// The dust coat that every operator wore, with the lanyard and the card of the one who never came home.
import type { Grown, Module } from "../module";
import { newPatch, type Patch } from "../patch";
import { CARD_PRINT } from "./card";
import { paintCoat, paintSleeve } from "./coat-paint";
import { fray, hang, trousers } from "./lanyard";
import { CLOTHS, patchOf, type PieceName } from "./pieces";
import { fasten, pocketed, sew } from "./sewn";
import { paintSmall } from "./small-paint";

const PIECES = Object.keys(CLOTHS) as PieceName[];

function small(grown: Grown): Patch[] {
  const [sewn, plastic, thread, steel, legs] = [
    newPatch("sewn", "gown"), newPatch("gownPlastic", "plastic"), newPatch("gownThreads", "hair"), newPatch("cardClip", "steel"), newPatch("trousers", "trousers"),
  ];
  const ribbon = newPatch("lanyard", "trousers");
  sew(sewn, grown);
  fasten(plastic, ribbon, grown);
  pocketed(plastic, grown);
  hang(ribbon, plastic, steel);
  fray(thread, grown, "gown", 110, 1);
  fray(thread, grown, "sleeveL", 34, 2);
  fray(thread, grown, "sleeveR", 10, 3);
  trousers(legs);
  return [sewn, plastic, thread, steel, legs, ribbon];
}

export default {
  files: ["coat.ts", "sleeves.ts", "rags.ts", "wet-cloth.ts", "starved.ts", "pieces.ts", "body.ts"],
  cloths: CLOTHS,
  prints: { card: CARD_PRINT },
  patches: (grown) => [...PIECES.map((name) => patchOf(grown, name)), ...small(grown)],
  paint: {
    gown: paintCoat,
    sleeveR: (grown) => paintSleeve(grown, "R"),
    sleeveL: (grown) => paintSleeve(grown, "L"),
    gownSmall: paintSmall,
  },
} satisfies Module;
