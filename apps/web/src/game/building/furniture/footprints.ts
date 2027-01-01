import { FIXTURES, type FixtureKind, type Footprint, type Shape } from "@night-shift/shared/map";
import { type Corner, MeshWriter, type Placement, type Vec2, type Vec3 } from "../mesh";
import type { Finish } from "../finishes";
import { luckOf, MODELS, type Spec } from "./index";

// What of a model is in the way of somebody who walks: the outline of its table, and of each of
// its chairs. `bun run footprints` writes that down for the physics, which knows no models.

/** Whatever leaves much of its box free. The others are about as large as theirs. */
const SHAPED = [
  "cafeTable", "redTable", "studyDesk", "meetingTable", "darkTable", "barTable", "lectureDesk", "pcRow", "officeDesk", "creativeTable", "podTable", "podTableBright", "projectTable",
  "noticeStand", "tvStand", "multiGym", "powerRack",
] as const satisfies readonly FixtureKind[];
/** What is not higher than this can be stepped on, and is in nobody's way. */
const LOW = 0.25;
/** Nobody climbs onto what is as high as this, so nothing that is in the way is lower. */
const CLIMB = 0.6;
const HEAD = 1.75;
/** A piece that sticks out of another one by less than this is left out. */
const SLACK = 0.03;
/** An outline that leaves less than this of its corners free is a rectangle. */
const ROUND = 0.015;
const SIDES = 24;

/** Tells the pieces of a model apart: everything that is placed by itself is one, and the rest is another. */
class Pieces extends MeshWriter {
  private depth = 0;
  private piece = 0;
  private count = 0;
  private readonly owners: number[] = [];

  override within(placement: Placement, write: () => void): void {
    if (this.depth++ === 0) this.piece = ++this.count;
    super.within(placement, write);
    if (--this.depth === 0) this.piece = 0;
  }

  override shape(finish: Finish, corners: readonly Corner[], triangles: readonly number[], chart?: number): void {
    for (const _ of corners) this.owners.push(this.piece);
    super.shape(finish, corners, triangles, chart);
  }

  points(): Vec3[][] {
    const { position } = this.done()[0]!;
    if (position.length !== this.owners.length * 3) throw new Error("a part of a model belongs to no piece");
    const pieces: Vec3[][] = [];
    this.owners.forEach((piece, i) => (pieces[piece] ??= []).push([position[i * 3]!, position[i * 3 + 1]!, position[i * 3 + 2]!]));
    return pieces.filter(Boolean);
  }
}

const millimetres = (value: number) => Math.round(value * 1000) / 1000 || 0;

/** The smallest outline with so many sides, each in a direction of its own, that everything fits into. */
function outline(points: readonly Vec3[]): Vec2[] {
  const sides = Array.from({ length: SIDES }, (_, i) => {
    const angle = (i / SIDES) * 2 * Math.PI;
    const [x, z] = [Math.cos(angle), Math.sin(angle)];
    return { x, z, far: Math.max(...points.map((point) => point[0] * x + point[2] * z)) };
  });
  const turn = Math.sin((2 * Math.PI) / SIDES);
  const corners = sides.map((a, i): Vec2 => {
    const b = sides[(i + 1) % SIDES]!;
    return [millimetres((a.far * b.z - b.far * a.z) / turn), millimetres((b.far * a.x - a.far * b.x) / turn)];
  });
  const [xs, zs] = [0, 1].map((k) => corners.map((corner) => corner[k]!)) as [number[], number[]];
  const [west, east, north, south] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const all: Vec2[] = [[east, north], [east, south], [west, south], [west, north]];
  if (all.every((corner) => outside(corners, corner) < ROUND)) return all;
  return corners.filter(([x, z], i) => Math.hypot(x - corners.at(i - 1)![0], z - corners.at(i - 1)![1]) > 0.004);
}

/** What of an outline lies within the box of its fixture. The map counts on nothing being in the way outside of it. */
function within(corners: readonly Vec2[], [w, , d]: readonly [number, number, number]): Vec2[] {
  let left = [...corners];
  for (const [axis, sign, far] of [[0, 1, w / 2], [0, -1, w / 2], [1, 1, d / 2], [1, -1, d / 2]] as const) {
    left = left.flatMap((b, i) => {
      const a = left.at(i - 1)!;
      const [from, to] = [a[axis] * sign - far, b[axis] * sign - far];
      const kept = to <= 0 ? [b] : [];
      if (from <= 0 === to <= 0) return kept;
      const share = from / (from - to);
      return [[millimetres(a[0] + (b[0] - a[0]) * share), millimetres(a[1] + (b[1] - a[1]) * share)] as const, ...kept];
    });
  }
  return left.filter(([x, z], i) => Math.hypot(x - left.at(i - 1)![0], z - left.at(i - 1)![1]) > 0.004);
}
/** Less than this is left of a piece that lies outside. */
const SLIVER = 0.03;
const isSliver = (corners: readonly Vec2[]) => corners.length < 3 || [0, 1].some((k) => Math.max(...corners.map((corner) => corner[k]!)) - Math.min(...corners.map((corner) => corner[k]!)) < SLIVER);

/** How far a point is outside of an outline. Inside it is less than nothing. */
const outside = (corners: readonly Vec2[], [x, z]: Vec2): number =>
  Math.max(...corners.map(([ax, az], i) => {
    const [bx, bz] = corners[(i + 1) % corners.length]!;
    // Two corners may be at the same place, and no side is between them.
    const length = Math.hypot(bx - ax, bz - az);
    return length < 0.001 ? Number.NEGATIVE_INFINITY : ((x - ax) * (bz - az) - (z - az) * (bx - ax)) / length;
  }));

function partsOf(build: Spec["build"], kind: FixtureKind, variant: number): Footprint[] {
  const mesh = new Pieces();
  mesh.thing(0, () => build(mesh, luckOf(kind, variant), variant));
  const all = mesh.points().flatMap((points): Footprint[] => {
    const inTheWay = points.filter(([, y]) => y < HEAD);
    const top = Math.max(...inTheWay.map(([, y]) => y));
    if (top < LOW) return [];
    const corners = within(outline(inTheWay), FIXTURES[kind].size);
    return isSliver(corners) ? [] : [{ top: millimetres(Math.min(FIXTURES[kind].size[1], Math.max(CLIMB, top))), corners }];
  });
  // What lies on a table is not in the way by itself.
  return all.filter((part, i) => !all.some((other, j) => i !== j && other.top >= part.top - 0.5 && isWithin(part, other) && !(isWithin(other, part) && j > i)));
}
const isWithin = (part: Footprint, other: Footprint) => part.corners.every((corner) => outside(other.corners, corner) < SLACK);

/** What of these models is in the way of somebody who walks. */
export function footprints(): Partial<Record<FixtureKind, Shape>> {
  return Object.fromEntries(SHAPED.map((kind): [FixtureKind, Shape] => {
    const { variants: count = 1, build, odd = [] } = MODELS[kind]!;
    const variants = Array.from({ length: count }, (_, variant) => partsOf(build, kind, variant));
    const others = odd.map((other) => ({ at: other.at, parts: partsOf(other.build, kind, 0) }));
    return [kind, { variants, ...(others.length > 0 && { odd: others }) }];
  }));
}
