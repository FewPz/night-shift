import type { Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { clamp } from "../../noise";
import type { Follow } from "../bones";
import { grid, type Patch, type Region } from "../patch";

/** A height, and how wide it is there. */
export type Rim = readonly [y: number, radius: number];

/**
 * Something round that stands upright, by its rims from above to below. Its picture is rolled around it once, begins on the
 * left for somebody in front of it, and shows what is between two heights.
 */
export function turned(patch: Patch, rims: readonly Rim[], { region, follow, sides = 20, shows: [high, low] }: { region: Region; follow: Follow; sides?: number; shows: readonly [high: number, low: number] }): void {
  const last = rims.length - 1;
  const rim = (v: number) => rims[Math.round(v * last)]!;
  const widest = Math.max(...rims.map(([, radius]) => radius));
  grid(patch, sides, last, (u, v): Vec3 => {
    const [y, radius] = rim(v);
    return [radius * Math.cos(u * 2 * Math.PI), y, -radius * Math.sin(u * 2 * Math.PI)];
  }, { region, follow, closed: true, metres: [2 * Math.PI * widest, high - low], spot: (u, v) => [u, clamp((high - rim(v)[0]) / (high - low))] });
}

/** A round sheet that is seen from above, by somebody who stands in front of it. `rise` lifts its places. */
export function sheetOf(patch: Patch, y: number, radius: number, region: Region, follow: Follow, sides = 20, rise: (x: number, z: number) => Vec3 = (x, z) => [x, 0, z]): void {
  const rows = 6;
  const at = (u: number, v: number) => {
    const way = v * radius;
    return [way * Math.cos(u * 2 * Math.PI), -way * Math.sin(u * 2 * Math.PI)] as const;
  };
  grid(patch, sides, rows, (u, v) => {
    const [x, up, z] = rise(...at(u, v));
    return [x, y + up, z];
  }, { region, follow, closed: true, metres: [radius * 6, radius], spot: (u, v) => { const [x, z] = at(u, v); return [0.5 - x / radius / 2, 0.5 - z / radius / 2]; } });
}
