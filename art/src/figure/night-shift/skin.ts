// Everything of the ghost that is bare: head, neck and open collar, hands, forearms, shins and feet. What it is shaped
// like stands in `head.ts`, `hands.ts` and `feet.ts`, and how it is painted in `head-look.ts` and `limb-looks.ts`.
import { add, dot, subtract, type Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { step } from "../../noise";
import type { Follow } from "../bones";
import { truth } from "../brushes";
import type { Module } from "../module";
import { Sheet } from "../sheet";
import type { Distance } from "../solid";
import { CLAW, FIST, GRIP, type Hand, JOINTS } from "./body";
import { armOf } from "./bones";
import type { Look } from "./dead";
import { inFoot, leg } from "./feet";
import { claw, fist, inHand } from "./hands";
import { HALF, head, hollow, inHead, NAPE, onPanel } from "./head";
import { headLook } from "./head-look";
import { clawLook, fistLook, legLook } from "./limb-looks";
import { REGIONS } from "./regions";
import { unfold, type Unfolding } from "./unfold";

type Name = "head" | "handR" | "handL" | "leg";
interface Part extends Pick<Unfolding, "follow" | "mirrored" | "worth" | "hidden"> {
  shape: Distance;
  low: Vec3;
  high: Vec3;
  /** Metres between two looks at the shape. */
  cell: number;
  triangles: number;
  /** How much the shape matters at a place when triangles are taken away. */
  keep: Distance;
  look: () => Look;
}

/** Closes a shape a little inside of its box, where clothes hide the cut. */
const closed = (shape: Distance, low: Vec3, high: Vec3): Distance => (x, y, z) =>
  Math.max(shape(x, y, z), 0.007 + Math.max(low[0] - x, low[1] - y, low[2] - z, x - high[0], y - high[1], z - high[2]));

/** Down the neck from the skull into the chest. What is far from the neck, such as a collar bone, stays with the chest. */
const alongNeck: Follow = (at) => {
  const from = subtract(at, JOINTS.neck);
  const along = dot(from, NAPE.way);
  const beside = Math.sqrt(Math.max(0, dot(from, from) - along * along));
  const skull = step(0.082, 0.13, along);
  const chest = (1 - step(-0.035, 0.03, along - 1.2 * Math.max(0, beside - 0.045))) * (1 - skull);
  return [["chest", chest], ["neck", 1 - chest - skull], ["head", skull]];
};
/** From the forearm over the wrist into the hand. The fingers of the left one move by themselves, but not its thumb. */
const overWrist = (side: "R" | "L", hand: Hand): Follow => (at) => {
  const [along, thumb] = inHand(hand, at);
  const own = step(-0.02, 0.022, along);
  const fingers = side === "L" ? step(0.086, 0.106, along) * step(0.0505, 0.0465, thumb) : 0;
  return [...armOf(side)(at).map(([bone, share]) => [bone, share * (1 - own)] as const), [`hand${side}`, own * (1 - fingers)], ["fingersL", own * fingers]];
};
const downLeg: Follow = ([, y]) => {
  const [shin, foot] = [step(0.585, 0.485, y), step(0.118, 0.066, y)];
  return [["legR", 1 - shin], ["kneeR", shin - foot], ["footR", foot]];
};

/** Inside the grip of the weapon, or inside the panel. */
const inGrip = (at: Vec3): boolean => {
  const from = subtract(at, GRIP.middle);
  const along = dot(from, GRIP.axis);
  return Math.hypot(...add(from, GRIP.axis, -along)) < GRIP.radius - 0.0004 && along > GRIP.from && along < GRIP.to;
};
/** One can look past the corner that broke out of it. */
const inPanel = ([a, b, c]: Vec3): boolean =>
  Math.abs(a) < HALF.a - 0.0006 && Math.abs(b) < HALF.b - 0.0006 && Math.abs(c) < HALF.c - 0.0003 && !(a > 0.04 && b < -0.04);
/** Nobody sees the ends of the limbs inside the sleeves, and below the gown. */
const inSleeve = { fist: -0.19, claw: -0.36 };
const PARTS: Record<Name, Part> = {
  head: {
    shape: head, low: [-0.146, 1.228, -0.323], high: [0.146, 1.693, 0.052], cell: 0.002, triangles: 5500, follow: alongNeck, mirrored: false, look: headLook,
    keep: (x, y, z) => {
      const [a, b, c] = onPanel([x, y, z]);
      if (c > -0.03) return hollow(a, b, c) < 0.001 && c < -0.002 ? 0.1 : c > -0.008 ? 5 : 2.5;
      if (y < 1.26 || Math.abs(x) > 0.125 || (y < 1.42 && z > 0)) return 0.03;
      return Math.abs(x) > 0.071 && y > 1.5 ? 4 : 1;
    },
    worth: (at) => {
      const [, y, z] = inHead(at);
      const [, , c] = onPanel(at);
      if (c > -0.03) return 1.45;
      // From above one can look a little way into the collar.
      if (at[1] < 1.45) return Math.abs(at[0]) > 0.08 || at[2] > 0 ? 0.35 : 0.85;
      // Long hair hangs over the skull.
      return y > -0.02 && z < 0.03 ? 0.62 : 1;
    },
    hidden: ([x, y, z]) => {
      const [a, b, c] = onPanel([x, y, z]);
      return inPanel([a, b, c]) || (hollow(a, b, c) < 0.001 && c < -0.004) || y < 1.245 || Math.abs(x) > 0.135 || z > 0.043 || (y < 1.3 && z > 0);
    },
  },
  handR: {
    shape: fist, low: [0.174, 0.594, -0.147], high: [0.296, 0.95, -0.007], cell: 0.0016, triangles: 2800, follow: overWrist("R", FIST), mirrored: false, look: fistLook,
    keep: (...at) => {
      const [along] = inHand(FIST, at);
      return inGrip(at) ? 0.02 : along > 0.06 ? 2.5 : along > -0.05 ? 1 : along > inSleeve.fist ? 0.4 : 0.02;
    },
    worth: (at) => (inHand(FIST, at)[0] > -0.03 ? 1.15 : 0.8),
    hidden: (at) => inHand(FIST, at)[0] < inSleeve.fist || inGrip(at),
  },
  handL: {
    shape: claw, low: [-0.275, 0.541, -0.317], high: [-0.161, 1.1, -0.021], cell: 0.0017, triangles: 3000, follow: overWrist("L", CLAW), mirrored: false, look: clawLook,
    keep: (...at) => {
      const [along] = inHand(CLAW, at);
      return along > 0.08 ? 3 : along > -0.05 ? 1.2 : along > inSleeve.claw ? 0.45 : 0.02;
    },
    worth: (at) => (inHand(CLAW, at)[0] > -0.04 ? 1.3 : 0.8),
    hidden: (at) => inHand(CLAW, at)[0] < inSleeve.claw,
  },
  leg: {
    shape: leg, low: [0.037, -0.011, -0.179], high: [0.184, 0.737, 0.101], cell: 0.002, triangles: 1380, follow: downLeg, mirrored: true, look: legLook,
    keep: (...at) => (at[1] > 0.7 ? 0.02 : at[1] > 0.6 ? 0.15 : at[1] > 0.12 ? 0.55 : inFoot(at)[2] > 0.17 ? 3 : 1.3),
    worth: ([, y]) => (y > 0.58 ? 0.4 : y > 0.13 ? 0.85 : 1.25),
    hidden: ([, y]) => y > 0.7,
  },
};
const names = Object.keys(PARTS) as Name[];

export default {
  files: ["skin.ts", "head.ts", "hands.ts", "feet.ts", "fingers.ts", "flesh.ts", "body.ts"],
  shapes: Object.fromEntries(names.map((name) => {
    const { shape, low, high, cell, triangles, keep } = PARTS[name];
    return [name, { shape: closed(shape, low, high), low, high, cell, triangles, keep }];
  })),
  patches: ({ shapes }) => names.map((name) => unfold(shapes[name]!, { name, material: "skin", region: REGIONS[name], ...PARTS[name] })),
  paint: Object.fromEntries(names.map((name) => [name, (_, patches) => {
    const { fine, paint } = PARTS[name].look();
    const sheet = new Sheet(REGIONS[name]);
    sheet.patch(patches.find((patch) => patch.name === name)!, REGIONS[name], ({ at }, dab) => paint(at, dab), truth(fine), () => 0);
    return sheet;
  }])),
} satisfies Module;
