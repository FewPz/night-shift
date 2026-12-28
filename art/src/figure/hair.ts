// Short black hair: a cap that covers the scalp, with loose locks on top of it.
import { add, cross, scale, subtract, unit, type Vec3 } from "../../../apps/web/src/game/building/mesh";
import { randomFrom } from "../surface";
import { FACE, scalp } from "./anatomy";
import { type Follow, only } from "./bones";
import { grid, newPatch, type Patch } from "./patch";
import { REGIONS } from "./regions";

export const MIDDLE: Vec3 = add(FACE, [0, 0.03, 0.012]);
export const RAD = Math.PI / 180;

/** From the crown down, and around the head from the face over the right ear, both in degrees. */
export const direction = (down: number, around: number): Vec3 => {
  const [a, b] = [down * RAD, around * RAD];
  return [Math.sin(a) * Math.sin(b), Math.cos(a), -Math.sin(a) * Math.cos(b)];
};

/** Reads a curve that is given by points, smoothly. */
export function curve(points: readonly (readonly [number, number])[], x: number): number {
  let i = 0;
  while (i < points.length - 2 && points[i + 1]![0] < x) i++;
  const [[x0, y0], [x1, y1]] = [points[i]!, points[i + 1]!];
  const t = Math.min(1, Math.max(0, (x - x0) / (x1 - x0)));
  return y0 + (y1 - y0) * t * t * (3 - 2 * t);
}
/** Where the hair ends, for every direction around the head. */
const EDGE = [[0, 61], [25, 64], [44, 73], [57, 90], [70, 103], [83, 101], [96, 92], [110, 104], [126, 122], [145, 137], [165, 144], [180, 146]] as const;
/** How far the hair stands off: long on top, and cut short at the sides. */
const VOLUME = [[0, 0.025], [40, 0.02], [70, 0.0075], [100, 0.006], [130, 0.009], [180, 0.014]] as const;

export const sideways = (around: number) => Math.abs(((((around + 180) % 360) + 360) % 360) - 180);
const thickness = (t: number, around: number): number => {
  const own = curve(VOLUME, sideways(around));
  const rim = 0.017 + (own - 0.017) * Math.min(1, t * 1.7);
  return Math.max(0.0008, rim * (1 - Math.min(1, t) ** 5));
};

/** The place on the scalp in a direction. */
export function onScalp(way: Vec3): number {
  let far = 0.17;
  for (let i = 0; i < 24; i++) {
    const [x, y, z] = add(MIDDLE, way, far);
    const left = scalp(x, y, z);
    far -= left;
    if (Math.abs(left) < 1e-5) break;
  }
  return far;
}

/** 0 at the crown and 1 where the hair ends. Beyond that there is only skin. */
export function hairline(at: Vec3): number {
  const [x, y, z] = subtract(at, MIDDLE);
  const down = Math.atan2(Math.hypot(x, z), y) / RAD;
  return down / curve(EDGE, sideways(Math.atan2(x, -z) / RAD));
}

interface Style {
  count: number;
  /** Where its roots are. */
  t: readonly [number, number];
  around: readonly [number, number];
  metres: readonly [number, number];
  width: readonly [number, number];
  /** How much it is combed to the side. */
  sweep: number;
  /** How far it stands off at its root and at its tip, as a share of the volume there and in metres. */
  root: number;
  tip: number;
}
const STYLES: readonly Style[] = [
  { count: 64, t: [0.05, 0.75], around: [-180, 180], metres: [0.045, 0.062], width: [0.013, 0.021], sweep: 0.5, root: 0.75, tip: 0.003 },
  { count: 46, t: [0.5, 0.95], around: [-60, 54], metres: [0.038, 0.062], width: [0.01, 0.018], sweep: 0.7, root: 0.9, tip: 0.006 },
  { count: 30, t: [0.45, 0.9], around: [58, 122], metres: [0.02, 0.028], width: [0.01, 0.016], sweep: 0.15, root: 0.8, tip: 0.0022 },
  { count: 30, t: [0.45, 0.9], around: [-122, -58], metres: [0.02, 0.028], width: [0.01, 0.016], sweep: -0.15, root: 0.8, tip: 0.0022 },
  { count: 62, t: [0.25, 0.93], around: [115, 245], metres: [0.026, 0.042], width: [0.011, 0.019], sweep: 0.12, root: 0.85, tip: 0.0028 },
];

/** A place on a lock, with the way out of the head and the way along it. */
export interface LockPoint {
  at: Vec3;
  out: Vec3;
  along: Vec3;
}
/** Lays a thin strip of hair along a path, a little higher in its middle. `strip` is the part of the picture that it shows. */
export function lay(patch: Patch, path: readonly LockPoint[], half: (v: number) => number, [left, wide]: readonly [number, number], follow: Follow): void {
  const segments = path.length - 1;
  grid(patch, 2, segments, (u, v) => {
    const { at, out, along } = path[Math.round(v * segments)]!;
    const side = unit(cross(along, out));
    return add(add(at, side, (u * 2 - 1) * half(v)), out, u === 0.5 ? half(v) * 0.42 : 0);
  }, { region: REGIONS.hair, follow, metres: [0, 0], flip: true, spot: (u, v) => [left + wide * u, 0.04 + 0.95 * v] });
}
/** A head of hair is lit as a whole. Every lock for itself would look like a strip of paper. */
export const litAsOne = ({ at, facing }: Patch, middleOf: (at: Vec3) => Vec3 = () => MIDDLE): void =>
  at.forEach((point, i) => (facing[i] = unit(add(scale(unit(subtract(point, middleOf(point))), 0.75), facing[i]!, 0.35))));

export function hair(): Patch[] {
  const cap = newPatch("cap", "hair");
  const rows = 15;
  grid(cap, 48, rows, (u, v) => {
    const around = u * 360;
    const down = Math.max(0.5, v * curve(EDGE, sideways(around)));
    const way = direction(down, around);
    return add(MIDDLE, way, onScalp(way) + (v > 0.999 ? -0.0015 : thickness(v, around)));
  }, {
    region: REGIONS.hair, follow: only("head"), metres: [0, 0], closed: true, flip: true,
    // The picture is laid around the head four times, every second time turned over.
    spot: (u, v) => [Math.abs((((u * 4) % 2) + 2) % 2 - 1) * 0.98 + 0.01, v < 0.8 ? 0.08 + v * 0.45 : 0.44 + (v - 0.8) * 2.8],
  });

  const locks = newPatch("locks", "hair");
  const random = randomFrom(77);
  const between = ([low, high]: readonly [number, number]) => low + (high - low) * random();
  const segments = 5;
  for (const style of STYLES) {
    for (let n = 0; n < style.count; n++) {
      const around = between(style.around);
      const down = between(style.t) * curve(EDGE, sideways(around));
      const long = between(style.metres);
      const width = between(style.width);
      const sweep = style.sweep + (random() - 0.5) * 0.7;
      const lift = 0.0015 + random() * 0.0035;
      const flick = (random() - 0.35) * 0.006;
      let way = direction(down, around);
      const path: LockPoint[] = [];
      for (let k = 0; k <= segments; k++) {
        const share = k / segments;
        const t = hairline(add(MIDDLE, way, 0.09));
        const angle = Math.atan2(way[0], -way[2]) / RAD;
        const high = thickness(Math.min(t, 0.97), angle) * (style.root + (1 - style.root) * share) + lift * (1 - share) + style.tip * share + flick * share * share;
        const at = add(MIDDLE, way, onScalp(way) + high);
        // Away from the crown, and to the side that it is combed to.
        const outwards = unit(subtract([0, -1, 0], scale(way, -way[1])));
        const side = unit(cross(outwards, way));
        const along = unit(add(outwards, side, sweep * (1 - 0.5 * share)));
        path.push({ at, out: way, along });
        way = unit(subtract(add(at, along, long / segments), MIDDLE));
      }
      const strip = 0.24 + random() * 0.1;
      const from = random() * (0.98 - strip);
      lay(locks, path, (v) => (width / 2) * (v < 0.1 ? 0.7 : 1 - 0.75 * v ** 2.4), [from, strip], only("head"));
    }
  }
  for (const patch of [cap, locks]) litAsOne(patch);
  return [cap, locks].map((patch) => ({ ...patch, look: "trousers" }));
}

