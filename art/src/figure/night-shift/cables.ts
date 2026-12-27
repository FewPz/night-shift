// Network cables that have grown around the body and trail behind it.
import type { Hold } from "../bones";
import type { Grown, Module } from "../module";
import { newPatch, type Patch } from "../patch";
import { Cords, sheathe } from "./cords";
import gown from "./gown";
import { bandOf, LONG, paintPlugs, paintSheaths } from "./jackets";
import { Ground } from "./lying";
import { cut, lip, newEnds, plug, tie, torn } from "./plugs";
import { REGIONS } from "./regions";
import { type Kind, routes, TIED } from "./routes";
import skin from "./skin";

const LOOSE = ["card", "plug", "weapon"];
const lasting = (hold: Hold) => !hold.some(([bone]) => LOOSE.includes(bone));
/** Half the thickness of a cable, in metres. */
const RADIUS: Record<Kind, number> = { blue: 0.003, worn: 0.003, bloody: 0.003, grey: 0.0031, black: 0.0027 };

const patches = (grown: Grown): Patch[] => {
  const bare = skin.patches(grown);
  const flesh = new Ground(bare, lasting);
  const ground = new Ground([...bare, ...gown.patches(grown)], lasting);
  const cords = new Cords(ground);
  const sheath = newPatch("sheath", "cable");
  const ends = newEnds();
  const laid = routes(ground, flesh).map(({ guides, kind, end, below, roots = [] }, i) => {
    const cord = cords.lay(guides, RADIUS[kind], below ? flesh : ground);
    const trails = cord.hold.at(-1)!.some(([bone]) => bone.startsWith("trail"));
    // No two of them show the same piece of the picture beside each other.
    sheathe(sheath, cord, { region: REGIONS.cables, band: bandOf(kind), long: LONG, from: ((i * 0.618) % 1) * 2 * LONG, fault: trails ? 0.0018 : 0.0011 });
    for (const root of roots) lip(ends, cord, root, flesh, i);
    if (end === "plug") plug(ends, cord, { boot: kind === "grey" ? "bootGrey" : "bootBlue", roll: i * 1.9, lever: kind !== "grey" });
    if (end === "lit") plug(ends, cord, { boot: "bootLit", roll: 0.35, lever: true });
    if (end === "torn") torn(ends, cord, i);
    if (end === "cut") cut(ends, cord);
    return cord;
  });
  for (const { at, reach, turn } of TIED) tie(ends, laid, at, reach, turn);
  return [sheath, ...Object.values(ends)];
};

export default {
  files: ["cables.ts", "routes.ts", "cords.ts", "plugs.ts", "jackets.ts", "lying.ts", "body.ts", "bones.ts"],
  uses: ["gown", "skin"],
  patches,
  paint: { cables: paintSheaths, plugs: paintPlugs },
} satisfies Module;
