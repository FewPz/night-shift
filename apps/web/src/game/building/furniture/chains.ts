import type { FixtureKind } from "@night-shift/shared/map";
import { PARTS } from "../finishes";
import { add, cross, leaning, type MeshWriter, subtract, unit, type Vec3 } from "../mesh";
import { box, tube } from "../shapes";
import type { Draw } from "./disorder";

// Somebody made sure that nobody gets out: every way out is held shut by a chain with a padlock. Chains are drawn on their
// own, because those of the ways out that open in a match fall to the floor.

/** Height of the bars and handles that they go around. */
const BAR = 1.04;

/** Links of steel along a line, each turned a quarter against the one before. */
function links(mesh: MeshWriter, points: readonly Vec3[]): void {
  const pitch = 0.021;
  let [left, turned] = [0, false];
  for (let i = 0; i + 1 < points.length; i++) {
    const [a, b] = [points[i]!, points[i + 1]!];
    const line = subtract(b, a);
    const length = Math.hypot(...line);
    const along = unit(line);
    const side = unit(cross(along, Math.abs(along[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0]));
    const other = cross(along, side);
    for (; left < length; left += pitch) {
      const at = add(a, along, left);
      mesh.within(turned ? { x: along, y: side, z: other, at } : { x: along, y: other, z: [-side[0], -side[1], -side[2]], at }, () =>
        box(mesh, PARTS.steel, [-0.0145, -0.0085, -0.003], [0.0145, 0.0085, 0.003]),
      );
      turned = !turned;
    }
    left -= length;
  }
}

/** A line that hangs between two points. */
const hanging = (a: Vec3, b: Vec3, sag: number, forward: number): Vec3[] =>
  Array.from({ length: 9 }, (_, i): Vec3 => {
    const t = i / 8;
    const low = 4 * t * (1 - t);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * low, a[2] + (b[2] - a[2]) * t + forward * low];
  });

/** Once around a bar that lies across the door, so far in front of it. */
const aroundBar = (x: number, z: number): Vec3[] =>
  Array.from({ length: 9 }, (_, i): Vec3 => {
    const angle = (i / 8) * Math.PI * 2;
    return [x + (i - 4) * 0.004, BAR + Math.sin(angle) * 0.025, z + Math.cos(angle) * 0.025];
  });

/** What holds the ends of a chain together. */
function padlock(mesh: MeshWriter, at: Vec3): void {
  mesh.within(leaning(at, 0, 0, 7), () => {
    box(mesh, { layer: "steel", color: "#8d7440", metal: true, rough: 1.2 }, [-0.026, -0.03, -0.011], [0.026, 0.024, 0.011], { soft: 0.005 });
    tube(mesh, PARTS.steel, [[-0.016, 0.022, 0], [-0.016, 0.058, 0], [-0.009, 0.07, 0], [0.009, 0.07, 0], [0.016, 0.058, 0], [0.016, 0.022, 0]], 0.0038, { sides: 6 });
    box(mesh, PARTS.blackPlastic, [-0.004, -0.012, 0.011], [0.004, 0.004, 0.0116], { skip: ["back"] });
  });
}

/** Where the ring is in the frame of a door with one leaf that its bar is tied to, and how far in front of the door the bars are. */
export const RING = { x: 0.5225, y: BAR - 0.03 };
const OUT = 0.068;

/** The handles on the inside of the main door: how far from its middle, and how far they stick out. */
export const HANDLE = { x: 0.03, low: 0.94, high: 1.2, out: 0.04 };

/** What holds each kind of door shut, as seen from inside the building. */
export const CHAINS: Partial<Record<FixtureKind, Draw>> = {
  closedFireDoor(mesh) {
    for (const x of [-0.17, 0.17]) links(mesh, aroundBar(x, OUT));
    links(mesh, hanging([-0.17, BAR - 0.01, OUT + 0.028], [0.17, BAR - 0.01, OUT + 0.028], 0.05, 0.004));
    links(mesh, hanging([-0.165, BAR - 0.02, OUT + 0.03], [0.165, BAR - 0.02, OUT + 0.03], 0.15, 0.01));
    padlock(mesh, [0.01, BAR - 0.24, OUT + 0.036]);
  },

  closedRedDoor(mesh) {
    links(mesh, aroundBar(0.3, OUT));
    links(mesh, hanging([0.3, BAR - 0.02, OUT + 0.026], [RING.x, BAR - 0.055, 0.094], 0.07, 0.006));
    links(mesh, hanging([0.3, BAR - 0.02, OUT + 0.03], [RING.x, BAR - 0.055, 0.096], 0.16, 0.012));
    padlock(mesh, [0.4, BAR - 0.25, OUT + 0.036]);
  },

  closedMainDoor(mesh) {
    // Three times around both handles, and the rest hangs down.
    const [wide, deep] = [HANDLE.x + 0.022, 0.024];
    links(mesh, Array.from({ length: 37 }, (_, i): Vec3 => {
      const angle = (i / 12) * Math.PI * 2;
      return [Math.cos(angle) * wide, BAR + 0.05 - i * 0.0019 + Math.sin(angle) * 0.006, HANDLE.out + Math.sin(angle) * deep];
    }));
    links(mesh, hanging([-wide, BAR - 0.02, HANDLE.out + 0.022], [wide, BAR - 0.01, HANDLE.out + 0.024], 0.17, 0.008));
    links(mesh, hanging([-wide + 0.008, BAR - 0.015, HANDLE.out + 0.026], [wide + 0.004, BAR - 0.02, HANDLE.out + 0.026], 0.27, 0.014));
    padlock(mesh, [0.006, BAR - 0.355, HANDLE.out + 0.036]);
  },
};
