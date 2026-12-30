import type { MapData } from "@night-shift/shared/map";
import { type Finish, FINISHES, PARTS } from "../finishes";
import type { Lamp } from "../lamps";
import { CABIN, LIFT_DOOR, liftDoorsOf, liftLeaf } from "../lifts";
import { add, type Corner, MeshWriter, standing, type Vec2, type Vec3 } from "../mesh";
import { box, tube } from "../shapes";
import { spaceAt, zonesOf } from "../spaces";

const HEADER_BROWN: Finish = { layer: "blackGranite", color: "#5b2c22" };
const RED_LEAF: Finish = { layer: "paintedMetal", color: "#8e2b25", rough: 0.8 };
const DULL_STEEL: Finish = { layer: "steel", color: "#83878b", metal: true, rough: 1.3 };
const DARK_STEEL: Finish = { layer: "steel", color: "#5d6165", metal: true, rough: 1.4 };
const LIT: Finish = { layer: "plastic", color: "#ff1c08", glow: 3.4, always: true };
const UNLIT: Finish = { layer: "plastic", color: "#260b08", rough: 0.4 };
const AMBER: Finish = { layer: "plastic", color: "#ffb347", glow: 3, always: true };
const SCREEN: Finish = { layer: "plastic", color: "#bcdcff", glow: 2.4, always: true };

const [HALF, H] = [LIFT_DOOR.width / 2, LIFT_DOOR.height];
/** Where the reveal of the door ends. The leaves slide behind it. */
const REVEAL = -0.028;
/** Half of the thickness of a leaf, and how far it reaches behind the frame while it is shut. */
const [THIN, LAP] = [0.0175, 0.02];

/** What the lamps over the door show: one row of five for every line. */
const SHOWN: Readonly<Record<string, readonly string[]>> = {
  up: ["00100", "01110", "11111", "00100", "00100", "00100", "00000"],
  down: ["00000", "00100", "00100", "00100", "11111", "01110", "00100"],
  1: ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  2: ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  3: ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
};
/** Metres between two of these lamps, and how big one is. */
const [APART, LAMP] = [0.026, 0.0112];

/** The middle of this sign is at this place on the front of something. */
function dots(mesh: MeshWriter, rows: readonly string[], [x, y, z]: Vec3): void {
  for (const [finish, wanted] of [[LIT, "1"], [UNLIT, "0"]] as const) {
    const corners: Corner[] = [];
    const triangles: number[] = [];
    rows.forEach((row, j) => [...row].forEach((dot, i) => {
      if (dot !== wanted) return;
      const first = corners.length;
      for (let k = 0; k < 6; k++) {
        const [c, s] = [Math.cos((k * Math.PI) / 3), Math.sin((k * Math.PI) / 3)];
        corners.push({ at: [x + (i - 2) * APART + c * LAMP, y + (3 - j) * APART + s * LAMP, z], normal: [0, 0, 1], uv: [i + c * 0.4, j + s * 0.4] as Vec2 });
      }
      for (let k = 2; k < 6; k++) triangles.push(first, first + k - 1, first + k);
    }));
    mesh.shape(finish, corners, triangles);
  }
}

/** The frame around a door, and the dark glass over it. */
function frame(mesh: MeshWriter): void {
  for (const way of [-1, 1]) {
    const [a, b] = [way * HALF, way * (HALF + 0.07)];
    box(mesh, PARTS.steel, [Math.min(a, b), 0, 0.02], [Math.max(a, b), H + 0.07, 0.15], { soft: 0.006, step: 0.6 });
  }
  box(mesh, PARTS.steel, [-HALF, H, 0.02], [HALF, H + 0.07, 0.15], { soft: 0.006, step: 0.6 });
  box(mesh, HEADER_BROWN, [-HALF - 0.07, H + 0.09, 0.1], [HALF + 0.07, H + 0.56, 0.135], { soft: 0.004, step: 0.6 });
  box(mesh, PARTS.darkGlass, [-0.22, H + 0.21, 0.135], [0.22, H + 0.43, 0.145], { soft: 0.003 });
  box(mesh, PARTS.steel, [-HALF, 0, 0.02], [HALF, 0.012, 0.16], { soft: 0.003 });
}

/** A door that never opens again. */
function shut(mesh: MeshWriter, finish: Finish): void {
  for (const way of [-1, 1]) {
    const [a, b] = [way * 0.002, way * HALF];
    box(mesh, finish, [Math.min(a, b), 0.01, 0.02], [Math.max(a, b), H, 0.055], { soft: 0.004, step: 0.55 });
  }
}

/** One of the two leaves of a door that opens, where it is while that is shut. */
function leaf(mesh: MeshWriter, finish: Finish, way: -1 | 1): void {
  const [a, b] = [way * 0.002, way * (HALF + LAP)];
  box(mesh, finish, [Math.min(a, b), 0.014, -LIFT_DOOR.behind - THIN], [Math.max(a, b), H + LAP, -LIFT_DOOR.behind + THIN], { soft: 0.004, step: 0.55 });
}

/** What is behind a door that opens: its reveal, and a cabin of dull steel that nobody has cleaned for years, with a panel beside the door. */
function cabin(mesh: MeshWriter): void {
  const [front, back, half, top] = [-CABIN.behind, -CABIN.behind - CABIN.depth, CABIN.width / 2, CABIN.height];
  const [sheet, cut] = [0.02, { step: 0.4 }];
  for (const way of [-1, 1]) {
    const across = (from: number, to: number, y: readonly [number, number], z: readonly [number, number], finish: Finish) =>
      box(mesh, finish, [Math.min(way * from, way * to), y[0], z[0]], [Math.max(way * from, way * to), y[1], z[1]], cut);
    across(HALF, HALF + sheet, [0, H], [REVEAL, 0.021], PARTS.steel);
    across(HALF, half, [0, top], [front - sheet, front], DULL_STEEL);
    across(half, half + sheet, [0, top], [back, front], DULL_STEEL);
  }
  box(mesh, PARTS.steel, [-HALF, H, REVEAL], [HALF, H + sheet, 0.021], cut);
  box(mesh, DULL_STEEL, [-HALF, H, front - sheet], [HALF, top, front], cut);
  box(mesh, DULL_STEEL, [-half, 0, back - sheet], [half, top, back], cut);
  // Joints between the sheets, and a rail to hold on to.
  for (const x of [-0.29, 0.29]) box(mesh, DARK_STEEL, [x - 0.004, 0.1, back], [x + 0.004, top, back + 0.002]);
  tube(mesh, PARTS.steel, [[-0.66, 0.92, back + 0.055], [0.66, 0.92, back + 0.055]], 0.016, { sides: 8 });
  for (const x of [-0.6, 0.6]) box(mesh, PARTS.steel, [x - 0.012, 0.908, back], [x + 0.012, 0.932, back + 0.05]);
  box(mesh, PARTS.skirting, [-half, 0, back], [half, 0.1, back + 0.008], cut);
  box(mesh, FINISHES.blackStone, [-half, -0.02, back], [half, 0.006, 0.021], cut);
  box(mesh, DARK_STEEL, [-half, top, back], [half, top + sheet, front], cut);
  // The panel is on the side of the door, and looks into the cabin.
  mesh.within({ x: [0, 0, 1], y: [0, 1, 0], z: [-1, 0, 0], at: [half, 0, -CABIN.behind - 0.3] }, () => {
    box(mesh, PARTS.blackPlastic, [-0.12, 0.88, 0], [0.12, 1.72, 0.012], { soft: 0.004 });
    box(mesh, SCREEN, [-0.09, 1.5, 0.012], [0.09, 1.66, 0.0135]);
    for (const y of [1.02, 1.13]) box(mesh, AMBER, [-0.018, y - 0.018, 0.012], [0.018, y + 0.018, 0.019], { soft: 0.003 });
    box(mesh, { layer: "plastic", color: "#8c1f1f" }, [-0.02, 0.92, 0.012], [0.02, 0.96, 0.02], { soft: 0.004 });
  });
}

/** The doors of the lifts, on every floor. Those that work say over them where they go, and nothing shines at the others. */
export function placeLifts(data: MapData, mesh: MeshWriter): Lamp[] {
  const red = new Set(data.fixtures.filter(({ kind }) => kind === "liftPortalRed").map(({ y }) => y));
  const zone = zonesOf(data).screens;
  return liftDoorsOf(data).flatMap(({ at, opens }): Lamp[] => {
    const finish = red.has(at[1]) ? RED_LEAF : PARTS.steel;
    const room = spaceAt(data, at[0], at[1] + 0.4, at[2] + 0.25);
    const placement = standing(at, 0);
    const front = MeshWriter.model((part) => {
      frame(part);
      if (!opens) return shut(part, finish);
      dots(part, SHOWN[opens.up ? "up" : "down"]!, [-0.098, H + 0.32, 0.1458]);
      dots(part, SHOWN[opens.goal]!, [0.098, H + 0.32, 0.1458]);
    });
    mesh.stamp(front, room, placement);
    if (!opens) return [];
    mesh.stamp(MeshWriter.model(cabin), room, placement);
    for (const [k, way] of ([-1, 1] as const).entries()) {
      mesh.stamp(MeshWriter.model((part) => leaf(part, finish, way)), room, placement, false, { lift: liftLeaf(opens.lift, opens.stop, k) });
    }
    // The screen on the panel is all the light that there is in the cabin.
    return [{ at: add(at, [CABIN.width / 2 - 0.05, 1.58, -CABIN.behind - 0.3]), facing: [-1, 0, 0], u: [0, 0, 0.18], v: [0, 0.16, 0], candela: 7, focus: 0.6, zone }];
  });
}
