// The case itself: a moulded body and its lid.
import type { Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { only } from "../bones";
import type { Module } from "../module";
import type { Region } from "../patch";
import { Sheet } from "../sheet";
import { REGIONS } from "./atlas";
import { body, CUT, GAP, lid, LOW, outline, TOP as ROOF } from "./case";
import { type Face, metresOf, paintShape, seen, takeApart } from "./faces";
import { mouldBody, mouldLid } from "./mould";
import { isHinge, PERIMETER, painterOf, turnAt } from "./plastic";
import { COLLAR, SHELL, SIZE } from "./size";
import { LABEL_PRINT } from "./stickers";

const SPLIT = SIZE.split;
/** Half of the width of everything that is moulded, how far back it reaches, and the top of the lid. */
const [SIDE, BACK, TOP] = [0.188, 0.172, 0.602];
/** Above this the round edge of the lid faces up more than to the side. */
const TOP_OF_WALL = ROOF - 0.0069;

/** The top edge of a wall, unrolled into a strip that goes on down its inner side. It is cut open where the back meets a corner. */
const rimFace = (region: Region, density: number, up: 1 | -1): Face => {
  const metres = metresOf(region, density);
  const cut = (SHELL.wide - SHELL.corner) / PERIMETER;
  return {
    region, metres, around: true,
    spot: ([x, y, z]) => [(turnAt(x, z) + 1 - cut) % 1, (0.0015 + COLLAR - outline(x, z, SHELL) + Math.min(0.022, Math.max(0, up * (SPLIT - y)))) / metres[1]],
  };
};
const BODY = {
  front: seen("front", REGIONS.front, 1200, [SIDE, 0.4705, 0]),
  right: seen("right", REGIONS.right, 840, [0, 0.4705, BACK]),
  left: seen("left", REGIONS.left, 840, [0, 0.4705, -0.172]),
  back: seen("back", REGIONS.back, 380, [-SIDE, 0.48, 0]),
  bottom: seen("bottom", REGIONS.bottom, 260, [-SIDE, 0, BACK]),
  rim: rimFace(REGIONS.rim, 770, 1),
};
const LID = {
  lidFront: seen("front", REGIONS.lidFront, 1200, [SIDE, TOP, 0]),
  lidRight: seen("right", REGIONS.lidRight, 840, [0, TOP, BACK]),
  lidLeft: seen("left", REGIONS.lidLeft, 840, [0, TOP, -0.172]),
  lidBack: seen("back", REGIONS.lidBack, 351, [-SIDE, TOP, 0]),
  top: seen("top", REGIONS.top, 1200, [SIDE, 0, BACK]),
  lidRim: rimFace(REGIONS.lidRim, 624, -1),
};

/** Which side of the case a triangle belongs to. The wall that it lies on decides where it faces up or down. */
function wallAt([fx, , fz]: Vec3, [x, , z]: Vec3): "front" | "back" | "right" | "left" {
  const [toSide, toFront, toBack] = [SIDE - Math.abs(x), z + 0.172, 0.155 - z];
  const near = Math.min(toSide, toFront, toBack);
  const [a, b] = [fx + (near === toSide ? Math.sign(x) * 0.3 : 0), fz + (near === toFront ? -0.3 : near === toBack ? 0.3 : 0)];
  return Math.abs(a) > Math.abs(b) ? (a > 0 ? "right" : "left") : b < 0 ? "front" : "back";
}
const isInside = ([x, , z]: Vec3) => Math.abs(x) < 0.17 && z > -0.156 && z < 0.138;
const isInWell = ([x, y, z]: Vec3) => y > 0.57 && Math.abs(x) < 0.08 && z > -0.05 && z < 0.021;

/** Round edges belong as a whole to one side. Where every triangle chose for itself, light and dark ones would alternate. */
function bodySide(facing: Vec3, middle: Vec3): keyof typeof BODY {
  const y = middle[1];
  // The hinges look the same all around, and their front must not land on the picture of the front.
  if (isHinge(middle)) return "back";
  if (y > 0.38 && isInside(middle)) return "rim";
  if (y > SPLIT - CUT + 0.0001 && middle[2] < 0.155) return "rim";
  return facing[1] < -0.75 || (y > LOW - 0.0001 && y < LOW + 0.0046 && facing[1] < -0.2) ? "bottom" : wallAt(facing, middle);
}
function lidSide(facing: Vec3, middle: Vec3): keyof typeof LID {
  const y = middle[1];
  if ((y < 0.54 && isInside(middle)) || (y < SPLIT + GAP + CUT - 0.0001 && middle[2] < 0.155)) return "lidRim";
  if (isInWell(middle) || (y > TOP_OF_WALL && Math.abs(facing[1]) > 0.1)) return "top";
  return ({ front: "lidFront", back: "lidBack", right: "lidRight", left: "lidLeft" } as const)[wallAt(facing, middle)];
}

export default {
  files: [],
  prints: { label: LABEL_PRINT },
  patches: () => [
    ...takeApart(mouldBody(), BODY, bodySide, "plastic", only("base")),
    ...takeApart(mouldLid(), LID, lidSide, "plastic", only("lid")),
  ],
  paint: Object.fromEntries([
    ...Object.entries(BODY).map(([side, face]) => [side, face, body] as const),
    ...Object.entries(LID).map(([side, face]) => [side, face, lid] as const),
  ].map(([side, { region, metres }, shape]) => [side, ({ prints }, patches) =>
    paintShape(new Sheet(region), patches.find(({ name }) => name === side)!, region, metres, shape, painterOf(side, side === "front" ? prints["label"] : undefined))])),
} satisfies Module;
