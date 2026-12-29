// Lays the skin of head and shoes flat, and puts in the eyes.
import { add, unit, type Vec3 } from "../../../apps/web/src/game/building/mesh";
import type { MaterialName } from "../../../apps/web/src/game/figure/format";
import type { Look } from "@night-shift/shared";
import { EYE, EYEBALL, FACE, inShoe, SHOE, sole } from "./anatomy";
import { type Follow, neck, only } from "./bones";
import type { Head } from "./face";
import { FIRST } from "./first-head";
import { handSkin } from "./hand";
import { grid, newPatch, onSheet, type Patch, type Region } from "./patch";
import { REGIONS } from "./regions";
import { SECOND } from "./second-head";
import { outwards, type Shaped } from "./solid";

/** How far the picture of something round goes past its seam, so that no triangle is cut. */
const OVERLAP = 0.06;

export interface Lay {
  name: string;
  material: MaterialName;
  mirrored: boolean;
  region: Region;
  follow: Follow;
  /** Size of the region in metres. */
  metres: readonly [number, number];
  /** Which picture a triangle belongs to, by the way it faces on average and where its middle is. */
  chart?: (facing: Vec3, middle: Vec3) => number;
  /** Place on the region. When it goes `around`, the first number is a turn. */
  spot: (at: Vec3, facing: Vec3, chart: number) => readonly [u: number, v: number];
  around: boolean;
}

/** Gives every corner of a shape its place on the pictures. */
export function layFlat({ position, normal, index }: Shaped, lay: Lay): Patch {
  const patch = newPatch(lay.name, lay.material, lay.mirrored);
  const read = (list: Float32Array, i: number): Vec3 => [list[i * 3]!, list[i * 3 + 1]!, list[i * 3 + 2]!];
  const known = new Map<string, number>();
  for (let i = 0; i < index.length; i += 3) {
    const corners = [index[i]!, index[i + 1]!, index[i + 2]!];
    const facings = corners.map((corner) => read(normal, corner));
    const places = corners.map((corner) => read(position, corner));
    const chart = lay.chart?.(facings.reduce((sum, facing) => add(sum, facing)), places.reduce((sum, place) => add(sum, place, 1 / 3), [0, 0, 0] as Vec3)) ?? 0;
    const spots = places.map((place, k) => lay.spot(place, facings[k]!, chart));
    const wraps = lay.around && Math.max(...spots.map(([u]) => u)) - Math.min(...spots.map(([u]) => u)) > 0.5;
    corners.forEach((corner, k) => {
      const [turn, v] = spots[k]!;
      const beyond = wraps && turn < 0.5;
      const key = `${corner} ${chart} ${beyond}`;
      let number = known.get(key);
      if (number === undefined) {
        number = patch.at.length;
        known.set(key, number);
        const u = lay.around ? (turn + Number(beyond)) / (1 + OVERLAP) : turn;
        const at = read(position, corner);
        patch.at.push(at);
        patch.facing.push(facings[k]!);
        patch.spot.push(onSheet(lay.region, u, v));
        patch.metres.push([u * lay.metres[0], v * lay.metres[1]]);
        patch.hold.push(lay.follow(at));
      }
      patch.index.push(number);
    });
  }
  return patch;
}

/** Around a head and down it, with more room for the skin that is seen than for what is below hair or collar. The seam is at the back. */
export function onHead([x, y, z]: Vec3): readonly [turn: number, v: number] {
  const angle = Math.atan2(x, -(z - 0.012)) / Math.PI;
  const down = (1.606 - (y - 0.22 * z)) / 0.105;
  return [0.5 + (1.5 * angle - 0.5 * angle ** 3) / 2, 0.5 + 0.5 * Math.tanh(down * 0.98) / Math.tanh(2.2 * 0.98)];
}

/** The lashes of the upper lid. They grow out of its edge, and bend up. */
function lashes({ earless, lids, lash: [length, up] }: Head): Patch {
  const lash = newPatch("lash", "hair", true);
  const middle = add(FACE, EYE);
  grid(lash, 12, 3, (u, v) => {
    const x = -0.0112 + 0.0248 * u;
    const y = lids(x)[0] + 0.0005;
    let z = -0.03;
    for (let i = 0; i < 40; i++) z += 0.8 * earless(middle[0] + x, middle[1] + y, middle[2] + z);
    const root = add(middle, [x, y, z + 0.0003]);
    const [side, , ahead] = outwards(earless, ...root);
    const long = length * (0.6 + 0.4 * u) * (1 - 0.75 * (1 - u) ** 5);
    return add(add(root, unit([side + (u - 0.45) * 0.5, 0, ahead]), v * long), [0, 1, 0], up * (long / length) * v ** 1.5 - 0.0003);
  }, { region: REGIONS.hair, follow: only("head"), metres: [0, 0], spot: (u, v) => [0.1 + u * 0.34, 0.6 + 0.39 * v] });
  return lash;
}

export function solids(firstHead: Shaped, secondHead: Shaped, shoe: Shaped): Patch[] {
  const eye = newPatch("eye", "eye", true);
  const middle = add(FACE, EYE);
  grid(eye, 16, 7, (u, v) => {
    const [round, open] = [u * 2 * Math.PI, v * 1.4];
    return add(middle, [Math.sin(open) * Math.cos(round), Math.sin(open) * Math.sin(round), -Math.cos(open)], EYEBALL);
  }, {
    region: REGIONS.eye, follow: only("head"), metres: [0, 0], closed: true, flip: true,
    spot: (u, v) => [0.5 + 0.5 * v * Math.cos(u * 2 * Math.PI), 0.5 + 0.5 * v * Math.sin(u * 2 * Math.PI)],
  });

  const skull = (shaped: Shaped, name: "firstHead" | "secondHead", look: Look): Patch => ({
    ...layFlat(shaped, { name, material: "skin", mirrored: false, region: REGIONS[name], follow: neck, metres: [0.42, 0.27], around: true, spot: onHead }), look,
  });

  return [
    skull(firstHead, "firstHead", "trousers"), skull(secondHead, "secondHead", "skirt"),
    handSkin(),
    layFlat(shoe, {
      name: "shoe", material: "leather", mirrored: true, region: REGIONS.shoe, follow: only("footR"), metres: [0.32, 0.33], around: true,
      spot: (at, facing) => {
        const [x, y, z] = inShoe(...at);
        const middleOfSole = sole((SHOE.heel - z) / (SHOE.heel - SHOE.toe))[1];
        // The ends are pulled apart a little, or their fronts would be only lines.
        return [Math.atan2(x - middleOfSole, y - 0.035) / (2 * Math.PI) + 0.5, (z + facing[2] * 0.022 - SHOE.toe + 0.024) / (SHOE.heel - SHOE.toe + 0.048)];
      },
    }),
    eye,
    { ...lashes(FIRST), look: "trousers" }, { ...lashes(SECOND), look: "skirt" },
  ];
}
