// The parts of the broken flat screen: glass with a corner missing, the sheet behind it that spreads the light, a thin
// frame of steel that was torn open where the blow came, and a loose board that hangs from its lower edge.
import { add, scale, unit, type Vec2, type Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { noise, step } from "../../noise";
import { only } from "../bones";
import { peak } from "../brushes";
import { grid, newPatch, onSheet, type Patch, type Region } from "../patch";
import { FACING, SCREEN } from "./body";
import { EDGE } from "./cracks";
import { REGIONS } from "./regions";

const { x: X, y: Y } = REGIONS.screen;
/** Where everything lies on the pictures. The glass begins on a multiple of four pixels, as the blocks of the pictures do. */
export const PARTS = {
  glass: { x: X + 132, y: Y, w: 380, h: 460 },
  left: { x: X, y: Y, w: 40, h: 288 }, right: { x: X + 40, y: Y, w: 40, h: 288 },
  bottom: { x: X, y: Y + 288, w: 40, h: 224 }, top: { x: X + 40, y: Y + 288, w: 40, h: 224 },
  flex: { x: X + 80, y: Y, w: 52, h: 120 }, layers: { x: X + 80, y: Y + 120, w: 52, h: 40 }, leak: { x: X + 80, y: Y + 160, w: 52, h: 40 },
  film: { x: X + 80, y: Y + 200, w: 52, h: 88 }, back: { x: X + 80, y: Y + 288, w: 52, h: 224 },
  board: { x: X + 132, y: Y + 460, w: 220, h: 52 }, boardBack: { x: X + 352, y: Y + 460, w: 160, h: 52 },
} satisfies Record<string, Region>;

/** Half of the whole panel, and what is seen of the glass inside its frame. */
const HALF = { x: SCREEN.wide / 2, y: SCREEN.high / 2 };
export const GLASS = { wide: 0.158, high: 0.193 };
/** How far things lie in front of the middle of the panel. */
const FRONT = SCREEN.thick / 2;
const ON_GLASS = FRONT - 0.001;
const ON_SHEET = -0.0004;
const BEHIND = -SCREEN.thick / 2;

const head = only("head");
/** From the panel into the world: metres to the right and up for whoever looks at it, and out of it. */
export const onPanel = (x: number, y: number, out: number): Vec3 =>
  add(add(add(SCREEN.middle, SCREEN.right, x), SCREEN.down, -y), FACING, out);
const facingOf = (x: number, y: number, out: number): Vec3 => unit(add(add(scale(SCREEN.right, x), SCREEN.down, -y), FACING, out));

/** Place of the glass on its picture, also a little below the frame. */
const onGlass = (x: number, y: number): Vec2 => onSheet(PARTS.glass, x / GLASS.wide + 0.5, 0.5 - y / GLASS.high);

/** A flat piece with any outline, counted against the clock. All of its corners have to be seen from its first one. */
function flat(patch: Patch, outline: readonly Vec2[], out: number, facing: Vec3, spot: (x: number, y: number, corner: number) => Vec2): void {
  const first = patch.at.length;
  outline.forEach(([x, y], i) => {
    patch.at.push(onPanel(x, y, out));
    patch.facing.push(facing);
    patch.spot.push(spot(x, y, i));
    patch.metres.push([x, y]);
    patch.hold.push(head([x, y, out]));
  });
  for (let i = 1; i < outline.length; i++) {
    const next = i + 1 < outline.length ? i + 1 : 1;
    patch.index.push(first, first + i, first + next);
  }
}

/** The corner of everything behind the glass, which is gone as well. */
const CUT: readonly Vec2[] = [[0.0835, 0.0655], [0.0765, 0.0705], [0.0735, 0.0815], [0.0645, 0.0865], [0.0605, 0.1015]];
const [GX, GY] = [GLASS.wide / 2 + 0.0025, GLASS.high / 2 + 0.0025];

function glass(): Patch[] {
  const pane = newPatch("glass", "glow");
  flat(pane, [[-0.01, -0.02], [-GX, -GY], [GX, -GY], [GX, EDGE.at(-1)![1] - 0.0004], ...[...EDGE].reverse(), [EDGE[0]![0], GY], [-GX, GY]], ON_GLASS, FACING, onGlass);
  // What is left behind the hole uses the corner of the picture that the glass does not need.
  const under = 0.004;
  const inner = [...EDGE].reverse();
  flat(pane, [[0.062, 0.064], ...CUT, ...EDGE.map(([x, y]): Vec2 => [x - under, y - under])], ON_SHEET, FACING, (x, y, i) =>
    (i > CUT.length ? onGlass(...EDGE[i - CUT.length - 1]!) : onGlass(Math.min(x, GX), Math.min(y, GY))));
  // Light comes out of the edge where the glass broke.
  const rim = newPatch("rim", "glow");
  grid(rim, inner.length - 1, 1, (u, v) => {
    const [x, y] = inner[Math.round(u * (inner.length - 1))]!;
    return onPanel(x, y, ON_GLASS - v * 0.0018);
  }, { region: PARTS.layers, follow: head, metres: [0.08, 0.002], flip: true });
  return [pane, rim];
}

type SideName = "bottom" | "right" | "top" | "left";
interface Side {
  from: Vec2;
  /** Along the side, against the clock. */
  way: Vec2;
  long: number;
  /** Whether it still has its corner at the start and at the end. */
  whole: readonly [boolean, boolean];
}
/** Where the frame was torn off above and on the right side. */
const TORN = { x: 0.0585, y: 0.0635 };
export const FRAME: Record<SideName, Side> = {
  bottom: { from: [-HALF.x, -HALF.y], way: [1, 0], long: 2 * HALF.x, whole: [true, true] },
  right: { from: [HALF.x, -HALF.y], way: [0, 1], long: HALF.y + TORN.y, whole: [true, false] },
  top: { from: [TORN.x, HALF.y], way: [-1, 0], long: HALF.x + TORN.x, whole: [false, true] },
  left: { from: [-HALF.x, HALF.y], way: [0, -1], long: 2 * HALF.y, whole: [true, true] },
};
/** Across the frame: over the glass, around the edge and a little way back below it. Metres inwards, and out of the panel. */
export const SECTION = { lip: 0.0062, wall: 0.006, hem: 0.0048 };
export const ACROSS = SECTION.lip + SECTION.wall + SECTION.hem;

/** The blow tore the frame, somebody dropped it on its side, and the board pulled at its lower edge. */
function bent([x, y, out]: Vec3): Vec3 {
  const above = y > HALF.y - 0.012 ? step(0.008, TORN.x + 0.004, x) ** 1.6 : 0;
  const beside = x > HALF.x - 0.012 ? step(0.012, TORN.y + 0.004, y) ** 1.6 : 0;
  const dropped = x < -HALF.x + 0.012 ? peak(y, -0.031, 0.017) : 0;
  const pulled = y < -HALF.y + 0.012 ? peak(x, 0.022, 0.026) : 0;
  return [
    x + 0.0105 * beside + 0.003 * dropped - 0.004 * above * step(0.03, 0.06, x),
    y + 0.0085 * above - 0.0022 * pulled - 0.005 * beside,
    out + 0.0115 * above + 0.0052 * beside + 0.0016 * dropped + 0.0026 * pulled + (noise(x * 34 + 5, y * 34, 83) - 0.5) * 0.0007,
  ];
}
function onFrame({ from, way, long, whole }: Side, along: number, across: number): Vec3 {
  const { lip, wall } = SECTION;
  const inwards = across < lip ? lip - across : across < lip + wall ? 0 : across - lip - wall;
  const out = across < lip ? FRONT : across < lip + wall ? FRONT - (across - lip) : BEHIND;
  // Corners are cut aslant, and torn ends run out in a point.
  const start = whole[0] ? inwards : inwards * 0.7 + 0.004 * noise(across * 700, 3, 85);
  const end = long - (whole[1] ? inwards : inwards * 0.7 + 0.004 * noise(across * 700, 5, 85));
  const at = start + (along / long) * (end - start);
  const [x, y] = [from[0] + way[0] * at - way[1] * inwards, from[1] + way[1] * at + way[0] * inwards];
  return bent([x, y, Math.min(FRONT, Math.max(BEHIND, out))]);
}

function frame(): Patch[] {
  const { lip, wall } = SECTION;
  return (Object.keys(FRAME) as SideName[]).map((name) => {
    const patch = newPatch(name, "steel");
    const side = FRAME[name];
    const rows = Math.round(side.long / 0.0185);
    // Its three faces meet in sharp edges.
    for (const [start, end] of [[0, lip], [lip, lip + wall], [lip + wall, ACROSS]] as const) {
      const nudge = 1e-6;
      grid(patch, 1, rows, (u, v) => onPanel(...onFrame(side, v * side.long, u === 0 ? start + (start > 0 ? nudge : 0) : end - (end < ACROSS ? nudge : 0))), {
        region: PARTS[name], follow: head, metres: [ACROSS, side.long], spot: (u, v) => [(start + u * (end - start)) / ACROSS, v],
      });
    }
    return patch;
  });
}

/** The plate at the back, and the layers that are seen where its corner is gone. */
function back(): Patch[] {
  const plate = newPatch("back", "steel");
  const [x, y] = [HALF.x - 0.001, HALF.y - 0.001];
  const outline: Vec2[] = [[0, 0], [-x, -y], [-x, y], [CUT[4]![0], y], ...[...CUT].reverse(), [x, CUT[0]![1]], [x, -y]];
  flat(plate, outline, BEHIND + 0.0002, scale(FACING, -1), (px, py) => onSheet(PARTS.back, 0.5 + px / SCREEN.wide, 0.5 - py / SCREEN.high));
  const layers = newPatch("layers", "steel");
  grid(layers, CUT.length - 1, 1, (u, v) => onPanel(...CUT[Math.round(u * (CUT.length - 1))]!, ON_SHEET + v * (BEHIND - ON_SHEET)), {
    region: PARTS.back, follow: head, metres: [0.05, 0.003], flip: true, spot: (u, v) => [0.1 + 0.8 * u, 0.02 + 0.03 * v],
  });
  return [plate, layers];
}

/** Where the frame does not close any more, the light of the lamps gets out: at which side, from where on, and how far. The skin around the panel leaves these places free. */
const SLITS: readonly (readonly [side: SideName, along: number, long: number])[] = [["left", 0.127, 0.022], ["right", 0.011, 0.023], ["bottom", 0.149, 0.012]];
function leaks(): Patch {
  const patch = newPatch("leak", "glow");
  for (const [name, along, long] of SLITS) {
    const side = FRAME[name];
    const outwards = [side.way[1] * 0.0003, -side.way[0] * 0.0003] as const;
    grid(patch, 1, 1, (u, v) => {
      const at = onFrame(side, along + v * long, SECTION.lip + 0.0026 + u * 0.0009);
      return onPanel(at[0] + outwards[0], at[1] + outwards[1], at[2]);
    }, { region: PARTS.leak, follow: head, metres: [0.001, long] });
  }
  return patch;
}

/** The dark foil that lay on the glass has come off at the broken corner, and curls like a shaving. */
function film(): Patch {
  const patch = newPatch("film", "plastic");
  grid(patch, 2, 9, (u, v) => {
    const across = (0.5 - u) * 0.021 * (1 - 0.3 * v) * (1 + 0.12 * Math.sin(v * 11));
    const turn = v * 3.5;
    const wide = 0.0125 * (1 - 0.4 * v);
    // From the edge of the glass outwards and up, and then to the front and back again. One side runs ahead.
    const [reach, rise] = [wide * Math.sin(turn + 0.25 * u), wide * (1 - Math.cos(turn + 0.25 * u))];
    return onPanel(0.0505 + reach * 0.8 + across * 0.6, 0.0635 + reach * 0.6 - across * 0.8, ON_GLASS + 0.0004 + rise);
  }, { region: PARTS.film, follow: head, metres: [0.021, 0.037] });
  return patch;
}

/** The board that feeds the columns hangs from the glass by two ribbons, a little askew. */
export const BOARD = { wide: 0.082, high: 0.0165, thick: 0.0014 };
function board(): Patch[] {
  const tilt = 0.17;
  const [right, up, out] = [facingOf(Math.cos(tilt), Math.sin(tilt), 0.03), facingOf(-Math.sin(tilt), Math.cos(tilt), 0.34), facingOf(0, -0.34, 1)];
  const middle = onPanel(0.012, -HALF.y - 0.0275, FRONT + 0.0065);
  const on = (x: number, y: number, z = 0): Vec3 => add(add(add(middle, right, x), up, y), out, z);
  const plate = newPatch("board", "plastic");
  const { wide, high, thick } = BOARD;
  // One of its corners broke off.
  const shape = (u: number, v: number): Vec2 => [(0.5 - u) * wide, (0.5 - v) * high * (u < 0.01 && v < 0.5 ? 0.35 : 1)];
  grid(plate, 4, 1, (u, v) => on(...shape(u, v)), { region: PARTS.board, follow: head, metres: [wide, high], spot: (u, v) => [1 - u, v] });
  grid(plate, 4, 1, (u, v) => on(...shape(u, v), -thick), { region: PARTS.boardBack, follow: head, metres: [wide, high], flip: true });
  // Its chip and its plug stand out from it.
  for (const [x, y, w, h, z] of CHIPS) {
    const corner = (u: number, v: number, top: number): Vec3 => on(x + (0.5 - u) * w * top, y + (0.5 - v) * h * top, z * (top < 1 ? 1 : 0));
    const spot = (u: number, v: number, top: number): Vec2 => [0.5 + (x + (0.5 - u) * w * top) / wide, 0.5 - (y + (0.5 - v) * h * top) / high];
    grid(plate, 3, 3, (u, v) => corner(...lid(u, v)), { region: PARTS.board, follow: head, metres: [w, h], spot: (u, v) => spot(...lid(u, v)) });
  }
  const ribbons = newPatch("flex", "plastic");
  for (const [x, w, end] of RIBBONS) {
    const top = onPanel(x, -HALF.y + 0.0075, ON_GLASS + 0.0014);
    const over = onPanel(x, -HALF.y - 0.0035, FRONT + 0.0062);
    const foot = on(x - 0.012, high / 2 - 0.0035, 0.0009);
    grid(ribbons, 1, 5, (u, v) => {
      const t = v * end;
      const [a, b, c] = [(1 - t) * (1 - t), 2 * t * (1 - t), t * t];
      const at = add(add(scale(top, a), over, b), foot, c);
      return add(at, SCREEN.right, (0.5 - u) * w * (v === 1 && end < 1 && u < 0.5 ? 0.45 : 1));
    }, { region: PARTS.flex, follow: head, metres: [w, 0.04], spot: (u, v) => [1 - u, v * end] });
  }
  return [plate, ribbons];
}
/** Middle and size of what stands on the board, in metres. */
export const CHIPS = [[0.008, -0.0012, 0.0105, 0.0078, 0.0013], [-0.0265, 0.0005, 0.015, 0.0062, 0.0028]] as const;
/** Where the ribbons hang, how wide they are, and how much of them is left. */
const RIBBONS = [[-0.0155, 0.0125, 1], [0.0315, 0.0125, 1], [0.0605, 0.0125, 0.55]] as const;
/** Corners of a flat block that is seen from above: the outer ones lie on the board. */
const lid = (u: number, v: number): readonly [u: number, v: number, top: number] => {
  const inside = u > 0.01 && u < 0.99 && v > 0.01 && v < 0.99;
  return [u < 0.5 ? 0 : 1, v < 0.5 ? 0 : 1, inside ? 0.94 : 1];
};

export const panel = (): Patch[] => [...glass(), ...frame(), ...back(), leaks(), film(), ...board()];
