// Lays the skin of head, hands and shoes flat, and puts in the eyes.
import { add, dot, subtract, type Vec3 } from "../../../apps/web/src/game/building/mesh";
import type { MaterialName } from "../../../apps/web/src/game/figure/format";
import { downHand, EYE, EYEBALL, FACE, HAND, inShoe, lids, SHOE, sole } from "./anatomy";
import { JOINTS } from "./body";
import { type Follow, neck, only } from "./bones";
import { grid, newPatch, onSheet, type Patch, type Region } from "./patch";
import { REGIONS } from "./regions";
import type { Shaped } from "./solid";
import { step } from "../noise";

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

/** Around the head with more room for the face, and down it. The seam is at the back. */
export function onHead([x, y, z]: Vec3): readonly [turn: number, v: number] {
  const angle = Math.atan2(x, -(z - 0.012)) / Math.PI;
  return [0.5 + (1.32 * angle - 0.32 * angle ** 3) / 2, (1.728 - (y - 0.3 * z)) / 0.36];
}

export function solids(head: Shaped, hand: Shaped, shoe: Shaped): Patch[] {
  const eye = newPatch("eye", "eye", true);
  const middle = add(FACE, EYE);
  grid(eye, 16, 7, (u, v) => {
    const [round, open] = [u * 2 * Math.PI, v * 1.4];
    return add(middle, [Math.sin(open) * Math.cos(round), Math.sin(open) * Math.sin(round), -Math.cos(open)], EYEBALL);
  }, {
    region: REGIONS.eye, follow: only("head"), metres: [0, 0], closed: true, flip: true,
    spot: (u, v) => [0.5 + 0.5 * v * Math.cos(u * 2 * Math.PI), 0.5 + 0.5 * v * Math.sin(u * 2 * Math.PI)],
  });
  const lash = newPatch("lash", "hair", true);
  grid(lash, 9, 2, (u, v) => {
    const x = (u - 0.5) * 0.0272;
    const y = lids(x)[0] + 0.0002;
    const r = EYEBALL + 0.0018;
    const root = add(middle, [x, y, -Math.sqrt(Math.max(0, r * r - x * x - y * y))]);
    const long = 0.0066 * (0.55 + 0.45 * u) * (1 - (2 * u - 1) ** 6 * 0.6);
    return add(root, [x * 0.22, 0.0022 * v * v - 0.0004, -0.9], v * long);
  }, { region: REGIONS.hair, follow: only("head"), metres: [0, 0], spot: (u, v) => [0.1 + u * 0.09, 0.45 + 0.55 * v] });

  return [
    layFlat(head, {
      name: "head", material: "skin", mirrored: false, region: REGIONS.head, follow: neck, metres: [0.48, 0.36], around: true, spot: onHead,
    }),
    layFlat(hand, {
      name: "hand", material: "skin", mirrored: true, region: REGIONS.hand, metres: [0.24, 0.26], around: false,
      follow: (at) => {
        const own = step(-0.03, 0.012, dot(subtract(at, JOINTS.wrist), HAND.down));
        return [["elbowR", 1 - own], ["handR", own]];
      },
      // Its back on the left, and the palm on the right.
      chart: (facing) => (dot(facing, HAND.palm) > 0 ? 1 : 0),
      spot: (at, _, chart) => {
        const from = subtract(at, JOINTS.wrist);
        return [chart * 0.5 + 0.02 + ((dot(from, HAND.thumb) + 0.045) / 0.122) * 0.46, (downHand(at) + 0.055) / 0.25];
      },
    }),
    layFlat(shoe, {
      name: "shoe", material: "leather", mirrored: true, region: REGIONS.shoe, follow: only("footR"), metres: [0.32, 0.33], around: true,
      spot: (at, facing) => {
        const [x, y, z] = inShoe(...at);
        const middleOfSole = sole((SHOE.heel - z) / (SHOE.heel - SHOE.toe))[1];
        // The ends are pulled apart a little, or their fronts would be only lines.
        return [Math.atan2(x - middleOfSole, y - 0.035) / (2 * Math.PI) + 0.5, (z + facing[2] * 0.022 - SHOE.toe + 0.024) / (SHOE.heel - SHOE.toe + 0.048)];
      },
    }),
    eye, lash,
  ];
}
