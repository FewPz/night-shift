// What was riveted to the trunk: a hasp with the padlock that somebody broke open, two handles and two hinges.
import { add, type Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { clamp, noise, step } from "../../noise";
import { only } from "../bones";
import { color, line, over, peak, times } from "../brushes";
import type { Module } from "../module";
import { newPatch, type Patch } from "../patch";
import { type Dab, type Painter, Sheet } from "../sheet";
import { brick, type Distance, limb } from "../solid";
import { clouds, MUD, rust, scratches, soiled, steel } from "./coat";
import { light } from "./light";
import { metresOf, panel, type View } from "./panels";
import { block, type Face, lying, placed, rod, toThing, tube, type Window } from "./parts";
import { REGIONS } from "./regions";
import { HASP, HINGE } from "./size";
import { BODY, body, closed, LID, lid } from "./trunk";

const SEED = 61;
const RED = color("#5a251c");
const BRASS = color("#6f5a33");
const GAP = color("#0c0b0a");
const CUT = color("#a9aaa6");

const dome = (far: number, wide: number, high: number) => (far >= wide ? 0 : high * Math.sqrt(1 - (far / wide) ** 2));
/** A thin sheet of steel with rivets, which lies on a wall that faces along one axis. */
function sheetOn(x: number, y: number, z: number, middle: Vec3, half: Vec3, rivets: readonly (readonly [number, number, number])[]): number {
  const own = brick(x, y, z, middle, half, 0.0011);
  const near = Math.min(...rivets.map(([a, b, c]) => Math.hypot(x - middle[0] - a, y - middle[1] - b, z - middle[2] - c)));
  return own - (own < 0.004 ? dome(near, 0.0044, 0.0021) : 0);
}
const four = (a: number, b: number): Vec3[] => [[a, b, 0], [-a, b, 0], [a, -b, 0], [-a, -b, 0]];

/** The leaf of the hasp on the lid, and the strap that hangs from it, over the rim and down along the body. */
const LEAF = { y: 0.3555, z: -LID.z, half: [0.031, 0.0165, 0.0021] as Vec3 };
const STRAP: readonly (readonly [y: number, z: number])[] = [[HASP.y, -0.2292], [0.3105, -0.2304], [0.301, -0.2288], [0.291, -0.2214], [0.25, -0.2206], [0.2275, -0.2206]];
const STRAP_HALF = 0.0165;
const leaf: Distance = (x, y, z) => sheetOn(x, y, z, [0, LEAF.y, LEAF.z], LEAF.half, four(0.0225, 0.0095));
const strap: Distance = (x, y, z) => {
  let far = 1;
  for (let i = 1; i < STRAP.length; i++) far = Math.min(far, limb(0, y, z, [0, ...STRAP[i - 1]!], [0, ...STRAP[i]!], 0.0013, 0.0013));
  // Its end is round, and a ridge down its middle keeps it stiff.
  const end = 0.2275 + STRAP_HALF;
  const side = Math.hypot(x, Math.min(0, y - end)) - STRAP_HALF;
  return Math.max(far - (y > 0.283 ? 0.0011 * step(0.0055, 0.003, Math.abs(x)) : 0), side);
};
const knuckle: Distance = (x, y, z) => limb(x, y, z, [-0.02, HASP.y, HASP.z], [0.02, HASP.y, HASP.z], 0.0034, 0.0034);
const hasp: Distance = (x, y, z) => Math.min(leaf(x, y, z), strap(x, y, z), knuckle(x, y, z));

/** The plate and the loop on the body, through which the padlock went. */
const STAPLE = { y: 0.262, z: -BODY.z, out: -0.238 };
const staple: Distance = (x, y, z) => sheetOn(x, y, z, [0, STAPLE.y, STAPLE.z], [0.021, 0.018, 0.0018], [[0.0145, 0.011, 0], [-0.0145, 0.011, 0], [0.0145, -0.011, 0], [-0.0145, -0.011, 0]]);

/** The padlock hangs a little askew, because only one leg of its shackle still holds. */
const LOCK = lying([-0.0015, 0.2085, -0.2312], 14, 4, -9);
const LOCK_HALF: Vec3 = [0.0205, 0.0175, 0.0088];
const lockBody: Distance = placed((x, y, z) => {
  // Seven plates of steel, held together by rivets.
  const plate = Math.abs((((y + LOCK_HALF[1]) / 0.005) % 1) - 0.5) * 2;
  return brick(x, y, z, [0, 0, 0], LOCK_HALF, 0.0032) + 0.0007 * step(0.72, 1, plate);
}, LOCK);
const inLock = (x: number, y: number, z: number): Vec3 => add(add(add(LOCK.at, LOCK.x, x), LOCK.y, y), LOCK.z, z);
const SHACKLE = 0.0031;
/** From the leg that still holds, around, to where the other one was cut through. */
const shackle = (): Vec3[] => [
  ...([[-0.0125, 0.016], [-0.0125, 0.036]] as const).map(([x, y]) => inLock(x, y, 0)),
  ...[0.16, 0.34, 0.5, 0.66, 0.84].map((turn) => inLock(-0.0125 * Math.cos(turn * Math.PI), 0.0375 + 0.0125 * Math.sin(turn * Math.PI), 0.0016 * turn)),
  inLock(0.0127, 0.036, 0.002), inLock(0.0131, 0.0285, 0.003),
];

const HANDLE = { y: 0.236, half: 0.048 };
/** The left one hangs, and the right one was bent and no longer falls back all the way. */
const HANDLES = [{ side: 1, lifted: 0.36 }, { side: -1, lifted: 0.04 }] as const;
const handlePlate: Distance = (x, y, z) => sheetOn(Math.abs(x), y, z, [BODY.x, HANDLE.y, 0], [0.0021, 0.0235, 0.05], [[0, 0.015, 0.04], [0, 0.015, -0.04], [0, -0.015, 0.04], [0, -0.015, -0.04]]);
const HINGES = [0.27, -0.265] as const;

/** A sheet on a wall: its outermost lines lie on the wall, just outside of its edge. */
const riveted = (patch: Patch, shape: Distance, wall: Distance, view: View, bone: string, half: readonly [number, number], near: (a: number, b: number) => Vec3, out: Vec3) => {
  const lines = (size: number) => [-size - 0.0006, -size + 0.0012, size - 0.0012, size + 0.0006];
  panel(patch, (x, y, z) => Math.min(shape(x, y, z), wall(x, y, z)), view, only(bone), lines(half[0]), lines(half[1]), (a, b) => ({ at: near(a, b), out }));
};

const VIEWS = {
  hasp: { region: REGIONS.hasp, size: [0.07, 0.152], corner: [0.035, 0.376, 0], right: [-1, 0, 0], down: [0, -1, 0] },
  staple: { region: REGIONS.staple, size: [0.046, 0.04], corner: [0.023, STAPLE.y + 0.02, 0], right: [-1, 0, 0], down: [0, -1, 0] },
  plateRight: { region: REGIONS.plate, size: [0.104, 0.05], corner: [0, HANDLE.y + 0.025, 0.052], right: [0, 0, -1], down: [0, -1, 0] },
  plateLeft: { region: REGIONS.plate, size: [0.104, 0.05], corner: [0, HANDLE.y + 0.025, -0.052], right: [0, 0, 1], down: [0, -1, 0] },
} satisfies Record<string, View>;
/** On the picture of the padlock: its front, a side, and its top and bottom. */
const LOCK_WINDOWS: Record<Face, Window> = {
  front: [0, 0, 0.62, 0.62], back: [0, 0, 0.62, 0.62], right: [0.7, 0, 0.3, 0.62], left: [0.7, 0, 0.3, 0.62], top: [0, 0.68, 0.62, 0.32], bottom: [0, 0.68, 0.62, 0.32],
};

function hardware(): Patch[] {
  const hung = newPatch("hasp", "coat");
  riveted(hung, leaf, lid, VIEWS.hasp, "lid", [LEAF.half[0], LEAF.half[1]], (a, b) => [-a, LEAF.y - b, LEAF.z], [0, 0, -1]);
  const strapRows = [HASP.y + 0.001, 0.3105, 0.301, 0.291, 0.262, 0.2275 + STRAP_HALF, 0.2335, 0.2282];
  panel(hung, strap, VIEWS.hasp, only("hasp"), [-1, -0.94, 0.94, 1], strapRows, (a, y) => {
    const wide = Math.sqrt(Math.max(0, STRAP_HALF ** 2 - Math.min(0, y - 0.2275 - STRAP_HALF) ** 2));
    const i = Math.max(1, STRAP.findIndex(([below]) => below <= y));
    const [[y0, z0], [y1, z1]] = [STRAP[i - 1]!, STRAP[i]!];
    const z = z0 + ((z1 - z0) * clamp((y0 - y) / (y0 - y1)));
    // The outermost lines are the edges behind.
    return { at: [-a * wide, y, z + (Math.abs(a) === 1 ? 0.0011 : -0.0012)], out: [0, 0, 0] };
  });
  const fixed = newPatch("staple", "coat");
  riveted(fixed, staple, body, VIEWS.staple, "base", [0.021, 0.018], (a, b) => [-a, STAPLE.y - b, STAPLE.z], [0, 0, -1]);
  const plates = HANDLES.map(({ side }) => {
    const patch = newPatch("plate", "coat");
    riveted(patch, handlePlate, body, side > 0 ? VIEWS.plateRight : VIEWS.plateLeft, "base", [0.05, 0.0235], (a, b) => [side * BODY.x, HANDLE.y - b, -a * side], [side, 0, 0]);
    return patch;
  });

  const rods = newPatch("rods", "coat");
  const along = (from: number, to: number) => (around: number, v: number) => [from + v * (to - from), around] as const;
  tube(rods, rod([[-0.0185, HASP.y, HASP.z], [0.0185, HASP.y, HASP.z]], 0.0034), { region: REGIONS.rods, follow: only("lid"), sides: 6, spot: along(0, 0.2) });
  const loop: Vec3[] = [[0, STAPLE.y + 0.0085, STAPLE.z + 0.001], [0, STAPLE.y + 0.0085, STAPLE.out + 0.006], [0, STAPLE.y + 0.0045, STAPLE.out], [0, STAPLE.y - 0.0045, STAPLE.out], [0, STAPLE.y - 0.0085, STAPLE.out + 0.006], [0, STAPLE.y - 0.0085, STAPLE.z + 0.001]];
  tube(rods, rod(loop, 0.0024), { region: REGIONS.rods, follow: only("base"), sides: 5, up: [1, 0, 0], spot: along(0.2, 0.5) });
  tube(rods, rod(shackle(), SHACKLE), { region: REGIONS.rods, follow: only("padlock"), sides: 6, up: [0, 0, 1], spot: along(0.5, 1) });
  tube(rods, rod([inLock(0.0125, 0.016, 0), inLock(0.0125, 0.0205, 0)], SHACKLE), { region: REGIONS.rods, follow: only("padlock"), sides: 6, up: [0, 0, 1], spot: along(0.9, 1) });
  for (const { side, lifted } of HANDLES) {
    const bail = (z: number, down: number): Vec3 => [side * (BODY.x + 0.0072 + Math.sin(lifted) * down), HANDLE.y + 0.009 - Math.cos(lifted) * down, z];
    const { half } = HANDLE;
    const bent = [bail(-half + 0.014, 0), bail(-half + 0.002, 0), bail(-half - 0.003, 0.008), bail(-half + 0.001, 0.04), bail(-half + 0.012, 0.05), bail(0, 0.053), bail(half - 0.012, 0.05), bail(half - 0.001, 0.04), bail(half + 0.003, 0.008), bail(half - 0.002, 0), bail(half - 0.014, 0)];
    tube(rods, rod(bent, 0.0037), { region: REGIONS.rods, follow: only("base"), sides: 6, spot: along(0, 1) });
    // The ears that hold it are bent out of the plate.
    for (const end of [-1, 1]) {
      const z = end * (half - 0.0085);
      tube(rods, [-0.0045, 0.0045].map((away) => ({ at: [side * (BODY.x + 0.0062), HANDLE.y + 0.009, z + away] as Vec3, wide: 0.0062 })), { region: REGIONS.rods, follow: only("base"), sides: 6, spot: along(0.3, 0.42) });
    }
  }

  const lock = newPatch("padlock", "coat");
  block(lock, LOCK, LOCK_HALF, LOCK_WINDOWS, REGIONS.padlock, only("padlock"), lockBody);

  const hinges = newPatch("hinge", "coat");
  for (const x of HINGES) {
    tube(hinges, rod([[x - 0.034, HINGE.y, HINGE.z], [x + 0.034, HINGE.y, HINGE.z]], 0.0056), { region: REGIONS.hinge, follow: only("base"), sides: 6, spot: (around, v) => [v, 0.42 + around * 0.16] });
    const leafOf = (y: number, z: number, high: number, bone: string, from: number) =>
      block(hinges, { at: [x, y, z], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, [0.032, high, 0.0018], { back: [0, from, 1, 0.4], top: [0, from, 1, 0.02], bottom: [0, from, 1, 0.02], right: [0, from, 0.03, 0.4], left: [0, from, 0.03, 0.4] }, REGIONS.hinge, only(bone));
    leafOf(0.336, LID.z + 0.001, 0.022, "lid", 0);
    leafOf(0.283, BODY.z + 0.0045, 0.0235, "base", 0.6);
  }
  return [hung, fixed, ...plates, rods, lock, hinges];
}

/** When the trunk was painted, nobody took its metal parts off: the enamel sits in their corners. */
function hardened(dab: Dab, x: number, y: number, seed: number, damp: number, edge: number): void {
  steel(dab, x, y, seed, damp);
  times(dab, 0.85);
  const kept = step(0.52, 0.6, clouds(x * 60, y * 60, seed + 1) + 0.24 * step(0.006, 0, edge) - 0.05);
  over(dab, RED, kept * 0.9);
  dab.rough += (0.6 - dab.rough) * kept;
  dab.height += kept * 0.0002;
  soiled(dab, MUD, step(0.88, 0.4, dab.open) * 0.6);
}

const haspPainter: Painter = ({ at: [x, y] }, dab) => {
  const onLeaf = y > HASP.y + 0.003;
  const edge = onLeaf ? Math.min(LEAF.half[0] - Math.abs(x), LEAF.half[1] - Math.abs(y - LEAF.y)) : STRAP_HALF - Math.abs(x);
  hardened(dab, x, y, SEED, 0.35, onLeaf ? edge : 0.02);
  rust(dab, x, y, SEED + 5, step(0.6, 0.78, clouds(x * 45, y * 45, SEED + 6) + 0.25 * step(0.004, 0, edge)) * 0.8);
  if (!onLeaf) {
    // The slot for the loop. Its edges are bright, because the padlock was moved there again and again.
    const slot = Math.max(Math.abs(x) - 0.0036, Math.abs(y - STAPLE.y) - 0.0125);
    over(dab, CUT, peak(slot, 0.0012, 0.0022) * 0.55);
    if (slot < 0.0004) {
      over(dab, GAP, step(0.0004, -0.0004, slot));
      dab.height -= 0.002 * step(0.0004, -0.0008, slot);
    }
    // And thumbs have polished its end.
    over(dab, CUT, 0.35 * step(0.246, 0.232, y) * step(0.3, 0.6, noise(x * 130, y * 130, SEED + 7)));
    dab.rough -= 0.12 * step(0.25, 0.232, y);
  }
  over(dab, CUT, scratches(y, x, SEED + 8, 0.3) * 0.5);
};
const sheetPainter = (seed: number, edge: (at: Vec3) => number): Painter => ({ at }, dab) => {
  const [x, y, z] = at;
  hardened(dab, x + z, y, seed, 0.5, edge(at));
  rust(dab, x + z, y, seed + 5, step(0.58, 0.78, clouds((x + z) * 45, y * 45, seed + 6) + 0.25 * step(0.004, 0, edge(at))) * 0.8);
};
const lockPainter: Painter = ({ at }, dab) => {
  const [x, y] = toThing(LOCK, at);
  steel(dab, x, y, SEED + 20, 0.16);
  times(dab, 1.12);
  over(dab, BRASS, 0.5 * step(0.4, 0.7, clouds(x * 50, y * 50, SEED + 21)));
  // Rust sits between the plates, and there are bites of the tool that did not get through the first time.
  const plate = Math.abs((((y + LOCK_HALF[1]) / 0.005) % 1) - 0.5) * 2;
  rust(dab, x, y, SEED + 22, step(0.6, 1, plate) * 0.65 + step(0.6, 0.74, clouds(x * 70, y * 40, SEED + 23)) * 0.7);
  const bite = scratches(y + x * 0.7, x - y * 0.6, SEED + 24, 0.55 * peak(x, 0.012, 0.007) * peak(y, 0.011, 0.007));
  over(dab, CUT, bite);
  dab.height -= bite * 0.0004;
};

/** Sides of a thing can share a picture. Then the one that lies further `out` is painted. */
const paintPart = (name: string, view: Pick<View, "region" | "size">, shape: Distance, painter: Painter, out: (at: Vec3) => number = () => 0) => (_: unknown, patches: readonly Patch[]) => {
  const sheet = new Sheet(view.region);
  for (const patch of patches.filter((one) => one.name === name).slice(0, 1)) {
    sheet.patch(patch, view.region, painter, light(shape, (x, y, z) => Math.min(shape(x, y, z), closed(x, y, z))), out);
  }
  sheet.emboss(view.region, metresOf(view));
  return sheet;
};

export default {
  files: [],
  patches: hardware,
  paint: {
    hasp: paintPart("hasp", VIEWS.hasp, hasp, haspPainter),
    staple: paintPart("staple", VIEWS.staple, staple, sheetPainter(SEED + 30, ([x, y]) => Math.min(0.021 - Math.abs(x), 0.018 - Math.abs(y - STAPLE.y)))),
    plate: paintPart("plate", VIEWS.plateRight, handlePlate, sheetPainter(SEED + 40, ([, y, z]) => Math.min(0.05 - Math.abs(z), 0.0235 - Math.abs(y - HANDLE.y)))),
    padlock: paintPart("padlock", { region: REGIONS.padlock, size: [0.066, 0.0565] }, lockBody, lockPainter, (at) => {
      const [x, y, z] = toThing(LOCK, at);
      return 0.05 * x + 0.1 * y - z;
    }),
    rods: () => {
      const sheet = new Sheet(REGIONS.rods);
      sheet.plain(REGIONS.rods, (u, v, dab) => {
        const [x, y] = [u * 0.2, v * 0.022];
        steel(dab, x, y, SEED + 50, 0.45);
        times(dab, 0.42 + 0.22 * peak(u, 0.5, 0.16));
        rust(dab, x, y, SEED + 51, step(0.46, 0.68, clouds(x * 34, y * 34, SEED + 52) - 0.14 * peak(u, 0.5, 0.16)) * 0.9);
        // The fresh cut through the shackle.
        over(dab, CUT, step(0.985, 0.992, u));
      });
      sheet.emboss(REGIONS.rods, [0.2, 0.022]);
      return sheet;
    },
    hinge: () => {
      const sheet = new Sheet(REGIONS.hinge);
      sheet.plain(REGIONS.hinge, (u, v, dab) => {
        const [x, y] = [u * 0.064, v * 0.11];
        hardened(dab, x, y, SEED + 60, 0.7, 0.02);
        const barrel = v > 0.41 && v < 0.59;
        // Three knuckles around one pin, and three screws with slots in every leaf.
        if (barrel) dab.height -= 0.0012 * Math.max(line(u - 0.34, 0.02), line(u - 0.66, 0.02));
        else {
          const [a, b] = [((u * 3) % 1) / 3 - 1 / 6, (v < 0.5 ? v - 0.2 : v - 0.8)];
          const far = Math.hypot(a * 0.064, b * 0.11);
          dab.height += dome(far, 0.0042, 0.0014) - 0.0012 * step(0.0036, 0.003, far) * line(a * 0.064 * 0.8 + b * 0.11 * 0.6, 0.0008);
          rust(dab, x, y, SEED + 61, peak(far, 0.005, 0.002) * 0.7);
        }
      });
      sheet.emboss(REGIONS.hinge, [0.075, 0.12]);
      return sheet;
    },
  },
} satisfies Module;
