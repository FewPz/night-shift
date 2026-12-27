// What happened to the trunk. It was pushed along walls and dragged over floors, the building was flooded, somebody
// broke it open, and in the end only dust came. Every mark is where one of these things left it.
import type { Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { clamp, noise, rough, step } from "../../noise";
import { color, drops, line, over, peak, times } from "../brushes";
import { type Printed, readPrint } from "../print";
import type { Dab, Painter } from "../sheet";
import { clouds, DUST, enamel, MUD, rubbed, rust, scratches, soiled, steel, streaks, type Wear } from "./coat";
import { glued } from "./paper";
import { BODY, cap, frame, inDent, LID, PRIED, rib, type SideName } from "./trunk";

const SEED = 7;
const WALL_PAINT = color("#a9aea0");
const STENCIL = color("#b5af9c");
const FRESH_SCRATCH = color("#8f8d86");
const RUST_WATER = color("#4a2716");
/** How high the water stood in the building. */
const FLOOD = 0.093;

/** Metres around a block from the middle of its front, so that paint goes on around its corners. It ends at the left edge of the back. */
function around(side: SideName, x: number, z: number, block: { x: number; z: number; corner: number }): number {
  // The picture of every side ends in the middle of a round corner.
  const cut = 2 * block.corner * (1 - Math.SQRT1_2);
  if (side === "right") return block.x + block.z - cut + z;
  if (side === "left") return -(block.x + block.z - cut + z);
  if (side === "back") return 2 * block.x + 2 * block.z - 2 * cut - x;
  return x;
}

/** A corner cap: galvanised once, now dull, polished at its tip by every wall and rusting along its rim. */
function capped(dab: Dab, [a, b, c]: Vec3, x: number, y: number, damp: number): void {
  const { on, rivet } = cap(a, b, c);
  const far = Math.hypot(a, b, c);
  // Water stands along its rim, on the steel as well as on the paint beside it.
  const rim = peak(on > 0.5 ? 0.06 - far : far - 0.06, 0, 0.006);
  if (on > 0) {
    const { color: paint, rough: paintRough, height } = dab;
    steel(dab, x, y, SEED + 50, damp);
    times(dab, 0.8 + 0.7 * step(0.034, 0.006, far));
    rust(dab, x, y, SEED + 51, clamp(rim * 0.8 + step(0.55, 0.8, clouds(x * 26, y * 26, SEED + 52) + damp * 0.28) * 0.75) * (1 - rivet * 0.5));
    for (let k = 0; k < 3; k++) dab.color[k] = paint[k]! + (dab.color[k]! - paint[k]!) * on;
    dab.rough = paintRough + (dab.rough - paintRough) * on;
    dab.height = height + (dab.height - height) * on;
  }
  over(dab, RUST_WATER, rim * (1 - on) * 0.55 * step(0.3, 0.6, noise(x * 90, y * 90, SEED + 53)));
}

/** Dirt lies in every corner that nothing rubs against, and dust on everything that looks up. */
function settled(dab: Dab, x: number, y: number, up: number): void {
  const speckled = 0.6 + 0.4 * noise(x * 130, y * 130, SEED + 60);
  soiled(dab, MUD, step(0.86, 0.35, dab.open) * 0.62 * speckled);
  soiled(dab, DUST, step(0.12, 0.7, up) * 0.62 * speckled);
}

/** A wall of the body. On the front there is also a label, or what is left of it. */
export const bodyPainter = (side: SideName, label?: Printed): Painter => ({ at: [x, y, z], facing }, dab) => {
  const long = side === "front" || side === "back";
  const along = long ? x : z;
  const s = around(side, x, z, BODY);
  const edge = (long ? BODY.x : BODY.z) - Math.abs(along);
  const crest = rib(side, along, y);
  const patchy = clouds(s * 7, y * 5, SEED + 1, 3);
  const { far, fold } = side === "front" ? inDent(x, y) : { far: 2, fold: 0 };
  const inside = clamp(1 - far);

  // Below this height the paint has let go of the steel.
  const eaten = 0.012 + 0.052 * rough(s * 9, 2, SEED + 2, 4) ** 1.6;
  const crowbar = side === "front" ? peak(x, PRIED.x, 0.016) * step(0.285, 0.3, y) : 0;
  const wear: Wear = {
    worn: 0.03 + 0.13 * patchy + 0.36 * step(0.02, 0, edge) + 0.24 * crest * step(0.4, 0.66, patchy) + 0.55 * step(eaten * 1.4, eaten * 0.4, y),
    damp: (0.42 + 0.58 * step(0.17, 0.02, y) * (0.6 + 0.4 * patchy)) * (1 - 0.85 * crowbar),
  };
  if (side === "front") {
    wear.worn += 0.4 * fold * step(0.34, 0.6, noise(x * 46, y * 46, SEED + 3)) + 0.2 * peak(far, 1.04, 0.07) + 0.26 * step(0.16, 0.02, far);
    // The padlock swings and scrapes, and the crowbar stood on the edge of the body.
    wear.worn += 0.3 * peak(Math.hypot(x + 0.004, y - 0.262), 0.066, 0.011) * step(0.25, 0.2, y) + 0.5 * crowbar;
    // Shoes push it away from below.
    wear.worn += 0.16 * peak(x, 0.03, 0.11) * peak(y, 0.075, 0.04);
  } else if (!long) {
    // Dragged along walls with its ends first.
    wear.worn += 0.3 * peak(along, -0.17, 0.05) * peak(y, 0.19, 0.08);
  }
  const paint = enamel(dab, s, y, SEED, wear);

  // It was always moved along the floor, so nearly every scratch lies flat.
  const scraped = scratches(s, y, SEED + 10, 0.12 + 0.3 * step(0.05, 0, edge) + 0.32 * step(0.05, 0.01, y) + 0.2 * crest + (long ? 0 : 0.14 * peak(y, 0.2, 0.07)));
  over(dab, FRESH_SCRATCH, scraped * paint * 0.5);
  dab.height -= scraped * 0.00016;
  if (!long) over(dab, WALL_PAINT, scratches(s, y, SEED + 14, 0.34 * peak(y, 0.215, 0.05) * step(0.04, 0.12, 0.2 - along)) * 0.5);

  if (label) glued(dab, label, x, y);

  // The dent keeps the light out more than the short way around it can tell, most of all where it looks down.
  dab.open *= 1 - step(1.05, 0.6, far) * (0.2 + 0.24 * inside + 0.9 * clamp(-facing[1], 0, 0.4) - 0.5 * clamp(facing[1], 0, 0.3));
  dab.open *= 0.8 + 0.2 * step(0, 0.13, y);
  settled(dab, s, y, facing[1]);

  // Rust ran down from the rim, from the hinges, and from the folds of the dent.
  const ran = streaks(s, y, 0.306, 0.1, SEED + 20) * 0.5 * step(0.35, 0.65, rough(s * 11, 4, SEED + 21, 2)) + (side === "front" ? streaks(x, y, DENT_LOWEST, 0.09, SEED + 22) * peak(x, -0.27, 0.05) * 0.8 : 0);
  over(dab, RUST_WATER, ran * 0.62);

  // What the flood left: a film of mud up to a line that is as level as water is.
  const level = FLOOD + (rough(s * 13, 7, SEED + 30, 3) - 0.5) * 0.005;
  const film = step(level, level - 0.004, y);
  soiled(dab, MUD, film * (0.18 + 0.5 * step(0.4, 0.72, rough(s * 10, y * 26, SEED + 31, 4))) * (1 - 0.6 * crest));
  soiled(dab, MUD, (line(y - level, 0.0032) * 0.75 + line(y - level + 0.013, 0.0022) * 0.4 + line(y - level + 0.031, 0.002) * 0.3) * step(0.25, 0.5, noise(s * 24, 3, SEED + 32)));
  rust(dab, s, y, SEED + 33, step(eaten * 2.2, eaten * 0.8, y) * 0.75 * step(0.34, 0.62, clouds(s * 34, y * 60, SEED + 34)));

  if (side === "front") {
    const kick = noise((s + y * 0.5) * 16, (y - s * 0.12) * 190, SEED + 40);
    rubbed(dab, step(0.66, 0.86, kick + 0.18 * peak(x, 0.05, 0.12)) * peak(y, 0.085, 0.035) * step(0.36, 0.2, Math.abs(x - 0.04)) * 0.75);
  }
  capped(dab, [BODY.x - Math.abs(x), y, BODY.z - Math.abs(z)], s, y, 0.7);
};
const DENT_LOWEST = 0.142;

/** A wall of the lid. The front also has the number that every thing of the office gets. */
export const lidPainter = (side: SideName, stencil?: Printed): Painter => ({ at: [x, y, z], facing }, dab) => {
  const long = side === "front" || side === "back";
  const along = long ? x : z;
  const s = around(side, x, z, LID);
  const edge = (long ? LID.x : LID.z) - Math.abs(along);
  const rolled = step(0.0075, 0.004, Math.abs(y - LID.rim));
  const patchy = clouds(s * 8, y * 9 + 5, SEED + 70, 3);
  const crowbar = side === "front" ? peak(x, PRIED.x, 0.03) * step(0.345, 0.318, y) : 0;
  const wear: Wear = { worn: 0.04 + 0.13 * patchy + 0.36 * step(0.02, 0, edge) + 0.3 * rolled + 0.26 * step(0.012, 0.001, LID.top - y), damp: (0.45 + 0.2 * rolled) * (1 - 0.85 * crowbar) };
  let hands = 0;
  if (side === "front") {
    // Two hands lift it, left and right of the hasp.
    hands = (peak(Math.abs(x), 0.18, 0.055) + 0.4 * peak(x, 0, 0.07)) * step(0.352, 0.312, y);
    wear.worn += 0.34 * hands + 0.5 * crowbar;
  } else {
    wear.worn += 0.24 * rolled + (side === "back" ? 0.1 : 0.14 * step(0.36, 0.32, y));
  }
  const paint = enamel(dab, s, y + 1, SEED, wear);
  if (stencil) {
    const [, , , covers] = readPrint(stencil, (0.36 - x) / 0.17, (0.381 - y) / 0.036);
    over(dab, STENCIL, covers * paint * (0.62 + 0.3 * noise(s * 210, y * 210, SEED + 71)));
  }
  const scraped = scratches(s, y, SEED + 72, 0.12 + 0.4 * rolled + 0.3 * step(0.05, 0, edge) + (long ? 0.1 : 0.16));
  over(dab, FRESH_SCRATCH, scraped * paint * 0.5);
  dab.height -= scraped * 0.00016;
  if (!long) over(dab, WALL_PAINT, scratches(s, y, SEED + 74, 0.4 * peak(y, 0.322, 0.024)) * 0.5);
  if (side === "front") {
    // The teeth of the crowbar.
    const teeth = scratches(y * 1.4 + x * 0.3, x - y * 0.2, SEED + 76, 0.75 * peak(x, PRIED.x, 0.02) * step(0.346, 0.32, y));
    over(dab, FRESH_SCRATCH, crowbar * 0.35 * step(0.3, 0.6, noise(x * 300, y * 34, SEED + 77)));
    over(dab, FRESH_SCRATCH, teeth * 0.8);
    dab.height -= teeth * 0.0004;
    // The grease of many hands is dark, and shines.
    over(dab, MUD, hands * 0.25 * rough(s * 22, y * 22, SEED + 78, 3));
    dab.rough -= hands * 0.14 * paint;
  }
  settled(dab, s, y, facing[1]);
  over(dab, RUST_WATER, streaks(s, y, 0.398, 0.05, SEED + 80) * 0.3);
  capped(dab, [LID.x - Math.abs(x), LID.top - y, LID.z - Math.abs(z)], s, y + 1, 0.35);
};

/** The way of a hand across the lid: around the elbow of somebody who stood in front of it. */
const WIPE = { x: 0.02, z: -0.46, reach: 0.45, from: -0.56, to: 0.62, half: 0.05 };
/** How much of the dust a hand took along, and how much it pushed together at its edges. */
function wiped(x: number, z: number): { gone: number; pushed: number } {
  const [a, b] = [x - WIPE.x, z - WIPE.z];
  const turn = Math.atan2(a, b);
  const across = Math.hypot(a, b) - WIPE.reach;
  // The middle finger is the longest one, and every finger ends round.
  const finger = Math.round(clamp((across / WIPE.half) * 2 - 0.5, -2, 1));
  const inFinger = Math.abs(across - (finger + 0.5) * (WIPE.half / 2)) / (WIPE.half / 4);
  const tip = WIPE.from + [0.05, 0.012, 0, 0.022][finger + 2]! + 0.02 * inFinger ** 2;
  const started = step(tip, tip + 0.012, turn);
  const lifted = step(WIPE.to, WIPE.to - 0.42, turn + 0.16 * noise(across * 300, 2, 3));
  const width = step(WIPE.half + 0.004, WIPE.half - 0.004, Math.abs(across) + 0.004 * noise(turn * 30, 1, 5));
  // Between the fingers a little is left, until the palm comes along.
  const between = 0.5 * step(0.7, 1, inFinger) * step(WIPE.from + 0.3, WIPE.from + 0.1, turn);
  const streaky = 0.22 * noise(across * 360, turn * 5, 9);
  return {
    gone: started * lifted * width * (1 - between - streaky),
    pushed: (peak(Math.abs(across), WIPE.half + 0.004, 0.005) * step(WIPE.from, WIPE.from + 0.2, turn) + peak(turn, WIPE.to - 0.02, 0.035) * width) * lifted ** 0.3 * started,
  };
}

/** The top of the lid, under the dust. */
export const topPainter: Painter = ({ at: [x, y, z], facing }, dab) => {
  // Goes on where the paint of the front ends.
  const v = LID.top + z + LID.z + 1;
  const pressed = step(1, 0.5, frame(x, z));
  const edge = Math.min(LID.x - Math.abs(x), LID.z - Math.abs(z));
  const patchy = clouds(x * 6, z * 6, SEED + 90);
  const sat = peak(x, -0.13, 0.17) * peak(z, -0.03, 0.13);
  const paint = enamel(dab, x, v, SEED, { worn: 0.02 + 0.13 * patchy + 0.34 * step(0.014, 0.001, edge) + 0.22 * pressed * step(0.4, 0.66, patchy) + 0.1 * sat, damp: 0.5 });
  // Trousers and boxes polished it.
  dab.rough -= 0.12 * sat * paint;
  const scraped = scratches(x + z * 0.3, z - x * 0.2, SEED + 91, 0.1 + 0.2 * sat) + scratches(z, x + z * 0.4, SEED + 93, 0.09);
  over(dab, FRESH_SCRATCH, scraped * paint * 0.45);
  dab.height -= scraped * 0.00014;
  // Somebody put down a wet bucket.
  const [cx, cz] = [x - 0.24, z - 0.07];
  const ring = line(Math.hypot(cx, cz) - 0.083 - 0.0015 * noise(Math.atan2(cz, cx) * 3, 1, 4), 0.0042) * step(0.2, 0.6, noise(Math.atan2(cz, cx) * 2.2, 3, 8));
  over(dab, RUST_WATER, ring * 0.7);

  // Dust falls evenly, but it stays where the lid is hollow and slides off its frame.
  const { gone, pushed } = wiped(x, z);
  const cloudy = clouds(x * 4.5, z * 4.5, SEED + 95);
  const dripped = drops(x, z, 0.05, 12, 0.22);
  const frameInside = peak(frame(x, z), 1.5, 0.7) * step(LID.z - 0.04, LID.z - 0.07, Math.abs(z)) * step(LID.x - 0.04, LID.x - 0.07, Math.abs(x));
  const lies = clamp(0.1 + 0.62 * step(0.28, 0.72, cloudy) + 0.26 * step(-0.1, 0.2, z) + 0.12 * sat + 0.2 * frameInside - 0.3 * pressed) * step(0, 0.012, edge) * step(0.3, 0.95, facing[1]);
  const thick = lies * (1 - 0.96 * gone) * (1 - 0.7 * dripped) + 0.4 * pushed;
  soiled(dab, DUST, thick * (0.78 + 0.22 * noise(x * 140, z * 140, SEED + 96)), 0.95);
  dab.height += thick * 0.00025 + pushed * 0.0005;
  capped(dab, [LID.x - Math.abs(x), LID.top - y, LID.z - Math.abs(z)], x, v, 0.35);
};
