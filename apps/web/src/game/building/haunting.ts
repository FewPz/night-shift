import type { StainName } from "./blood-sheet";
import type { Vec2, Vec3 } from "./mesh";
import type { Stain } from "./stains";

// What happened here. The operator of the server room died on a night shift, and can only leave
// when somebody stays in their place. Blood lies where that story left it: from the desk where
// it began, around the lifts, up to where it goes on every night.

type Side = "north" | "east" | "south" | "west";
const FACING: Record<Side, Vec3> = { north: [0, 0, -1], east: [1, 0, 0], south: [0, 0, 1], west: [-1, 0, 0] };
type Look = Partial<Pick<Stain, "width" | "flip" | "depth" | "wet" | "age" | "strength">>;

/** On a wall that looks to that side. `turn` rotates it clockwise, in degrees. */
function wall(art: StainName, at: Vec3, side: Side, turn = 0, look: Look = {}): Stain {
  const facing = FACING[side];
  const right: Vec3 = [facing[2], 0, -facing[0]];
  const angle = (turn * Math.PI) / 180;
  const up: Vec3 = [right[0] * Math.sin(angle), Math.cos(angle), right[2] * Math.sin(angle)];
  return { art, at, into: [-facing[0], 0, -facing[2]], up, ...look };
}

/** On a floor or anything that stands on it. The top of the picture points to that heading: 0 is north, 90 east. */
function floor(art: StainName, at: Vec3, heading = 0, look: Look = {}): Stain {
  const angle = (heading * Math.PI) / 180;
  return { art, at, into: [0, -1, 0], up: [Math.sin(angle), 0, -Math.cos(angle)], ...look };
}

/** From one point of a floor to another, for drawings that go from left to right. */
function trail(art: StainName, [x0, z0]: Vec2, [x1, z1]: Vec2, y: number, look: Look = {}): Stain {
  const heading = (Math.atan2(x1 - x0, -(z1 - z0)) * 180) / Math.PI;
  return floor(art, [(x0 + x1) / 2, y, (z0 + z1) / 2], heading - 90, { width: Math.hypot(x1 - x0, z1 - z0), ...look });
}

/** Something heavy that was pulled along the points. */
const dragged = (points: readonly Vec2[], y: number, look: Look = {}): Stain => ({ ...floor("drag", [0, y, 0], 0, look), path: points });

/** Bare feet that walk along the points, and leave less with every step. */
function walk(points: readonly Vec2[], y: number, [first, last]: Vec2, look: Look = {}): Stain[] {
  const lengths = points.slice(1).map(([x, z], i) => Math.hypot(x - points[i]![0], z - points[i]![1]));
  const total = lengths.reduce((sum, length) => sum + length, 0);
  const count = Math.floor(total / 0.58);
  return Array.from({ length: count + 1 }, (_, i) => {
    let left = (i / count) * total;
    let part = 0;
    while (part < lengths.length - 1 && left > lengths[part]!) left -= lengths[part++]!;
    const [a, b] = [points[part]!, points[part + 1]!];
    const t = left / lengths[part]!;
    const [dx, dz] = [(b[0] - a[0]) / lengths[part]!, (b[1] - a[1]) / lengths[part]!];
    const side = i % 2 === 0 ? 1 : -1;
    const heading = (Math.atan2(dx, -dz) * 180) / Math.PI + side * (6 + ((i * 37) % 7));
    return floor("foot", [a[0] + (b[0] - a[0]) * t - dz * side * 0.085, y, a[1] + (b[1] - a[1]) * t + dx * side * 0.085], heading, {
      flip: side < 0, strength: first + (last - first) * (i / count), ...look,
    });
  });
}

const [HALL, UPSTAIRS, TOP] = [0, 4.8, 8.7];
/** Middles of the two lifts. The leaves of a door that opens lie deeper than those of the others. */
const LIFTS = [13.3, 15.7] as const;
const [ON_SHUT, ON_LEAVES] = [25.1, 24.98] as const;

export const STAINS: readonly Stain[] = [
  // On the side of the lift shaft, where the last spotlight points, and higher than anybody can reach.
  wall("grudge", [17, 3.95, 22.75], "east", 0, { width: 4.35, wet: 0.8, age: 0.1, depth: 0.1 }),
  floor("pool", [15.1, HALL, 19.35], 40, { width: 1.7, wet: 1, age: 0.05 }),
  wall("slide", [13.62, 0.84, 17.95], "north", 90, { wet: 0.7, age: 0.15, depth: 0.12 }),
  wall("hand", [15.02, 0.93, 17.95], "north", -12, { wet: 0.7, age: 0.15, depth: 0.12, flip: true }),

  // It ran over the edge of the balcony for a long time.
  wall("curtain", [17.1, 4.66, 17.3], "east", 0, { width: 2.6, wet: 0.5, age: 0.4, depth: 0.2 }),
  floor("pool", [17.45, HALL, 17.2], 150, { width: 1.35, wet: 0.9, age: 0.25 }),
  floor("splat", [17.7, HALL, 17.9], 80, { wet: 0.7, age: 0.3 }),
  wall("spray", [18.82, 1.75, 16.6], "east", 0, { width: 1.25, wet: 0.5, age: 0.3, depth: 0.4 }),

  // The board where students drew. Somebody touched the one drawing that is not by them.
  wall("hand", [17.02, 1.6, 21.62], "east", 17, { wet: 0.1, age: 0.75, strength: 0.8 }),
  wall("fingers", [17.02, 1.12, 21.5], "east", 82, { width: 0.62, wet: 0.05, age: 0.8, strength: 0.6 }),
  wall("leak", [17.02, 1.72, 23.02], "east", 0, { strength: 0.9 }),
  wall("leakBroad", [17.02, 1.78, 20.95], "east", 0, { width: 1.1, strength: 0.75 }),
  wall("leakBroad", [16.6, 1.7, 20.48], "north", 0, { width: 1.3, strength: 0.9 }),
  wall("leak", [14.55, 1.66, 20.48], "north", 0, { strength: 0.7 }),

  // Dragged around the lift shaft, to the door of the second lift.
  dragged([[15.3, 19.2], [16.9, 19.35], [18.2, 20.2], [18.75, 21.7], [18.7, 23.3], [18.1, 24.7], [17, 25.6], [15.6, 25.75]], HALL, { wet: 0.7, age: 0.17 }),
  trail("fingers", [18.35, 21.2], [18.95, 23], HALL, { wet: 0.6 }),
  floor("pool", [LIFTS[1], HALL, 25.42], 200, { width: 1.15, wet: 1, age: 0.05, depth: 0.12 }),
  wall("drips", [LIFTS[1] - 0.06, 1.35, ON_LEAVES], "south", 0, { width: 1.05, wet: 0.7, age: 0.15, depth: 0.12 }),
  wall("handSpread", [LIFTS[0] + 0.2, 1.42, ON_SHUT], "south", 14, { wet: 0.6, age: 0.2, depth: 0.12 }),
  wall("slide", [LIFTS[0] - 0.18, 1.22, ON_SHUT], "south", 90, { wet: 0.6, age: 0.2, depth: 0.12 }),

  // Somebody got as far as the main door.
  ...walk([[16.4, 18.9], [18.9, 17.6], [20.2, 15.4], [21.05, 13.2]], HALL, [1, 0.62], { wet: 0.4 }),
  wall("handSpread", [20.72, 1.4, 12.3], "south", -8, { wet: 0.6, age: 0.1, depth: 0.12, flip: true }),
  wall("hand", [21.02, 1.47, 12.3], "south", 10, { wet: 0.6, age: 0.1, depth: 0.12 }),
  wall("slide", [21.68, 1.12, 12.3], "south", 84, { width: 0.75, wet: 0.7, age: 0.1, depth: 0.12 }),
  wall("slide", [21.42, 0.98, 12.3], "south", 96, { width: 0.7, wet: 0.7, age: 0.1, depth: 0.12, flip: true }),
  floor("pool", [21.6, HALL, 12.75], 90, { width: 0.95, wet: 0.95, age: 0.1 }),

  // Whoever waited on the sofa.
  floor("splat", [25.2, 0.4, 20], 200, { width: 0.95, wet: 0.35, age: 0.6, depth: 0.42 }),
  trail("drops", [24.4, 20.6], [22.9, 21.3], HALL, { wet: 0.6, age: 0.3 }),
  trail("drops", [22.9, 21.2], [21.2, 20.6], HALL, { wet: 0.6, age: 0.3 }),

  // In front of the lifts on the second floor. The last letter ends in the drag marks.
  floor("writing", [14.35, UPSTAIRS, 28.35], 0, { width: 3.7, wet: 0.7, age: 0.12 }),
  dragged([[16.2, 28.75], [16.5, 27.7], [16.2, 26.5], [15.75, 25.4]], UPSTAIRS, { wet: 0.7, age: 0.15, width: 0.72 }),
  floor("pool", [LIFTS[1], UPSTAIRS, 25.5], 20, { width: 1.1, wet: 1, age: 0.05, depth: 0.12 }),
  wall("slide", [LIFTS[1] + 0.2, UPSTAIRS + 0.85, ON_LEAVES], "south", 90, { width: 0.85, wet: 0.7, age: 0.1, depth: 0.12 }),
  wall("slide", [LIFTS[1] - 0.14, UPSTAIRS + 0.72, ON_LEAVES], "south", 82, { width: 0.75, wet: 0.7, age: 0.1, depth: 0.12, flip: true }),
  wall("hand", [LIFTS[1] - 0.72, UPSTAIRS + 1.15, 25.1], "south", -20, { wet: 0.6, age: 0.1, depth: 0.12 }),
  wall("curtain", [LIFTS[0], UPSTAIRS + 1.62, 25.05], "south", 0, { width: 1.12, wet: 0.6, age: 0.25, depth: 0.14 }),
  ...walk([[13.3, 25.6], [13.1, 27.1], [12, 28.9], [10.9, 30.6]], UPSTAIRS, [1, 0.5], { wet: 0.35, age: 0.25 }),
  wall("spray", [9.1, UPSTAIRS + 1.75, 28.9], "east", 0, { wet: 0.35, age: 0.35, depth: 0.12, flip: true }),
  // Something lies above the ceiling.
  { art: "pool", at: [13.4, 8.4, 28.2], into: [0, 1, 0], up: [0.6, 0, 0.8], width: 2.1, wet: 0.3, age: 0.85, strength: 0.8 },

  // It lies right there, on the floor above, and got up again: out of the lift hall and to the lab with the open racks.
  floor("pool", [13.5, TOP, 28.4], 70, { width: 1.5, wet: 0.8, age: 0.2 }),
  ...walk([[13.4, 28.3], [12.1, 28.05], [10.8, 29.2], [10.2, 31.6], [9.2, 32.6], [8.4, 33.1]], TOP, [1, 0.55], { wet: 0.4, age: 0.25 }),
  wall("handSpread", [9.1, TOP + 1.38, 31.55], "east", -9, { wet: 0.5, age: 0.2, depth: 0.12 }),
  dragged([[8.55, 34.2], [8.62, 36.4], [8.5, 38.6], [7.4, 40.95], [5.1, 41], [3.4, 40.6]], TOP, { wet: 0.6, age: 0.2, width: 0.7 }),
  floor("pool", [3.35, TOP, 40.35], 110, { width: 1.25, wet: 1, age: 0.08 }),
  wall("spray", [2.2, TOP + 1.5, 42.9], "north", 0, { width: 1.3, wet: 0.4, age: 0.3, depth: 0.3 }),
  // The white wall above the stairs. It came out of one of its small windows.
  wall("curtain", [17.4, TOP + 0.3, 38.3], "west", 0, { width: 1.7, wet: 0.55, age: 0.3, depth: 0.12 }),
  wall("leakBroad", [17.4, TOP + 2.7, 35.4], "west", 0, { width: 1.5, strength: 0.8 }),
  wall("leak", [17.4, TOP + 2.8, 40.1], "west", 0, { strength: 0.8 }),
  // Nobody came through the red door at the end of the corridor.
  wall("hand", [10.24, TOP + 1.36, 0.1], "south", 14, { wet: 0.5, age: 0.25, depth: 0.2 }),
  wall("slide", [10.62, TOP + 0.96, 0.1], "south", 86, { width: 0.8, wet: 0.6, age: 0.2, depth: 0.2, flip: true }),
  floor("splat", [10.5, TOP, 1.25], 15, { width: 1.1, wet: 0.7, age: 0.25 }),
  trail("drops", [10.5, 1.9], [10.7, 4.2], TOP, { wet: 0.6, age: 0.3 }),
  // Where the wall of the last lab was broken open, and somebody went through.
  wall("fingers", [1.35, TOP + 0.75, 57.9], "north", 78, { width: 0.6, wet: 0.4, age: 0.3 }),
  trail("fingers", [1.15, 55.8], [0.62, 57.6], TOP, { wet: 0.5, age: 0.25 }),
  floor("splat", [19.4, TOP, 55.9], 120, { width: 1.05, wet: 0.5, age: 0.45 }),
];
