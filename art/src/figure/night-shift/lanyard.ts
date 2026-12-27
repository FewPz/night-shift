// The card of the operator on its ribbon, what the hem is frayed into, and the rags of the trousers under it.
import { add, scale, subtract, unit, type Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { randomFrom } from "../../surface";
import { noise, step } from "../../noise";
import { type Follow, only } from "../bones";
import type { Grown } from "../module";
import { grid, onSheet, type Patch } from "../patch";
import { through } from "../sweep";
import { JOINTS } from "./body";
import { BONES } from "./bones";
import { HOLDER } from "./card";
import { coatHold, holdOf, pieceOf, type PieceName } from "./pieces";
import { SPOTS } from "./sewn";

/** The ring that the card hangs on. */
const HOOK = BONES.find(({ name }) => name === "card")!.at;
/** How thick the card in its holder is, and how far below the ring. */
const [THICK, BELOW] = [0.0024, 0.03] as const;

/** Everything on the ribbon looks to the front, so that the picture goes to -x and down. */
export function hang(ribbon: Patch, card: Patch, clip: Patch): void {
  const pulled: Follow = ([, y]) => {
    const down = step(1.4, HOOK[1] + 0.01, y);
    return [["chest", 1 - down], ["card", down]];
  };
  for (const side of [1, -1]) {
    const line = through([[side * 0.062, 1.474, -0.062], [side * 0.063, 1.44, -0.112], [side * 0.05 + 0.004, 1.37, -0.126], [side * 0.022 + 0.014, 1.302, -0.12], [HOOK[0] + side * 0.002, HOOK[1] + 0.004, HOOK[2] - 0.001]]);
    grid(ribbon, 1, 9, (across, along) => {
      // It twists once on its way down.
      const turn = side * 0.5 + 2.2 * step(0.25, 0.95, along) * (side === 1 ? 1 : 0.35);
      const half = (0.5 - across) * 0.0125;
      return add(line(along), [half * Math.cos(turn), 0, half * Math.sin(turn)]);
    }, { region: SPOTS.ribbon, metres: [0.0125, 0.2], follow: pulled, spot: (across, along) => [along, across] });
  }

  const { wide, high } = HOLDER;
  const top = HOOK[1] - BELOW;
  /** A place on the holder: to the right for somebody who reads it, and down, from 0 to 1. */
  const on = (behind: number) => (across: number, along: number): Vec3 => {
    // It has warped a little.
    const bent = 0.0022 * Math.sin(across * Math.PI) * (0.4 + along);
    return [HOOK[0] + (0.5 - across) * wide + 0.004 * (along - 0.3), top - along * high, HOOK[2] - 0.0015 - bent + behind];
  };
  const follow = only("card");
  const metres = [wide, high] as const;
  grid(card, 3, 4, on(0), { region: SPOTS.cardFront, metres, follow, spot: (across, along) => [along, 1 - across] });
  grid(card, 3, 4, on(THICK), { region: SPOTS.cardBack, metres, follow, flip: true });
  // Around its edge.
  const rim = (turn: number): readonly [number, number] => {
    const [side, t] = [Math.floor(turn * 4) % 4, (turn * 4) % 1];
    return ([[t, 0], [1, t], [1 - t, 1], [0, 1 - t]] as const)[side]!;
  };
  grid(card, 4, 1, (around, along) => on(along * THICK)(...rim(around)), { region: SPOTS.cardBack, metres, follow, flip: true, spot: (around) => [0.02 + 0.02 * around, 0.02] });

  // A strap with a press stud, and the hook above it.
  const strap = (half: number, from: number, to: number, front: number, back: number) => grid(clip, 4, 1, (around, along) => {
    const [a, b] = ([[1, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]] as const)[Math.round(around * 4)]!;
    return [HOOK[0] + a * half, from + (to - from) * along, HOOK[2] + (b < 0 ? front : back)];
  }, { region: SPOTS.clip, metres: [0.02, 0.03], follow, flip: true });
  strap(0.0052, HOOK[1] + 0.006, HOOK[1] - 0.016, -0.0035, 0.002);
  strap(0.0036, HOOK[1] - 0.014, top - 0.009, -0.0042, THICK + 0.001);
}

/** Threads that hang from the torn edges of a piece. */
export function fray(patch: Patch, grown: Grown, name: PieceName, count: number, seed: number): void {
  const { mesh, onCloth, left, at: read } = pieceOf(grown, name);
  const random = randomFrom(seed);
  const far = 0.004;
  const torn = mesh.edges.flatMap(([a, b]) => {
    const [p, q] = [mesh.places[a]!, mesh.places[b]!];
    const [x, y] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    // Away from the cloth, which is thickest somewhere on the other side.
    const [dx, dy] = [left(x + far, y) - left(x - far, y), left(x, y + far) - left(x, y - far)];
    const steep = Math.hypot(dx, dy);
    if (steep < 1e-6 || y < 0.3) return [];
    const way = subtract(read(x - (dx / steep) * far, y - (dy / steep) * far), read(x, y));
    const wide = Math.hypot(...subtract(mesh.at[a]!, mesh.at[b]!));
    return wide > 0.003 && Math.hypot(...way) > 1e-6 ? [{ a, b, wide, way: unit(way), order: random() - 1.2 * Math.max(0, -unit(way)[1]) }] : [];
  }).sort((one, other) => one.order - other.order).slice(0, count);
  for (const { a, b, wide, way } of torn) {
    const hangs = unit(add(add(scale(way, 0.8), [0, -0.9, 0]), [random() - 0.5, 0, random() - 0.5], 0.5));
    const long = 0.012 + 0.05 * random() ** 2 * (way[1] < -0.4 ? 1 : 0.5);
    const dark = name === "sleeveR" || mesh.at[a]![1] < 0.62;
    const share = Math.min(0.2, wide / 0.13);
    const from = (dark ? 0.52 : 0) + random() * (0.48 - share);
    const first = patch.at.length;
    [[a, 0, 0], [b, 1, 0], [a, 0, 1], [b, 1, 1]].forEach(([corner, across, along]) => {
      const start = add(mesh.at[corner!]!, way, -0.003);
      patch.at.push(add(start, hangs, along! * (long + 0.003)));
      patch.facing.push(mesh.facing[corner!]!);
      patch.spot.push(onSheet(SPOTS.threads, from + share * across!, along!));
      patch.metres.push([0, 1]);
      patch.hold.push(holdOf[name](...onCloth(...mesh.places[corner!]!), mesh.at[corner!]!));
    });
    patch.index.push(first, first + 1, first + 2, first + 1, first + 3, first + 2);
  }
}

/** What is left of the trousers: just enough that nobody looks through an empty coat. */
export function trousers(patch: Patch): void {
  for (const side of [1, -1]) {
    const [hip, knee] = [JOINTS.hip, JOINTS.knee].map(([x, y, z]): Vec3 => [side * x, y, z]) as [Vec3, Vec3];
    const line = through([add(hip, [0, 0.01, 0]), add(scale(hip, 0.5), scale(knee, 0.5)), knee, add(knee, [0, -0.11, 0.022])]);
    const [columns, rows] = [12, 7];
    grid(patch, columns, rows, (around, along) => {
      const turn = around * 2 * Math.PI;
      // Torn off around the knee.
      const end = 1 - 0.2 * (noise(around * columns, side, 63) - 0.2);
      const t = along * Math.min(1, end);
      const middle = line(t);
      const r = 0.071 - 0.026 * Math.min(1, t / 0.78) + 0.0015 * Math.sin(turn * 3 + t * 9) + 0.005 * step(0.8, 1, t);
      return [middle[0] + r * Math.cos(turn), middle[1], middle[2] + r * Math.sin(turn)];
    }, { region: SPOTS.trousers, metres: [0.4, 0.6], follow: (at) => coatHold(0, 0, at), closed: true, flip: true });
  }
}
