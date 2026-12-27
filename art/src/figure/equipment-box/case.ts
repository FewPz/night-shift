// The shape of the case: a moulded body and its lid, as distances from their surfaces.
import { blend, brick, carve, type Distance } from "../solid";
import { COLLAR, HINGE, HOLLOW, type Outline, SHELL, SIZE } from "./size";

const SPLIT = SIZE.split;
/** The lowest edge of the shell, the top of the lid between its rails, and the ceiling inside of it. */
export const LOW = 0.027;
export const TOP = 0.591;
export const CEILING = 0.532;
/** Moulded things get a little narrower away from the opening, or they would never leave their mould. */
export const wallOut = (y: number) => -0.017 * (SPLIT - y);
export const LID_LEAN = 0.06;
/** How far the edges of the collars are cut off where body and lid meet, and how wide the gap between them is. */
export const CUT = 0.0025;
export const GAP = 0.0022;
/** Where the front of the body is at some height. */
export const frontAt = (y: number) => SHELL.front - wallOut(y);
/** One of the two rails on the lid, and the hollow between them that the handle folds down into. */
export const RAIL = { x: 0.117, wide: 0.031, front: -0.131, back: 0.113, corner: 0.007, high: 0.009 };
export const WELL = { wide: 0.076, front: -0.045, back: 0.017, corner: 0.016, deep: 0.0155 };
/** How deep the fields between the ribs are. */
const DEEP = 0.0065;
/** Middles of the fields on the sides, from the front to the back, and how far they are apart. */
const FIRST_FIELD = -0.114;
const FIELD_STEP = 0.0625;

/** Distance from a rectangle with round corners, of which the sizes are half. */
function plate(x: number, y: number, wide: number, high: number, corner: number): number {
  const a = Math.abs(x) - wide + corner;
  const b = Math.abs(y) - high + corner;
  return Math.min(Math.max(a, b), 0) + Math.sqrt(Math.max(a, 0) ** 2 + Math.max(b, 0) ** 2) - corner;
}
/** How far a place is outside of an outline, seen from above. */
export const outline = (x: number, z: number, { wide, front, back, corner, x: middle = 0 }: Outline) =>
  plate(x - middle, z - (front + back) / 2, wide, (back - front) / 2, corner);
/** Where two surfaces meet in an edge that is so round. */
const meet = (a: number, b: number, round: number) =>
  Math.min(Math.max(a, b) + round, 0) + Math.sqrt(Math.max(a + round, 0) ** 2 + Math.max(b + round, 0) ** 2) - round;

/** How far it is to the nearest of many lines that lie `step` apart. */
const every = (value: number, step: number) => Math.abs(value - Math.round(value / step) * step);
/** The number of the field on a side that is nearest. */
const fieldAt = (z: number) => Math.min(3, Math.max(0, Math.round((z - FIRST_FIELD) / FIELD_STEP)));
/** What is taken out of a wall for a field: `flat` is the distance to its outline, and `wall` how far a place is outside. */
const field = (flat: number, wall: number) => -blend(-(flat - 0.7 * (wall + DEEP)), wall + DEEP, 0.004);

/** Fields between the ribs of the body, by where they are on its four sides. */
function bodyFields(x: number, y: number, z: number): number {
  const number = fieldAt(z);
  // The last one leaves room for the wheel.
  const low = number === 3 ? 0.142 : 0.084;
  const side = Math.max(plate(z - FIRST_FIELD - number * FIELD_STEP, y - (low + 0.426) / 2, 0.0235, (0.426 - low) / 2, 0.011), 0.1 - Math.abs(x));
  const front = Math.max(plate(x, y - 0.228, 0.127, 0.144, 0.014), z + 0.1);
  const back = Math.max(plate(Math.abs(x) - 0.077, y - 0.26, 0.064, 0.166, 0.014), 0.08 - z);
  return Math.min(side, front, back);
}
function lidFields(x: number, y: number, z: number): number {
  const high = y - 0.5375;
  const side = Math.max(plate(z - FIRST_FIELD - fieldAt(z) * FIELD_STEP, high, 0.0235, 0.026, 0.011), 0.1 - Math.abs(x));
  const front = Math.max(plate(x, high, 0.094, 0.026, 0.012), z + 0.1);
  const back = Math.max(plate(Math.abs(x) - 0.077, high, 0.064, 0.026, 0.012), 0.08 - z);
  return Math.min(side, front, back);
}

/** The two hinges at the back, with grooves where their knuckles meet. */
function hinges(x: number, y: number, z: number): number {
  const along = Math.abs(Math.abs(x) - 0.1);
  const radial = Math.sqrt((y - HINGE.y) ** 2 + (z - HINGE.z) ** 2) - HINGE.radius;
  return carve(meet(radial, along - 0.029, 0.0015), Math.max(Math.abs(along - 0.0135) - 0.0008, -0.0012 - radial), 0.0005);
}

/** The body and the lid as if they were not hollow, which is all that wears on the outside. */
export const bodyBlock: Distance = (x, y, z) => {
  const wall = outline(x, z, SHELL) - wallOut(y);
  let d = carve(meet(wall, LOW - y, 0.016), field(bodyFields(x, y, z), wall), 0.004);
  d = Math.min(d, meet(outline(x, z, SHELL) - COLLAR, Math.abs(y - 0.4555) - 0.0155, 0.0035));
  d = Math.min(d, brick(Math.abs(x), y, z, [0.128, 0.018, -0.128], [0.021, 0.018, 0.019], 0.005));
  d = Math.max(d, y - SPLIT);
  return blend(d, hinges(x, y, z), 0.004);
};
export const lidBlock: Distance = (x, y, z) => {
  const wall = outline(x, z, SHELL) + LID_LEAN * (y - SPLIT);
  let d = carve(meet(wall, y - TOP, 0.024), field(lidFields(x, y, z), wall), 0.004);
  // The rails have grooves, so that nothing slides off.
  const rail = meet(outline(Math.abs(x), z, RAIL), y - TOP - RAIL.high, 0.0045);
  d = blend(d, carve(rail, Math.max(every(z + 0.009, 0.034) - 0.0022, TOP + RAIL.high - 0.0018 - y), 0.002), 0.004);
  d = carve(d, Math.max(outline(x, z, WELL) + 0.25 * (TOP - y), TOP - WELL.deep - y), 0.004);
  d = Math.min(d, meet(outline(x, z, SHELL) - COLLAR, Math.abs(y - 0.4865) - 0.0135, 0.0035));
  return Math.max(d, SPLIT + GAP - y);
};

export const body: Distance = (x, y, z) => {
  const inside = outline(x, z, HOLLOW);
  // The seal lies in a groove around the opening.
  const grooved = carve(bodyBlock(x, y, z), Math.max(Math.abs(inside - 0.0075) - 0.0024, SPLIT - 0.003 - y), 0.001);
  return carve(grooved, Math.max(inside, 0.394 - y), 0.003);
};
export const lid: Distance = (x, y, z) => carve(lidBlock(x, y, z), Math.max(outline(x, z, HOLLOW), y - CEILING), 0.004);
