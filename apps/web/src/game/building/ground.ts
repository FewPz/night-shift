import { type Finish, FINISHES, PARTS } from "./finishes";
import type { Range } from "@night-shift/shared/map";
import type { MeshWriter } from "./mesh";
import { box } from "./shapes";
import { OUTSIDE, randomFrom } from "./spaces";
import { band } from "./structure";

// What can be seen through the windows. Nobody gets there before a later phase.

const GRASS: Finish = { layer: "grass", color: "#3f4a28" };
const ROAD: Finish = { layer: "asphalt", color: "#4a4b4c" };
const PAVING: Finish = { layer: "chevron", color: "#8f8a80" };
const KERB: Finish = { layer: "screed", color: "#8c8c88" };
const FAR_WALL: Finish = { layer: "paint", color: "#5c6066" };
const FAR_WINDOW: Finish = { layer: "plastic", color: "#ffd79a", glow: 0.35, always: true };

const LEVEL = -0.4;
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
    flat(GRASS, [far.minX, near.x[0]], [far.minZ, far.maxZ], 0);
    flat(GRASS, [near.x[1], far.maxX], [far.minZ, far.maxZ], 0);
    for (const beyond of [[far.minZ, near.z[0]], [near.z[1], far.maxZ]] as const) {
      flat(GRASS, near.x, beyond, 0);
      flat(ROAD, road, beyond, 0.02);
    }
    for (const x of [45.85, 54]) box(mesh, KERB, [x, LEVEL, area.minZ], [x + 0.15, LEVEL + 0.12, area.maxZ], { step: 5 });
    // Steps from the doors down to the path.
    for (const [i, height] of [0.13, 0.26].entries()) box(mesh, FINISHES.granite, [17.2, LEVEL, 10.6 + i * 0.4], [25.2, LEVEL + height, 11.4], { soft: 0.006, step: 1 });
  });
  const path = [[25, 4], [31, 6.5], [36, 11], [39.5, 18], [41, 27], [42.5, 36], [46, 42]] as const;
  band(mesh, PAVING, path, 2.4, LEVEL + 0.03, 1, { chart, x: near.x, z: near.z });

  // Other buildings of the campus, with a few rooms still lit.
  const random = randomFrom(9);
  for (const [x0, z0, w, h, d] of [[62, -4, 16, 15, 34], [58, 48, 20, 11, 30], [-8, -36, 44, 13, 12], [48, -36, 14, 21, 14]] as const) {
    mesh.thing(OUTSIDE, () => {
      box(mesh, FAR_WALL, [x0, LEVEL, z0], [x0 + w, h, z0 + d], { step: 8, skip: ["bottom"] });
      for (let y = 1.4; y < h - 2; y += 3.4) {
        for (let z = z0 + 1.5; z < z0 + d - 2; z += 3) {
          const finish = random() < 0.09 ? FAR_WINDOW : PARTS.darkGlass;
          mesh.grid(finish, [x0 - 0.02, y, z], [[0, 0, 1], [0, 1, 0], [-1, 0, 0]], [0, 2.1], [0, 1.5]);
        }
        for (let x = x0 + 1.5; x < x0 + w - 2; x += 3) {
          const finish = random() < 0.09 ? FAR_WINDOW : PARTS.darkGlass;
          mesh.grid(finish, [x, y, z0 + d + 0.02], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [0, 2.1], [0, 1.5]);
        }
      }
    });
  }
}
