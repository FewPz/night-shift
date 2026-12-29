import { type Finish, FINISHES, PARTS } from "./finishes";
import type { Range } from "@night-shift/shared/map";
import { add, cross, type MeshWriter, scale, unit, type Vec2, type Vec3 } from "./mesh";
import { box, tube } from "./shapes";
import { OUTSIDE, randomFrom } from "./spaces";
import { band } from "./structure";

// What can be seen through the windows. Nobody gets there before a later phase.

const GRASS: Finish = { layer: "grass", color: "#3f4a28" };
const ROAD: Finish = { layer: "asphalt", color: "#4a4b4c" };
const PAVING: Finish = { layer: "chevron", color: "#8f8a80" };
const KERB: Finish = { layer: "screed", color: "#8c8c88" };
const FAR_WALL: Finish = { layer: "paint", color: "#5c6066" };
/** Grass that no street lamp reaches. */
const FAR_GRASS: Finish = { layer: "grass", color: "#1d2314", rough: 1.6 };
const FAR_CROWNS: Finish = { layer: "leather", color: "#10160d", rough: 2 };
const WEEDS: readonly Finish[] = ["#4c5230", "#6a6742", "#3b4427", "#7d7650"].map((color) => ({ layer: "leather", color, rough: 1.5 }));
const PALM = {
  trunk: { layer: "bark", color: "#5b554b" } satisfies Finish,
  green: { layer: "leather", color: "#36421f", rough: 1.4 } satisfies Finish,
  dead: { layer: "leather", color: "#5f5136", rough: 1.6 } satisfies Finish,
};
/** Beside the way to the front door, and where the moon throws their shadows into the hall. */
const PALMS: readonly Vec2[] = [[14.6, -3.5], [14.6, -10.5], [27.4, -3.5], [27.4, -10.5], [38.5, 13], [44.3, 3], [44.3, 32], [44.3, 50], [44.3, 58]];

/** Just below the floor of the auditorium. Two surfaces at the same height flicker. */
const LEVEL = -0.41;
/** The part around the building, where the light of the street lamps can be seen. */
const NEAR = { x: [-16, 56], z: [-14, 70] } as const;

export function buildGround(mesh: MeshWriter): void {
  const area = { minX: -50, maxX: 84, minZ: -40, maxZ: 98 };
  const up = [[1, 0, 0], [0, 0, 1], [0, 1, 0]] as const;
  const flat = (finish: Finish, [x0, x1]: Range, [z0, z1]: Range, lift: number, chart?: number) =>
    mesh.grid(finish, [x0, LEVEL + lift, z0], up, [0, x1 - x0], [0, z1 - z0], { uv: [x0, z0], ...(chart !== undefined && { chart }) });
  const [near, far] = [NEAR, area];
  const chart = mesh.chart({
    origin: [near.x[0], LEVEL, near.z[0]], u: up[0], v: up[1], normal: up[2],
    size: [near.x[1] - near.x[0], near.z[1] - near.z[0]], density: 2.4, room: OUTSIDE,
  });
  const road = [46, 54] as const;
  flat(GRASS, near.x, near.z, 0, chart);
  // The road past the building and the path to its doors.
  flat(ROAD, road, near.z, 0.02, chart);
  flat(PAVING, [17, 25], [-8, 11.4], 0.02, chart);
  mesh.thing(OUTSIDE, () => {
    flat(FAR_GRASS, [far.minX, near.x[0]], [far.minZ, far.maxZ], 0);
    flat(FAR_GRASS, [near.x[1], far.maxX], [far.minZ, far.maxZ], 0);
    for (const beyond of [[far.minZ, near.z[0]], [near.z[1], far.maxZ]] as const) {
      flat(FAR_GRASS, near.x, beyond, 0);
      flat(ROAD, road, beyond, 0.02);
    }
    for (const x of [45.85, 54]) box(mesh, KERB, [x, LEVEL, area.minZ], [x + 0.15, LEVEL + 0.12, area.maxZ], { step: 5 });
    // Steps from the doors down to the path.
    for (const [i, height] of [0.13, 0.26].entries()) box(mesh, FINISHES.granite, [17.2, LEVEL, 10.6 + i * 0.4], [25.2, LEVEL + height, 11.4], { soft: 0.006, step: 1 });
  });
  const path = [[25, 4], [31, 6.5], [36, 11], [39.5, 18], [41, 27], [42.5, 36], [46, 42]] as const;
  band(mesh, PAVING, path, 2.4, LEVEL + 0.03, 1, { chart, x: near.x, z: near.z });

  const plants = randomFrom(21);
  for (const at of PALMS) mesh.thing(OUTSIDE, () => palm(mesh, plants, at, 7.6 + plants() * 2.2));
  overgrown(mesh, plants, path);

  // Trees all around, so that nobody ever sees where the ground ends.
  const edges = [[-46, -37], [80, -37], [80, 94], [-46, 94]] as const;
  mesh.thing(OUTSIDE, () => {
    edges.forEach((from, i) => {
      treeLine(mesh, randomFrom(60 + i), from, edges[(i + 1) % 4]!, 12.5);
      treeLine(mesh, randomFrom(70 + i), nearer(from), nearer(edges[(i + 1) % 4]!), 4.6);
    });
  });

  // Other buildings of the campus. Nobody is there either.
  for (const [x0, z0, w, h, d] of [[62, -4, 16, 15, 34], [58, 48, 20, 11, 30], [-8, -36, 44, 13, 12], [48, -36, 14, 21, 14]] as const) {
    mesh.thing(OUTSIDE, () => {
      box(mesh, FAR_WALL, [x0, LEVEL, z0], [x0 + w, h, z0 + d], { step: 8, skip: ["bottom"] });
      for (let y = 1.4; y < h - 2; y += 3.4) {
        for (let z = z0 + 1.5; z < z0 + d - 2; z += 3) {
          mesh.grid(PARTS.darkGlass, [x0 - 0.02, y, z], [[0, 0, 1], [0, 1, 0], [-1, 0, 0]], [0, 2.1], [0, 1.5]);
        }
        for (let x = x0 + 1.5; x < x0 + w - 2; x += 3) {
          mesh.grid(PARTS.darkGlass, [x, y, z0 + d + 0.02], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [0, 2.1], [0, 1.5]);
        }
      }
    });
  }
}

const nearer = ([x, z]: Vec2): Vec2 => [x < 0 ? x + 3.5 : x - 3.5, z < 0 ? z + 3.5 : z - 3.5];

/** Round heads that stand side by side, each `low` to 1 high with steep sides: how high the highest of them reaches at a place. */
function heads(random: () => number, length: number, size: number, low: number): (at: number) => number {
  const all: { at: number; wide: number; high: number }[] = [];
  for (let at = -size; at < length + size; ) {
    const wide = size * (0.55 + random() ** 1.5 * 1.1);
    all.push({ at: at + wide * 0.75, wide, high: low + (1 - low) * random() });
    at += wide * (1.15 + random() * 0.45);
  }
  return (place) => all.reduce((most, { at, wide, high }) => (Math.abs(place - at) < wide ? Math.max(most, high * (0.62 + 0.38 * Math.sqrt(1 - ((place - at) / wide) ** 2))) : most), 0);
}

/**
 * The edge of a wood against the sky. At night it is a black wall, and only its outline tells that it is made of trees:
 * crowns side by side, bunches of twigs on them, and leaves that stick out everywhere.
 * Seen from the right of the way from one end to the other.
 */
function treeLine(mesh: MeshWriter, random: () => number, [x0, z0]: Vec2, [x1, z1]: Vec2, height: number): void {
  const length = Math.hypot(x1 - x0, z1 - z0);
  const [ux, uz] = [(x1 - x0) / length, (z1 - z0) / length];
  const [crowns, bunches, twigs] = [heads(random, length, height * 0.34, 0.66), heads(random, length, 1.1, 0.3), heads(random, length, 0.4, 0.2)];
  const outline = (t: number) => Math.max(height * 0.45, (height - 1.5) * crowns(t)) + 1.1 * bunches(t) + 0.4 * twigs(t);
  const at = (t: number, y: number): Vec3 => [x0 + ux * t, LEVEL + y, z0 + uz * t];
  const normal = unit([-uz, 0.35, ux]);
  const count = Math.round(length / 0.3);
  const steps = Array.from({ length: count + 1 }, (_, i) => (i / count) * length);
  const wall = steps.flatMap((t) => [0, 0.6, 1].map((share) => ({ at: at(t, outline(t) * share), normal, uv: [t, share] as Vec2 })));
  mesh.shape(FAR_CROWNS, wall, steps.slice(1).flatMap((_, i) => [0, 1].flatMap((k) => [i * 3 + k, i * 3 + 3 + k, i * 3 + 4 + k, i * 3 + k, i * 3 + 4 + k, i * 3 + 1 + k])));

  const leaves: typeof wall = [];
  for (let t = 0; t < length; t += 0.1 + random() * 0.24) {
    const slope = (outline(t + 0.25) - outline(t - 0.25)) / 0.5;
    const way = Math.atan2(1, -slope) + (random() - 0.5) * 2.2;
    const [long, wide] = [0.22 + random() * 0.38, 0.05 + random() * 0.08];
    const [along, up] = [Math.cos(way), Math.sin(way)];
    const [from, foot] = [t - along * 0.12, outline(t) - up * 0.12];
    for (const [side, far] of [[-1, 0.35], [1, 0.35], [0, 1]] as const) {
      leaves.push({ at: at(from + along * long * far - up * wide * side, foot + up * long * far + along * wide * side), normal, uv: [t, far] });
    }
  }
  mesh.shape(FAR_CROWNS, leaves, leaves.map((_, i) => i));
}

/** Nobody has cut the dead leaves of this palm, so they hang around its trunk. */
function palm(mesh: MeshWriter, random: () => number, [x, z]: Vec2, height: number): void {
  const [lean, way] = [0.2 + random() * 0.5, random() * Math.PI * 2];
  const top: Vec3 = [x + Math.cos(way) * lean, LEVEL + height, z + Math.sin(way) * lean];
  tube(mesh, PALM.trunk, [[x, LEVEL, z], [x + Math.cos(way) * lean * 0.3, LEVEL + height * 0.5, z + Math.sin(way) * lean * 0.3], top], 0.15, { sides: 8, caps: false });
  const [alive, dead] = [15, 7];
  for (let i = 0; i < alive + dead; i++) {
    const turn = i * 2.4 + random() * 0.4;
    // The youngest leaf stands upright, and the older ones sink.
    const rise = i < alive ? 1.25 - (i / alive) * 1.5 : -1.05 - random() * 0.35;
    const from = add(top, [0, 1, 0], i < alive ? 0 : -0.15 - random() * 0.5);
    frond(mesh, random, i < alive ? PALM.green : PALM.dead, from, [Math.cos(turn) * Math.cos(rise), Math.sin(rise), Math.sin(turn) * Math.cos(rise)], i < alive ? 2.3 + random() * 0.6 : 1.5 + random() * 0.7);
  }
}

/** One leaf of a palm: a rib that bends under its weight, with narrow leaflets that hang from both of its sides. */
function frond(mesh: MeshWriter, random: () => number, finish: Finish, from: Vec3, direction: Vec3, length: number): void {
  const PIECES = 7;
  const rib: Vec3[] = [from];
  let way = direction;
  for (let i = 0; i < PIECES; i++) {
    way = unit(add(way, [0, -1, 0], 0.2));
    rib.push(add(rib[i]!, way, length / PIECES));
  }
  tube(mesh, finish, rib, 0.018, { sides: 3, caps: false });
  const sideways = unit(cross(direction, [0, 1, 0.001]));
  const LEAFLETS = 16;
  for (let i = 0; i < LEAFLETS * 2; i++) {
    if (random() < 0.1) continue;
    const share = 0.14 + ((i >> 1) + random() * 0.6) / LEAFLETS * 0.84;
    const k = Math.min(PIECES - 1, Math.floor(share * PIECES));
    const along = unit(add(rib[k + 1]!, rib[k]!, -1));
    const at = add(rib[k]!, along, (share * PIECES - k) * (length / PIECES));
    const long = 0.72 * Math.sin(Math.PI * (0.16 + 0.76 * share)) * (0.75 + random() * 0.4);
    const out = unit(add(add(scale(sideways, i % 2 === 0 ? 1 : -1), along, 0.5 + random() * 0.5), [0, -1, 0], 0.2 + random() * 0.3));
    const bent = unit(add(out, [0, -1, 0], 0.7 + random() * 0.6));
    const middle = add(at, out, long * 0.5);
    const normal = unit(cross(out, along));
    const corners = [add(at, along, -0.026), add(at, along, 0.026), add(middle, along, -0.018), add(middle, along, 0.018), add(middle, bent, long * 0.5)];
    mesh.leaf(finish, corners.map((point, j) => ({ at: point, normal, uv: [j * 0.1, 0] as Vec2 })), [0, 1, 2, 1, 3, 2, 2, 3, 4]);
  }
}

/** A year without a gardener: grass stands high along the walls, comes up between the slabs and grows in clumps on the lawn. */
function overgrown(mesh: MeshWriter, random: () => number, path: readonly Vec2[]): void {
  const paved = ([x, z]: Vec2) => x > 16.9 && x < 25.3 && z > -8;
  /** Beside a line, on the right of the way along it, and thickest next to it. */
  const beside = (line: readonly Vec2[], count: number, width: number, height: number) => {
    const lengths = line.slice(1).map(([x, z], i) => Math.hypot(x - line[i]![0], z - line[i]![1]));
    const total = lengths.reduce((sum, length) => sum + length, 0);
    mesh.thing(OUTSIDE, () => {
      for (let n = 0; n < count / 4; n++) {
        let left = random() * total;
        let i = 0;
        while (i < lengths.length - 1 && left > lengths[i]!) left -= lengths[i++]!;
        const [[ax, az], [bx, bz]] = [line[i]!, line[i + 1]!];
        const [dx, dz] = [(bx - ax) / lengths[i]!, (bz - az) / lengths[i]!];
        const [far, tall] = [random() ** 2.2 * width, height * (0.45 + random() * 0.55)];
        for (let many = 1 + Math.floor(random() ** 1.5 * 8); many > 0; many--) {
          const [along, off] = [left + (random() + random() - 1) * 0.7, 0.1 + Math.abs(far + (random() + random() - 1) * 0.45)];
          const at: Vec2 = [ax + dx * along - dz * off, az + dz * along + dx * off];
          if (!paved(at)) weed(mesh, random, at, LEVEL, tall * (0.6 + random() * 0.4) * (1 - Math.min(1, off / width) * 0.4));
        }
      }
    });
  };
  // Along the glass of the hall and along the walls that windows look out of.
  beside([[33.6, 30], [33.5, 26.6], [33, 23.3], [32.2, 20.4], [31, 17.8], [29.5, 15.6], [27.7, 13.9], [25.7, 12.8]], 150, 1.6, 0.95);
  beside([[17.5, 12.7], [16.4, 13.2], [15.2, 13.9], [12.2, 14], [12.1, 0], [0, -0.1]], 90, 1.4, 0.8);
  beside([[-0.1, 0], [-0.1, 13.9], [-14, 13.9]], 80, 1.6, 0.8);
  beside([[34.1, 58], [34.1, 30]], 50, 1.4, 0.8);
  beside([[-0.1, 35], [-0.1, 58]], 40, 1.2, 0.7);
  // Along the path, on both of its sides.
  beside(path.map(([x, z], i) => shifted(path, i, [x, z], 1.15)), 60, 0.7, 0.4);
  beside(path.map(([x, z], i) => shifted(path, i, [x, z], -1.15)).reverse(), 60, 0.7, 0.4);
  // Between the slabs in front of the door, where nobody has walked it down.
  mesh.thing(OUTSIDE, () => {
    for (let n = 0; n < 60; n++) {
      const side = random() < 0.5 ? 0 : 1;
      weed(mesh, random, [side === 0 ? 17.1 + random() ** 2 * 3.2 : 24.9 - random() ** 2 * 3.2, 9.8 - random() * 17], LEVEL + 0.02, 0.1 + random() ** 2 * 0.25, true);
    }
  });
  for (const [[x0, x1], [z0, z1], clumps] of [[[-15, 12], [-13, -2.5], 26], [[-15, -2], [2, 12], 12], [[26.5, 45], [-12, 3], 18], [[35.5, 45], [14, 40], 14]] as const) {
    mesh.thing(OUTSIDE, () => {
      for (let n = 0; n < clumps; n++) {
        const [x, z] = [x0 + random() * (x1 - x0), z0 + random() * (z1 - z0)];
        const many = 3 + Math.floor(random() * 6);
        for (let k = 0; k < many; k++) weed(mesh, random, [x + (random() + random() - 1) * 0.9, z + (random() + random() - 1) * 0.9], LEVEL, 0.35 + random() * 0.6, true);
      }
    });
  }
}

/** A point of a line, moved away from it to the right of the way along it. */
function shifted(line: readonly Vec2[], i: number, [x, z]: Vec2, by: number): Vec2 {
  const [[ax, az], [bx, bz]] = [line[Math.max(0, i - 1)]!, line[Math.min(line.length - 1, i + 1)]!];
  const length = Math.hypot(bx - ax, bz - az);
  return [x - ((bz - az) / length) * by, z + ((bx - ax) / length) * by];
}

/** One bunch of long grass. Far away its blades are straight. */
function weed(mesh: MeshWriter, random: () => number, [x, z]: Vec2, y: number, height: number, far = false): void {
  const finish = WEEDS[Math.floor(random() * WEEDS.length)]!;
  const blades = 6 + Math.floor(random() * 4);
  for (let i = 0; i < blades; i++) {
    const turn = random() * Math.PI * 2;
    const [out, side]: [Vec3, Vec3] = [[Math.cos(turn), 0, Math.sin(turn)], [-Math.sin(turn), 0, Math.cos(turn)]];
    const [high, bent, half] = [height * (0.35 + random() * 0.65), 0.2 + random() * 0.75, 0.005 + random() * 0.006];
    const root: Vec3 = [x + (random() - 0.5) * 0.16, y, z + (random() - 0.5) * 0.16];
    const middle = add(add(root, out, high * bent * 0.3), [0, 1, 0], high * 0.6);
    const tip = add(add(root, out, high * bent), [0, 1, 0], high * (1 - bent * 0.45));
    const corners = far ? [add(root, side, half * 1.6), add(root, side, -half * 1.6), tip] : [add(root, side, half), add(root, side, -half), add(middle, side, half * 0.8), add(middle, side, -half * 0.8), tip];
    const normal = unit(add([0, 0.6, 0], out));
    mesh.leaf(finish, corners.map((at, k) => ({ at, normal, uv: [k * 0.05, 0] as Vec2 })), far ? [0, 1, 2] : [0, 1, 2, 1, 3, 2, 2, 3, 4]);
  }
}
