// The two latches: a clasp of sprung steel that turns on the body and snaps over a hook on the lid.
import type { Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { rough, step } from "../../noise";
import { only } from "../bones";
import { color, edge, line, over, peak, times } from "../brushes";
import { dice } from "../dice";
import type { Module } from "../module";
import type { Patch } from "../patch";
import { type Painter, Sheet } from "../sheet";
import { blend, brick, carve, type Distance, limb } from "../solid";
import { layFlat } from "../solids";
import { REGIONS } from "./atlas";
import { paintShape, seen, takeApart } from "./faces";
import { LATCH } from "./size";
import { chipped, film, oldMetal, scratches } from "./wear";

const [X, Y, Z] = LATCH;
const POLISHED = color("#c9cbca");
const GRIME = color("#2a261f");

/** Its upper end is bent outwards, for a finger to get behind it. */
const clasp: Distance = (x, y, z) => {
  const wide = 0.0165 - 0.028 * Math.max(0, y - Y);
  let d = brick(x, y, z, [X, Y + 0.05, Z - 0.003], [wide, 0.05, 0.0013], 0.0011);
  d = blend(d, brick(x, y, z, [X, Y + 0.041, Z - 0.0042], [wide - 0.0055, 0.031, 0.0013], 0.0012), 0.002);
  d = blend(d, limb(x, y, z, [X - 0.0125, Y + 0.102, Z - 0.0052], [X + 0.0125, Y + 0.102, Z - 0.0052], 0.0032, 0.0032), 0.004);
  d = blend(d, limb(x, y, z, [X - 0.0105, Y, Z], [X + 0.0105, Y, Z], 0.0042, 0.0042), 0.002);
  // The hook of the lid looks out of a slot.
  return carve(d, brick(x, y, z, [X, Y + 0.0885, Z - 0.004], [0.0072, 0.0042, 0.006], 0.001), 0.0008);
};
/** What it turns on. */
const seat: Distance = (x, y, z) => {
  const beside = Math.abs(x - X);
  let d = brick(x, y, z, [X, Y - 0.0065, -0.1668], [0.0205, 0.0125, 0.0019], 0.001);
  d = Math.min(d, brick(beside, y, z, [0.0165, Y, -0.1706], [0.0022, 0.0052, 0.0052], 0.0012));
  return Math.min(d, brick(beside, y, z, [0.0115, Y - 0.0125, -0.1688], [0.003, 0.003, 0.0014], 0.0013));
};
const hook: Distance = (x, y, z) => Math.min(
  brick(x, y, z, [X, Y + 0.0865, -0.1733], [0.0115, 0.0095, 0.0014], 0.001),
  brick(x, y, z, [X, Y + 0.0885, -0.1775], [0.0052, 0.0021, 0.0052], 0.001),
);
const CLASP = {
  clasp: seen("front", REGIONS.clasp, 1500, [X + 0.018, Y + 0.107, 0]),
  claspInside: seen("back", REGIONS.claspInside, 1500, [X - 0.018, Y + 0.107, 0]),
};
const SEAT = dice(REGIONS.seat, [X - 0.0215, Y - 0.0195, -0.176], [X + 0.0215, Y + 0.0065, -0.164], 0.0025);
const HOOK = dice(REGIONS.hook, [X - 0.012, Y + 0.076, -0.183], [X + 0.012, Y + 0.097, -0.171], 0.0025);

/** Zinc on steel. `seed` makes every piece another one, and `rusty` says how much of it is left without zinc. */
const zinc = (shape: Distance, seed: number, rusty: number): Painter => ({ at, facing }, dab) => {
  const [x, y, z] = at;
  const [across, up] = [x - X, y - Y + z];
  // Water stays where it turns, and at its rivets.
  const damp = 0.4 * peak(up - Z, 0, 0.014);
  oldMetal(dab, across, up, seed, rusty + damp);
  over(dab, GRIME, 0.8 * step(0.25, 0.75, 1 - dab.open) + 0.3 * film(across, up, seed + 6));
  // Fingers and pockets have rubbed its edges and its lip bright.
  const bright = Math.max(chipped(across, up, 0.8 * edge(shape, at, facing, 0.0011), seed + 7), 0.8 * scratches(across, up, 0.011, seed + 8, 0.5, 80, 40), 0.75 * step(0.092, 0.1, up - Z) * rough(across * 120, up * 90, seed + 9));
  over(dab, POLISHED, bright);
  dab.rough += (0.24 - dab.rough) * bright * 0.8;
  // The seat is riveted on.
  const rivet = Math.hypot(Math.abs(across) - 0.0115, y - Y + 0.0125) - 0.003;
  if (facing[2] < -0.5) times(dab, 1 - 0.55 * line(rivet, 0.0008) * step(-0.168, -0.1684, z));
};
const boxed = (shapes: Parameters<Module["patches"]>[0]["shapes"], name: "seat" | "hook"): Patch => {
  const { metres, chart, spot } = name === "seat" ? SEAT : HOOK;
  return layFlat(shapes[name]!, { name, material: "steel", mirrored: true, region: REGIONS[name], follow: only(name === "seat" ? "base" : "lid"), metres, around: false, chart, spot });
};

const around = ([x, y, z]: Vec3, by: number): Vec3 => [x + by, y + by, z + by];

export default {
  files: ["latches.ts", "size.ts"],
  shapes: {
    clasp: { shape: clasp, low: [X - 0.02, Y - 0.007, Z - 0.012], high: [X + 0.02, Y + 0.11, Z + 0.008], cell: 0.0012, triangles: 170 },
    seat: { shape: seat, low: around([X, Y - 0.006, -0.17], -0.025), high: around([X, Y - 0.006, -0.17], 0.025), cell: 0.0013, triangles: 80 },
    hook: { shape: hook, low: around([X, Y + 0.0865, -0.176], -0.016), high: around([X, Y + 0.0865, -0.176], 0.016), cell: 0.0012, triangles: 40 },
  },
  patches: ({ shapes }) => [
    ...takeApart(shapes["clasp"]!, CLASP, (facing) => (facing[2] < 0 ? "clasp" : "claspInside"), "steel", only("latchR")).map((patch) => ({ ...patch, mirrored: true })),
    boxed(shapes, "seat"), boxed(shapes, "hook"),
  ],
  paint: {
    clasp: (_, patches) => paintShape(new Sheet(REGIONS.clasp), patches.find(({ name }) => name === "clasp")!, REGIONS.clasp, CLASP.clasp.metres, clasp, zinc(clasp, 201, 0.12)),
    claspInside: (_, patches) => paintShape(new Sheet(REGIONS.claspInside), patches.find(({ name }) => name === "claspInside")!, REGIONS.claspInside, CLASP.claspInside.metres, clasp, zinc(clasp, 221, 0.18)),
    seat: (_, patches) => paintShape(new Sheet(REGIONS.seat), patches.find(({ name }) => name === "seat")!, REGIONS.seat, SEAT.metres, seat, zinc(seat, 241, 0.3)),
    hook: (_, patches) => paintShape(new Sheet(REGIONS.hook), patches.find(({ name }) => name === "hook")!, REGIONS.hook, HOOK.metres, hook, zinc(hook, 261, 0.2)),
  },
} satisfies Module;
