import type { Opening } from "@night-shift/shared/map";
import { type Finish, FINISHES, PARTS } from "./finishes";
import { GLASS } from "./glass";
import { leaning, type MeshWriter, type Placement, standing, steps, type Vec2, type Vec3 } from "./mesh";
import { hangingCable, plate, rubble } from "./ruin";
import { box, cylinder, tube } from "./shapes";
import { sign } from "./signs";
import { randomFrom, SHUT } from "./spaces";

// Doors and windows. They are modelled around the middle of their opening, at floor level.

/** What is inside of a wall. */
const CORE: Finish = { layer: "concrete", color: "#4a4742", rough: 1.3 };
const CORE_BACK: Finish = { layer: "linen", color: "#8f8674", rough: 1.2 };
const PLANK: Finish = { layer: "plank", color: "#6d5238", rough: 1.3 };
const BLUE_STEEL: Finish = { layer: "paintedMetal", color: "#2f63ad", rough: 0.9 };
const FRAME_COLORS = ["#b3271f", "#2456a6", "#d3a62c"].map((color): Finish => ({ layer: "paint", color, rough: 0.9 }));

export interface OpeningOptions {
  mesh: MeshWriter;
  hole: Opening;
  shape: { bottom: number; top: number; free: number };
  thick: number;
  wall: { near: Finish; far: Finish };
  /** Where it stands when its front looks south or east (1), or the other way. */
  at: (facing: 1 | -1) => Placement;
  room: (facing: 1 | -1) => number;
  isPublic: (room: number) => boolean;
}

interface Local {
  mesh: MeshWriter;
  hole: Opening;
  w: number;
  bottom: number;
  top: number;
  thick: number;
  wall: Finish;
  /** The side where the name of the room belongs: 1 is the front. */
  outside: 1 | -1;
  random: () => number;
}

export function opening(options: OpeningOptions): void {
  const { mesh, hole, shape, thick, wall, at, room, isPublic } = options;
  const front = hole.swing ?? 1;
  const back = front > 0 ? -1 : 1;
  const placement = at(front);
  const outside = isPublic(room(front)) && !isPublic(room(back)) ? 1 : -1;
  const local: Local = {
    mesh, hole, thick, w: hole.w, bottom: shape.bottom, top: shape.top, outside,
    wall: front > 0 ? wall.far : wall.near,
    random: randomFrom(Math.round(placement.at[0] * 37 + placement.at[2] * 101 + placement.at[1] * 13)),
  };
  mesh.thing(room(front) === SHUT ? room(back) : room(front), () => mesh.within(placement, () => BUILDERS[hole.kind](local)));
}

const BUILDERS: Record<Opening["kind"], (local: Local) => void> = {
  glassDoor, steelDoor, woodDoor, autoDoor, doorway, niche, shutDoor, crawl, tallWindow, colorWindow,
  window: glazing, wideWindow: glazing, shopWindow: glazing, galleryWindow: glazing, clerestory: glazing,
};

/** The cut through the wall itself, in the colour of the wall. */
function reveal({ mesh, w, bottom, top, thick, wall }: Local, finish: Finish = wall): void {
  const [x, z] = [w / 2, thick / 2];
  const across = [0, thick];
  const up = steps(top - bottom, 0.7);
  mesh.grid(finish, [-x, bottom, -z], [[0, 0, 1], [0, 1, 0], [1, 0, 0]], across, up);
  mesh.grid(finish, [x, bottom, -z], [[0, 0, 1], [0, 1, 0], [-1, 0, 0]], across, up);
  mesh.grid(finish, [-x, top, -z], [[1, 0, 0], [0, 0, 1], [0, -1, 0]], steps(w, 0.7), across);
  if (bottom > 0) mesh.grid(finish, [-x, bottom, -z], [[1, 0, 0], [0, 0, 1], [0, 1, 0]], steps(w, 0.7), across);
}

/** Two posts and a head. */
function frame({ mesh, w }: Local, finish: Finish, bottom: number, top: number, depth: number, size: number, soft = 0.004): void {
  for (const way of [-1, 1]) {
    const x = way * (w / 2 - size / 2);
    box(mesh, finish, [x - size / 2, bottom, -depth / 2], [x + size / 2, top, depth / 2], { soft, step: 0.7 });
  }
  box(mesh, finish, [-w / 2 + size, top - size, -depth / 2], [w / 2 - size, top, depth / 2], { soft, step: 0.7 });
}

/** The leaves of a door, hung on both sides or only on the left, and how far they stand open. */
function leaves(local: Local, count: number, frameSize: number, draw: (width: number, hand: 1 | -1) => void): void {
  const { mesh, w, thick, random } = local;
  const width = (w - 2 * frameSize) / count - 0.004;
  for (let i = 0; i < count; i++) {
    const hand = i === 0 ? 1 : -1;
    // Doors rarely stand open at exactly the same angle.
    const angle = 84 + random() * 9;
    const hinge: Vec3 = [-hand * (w / 2 - frameSize), 0.008, thick / 2 - 0.02];
    mesh.within(standing(hinge, -hand * angle), () => draw(width, hand));
  }
}

/** Aluminium door with large panes, a second pane above it and the name of the room. */
function glassDoor(local: Local): void {
  const { mesh, w, top } = local;
  const finish = PARTS.aluminium;
  const size = 0.055;
  const depth = 0.1;
  const clear = 2.3;
  reveal(local);
  frame(local, finish, 0, top, depth, size);
  box(mesh, finish, [-w / 2 + size, clear, -depth / 2], [w / 2 - size, clear + 0.06, depth / 2], { soft: 0.004, step: 0.7 });
  mesh.pane(GLASS.door, [-w / 2 + size, clear + 0.06, 0], [w - 2 * size, 0, 0], [0, top - clear - 0.06 - size, 0]);

  leaves(local, w >= 1.4 ? 2 : 1, size, (width, hand) => {
    const stile = 0.075;
    const [low, high] = [0.19, clear - 0.02];
    const at = (x0: number, x1: number): [number, number] => (hand > 0 ? [x0, x1] : [-x1, -x0]);
    const bar = (x0: number, x1: number, y0: number, y1: number) => {
      const [a, b] = at(x0, x1);
      box(mesh, finish, [a, y0, -0.022], [b, y1, 0.022], { soft: 0.004, step: 0.7 });
    };
    bar(0, stile, 0, high);
    bar(width - stile, width, 0, high);
    bar(stile, width - stile, 0, low);
    bar(stile, width - stile, high - 0.085, high);
    const [a, b] = at(stile, width - stile);
    mesh.pane(GLASS.door, [a, low, 0], [b - a, 0, 0], [0, high - 0.085 - low, 0]);
    // Pull handles on both faces.
    const x = hand * (width - stile / 2);
    for (const way of [-1, 1]) {
      const z = way * 0.062;
      tube(mesh, PARTS.steel, [[x, 0.86, way * 0.02], [x, 0.86, z], [x, 1.26, z], [x, 1.26, way * 0.02]], 0.011);
    }
    cylinder(mesh, PARTS.steel, [x, 0.7, 0], 0.014, 0.03, 10);
    // The arm that closes it.
    const [c, d] = at(0.1, 0.34);
    box(mesh, PARTS.greySteel, [c, high - 0.075, 0.022], [d, high - 0.02, 0.07], { soft: 0.006 });
  });

  nameOf(local, (clear + 0.06 + top - size) / 2);
}

/** The name of the room, above its door. */
function nameOf({ mesh, w, hole, outside }: Local, y: number): void {
  if (!hole.label) return;
  const width = Math.min(w - 0.25, 1.35);
  mesh.within(standing([0, 0, 0], outside > 0 ? 0 : 180), () => {
    sign(mesh, hole.label!.join("|"), [width, width * 0.24], { y, out: 0.052, thick: 0.006, edge: PARTS.whitePlastic });
  });
}

/** Painted steel door with a small window. */
function steelDoor(local: Local): void {
  const { mesh, w, top } = local;
  const size = 0.05;
  reveal(local);
  frame(local, PARTS.greySteel, 0, top, 0.16, size, 0.006);
  leaves(local, w >= 1.4 ? 2 : 1, size, (width, hand) => {
    const [a, b] = hand > 0 ? [0, width] : [-width, 0];
    steelLeaf(mesh, a, b, top - size - 0.012, hand);
  });
}

export function steelLeaf(mesh: MeshWriter, a: number, b: number, height: number, hand: 1 | -1): void {
  const finish = PARTS.greySteel;
  box(mesh, finish, [a, 0, -0.022], [b, height, 0.022], { soft: 0.004, step: 0.6 });
  const grip = hand > 0 ? b - 0.07 : a + 0.07;
  const middle = grip - hand * 0.16;
  for (const way of [-1, 1]) {
    const z = way * 0.022;
    const near = (depth: number): [number, number] => (way > 0 ? [z, z + depth] : [z - depth, z]);
    // Narrow pane with a steel bead around it.
    const [z0, z1] = near(0.006);
    box(mesh, finish, [middle - 0.075, 1.3, z0], [middle + 0.075, 1.86, z1], { soft: 0.003 });
    const [z2, z3] = near(0.0075);
    box(mesh, PARTS.darkGlass, [middle - 0.055, 1.32, z2], [middle + 0.055, 1.84, z3]);
    const [p0, p1] = near(0.004);
    box(mesh, PARTS.steel, [grip - 0.024, 0.9, p0], [grip + 0.024, 1.12, p1], { soft: 0.002 });
    tube(mesh, PARTS.steel, [[grip, 1.05, z], [grip, 1.05, z + way * 0.05], [grip - hand * 0.12, 1.045, z + way * 0.052]], 0.009);
    box(mesh, PARTS.steel, [a + 0.02, 0.02, p0], [b - 0.02, 0.24, p1], { soft: 0.002 });
  }
  for (const y of [0.2, 1.05, height - 0.25]) {
    cylinder(mesh, PARTS.steel, [hand > 0 ? a : b, y, 0.026], 0.009, 0.1, 8);
  }
}

/** The door of a room that is locked for good, below a pane that lets nothing be seen. Somebody has nailed boards across the worst of them. */
function shutDoor(local: Local): void {
  const { mesh, w, top, outside, random } = local;
  const [size, clear, depth] = [0.05, 2.3, 0.16];
  reveal(local);
  frame(local, PARTS.greySteel, 0, top, depth, size, 0.006);
  box(mesh, PARTS.greySteel, [-w / 2 + size, clear, -depth / 2], [w / 2 - size, clear + 0.05, depth / 2], { soft: 0.005, step: 0.7 });
  box(mesh, PARTS.darkGlass, [-w / 2 + size, clear + 0.05, -0.01], [w / 2 - size, top - size, 0.01], { step: 0.6 });
  const count = w >= 1.4 ? 2 : 1;
  const width = (w - 2 * size) / count;
  for (let i = 0; i < count; i++) {
    const from = -w / 2 + size + i * width;
    mesh.within(standing([0, 0.008, 0]), () => steelLeaf(mesh, from + 0.002, from + width - 0.002, clear - 0.012, i === 0 ? 1 : -1));
  }
  nameOf(local, (clear + 0.05 + top - size) / 2);
  if (random() > 0.4) return;
  mesh.within(standing([0, 0, 0], outside > 0 ? 0 : 180), () => {
    for (const [y, lean] of [[0.72, 7], [1.5, -9]] as const) {
      mesh.within(leaning([0, y, depth / 2 + 0.014], 0, 0, lean), () => {
        box(mesh, PLANK, [-w / 2 - 0.12, -0.06, 0], [w / 2 + 0.1, 0.06, 0.022], { soft: 0.003, step: 0.5 });
        for (const x of [-w / 2 - 0.06, -w / 2 - 0.02, w / 2 + 0.02, w / 2 + 0.05]) box(mesh, PARTS.steel, [x - 0.004, -0.004, 0.022], [x + 0.004, 0.004, 0.0245]);
      });
    }
  });
}

/** Doors of the auditorium: orange wood with a padded panel. */
function woodDoor(local: Local): void {
  const { mesh, top } = local;
  const size = 0.09;
  frame(local, PARTS.orangeWood, 0, top, local.thick + 0.05, size, 0.008);
  leaves(local, 2, size, (width, hand) => {
    const [a, b] = hand > 0 ? [0, width] : [-width, 0];
    const height = top - size - 0.012;
    box(mesh, PARTS.orangeWood, [a, 0, -0.024], [b, height, 0.024], { soft: 0.005, step: 0.6 });
    const grip = hand > 0 ? b - 0.07 : a + 0.07;
    for (const way of [-1, 1]) {
      const [z0, z1] = way > 0 ? [0.024, 0.034] : [-0.034, -0.024];
      box(mesh, PARTS.beigePanel, [a + 0.14, 0.3, z0], [b - 0.14, height - 0.2, z1], { soft: 0.006, step: 0.6 });
      const z = way * 0.07;
      tube(mesh, PARTS.steel, [[grip, 0.8, way * 0.02], [grip, 0.8, z], [grip, 1.35, z], [grip, 1.35, way * 0.02]], 0.013);
    }
  });
}

/** The black portal of the main entrance. Its glass leaves are a thing of their own. */
function autoDoor(local: Local): void {
  const { mesh, w, top, thick } = local;
  reveal(local, FINISHES.blackStone);
  frame(local, PARTS.blackSteel, 0, top, thick + 0.04, 0.05, 0.005);
  box(mesh, PARTS.blackSteel, [-w / 2 + 0.05, top - 0.2, -0.1], [w / 2 - 0.05, top - 0.05, 0.1], { soft: 0.008 });
  for (const way of [-1, 1]) {
    // Motion sensor.
    box(mesh, PARTS.blackPlastic, [-0.13, top - 0.17, way * 0.1 - 0.02], [0.13, top - 0.1, way * 0.1 + 0.03], { soft: 0.012 });
  }
}

/** An opening without a door, lined with a painted frame. */
function doorway(local: Local): void {
  const { top, thick } = local;
  frame(local, PARTS.greySteel, 0, top, thick + 0.03, 0.045, 0.005);
}

function niche(local: Local): void {
  reveal(local);
}

/** Somebody broke through both sides of the wall here, just wide enough to crawl through. */
function crawl(local: Local): void {
  const { mesh, w, top, thick, wall, random } = local;
  reveal(local, CORE);
  // Steel posts carried the boards. One of them was cut off, and hangs from above.
  for (const [x, low] of [[-w / 2 + 0.012, 0], [w * 0.17, top - 0.16]] as const) {
    for (const side of [0, 0.034]) box(mesh, PARTS.greySteel, [x + side, low, -thick / 2 + 0.03], [x + side + 0.003, top, thick / 2 - 0.03], { step: 0.5 });
    box(mesh, PARTS.greySteel, [x, low, -thick / 2 + 0.03], [x + 0.037, top, -thick / 2 + 0.033], { step: 0.5 });
  }
  for (const way of [-1, 1] as const) {
    // What is left of the boards around it, broken off in pieces.
    mesh.within(standing([0, 0, 0], way > 0 ? 0 : 180), () => {
      const around = 2 * top + w;
      const edge = (distance: number): { at: Vec2; out: Vec2 } => {
        if (distance < top) return { at: [-w / 2, distance], out: [-1, 0] };
        if (distance < top + w) return { at: [-w / 2 + distance - top, top], out: [0, 1] };
        return { at: [w / 2, around - distance], out: [1, 0] };
      };
      for (let at = 0; at < around - 0.06; ) {
        const length = Math.min(0.08 + random() * 0.17, around - at);
        const [a, b] = [edge(at + 0.003), edge(at + length - 0.003)];
        const point = ({ at: [x, y], out: [ox, oy] }: { at: Vec2; out: Vec2 }, outwards: number): Vec3 => [x + ox * outwards, Math.max(0.004, y + oy * outwards), thick / 2 + 0.001];
        const inside = () => -0.015 - random() ** 2 * 0.11;
        if (random() < 0.86) {
          const middle = edge(at + length * (0.3 + random() * 0.4));
          plate(mesh, [point(a, 0.03 + random() * 0.05), point(b, 0.03 + random() * 0.05), point(b, inside()), point(middle, inside() - 0.02), point(a, inside())], [0, 0, 1], 0.011, [CORE_BACK, wall]);
        }
        at += length;
      }
    });
    rubble(mesh, random, [(random() - 0.5) * 0.2, 0, way * (thick / 2 + 0.34)], 0.52, 22, 0.24);
  }
  for (const x of [-0.24, -0.2, 0.3]) hangingCable(mesh, PARTS.rubber, [x, top, (random() - 0.5) * 0.06], 0.16 + random() * 0.4, random);
}

/** From the floor nearly to the ceiling, with a railing in front of it. */
function tallWindow(local: Local): void {
  const { mesh, w, thick, outside } = local;
  glazing(local);
  mesh.within(standing([0, 0, 0], outside > 0 ? 180 : 0), () => {
    const z = thick / 2 + 0.05;
    for (const y of [0.42, 0.68, 0.94]) tube(mesh, BLUE_STEEL, steps(w - 0.1, 1.2).map((x): Vec3 => [x - w / 2 + 0.05, y, z]), 0.021, { sides: 8 });
    for (const x of steps(w - 0.3, 1.5)) {
      box(mesh, BLUE_STEEL, [x - w / 2 + 0.13, 0.36, z - 0.012], [x - w / 2 + 0.17, 0.96, z + 0.012], { soft: 0.003, step: 0.6 });
      for (const y of [0.42, 0.94]) box(mesh, BLUE_STEEL, [x - w / 2 + 0.135, y - 0.02, thick / 2 - 0.05], [x - w / 2 + 0.165, y + 0.02, z], { soft: 0.002 });
    }
  });
}

/** The small windows around the hall in the middle: each lies deep in the wall, in a hollow of its own colour. */
function colorWindow(local: Local): void {
  const { mesh, w, bottom, top, thick, hole } = local;
  const paint = FRAME_COLORS[Math.round(hole.at * 10) % FRAME_COLORS.length]!;
  reveal(local, paint);
  for (const way of [-1, 1]) {
    const [z0, z1] = way > 0 ? [thick / 2, thick / 2 + 0.012] : [-thick / 2 - 0.012, -thick / 2];
    for (const side of [-1, 1]) box(mesh, paint, [Math.min(side * (w / 2), side * (w / 2 + 0.045)), bottom - 0.045, z0], [Math.max(side * (w / 2), side * (w / 2 + 0.045)), top + 0.045, z1], { soft: 0.003, step: 0.6 });
    for (const y of [bottom - 0.045, top]) box(mesh, paint, [-w / 2, y, z0], [w / 2, y + 0.045, z1], { soft: 0.003, step: 0.6 });
  }
  frame(local, PARTS.aluminium, bottom, top, 0.05, 0.035);
  box(mesh, PARTS.aluminium, [-w / 2 + 0.035, bottom, -0.025], [w / 2 - 0.035, bottom + 0.035, 0.025], { soft: 0.003 });
  const middle = (bottom + top) / 2;
  box(mesh, PARTS.aluminium, [-w / 2 + 0.035, middle - 0.014, -0.02], [w / 2 - 0.035, middle + 0.014, 0.02], { soft: 0.003 });
  for (const [low, high] of [[bottom + 0.035, middle - 0.014], [middle + 0.014, top - 0.035]] as const) mesh.pane(GLASS.window, [-w / 2 + 0.035, low, 0], [w - 0.07, 0, 0], [0, high - low, 0]);
}

/** Every kind of fixed or sliding window. */
function glazing(local: Local): void {
  const { mesh, w, bottom, top, hole, outside, thick, random } = local;
  const { kind } = hole;
  const finish = kind === "shopWindow" ? PARTS.aluminium : PARTS.whiteFrame;
  const size = 0.05;
  const depth = 0.09;
  const height = top - bottom;
  reveal(local);
  frame(local, finish, bottom, top, depth, size);
  box(mesh, finish, [-w / 2 + size, bottom, -depth / 2], [w / 2 - size, bottom + size, depth / 2], { soft: 0.004, step: 0.7 });
  if (bottom > 0.2 && kind !== "clerestory") {
    // A sill that collects dust.
    box(mesh, PARTS.whiteFrame, [-w / 2 - 0.04, bottom - 0.03, -thick / 2 - 0.03], [w / 2 + 0.04, bottom + 0.004, thick / 2 + 0.03], { soft: 0.006, step: 0.7 });
  }
  const lites = Math.max(1, Math.round(w / (kind === "clerestory" ? 1.5 : 1.15)));
  const step = (w - size) / lites;
  const transom = height > 1.8 && kind !== "shopWindow" ? bottom + height * (kind === "galleryWindow" ? 0.48 : 0.7) : undefined;
  for (let i = 0; i < lites; i++) {
    const x0 = -w / 2 + size / 2 + i * step + size / 2;
    const x1 = x0 + step - size;
    if (i > 0) box(mesh, finish, [x0 - size, bottom + size, -depth / 2 + 0.006], [x0, top - size, depth / 2 - 0.006], { soft: 0.004, step: 0.7 });
    const levels = transom ? [bottom + size, transom, top - size] : [bottom + size, top - size];
    for (let k = 1; k < levels.length; k++) {
      const [low, high] = [levels[k - 1]! + (k > 1 ? size / 2 : 0), levels[k]! - (k < levels.length - 1 ? size / 2 : 0)];
      // Sliding panes sit one behind the other.
      const z = k === 1 && kind !== "shopWindow" && i % 2 === 1 ? 0.018 : -0.012;
      mesh.pane(GLASS.window, [x0, low, z], [x1 - x0, 0, 0], [0, high - low, 0]);
    }
    if (transom) box(mesh, finish, [x0, transom - size / 2, -depth / 2 + 0.01], [x1, transom + size / 2, depth / 2 - 0.01], { soft: 0.004, step: 0.7 });
    if (hole.blind) {
      const inner = -outside;
      mesh.within(standing([(x0 + x1) / 2, 0, inner * (depth / 2 + 0.035)], inner > 0 ? 0 : 180), () => venetian(mesh, step - 0.02, bottom + 0.02, top - 0.02, random));
    }
  }
}

/** Blinds with narrow slats, let down by whoever sat there last. */
function venetian(mesh: MeshWriter, w: number, bottom: number, top: number, random: () => number): void {
  const finish = PARTS.blind;
  const drop = random() < 0.55 ? 1 : 0.35 + random() * 0.6;
  const spacing = 0.046;
  const length = (top - bottom - 0.08) * drop;
  const tilt = 0.25 + random() * 0.9;
  const [dy, dz] = [Math.sin(tilt) * 0.021, Math.cos(tilt) * 0.021];
  const lean = (random() - 0.5) * (drop < 1 ? 0.05 : 0.01);
  box(mesh, PARTS.whiteFrame, [-w / 2, top - 0.05, -0.025], [w / 2, top, 0.025], { soft: 0.005 });
  const count = Math.floor(length / spacing);
  for (let i = 1; i <= count; i++) {
    const y = top - 0.06 - i * spacing;
    // The slats end up tilted a little when one cord is shorter.
    const [left, right] = [y + (lean * i) / count, y - (lean * i) / count];
    const bent = random() < 0.012 ? 0.02 : 0;
    const corners = (way: 1 | -1) =>
      ([[-w / 2, left, 1], [w / 2, right - bent, 1], [w / 2, right - bent, -1], [-w / 2, left, -1]] as const).map(([x, h, side]) => ({
        at: [x, h - dy * side, dz * side] as Vec3, normal: [0, way * Math.cos(tilt), way * Math.sin(tilt)] as Vec3, uv: [x, i * 0.05 + side * 0.02] as [number, number],
      }));
    for (const way of [1, -1] as const) mesh.shape(finish, corners(way), [0, 1, 2, 0, 2, 3]);
  }
  const end = top - 0.06 - (count + 1) * spacing;
  box(mesh, finish, [-w / 2, end - 0.012 - Math.abs(lean), -0.014], [w / 2, end + 0.004 - Math.abs(lean), 0.014], { soft: 0.004 });
  for (const x of [-w * 0.32, w * 0.32]) tube(mesh, PARTS.whitePlastic, [[x, top - 0.05, 0.022], [x, end, 0.022]], 0.0012, { sides: 4, caps: false });
}
