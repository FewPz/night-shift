import { type Finish, PARTS } from "../finishes";
import { add, cross, scale, unit, type Vec3 } from "../mesh";
import { box, cylinder, lathe, tube } from "../shapes";
import type { Models } from "./index";

const BARK: Finish = { layer: "bark", color: "#5f5346" };
const LEAVES: readonly Finish[] = [
  { layer: "leather", color: "#33471f", rough: 1.4 },
  { layer: "leather", color: "#2a3d1d", rough: 1.4 },
  { layer: "leather", color: "#445a28", rough: 1.4 },
];

export const outdoors: Models = {
  tree: {
    variants: 2,
    build(mesh, random) {
      const twigs: Vec3[] = [];
      const grow = (from: Vec3, direction: Vec3, length: number, radius: number, depth: number) => {
        const bend = unit(add(direction, [random() - 0.5, 0.25, random() - 0.5], 0.35));
        const middle = add(from, direction, length * 0.5);
        const end = add(middle, bend, length * 0.5);
        tube(mesh, BARK, [from, middle, end], radius, { sides: depth === 0 ? 10 : 6, caps: false });
        if (depth >= 2) twigs.push(middle, end);
        if (depth === 3) return;
        const count = depth === 0 ? 5 : 3;
        for (let i = 0; i < count; i++) {
          const turn = (i / count) * Math.PI * 2 + random() * 1.2;
          const out: Vec3 = [Math.cos(turn), 0.45 + random() * 0.5, Math.sin(turn)];
          grow(end, unit(add(unit(out), bend, 0.5)), length * (0.5 + random() * 0.16), radius * 0.55, depth + 1);
        }
      };
      grow([0, 0, 0], [0.03, 1, 0.02], 2.9, 0.15, 0);
      // Leaves in loose bunches around the thin branches.
      for (const twig of twigs) {
        for (let i = 0; i < 9; i++) {
          const at = add(twig, [(random() - 0.5) * 1.5, (random() - 0.4) * 1.0, (random() - 0.5) * 1.5]);
          const normal = unit([random() - 0.5, 0.35 + random() * 0.7, random() - 0.5]);
          const side = unit(cross(normal, [random() - 0.5, 0.1, random() - 0.5]));
          const along = cross(normal, side);
          const size = 0.1 + random() * 0.09;
          const finish = LEAVES[Math.floor(random() * LEAVES.length)]!;
          for (const way of [1, -1]) {
            const facing = scale(normal, way);
            const corners = [add(at, along, -size), add(at, side, size * 0.45), add(at, along, size), add(at, side, -size * 0.45)];
            mesh.shape(finish, corners.map((point, k) => ({ at: point, normal: facing, uv: [k * 0.1, 0] as [number, number] })), [0, 1, 2, 0, 2, 3]);
          }
        }
      }
    },
  },

  streetLamp: {
    lights: [{ at: [0, 4.89, 0.88], towards: "floor", size: [0.16, 0.42], candela: 1500, zone: "street" }],
    build(mesh) {
      box(mesh, { layer: "screed", color: "#7f807d" }, [-0.2, 0, -0.2], [0.2, 0.12, 0.2], { soft: 0.01 });
      lathe(mesh, PARTS.greySteel, [[0.09, 0.12], [0.09, 0.14], [0.06, 0.16], [0.055, 1.2], [0.038, 4.7]], { sides: 14 });
      tube(mesh, PARTS.greySteel, [[0, 4.65, 0], [0, 4.85, 0.06], [0, 4.94, 0.3], [0, 4.95, 0.75]], 0.026, { sides: 8 });
      box(mesh, PARTS.greySteel, [-0.11, 4.9, 0.6], [0.11, 4.98, 1.15], { soft: 0.02 });
      box(mesh, { layer: "plastic", color: "#ffb35c", glow: 12, always: true }, [-0.085, 4.892, 0.66], [0.085, 4.9, 1.1]);
      cylinder(mesh, PARTS.steel, [0.0, 0.5, 0.058], 0.004, 0.18, 6);
    },
  },
};
