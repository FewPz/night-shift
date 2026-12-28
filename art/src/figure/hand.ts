// The skin of the hand: rings of corners around the wrist, the palm and every finger, so that it can bend at every joint. If it
// were cut out of space like the head, fingers that hang side by side would stick together.
import { add, cross, dot, scale, subtract, unit, type Vec2, type Vec3 } from "../../../apps/web/src/game/building/mesh";
import { BACKS, DIGITS, type FingerBone, hand, HAND, inHand, withDigit } from "./anatomy";
import { fingers } from "./bones";
import { newPatch, onSheet, type Patch } from "./patch";
import { REGIONS } from "./regions";
import { type Distance, outwards } from "./solid";
import { step } from "../noise";

/** Corners around a finger. They count from its back on, first to the side of the little finger. */
const AROUND = 12;
const turnOf = (corner: number) => ((corner + 0.5) / AROUND) * 2 * Math.PI;
/** Those that a finger shares with the next one, and which of its corners they are there. */
const [NEXT, LAST] = [[1, 2, 3, 4], [10, 9, 8, 7]] as const;
/** Metres along the hand from inside the cuff to where the thumb leaves the palm, and the rings between them. */
const [CUFF, FORK, ROWS] = [-0.045, 0.036, 10];
/** Corners around the wrist, of which the first ones belong to the palm. The others go on around the thumb. */
const [WIDE, PALM] = [36, 28];

/** Metres that the picture shows. The palm lies above, and below it every digit on its side: where it begins, and how much room there is around it. */
export const HAND_PICTURE: Vec2 = [0.197, 0.302];
const [COLUMN, PALM_ROWS] = [0.0051, 7];
const STRIPS: readonly (readonly [left: number, top: number, around: number])[] = [[0, 0.237, 0.064], [0, 0.127, 0.052], [0.088, 0.127, 0.053], [0, 0.183, 0.051], [0.091, 0.183, 0.046]];
/** Fingers are cut open where the next one hides it. */
const opened = <T>(ring: readonly T[]) => [...ring.slice(3), ...ring.slice(0, 3)];

const longOf = ({ a, b }: FingerBone) => Math.hypot(...subtract(b, a));
const wayOf = ({ a, b }: FingerBone) => unit(subtract(b, a));

/** The middle of a finger after so many metres from its knuckle, and which way it goes there. */
function onFinger(bones: readonly FingerBone[], metres: number): { middle: Vec3; way: Vec3 } {
  let [way, from] = [wayOf(bones[0]!), 0];
  let middle = add(bones[0]!.a, way, metres);
  for (let i = 1; i < bones.length; i++) {
    from += longOf(bones[i - 1]!);
    const next = wayOf(bones[i]!);
    if (metres > from) middle = add(bones[i]!.a, next, metres - from);
    const turned = step(from - 0.008, from + 0.008, metres);
    way = add(scale(way, 1 - turned), next, turned);
  }
  return { middle, way: unit(way) };
}

/** Where somebody meets the skin who goes out of the hand from a place in it. */
function skinAt(shape: Distance, from: Vec3, way: Vec3): Vec3 {
  let far = 0.006;
  for (let turn = 0; turn < 24; turn++) far -= shape(...add(from, way, far));
  return add(from, way, far);
}

export function handSkin(): Patch {
  const others = DIGITS.slice(1);
  const at: Vec3[] = [];
  const beside: Set<number>[] = [];
  const loose: number[] = [];
  /** The digit that a corner belongs to, if it is only one. */
  const owner: (number | undefined)[] = [];
  /** Three corners of every triangle, and where they lie on the picture, in metres. */
  const faces: (readonly [corner: number, spot: Vec2])[] = [];
  const corner = (place: Vec3, isLoose = false, digit?: number): number => {
    if (isLoose) loose.push(at.length);
    beside.push(new Set());
    owner.push(digit);
    return at.push(place) - 1;
  };
  /** Closes the skin between two rings, of which the second one is further down. */
  const join = (above: readonly number[], below: readonly number[], spot: (column: number, down: 0 | 1) => Vec2) => above.forEach((a, i) => {
    const next = (i + 1) % above.length;
    const [b, c, d] = [above[next]!, below[i]!, below[next]!];
    for (const [from, to] of [[a, b], [c, d], [a, c]] as const) {
      beside[from]!.add(to);
      beside[to]!.add(from);
    }
    const [sa, sb, sc, sd] = [spot(i, 0), spot(i + 1, 0), spot(i, 1), spot(i + 1, 1)];
    faces.push([a, sa], [b, sb], [c, sc], [b, sb], [d, sd], [c, sc]);
  });

  /** A ring around a finger. Near its end it is tilted to the front, and closes there. */
  const around = (digit: number, metres: number, tilt = 0): Vec3[] => {
    const shape = withDigit(digit);
    const { middle, way } = onFinger(DIGITS[digit]!, metres);
    const up = unit(add(BACKS[digit]!, way, -dot(BACKS[digit]!, way)));
    const side = cross(up, way);
    return Array.from({ length: AROUND }, (_, k) => {
      const out = add(scale(up, Math.cos(turnOf(k))), side, -Math.sin(turnOf(k)));
      return skinAt(shape, middle, add(scale(out, Math.cos(tilt)), way, Math.sin(tilt)));
    });
  };
  /** Rings between two others, evenly spread. They find their places later. */
  const between = (above: readonly number[], below: readonly Vec3[], rows: number, spot: (column: number, row: number) => Vec2): readonly number[] => {
    let last = above;
    for (let row = 1; row <= rows; row++) {
      const ring = above.map((from, i) => corner(add(scale(at[from]!, 1 - row / (rows + 1)), below[i]!, row / (rows + 1)), true));
      join(last, ring, (column, down) => spot(column, row - 1 + down));
      last = ring;
    }
    return last;
  };
  /** A digit from the ring `root` on, which is `from` metres from its knuckle. Up to `start` there are only some loose `rows`. */
  const finish = (digit: number, root: readonly number[], from: number, start: number, rows: number) => {
    const [bones, [left, top, wide]] = [DIGITS[digit]!, STRIPS[digit]!];
    const [one, two, all] = [1, 2, 3].map((count) => bones.slice(0, count).reduce((sum, bone) => sum + longOf(bone), 0)) as [number, number, number];
    const spot = (metres: number, column: number): Vec2 => [left + metres - from, top + (column / AROUND) * wide];
    let last = between(opened(root), opened(around(digit, start)), rows, (column, row) => spot(from + ((start - from) * row) / (rows + 1), column));
    let before = start - (start - from) / (rows + 1);
    const next = (metres: number, tilt = 0) => {
      const ring = opened(around(digit, metres, tilt)).map((place) => corner(place, false, digit));
      const [above, below] = [before, metres + 0.007 * tilt];
      join(last, ring, (column, down) => spot(down ? below : above, column));
      [last, before] = [ring, below];
    };
    next(start);
    // More of them where it bends.
    for (const [joint, end] of [[one, (one + two) / 2], [two, (two + 0.006 + all) / 2]] as const) {
      if (joint < start) continue;
      if (joint - 0.0105 - before > 0.006) next((before + joint - 0.0105) / 2);
      for (const metres of [joint - 0.0105, joint - 0.006, joint - 0.002, joint + 0.002, joint + 0.006, end]) if (metres > before + 0.0025) next(metres);
    }
    next(all);
    for (const tilt of [0.55, 1.1]) next(all, tilt);
    const { middle, way } = onFinger(bones, all);
    const tip = corner(skinAt(withDigit(digit), middle, way), false, digit);
    last.forEach((a, i) => faces.push([a, spot(before, i)], [last[(i + 1) % AROUND]!, spot(before, i + 1)], [tip, spot(before + 0.003, i + 0.5)]));
  };

  // From the cuff down to where the thumb leaves the palm. They begin at the back beside the thumb, and go to the little finger first.
  const wide = Array.from({ length: ROWS }, (_, row) => {
    const along = CUFF + ((FORK - CUFF) * row) / (ROWS - 1);
    const middle = inHand(along, 0.012 * step(0, FORK, along), 0.004 * step(0, FORK, along));
    return Array.from({ length: WIDE }, (_, i) => {
      const turn = Math.PI / 4 - (i / WIDE) * 2 * Math.PI;
      return corner(skinAt(hand, middle, add(scale(HAND.palm, -Math.cos(turn)), HAND.thumb, Math.sin(turn))), row > 0);
    });
  });
  // Nobody sees what is inside of the cuff.
  const down = (row: number) => 0.0024 * Math.min(row, 4) + 0.009 * Math.max(0, row - 4);
  for (let row = 1; row < ROWS; row++) join(wide[row - 1]!, wide[row]!, (column, below) => [(column + 2) * COLUMN, down(row - 1 + below)]);
  const fork = wide.at(-1)!;
  // The skin between thumb and index finger begins with these two.
  const web = [corner(inHand(0.058, 0.034, 0.008), true), corner(inHand(0.058, 0.034, 0), true)];

  // Where the fingers leave the palm. What is between two of them belongs to both, and lies as deep as the skin there.
  const begins = 0.012;
  const roots: number[][] = [];
  const starts = others.map(() => 0.018);
  others.forEach((bones, i) => {
    const [before, next] = [roots[i - 1], others[i + 1]];
    const places = around(i + 1, begins);
    if (next) {
      const middle = scale(add(bones[0]!.a, next[0]!.a), 0.5);
      const way = unit(add(wayOf(bones[0]!), wayOf(next[0]!)));
      for (const [k, high] of [-0.0072, -0.0026, 0.0026, 0.0072].entries()) {
        const place = (places[NEXT[k]!] = skinAt(hand, add(middle, HAND.palm, high), way));
        for (const [one, finger] of [[i, bones], [i + 1, next]] as const) starts[one] = Math.max(starts[one]!, dot(subtract(place, finger[0]!.a), wayOf(finger[0]!)) + 0.004);
      }
    }
    roots.push(places.map((place, k) => before?.[NEXT[LAST.indexOf(k as never)] ?? -1] ?? corner(place, !next || !NEXT.includes(k as never))));
  });
  const end = [
    roots[0]![8]!, roots[0]![9]!, roots[0]![10]!, ...roots.flatMap((root) => [root[11]!, root[0]!, root[1]!]),
    ...roots[3]!.slice(2, 5), ...roots.toReversed().flatMap((root) => root.slice(5, 8)),
  ];
  const onPalm = (column: number, row: number): Vec2 => [column * COLUMN, down(ROWS - 1) + 0.0085 * row];
  join(between([...web, ...fork.slice(0, PALM)], end.map((i) => at[i]!), PALM_ROWS, onPalm), end, (column, below) => onPalm(column, PALM_ROWS + below));
  roots.forEach((root, i) => finish(i + 1, root, begins, starts[i]!, 0));
  finish(0, [fork.at(-1)!, fork[0]!, web[1]!, web[0]!, ...fork.slice(PALM - 1, -1)], 0.026, 0.054, 4);

  // Whatever is loose settles between its neighbours, and stays on the skin.
  for (let turn = 0; turn < 160; turn++) {
    for (const i of loose) {
      const near = [...beside[i]!];
      const middle = scale(near.reduce((sum, other) => add(sum, at[other]!), [0, 0, 0] as Vec3), 1 / near.length);
      const place = add(scale(at[i]!, 0.4), middle, 0.6);
      at[i] = add(place, outwards(hand, ...place), -hand(...place));
    }
  }
  const facing: Vec3[] = at.map(() => [0, 0, 0]);
  for (let i = 0; i < faces.length; i += 3) {
    const [a, b, c] = [faces[i]![0], faces[i + 1]![0], faces[i + 2]![0]];
    const out = cross(subtract(at[b]!, at[a]!), subtract(at[c]!, at[a]!));
    for (const one of [a, b, c]) facing[one] = add(facing[one]!, out);
  }

  const patch = newPatch("hand", "skin", true);
  const known = new Map<string, number>();
  for (const [one, [x, y]] of faces) {
    const key = `${one} ${x} ${y}`;
    let number = known.get(key);
    if (number === undefined) {
      known.set(key, (number = patch.at.length));
      patch.at.push(at[one]!);
      patch.facing.push(unit(facing[one]!));
      patch.spot.push(onSheet(REGIONS.hand, x / HAND_PICTURE[0], y / HAND_PICTURE[1]));
      patch.metres.push([x, y]);
      patch.hold.push(fingers(at[one]!, owner[one]));
    }
    patch.index.push(number);
  }
  return patch;
}
