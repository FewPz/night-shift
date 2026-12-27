// How long wet hair falls: along the skull, straight down where it leaves it, and over whatever it meets on its way.
import { add, cross, dot, scale, subtract, unit, type Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { noise, step } from "../../noise";
import type { Hold } from "../bones";
import { onSheet, type Patch, type Region } from "../patch";
import { FACING, SKULL } from "./body";
import { type Ground, together } from "./lying";

const UP = unit(cross([1, 0, 0], FACING));
/** The middle of the skull that hair grows on. */
const CROWN: Vec3 = add(add(SKULL, UP, 0.022), FACING, -0.012);
const RAD = Math.PI / 180;

/** From the crown down, and around the head from the face over the right ear, both in degrees. */
const direction = (down: number, around: number): Vec3 => {
  const [a, b] = [down * RAD, around * RAD];
  return add(add(scale(UP, Math.cos(a)), FACING, Math.sin(a) * Math.cos(b)), [1, 0, 0], Math.sin(a) * Math.sin(b));
};

/** Metres between two points of a strand. */
const LINK = 0.01;
/** How far it stays away from what it lies on. */
const AWAY = 0.0016;
/** How much of its direction it keeps from one point to the next. */
const STIFF = 0.7;

export interface Fall {
  root: readonly [down: number, around: number];
  long: number;
  /** So many degrees beside the shortest way down. */
  side: number;
  /** For how many metres it still keeps to skin that leans away from it. */
  sticks: number;
  /** How much it is drawn backwards as long as it lies on something. */
  back: number;
  /** What it goes over instead of creeping below it: the collar, or also the skin around the screen. */
  over?: "gown" | "all";
  seed: number;
}

export interface Strand {
  points: Vec3[];
  /** Away from the head, or from what it lies on. */
  facing: Vec3[];
  /** What it lies on, where it does. */
  lies: (Hold | undefined)[];
}

const onHead = (hold: Hold) => hold.reduce((sum, [bone, share]) => sum + (bone === "head" || bone === "neck" ? share : 0), 0) > 0.5;
const COVERS: Record<NonNullable<Fall["over"]>, (hold: Hold) => boolean> = { gown: (hold) => !hold.some(([bone]) => bone === "head"), all: () => true };
/** How far below a strand it looks for what is above. */
const LOW = 0.004;

export function fall(ground: Ground, { root: [down, around], long, side, sticks, back, over, seed }: Fall): Strand {
  const out = direction(down, around);
  const root = ground.outermost(CROWN, out, 0.16, onHead);
  if (!root) throw new Error("hair needs a head to grow on");
  const along = direction(down + 90, around);
  let way = unit(add(scale(along, Math.cos(side * RAD)), cross(out, along), Math.sin(side * RAD)));
  let left = sticks;
  const strand: Strand = { points: [add(add(CROWN, out, root.far), root.facing, AWAY)], facing: [root.facing], lies: [root.hold] };
  for (let i = 1; i <= Math.round(long / LINK); i++) {
    const [before, facing] = [strand.points.at(-1)!, strand.facing.at(-1)!];
    const lying = strand.lies.at(-1) !== undefined;
    const [aside, ahead] = [0, 5].map((row) => 0.5 * (noise(i * 0.11, row, seed) - 0.5)) as [number, number];
    const weight: Vec3 = [aside, -1, ahead + (lying ? back : 0)];
    way = unit(add(scale(way, STIFF), lying ? add(weight, facing, -dot(weight, facing)) : weight, 1 - STIFF));
    let at = add(before, way, LINK);
    const under = ground.nearest(at, 0.012);
    const keeps = lying && under !== undefined && (under.facing[1] > -0.12 || (left -= LINK) > 0);
    const touches = under !== undefined && (under.far < AWAY || keeps);
    if (touches) at = add(at, under.facing, AWAY - under.far);
    const above = touches && over ? ground.outermost(add(at, under.facing, -LOW), under.facing, LOW + 0.035, COVERS[over]) : undefined;
    if (above && above.far > LOW) at = add(at, under!.facing, above.far - LOW + AWAY);
    way = unit(subtract(at, before));
    strand.points.push(at);
    strand.lies.push(touches ? under.hold : undefined);
    // In the air it is seen as a part of the whole head of hair.
    strand.facing.push(touches ? under.facing : unit(add(scale(facing, 0.6), unit([at[0] - CROWN[0], 0, at[2] - CROWN[2] - 0.02]), 0.4)));
  }
  taut(strand);
  return strand;
}

/** Draws a strand straight where it would have to make a step up, over the edge of a collar for example, and takes the corners out of it. */
function taut({ points, facing, lies }: Strand): void {
  for (let turn = 0; turn < 6; turn++) {
    for (let i = 1; i < points.length - 1; i++) {
      const off = subtract(scale(add(points[i - 1]!, points[i + 1]!), 0.5), points[i]!);
      const lift = lies[i] ? dot(off, facing[i]!) : 0;
      points[i] = add(add(points[i]!, facing[i]!, Math.max(0, lift)), add(off, facing[i]!, -dot(off, facing[i]!)), 0.5);
    }
  }
}

/** Which bones a strand follows where it hangs free: `hairBack1` and `hairBack2`, for example. */
export type Part = "Back" | "Right" | "Left" | "Front";
/** At which heights a strand goes over from the head to the first bone, and from the first to the second. */
const BENDS: Record<Part, readonly [number, number]> = { Back: [1.6, 1.455], Right: [1.585, 1.44], Left: [1.585, 1.44], Front: [1.635, 1.49] };
function swinging(part: Part, at: Vec3): Hold {
  const [first, second] = BENDS[part];
  const own = step(first + 0.03, first - 0.05, at[1]);
  const low = step(second + 0.07, second - 0.07, at[1]);
  return [["head", 1 - own], [`hair${part}1`, own * (1 - low)], [`hair${part}2`, own * low]];
}
/** Wet hair is stuck to what it lies on, and moves with it. So many points before it comes loose it begins to swing. */
const LOOSENS = 4;
function holds({ points, lies }: Strand, part: Part): Hold[] {
  const own = points.map((at, i) => lies[i] ?? swinging(part, at));
  return own.map((_, i) => {
    const near = own.slice(Math.max(0, i - LOOSENS), i + LOOSENS + 1);
    return together(near.map((one) => [one, 1 / near.length]));
  });
}

export interface Ribbon {
  part: Part;
  /** Half its width in metres at its root, where it is widest, and at its tip. */
  wide: readonly [number, number, number];
  /** How far it runs beside its strand, at its root and at its tip. */
  aside: readonly [root: number, tip: number];
  /** Which part of the strand it covers, from 0 to 1. */
  from: number;
  to: number;
  /** The piece of the region with its picture. */
  strip: readonly [from: number, wide: number];
  /** How far it is turned around itself where it hangs free, in turns. */
  turned: number;
  /** Two columns bend across, one is flat. */
  columns: 1 | 2;
  rows: number;
}

/** A quarter of a turn is worth so many metres of a straight strand, when its rows are shared out. */
const BEND = 0.09;
/** Where on a strand the rows of a ribbon are, from its root to its tip: closer to each other where it bends. */
function rowsAlong(points: readonly Vec3[], from: number, to: number, rows: number): number[] {
  const last = points.length - 1;
  const cost = [0];
  for (let i = 1; i <= last; i++) {
    const [a, b, c] = [points[Math.max(0, i - 2)]!, points[i]!, points[Math.min(last, i + 2)]!];
    const turn = Math.acos(Math.min(1, Math.max(-1, dot(unit(subtract(b, a)), unit(subtract(c, b))))));
    const inside = i / last > from && i / last <= to;
    cost.push(cost[i - 1]! + (inside ? LINK + (BEND * turn) / 2 / Math.PI : 0));
  }
  return Array.from({ length: rows + 1 }, (_, row) => {
    if (row === 0 || row === rows) return row === 0 ? from : to;
    const wanted = (row / rows) * cost[last]!;
    const i = Math.max(1, cost.findIndex((value) => value >= wanted));
    const share = (wanted - cost[i - 1]!) / Math.max(1e-9, cost[i]! - cost[i - 1]!);
    return Math.min(to, Math.max(from, (i - 1 + share) / last));
  });
}

/** Cuts a ribbon of hair along a strand. */
export function ribbon(patch: Patch, ground: Ground, strand: Strand, region: Region, { part, wide, aside, from, to, strip, turned, columns, rows }: Ribbon): void {
  const { points, facing, lies } = strand;
  const hold = holds(strand, part);
  const last = points.length - 1;
  const read = (list: readonly Vec3[], t: number): Vec3 => {
    const at = Math.min(last - 1e-6, Math.max(0, t * last));
    const [a, b] = [list[Math.floor(at)]!, list[Math.floor(at) + 1]!];
    return add(a, subtract(b, a), at % 1);
  };
  const lines = rowsAlong(points, from, to, rows).map((t) => {
    const v = (t - from) / (to - from);
    const way = unit(subtract(read(points, Math.min(1, t + 0.03)), read(points, Math.max(0, t - 0.03))));
    const outwards = read(facing, t);
    const out = unit(add(outwards, way, -dot(outwards, way)));
    const across = cross(way, out);
    const nearest = Math.round(t * last);
    return { v, outwards, out, across, lying: lies[nearest] !== undefined, hold: hold[nearest]!, middle: add(read(points, t), across, aside[0] + (aside[1] - aside[0]) * step(0, 1, v)) };
  });
  // Neither its rows nor what is between them may cut into anything.
  for (let turn = 0; turn < 2; turn++) {
    for (let i = 1; i < lines.length; i++) {
      const [a, b] = [lines[i - 1]!, lines[i]!];
      const rest = ground.nearest(scale(add(a.middle, b.middle), 0.5), 0.008);
      if (rest && rest.far < AWAY) for (const one of [a, b]) one.middle = add(one.middle, rest.facing, AWAY - rest.far);
    }
    for (const one of lines) {
      const rest = ground.nearest(one.middle, 0.008);
      if (rest && rest.far < AWAY) one.middle = add(one.middle, rest.facing, AWAY - rest.far);
    }
  }
  const first = patch.at.length;
  for (const { v, outwards, out, across, lying, hold: follows, middle } of lines) {
    const angle = lying ? 0 : turned * 2 * Math.PI * step(0, 0.4, v);
    const flat = add(scale(across, Math.cos(angle)), out, Math.sin(angle));
    const up = add(scale(out, Math.cos(angle)), across, -Math.sin(angle));
    const half = v < 0.35 ? wide[0] + (wide[1] - wide[0]) * step(0, 0.35, v) : wide[1] + (wide[2] - wide[1]) * ((v - 0.35) / 0.65) ** 1.35;
    for (let k = 0; k <= columns; k++) {
      const u = k / columns;
      const corner = add(add(middle, flat, (u * 2 - 1) * half), up, columns === 2 && k === 1 ? half * 0.45 : 0);
      const under = ground.nearest(corner, 0.006);
      patch.at.push(under && under.far < AWAY / 2 ? add(corner, under.facing, AWAY / 2 - under.far) : corner);
      // A head of hair is lit as a whole. Every ribbon for itself would look like a strip of paper.
      patch.facing.push(unit(add(add(outwards, up, 0.35), flat, (u * 2 - 1) * 0.4)));
      patch.spot.push(onSheet(region, strip[0] + strip[1] * u, v));
      patch.metres.push([0, 0]);
      patch.hold.push(follows);
    }
  }
  const across = columns + 1;
  for (let row = 0; row < rows; row++) {
    for (let k = 0; k < columns; k++) {
      const [a, b, c, d] = [0, 1, across, across + 1].map((more) => first + row * across + k + more) as [number, number, number, number];
      patch.index.push(a, b, c, b, d, c);
    }
  }
}
