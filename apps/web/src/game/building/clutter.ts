import type { MapData } from "@night-shift/shared/map";
import { type Finish, PARTS } from "./finishes";
import { fallen, papers, type Draw, type Tip } from "./furniture/disorder";
import { shellChair } from "./furniture/seating";
import type { Lamp } from "./lamps";
import { add, leaning, lying, type MeshWriter, standing, type Vec2, type Vec3 } from "./mesh";
import { HOLES, rubble } from "./ruin";
import { box, cylinder, lathe, tube } from "./shapes";
import { sign } from "./signs";
import { randomFrom, spaceAt, zonesOf } from "./spaces";

// What people left behind: chairs that nobody picked up, papers, leaves that the wind brought in,
// and what somebody did to keep the lifts shut. All of it is only there to be looked at.

const RED: Finish = { layer: "plastic", color: "#762824", rough: 1.15 };
const redChair: Draw = (mesh) => shellChair(mesh, RED);

/** Where chairs ended up, how they fell and which way they lie. */
const CHAIRS: readonly (readonly [at: Vec3, tip: Tip, turn: number])[] = [
  // In the way of everybody who comes in through the front door.
  [[20.15, 0, 17.4], { right: 90, front: 8 }, 145],
  [[22.9, 0, 26.7], { front: -96 }, 40],
  [[24.9, 0, 25.3], { right: -92 }, 205],
  [[28.4, 0, 26.3], { front: 100 }, 300],
  [[15.7, 4.8, 31.5], { right: 90 }, 250],
  [[13.2, 8.7, 31.9], { front: -96 }, 70],
  [[24.1, 8.7, 42.9], { right: 90 }, 20],
  [[11.3, 8.7, 21.6], { right: -92 }, 160],
];

/** Heaps of paper: where, how many and how far they spread. */
const PAPERS: readonly (readonly [at: Vec3, count: number, spread: number])[] = [
  [[15.4, 0, 16.7], 13, 2.1], [[19.4, 0, 19.3], 9, 2.6], [[23.6, 0, 24.4], 12, 3.2], [[27.4, 0, 25.9], 8, 2.2], [[18.3, 0, 26.6], 10, 2.4],
  [[14.2, 0, 27.6], 9, 2.6], [[11.1, 0, 17.2], 8, 2], [[13, 4.8, 31.2], 12, 2.8], [[10.4, 4.8, 27.1], 10, 1.9], [[14.6, 4.8, 17.3], 11, 2.6], [[10.6, 4.8, 21.9], 7, 1.8],
  [[14.9, 8.7, 30.4], 11, 2.7], [[10.5, 8.7, 29.4], 8, 2], [[18.4, 8.7, 45.9], 13, 2.8], [[23.5, 8.7, 31.2], 9, 2.2], [[10.7, 8.7, 11.4], 8, 1.9], [[18.8, 8.7, 49.6], 8, 2.2],
  [[6.6, 8.7, 39.9], 9, 2.1], [[29.8, 8.7, 20.6], 9, 2.6],
];

/** Notices that came off the walls. */
const NOTICES: readonly (readonly [page: string, at: Vec3, turn: number])[] = [
  ["notice-3", [19.35, 0, 16.2], 28], ["notice-3", [17.9, 0, 22.4], -64], ["notice-3", [15.15, 4.8, 30.55], 12], ["notice-3", [21.9, 0, 21.6], 150],
  ["notice-6", [12.2, 4.8, 26.9], -20], ["notice-2", [16.3, 0, 17.9], 200], ["notice-11", [22.4, 0, 17.3], -8], ["notice-9", [25.1, 0, 23.1], 75], ["notice-10", [13.3, 0, 26.7], 33],
  ["notice-3", [11.1, 8.7, 33.4], 15], ["notice-9", [16.2, 8.7, 44.9], -70], ["notice-2", [23.1, 8.7, 26.9], 110],
];

export function leaveBehind(data: MapData, mesh: MeshWriter): Lamp[] {
  const put = ([x, y, z]: Vec3, draw: Draw, flat = false) => mesh.thing(spaceAt(data, x, y + 0.4, z), () => draw(mesh), flat);

  for (const [at, tip, turn] of CHAIRS) put(at, () => fallen(mesh, redChair, tip, at, turn));
  PAPERS.forEach(([at, count, spread], i) => put(at, () => papers(mesh, randomFrom(i + 71), at, count, spread), true));
  NOTICES.forEach(([page, at, turn], i) =>
    put(at, () => mesh.within(lying(add(at, [0, 0.004 + i * 0.0003, 0]), turn), () => sign(mesh, page, [0.21, 0.297], { look: { wear: 1.6 } })), true),
  );
  HOLES.forEach(({ x, z, floor }, i) => {
    const at: Vec3 = [(x[0] + x[1]) / 2, floor, (z[0] + z[1]) / 2];
    put(at, () => rubble(mesh, randomFrom(i + 31), at, 0.55 * (x[1] - x[0]) + 0.35, 54, 0.52));
  });
  leaves(data, mesh);
  return [...sealedLifts(data, mesh)];
}

const DRY = ["#4b3a22", "#5d4526", "#3a3020", "#6a5230"].map((color): Finish => ({ layer: "leather", color, rough: 1.5 }));

/** Dry leaves, most of them near the glass that is broken. */
function leaves(data: MapData, mesh: MeshWriter): void {
  const random = randomFrom(404);
  // One of them starts above the front door, but what blew in there lies on the floor as well.
  const y = Math.min(...data.curtains.map((curtain) => curtain.y));
  data.curtains.forEach(({ points }) => {
    mesh.thing(spaceAt(data, 22, y + 0.4, 20), () => {
      for (let i = 0; i < 210; i++) {
        const part = Math.floor(random() * (points.length - 1));
        const [a, b] = [points[part]!, points[part + 1]!];
        const t = random();
        const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const out = random() ** 2.2 * 7 + 0.1;
        // Of the two sides, the one that has a floor.
        const place = [1, -1].map((side): Vec2 => [a[0] + (b[0] - a[0]) * t - (side * out * (b[1] - a[1])) / length, a[1] + (b[1] - a[1]) * t + (side * out * (b[0] - a[0])) / length])
          .find(([x, z]) => spaceAt(data, x, y + 0.4, z) !== 0);
        if (place) leaf(mesh, random, [place[0], y, place[1]]);
      }
    }, true);
  });
}

function leaf(mesh: MeshWriter, random: () => number, at: Vec3): void {
  const [l, w, curl] = [0.03 + random() * 0.035, 0.012 + random() * 0.014, 0.004 + random() * 0.012];
  mesh.within(leaning(add(at, [0, 0.002, 0]), random() * 360, (random() - 0.5) * 16, (random() - 0.5) * 16), () => {
    const corner = (x: number, y: number, z: number, side: number) => ({ at: [x, y, z] as Vec3, normal: [side * 0.4, 0.9, 0] as Vec3, uv: [x, z] as Vec2 });
    const [tip, foot, left, right] = [corner(0, curl, l, 0), corner(0, curl * 0.6, -l, 0), corner(-w, curl, 0.2 * l, -1), corner(w, curl * 1.3, 0.1 * l, 1)];
    const middle = corner(0, 0, 0, 0);
    mesh.shape(DRY[Math.floor(random() * DRY.length)]!, [tip, foot, left, right, middle], [4, 0, 2, 4, 2, 1, 4, 1, 3, 4, 3, 0]);
  });
}

// The lifts of the first floor. Somebody tied them off with blessed thread, pasted cloth with
// signs over the gap of the doors and left offerings. It did not hold: the right one is torn.

const THREAD: Finish = { layer: "linen", color: "#cfc9b8", rough: 1.2 };
const WAX: Finish = { layer: "plastic", color: "#d9c79a", rough: 0.9 };
const CLAY: Finish = { layer: "stone", color: "#8a4a33", rough: 1.2 };
const ASH: Finish = { layer: "stone", color: "#8f8b83", rough: 1.7 };
const GOLD: Finish = { layer: "steel", color: "#a8843a", metal: true, rough: 1.2 };
const RED_DRINK: Finish = { layer: "plastic", color: "#7d0f12", rough: 0.25 };
const FLOWERS = ["#d8d3bf", "#b98a24", "#7c2620"].map((color): Finish => ({ layer: "velvet", color }));
const ORANGE: Finish = { layer: "leather", color: "#b9702a", rough: 0.9 };

const DOORS = [13.3, 15.7] as const;
const FRONT = 25.17;

/** Strands that were wound around a front, and hang through a little, from one side of a door to the other one over the floor at `y`. */
function strands(mesh: MeshWriter, random: () => number, [from, to]: Vec2, y: number, torn = false): void {
  for (let i = 0; i < 5; i++) {
    const at = y + 1.34 + i * 0.052 + random() * 0.02;
    const sag = torn ? 0.01 : 0.03 + i * 0.006;
    const line = Array.from({ length: 13 }, (_, k): Vec3 => {
      const t = k / 12;
      return [from + (to - from) * t, at - sag * 4 * t * (1 - t) - (torn ? t ** 3 * (0.5 + i * 0.12) : 0), FRONT + 0.004 * Math.sin(t * 9 + i) + (torn ? t * 0.05 : 0)];
    });
    tube(mesh, THREAD, line, 0.0024, { sides: 4, caps: false });
  }
}

/** A painted cloth against spirits, on a door that is shut or on the stone beside it. It leans by so many radians. */
function cloth(mesh: MeshWriter, page: string, at: Vec3, lean: number): void {
  const [c, s] = [Math.cos(lean), Math.sin(lean)];
  mesh.within({ x: [c, s, 0], y: [-s, c, 0], z: [0, 0, 1], at }, () => sign(mesh, page, [0.24, 0.32]));
}

/** The doors that never open again are tied shut: on the left of floor 1, with something to eat for what is behind it, and on the right of floor 3. */
function sealedLifts(data: MapData, mesh: MeshWriter): Lamp[] {
  const room = spaceAt(data, 14.5, 0.4, 25.8);
  const zone = zonesOf(data).candles;
  const random = randomFrom(98);

  mesh.thing(room, () => {
    strands(mesh, random, [12.02, 14.5], 0);
    // Those over the right door have been pulled apart, and it opens.
    strands(mesh, random, [14.5, 15.17], 0, true);
    strands(mesh, random, [16.98, 16.33], 0, true);
  });
  mesh.thing(room, () => {
    cloth(mesh, "yantra-1", [DOORS[0], 1.72, 25.0575], 0.03);
    cloth(mesh, "yantra-2", [DOORS[0] - 0.01, 1.08, 25.0575], -0.05);
    // Only one of the others still holds on, by one corner.
    cloth(mesh, "yantra-1", [16.72, 1.6, 25.1025], 0.62);
  }, true);
  mesh.thing(room, () => mesh.within(lying([15.15, 0.005, 26.2], 38), () => sign(mesh, "yantra-2", [0.24, 0.32])), true);

  const [top, upstairs] = [8.7, spaceAt(data, 14.5, 9.1, 25.8)];
  mesh.thing(upstairs, () => {
    strands(mesh, random, [14.5, 16.98], top);
    strands(mesh, random, [14.5, 16.98], top - 0.62);
  });
  mesh.thing(upstairs, () => {
    cloth(mesh, "yantra-2", [DOORS[1] + 0.02, top + 1.7, 25.0575], -0.04);
    cloth(mesh, "yantra-1", [DOORS[1] - 0.03, top + 1.06, 25.0575], 0.06);
  }, true);

  const table: Vec3 = [13.35, 0, 25.72];
  mesh.thing(room, () => offerings(mesh, random, table, zone));
  // Flames shine to all sides: once upwards and once down.
  const flames: Vec3[] = [[13.08, 0.17, 25.86], [13.62, 0.13, 25.9], [13.42, 0.21, 25.6]];
  return [
    ...([[0, 1, 0], [0, -1, 0]] as const).map((facing): Lamp => ({
      at: [13.36, 0.24, 25.79], facing, u: [0.4, 0, 0], v: [0, 0, 0.24], candela: 62, focus: 0.3, zone,
    })),
    ...flames.map((at): Lamp => ({ at: add(at, [0, 0.05, 0]), facing: [0, 0.35, 0.937], u: [0.02, 0, 0], v: [0, 0.03, 0], candela: 16, focus: 0.3, zone })),
  ];
}

function candle(mesh: MeshWriter, random: () => number, [x, y, z]: Vec3, height: number, zone: number): void {
  const r = 0.011 + random() * 0.004;
  lathe(mesh, WAX, [[r * 1.9, 0], [r * 1.7, 0.004], [r * 1.05, 0.009], [r, height * 0.7], [r * 0.92, height], [r * 0.5, height - 0.003], [0, height - 0.004]], { at: [x, y, z], sides: 10 });
  // Wax that ran down one side.
  tube(mesh, WAX, [[x + r * 0.8, y + height, z + r * 0.3], [x + r * 1.1, y + height * 0.6, z + r * 0.4], [x + r * 1.5, y + 0.003, z + r * 0.7]], 0.0032, { sides: 5 });
  tube(mesh, PARTS.blackPlastic, [[x, y + height - 0.004, z], [x + 0.0015, y + height + 0.01, z]], 0.0009, { sides: 4 });
  const flame: Finish = { layer: "plastic", color: "#fff1cf", glow: 15, zone, wear: 0 };
  lathe(mesh, flame, [[0, 0.006], [0.0045, 0.013], [0.0052, 0.019], [0.0032, 0.032], [0, 0.046]], { at: [x + 0.001, y + height, z], sides: 8 });
}

/** A mat with a bowl of incense, candles, fruit, a garland and a bottle of red lemonade with a straw. */
function offerings(mesh: MeshWriter, random: () => number, [x, y, z]: Vec3, zone: number): void {
  box(mesh, { layer: "linen", color: "#6e1d1a" }, [x - 0.46, y, z - 0.2], [x + 0.46, y + 0.006, z + 0.24], { step: 0.2 });
  const bowl: Vec3 = [x, y + 0.006, z];
  lathe(mesh, CLAY, [[0, 0], [0.05, 0], [0.062, 0.01], [0.085, 0.075], [0.09, 0.082], [0.08, 0.084], [0.077, 0.07]], { at: bowl, sides: 22 });
  lathe(mesh, ASH, [[0.079, 0.07], [0.04, 0.076], [0, 0.078]], { at: bowl, sides: 16 });
  for (let i = 0; i < 9; i++) {
    const [a, r] = [random() * 6.28, random() * 0.045];
    const foot: Vec3 = [x + Math.cos(a) * r, y + 0.075, z + Math.sin(a) * r];
    const tip = add(foot, [Math.cos(a) * 0.02, 0.09 + random() * 0.17, Math.sin(a) * 0.02]);
    tube(mesh, { layer: "linen", color: i % 3 ? "#5c2a22" : "#6f665a" }, [foot, tip], 0.0016, { sides: 4 });
    if (i % 4 === 0) tube(mesh, { layer: "plastic", color: "#ff7a3a", glow: 6, zone }, [tip, add(tip, [0, 0.004, 0])], 0.0017, { sides: 4 });
  }
  candle(mesh, random, [x - 0.27, y + 0.006, z + 0.14], 0.12, zone);
  candle(mesh, random, [x + 0.27, y + 0.006, z + 0.18], 0.075, zone);
  candle(mesh, random, [x + 0.07, y + 0.006, z - 0.12], 0.16, zone);
  candle(mesh, random, [x - 0.4, y + 0.006, z - 0.1], 0.04, zone);

  // Red lemonade, opened, with a straw.
  const bottle: Vec3 = [x + 0.3, y + 0.006, z - 0.03];
  lathe(mesh, RED_DRINK, [[0, 0], [0.027, 0.001], [0.029, 0.008], [0.027, 0.05], [0.029, 0.09], [0.028, 0.115]], { at: bottle, sides: 18 });
  lathe(mesh, { layer: "plastic", color: "#5f7a74", rough: 0.25 }, [[0.028, 0.115], [0.024, 0.15], [0.012, 0.185], [0.0115, 0.215], [0.0135, 0.218], [0.0135, 0.226], [0.01, 0.226]], { at: bottle, sides: 18 });
  tube(mesh, FLOWERS[0]!, [add(bottle, [0, 0.12, 0]), add(bottle, [0.004, 0.23, 0]), add(bottle, [0.03, 0.262, 0.012])], 0.0026, { sides: 6 });

  // A dish of oranges, one of which has shrivelled and rolled away.
  lathe(mesh, GOLD, [[0, 0], [0.04, 0], [0.045, 0.03], [0.1, 0.046], [0.104, 0.05], [0.095, 0.05], [0, 0.04]], { at: [x - 0.17, y + 0.006, z - 0.06], sides: 24 });
  for (const [ox, oy, oz, r] of [[-0.2, 0.082, -0.07, 0.034], [-0.135, 0.08, -0.05, 0.033], [-0.17, 0.079, -0.105, 0.032], [-0.168, 0.133, -0.072, 0.033], [-0.36, 0.03, 0.12, 0.026]] as const) {
    lathe(mesh, ORANGE, Array.from({ length: 9 }, (_, i) => {
      const angle = (i / 8) * Math.PI;
      return [Math.sin(angle) * r, -Math.cos(angle) * r * 0.94] as const;
    }), { at: [x + ox, y + oy, z + oz], sides: 14 });
  }

  // A garland of jasmine, marigold and roses, gone brown.
  const beads = 30;
  for (let i = 0; i < beads; i++) {
    const a = (i / beads) * Math.PI * 2;
    const finish = FLOWERS[i % 5 === 0 ? 1 : i % 15 === 2 ? 2 : 0]!;
    cylinder(mesh, finish, [x + 0.1 + Math.cos(a) * 0.062, y + 0.006 + (i % 2) * 0.003, z + 0.17 + Math.sin(a) * 0.045], 0.009, 0.013, 6);
  }
  mesh.within(standing([x + 0.13, y + 0.006, z + 0.215], 24), () => {
    for (let i = 0; i < 6; i++) cylinder(mesh, FLOWERS[i < 4 ? 0 : 2]!, [0, 0, 0.014 + i * 0.013], 0.007, 0.011, 6);
  });
}
