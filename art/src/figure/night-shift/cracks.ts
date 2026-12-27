// What one blow did to the glass of the screen: cracks that run out from it like a spider web, pieces that lie a
// little askew between them, and a corner that fell out. Metres from the middle of the screen, x to the right and y up
// for whoever looks at it.
import type { Vec2 } from "../../../../apps/web/src/game/building/mesh";
import { clamp, noise, step } from "../../noise";

/** Where it was hit: above one of the eyes. */
export const BLOW: Vec2 = [0.036, 0.055];

/** Cracks that run outwards: which way, counted against the clock from the right, and how far. */
const RAYS = [
  [-0.12, 1], [0.35, 0.02], [0.86, 0.017], [1.45, 1], [1.98, 1], [2.36, 0.034], [2.8, 0.128], [3.2, 0.03], [3.66, 0.098],
  [4.02, 0.045], [4.4, 1], [4.8, 0.05], [5.22, 1], [5.68, 0.036],
] as const;
/** Cracks that join them, at about these distances, and how many of the gaps between two rays they cross. */
const RINGS = [[0.0075, 1], [0.0155, 0.85], [0.027, 0.62], [0.043, 0.36]] as const;
const TURN = 2 * Math.PI;

/** Which way the rays run at every half millimetre: nearly straight, as glass breaks, but none of them quite. */
const ANGLES = RAYS.map(([angle], ray) => Float32Array.from({ length: 480 }, (_, i) => {
  const far = i * 0.0005;
  return angle + ((noise(far * 34, ray * 3.7 + 1, 61) - 0.5) * 0.3 * step(0, 0.015, far)) / (1 + far * 14);
}));
const angleOf = (ray: number, far: number) => {
  const at = Math.min(478, far * 2000);
  const i = Math.floor(at);
  return ANGLES[ray]![i]! + (ANGLES[ray]![i + 1]! - ANGLES[ray]![i]!) * (at - i);
};
const reachOf = (ray: number) => RAYS[ray]![1];
const radiusOf = (ring: number, ray: number) => RINGS[ring]![0] * (0.74 + 0.52 * noise(ring * 7.1 + 3, ray * 3.3, 71));
const crossed = (ring: number, ray: number) => noise(ring * 5.3 + 9, ray * 7.7 + 2, 73) < RINGS[ring]![1];
const place = (ray: number, far: number): Vec2 => {
  const angle = angleOf(ray, far);
  return [far * Math.cos(angle), far * Math.sin(angle)];
};

/** How far a place is from a line between two others, and on which side of it. */
function besideLine([x, y]: Vec2, [ax, ay]: Vec2, [bx, by]: Vec2): number {
  const [dx, dy] = [bx - ax, by - ay];
  const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy));
  const far = Math.sqrt((x - ax - dx * t) ** 2 + (y - ay - dy * t) ** 2);
  return (x - ax) * dy - (y - ay) * dx < 0 ? -far : far;
}

/** What the blow did to a place on the glass. */
export interface Broken {
  /** Metres to the nearest crack, less than 0 on its one side, how wide that crack gapes, and how much light it catches. */
  crack: number;
  gap: number;
  catches: number;
  /** A number for the piece of glass that it belongs to, from 0 to 1, and how much that piece has moved. */
  piece: number;
  moved: number;
  /** Metres from the blow. */
  far: number;
}

export function broken(x: number, y: number): Broken {
  const [px, py] = [x - BLOW[0], y - BLOW[1]];
  const far = Math.sqrt(px * px + py * py);
  const angle = Math.atan2(py, px);
  let crack = 1;
  let gap = 0;
  // Which crack it is, and how far out: it only shines where it leans towards somebody.
  let [which, out] = [0, 0];
  const offer = (distance: number, wide: number, name: number, along: number) => {
    // Wide cracks win over fine ones beside them.
    if (Math.abs(distance) - wide >= Math.abs(crack) - gap) return;
    crack = distance;
    gap = wide;
    which = name;
    out = along;
  };
  // Goes around once to find the rays on both sides.
  let [before, after, least, most] = [-1, -1, 9, 9];
  RAYS.forEach((_, ray) => {
    const off = angle - angleOf(ray, far);
    const turned = off - TURN * Math.floor(off / TURN);
    if (far <= reachOf(ray)) {
      if (turned < least) [before, least] = [ray, turned];
      if (TURN - turned < most) [after, most] = [ray, TURN - turned];
    }
    const signed = turned > Math.PI ? turned - TURN : turned;
    if (Math.abs(signed) > 1) return;
    const beyond = Math.max(0, far - reachOf(ray));
    const across = far * Math.sin(signed);
    const aside = Math.sqrt(across * across + beyond * beyond);
    // They are finer further out.
    offer(signed < 0 ? -aside : aside, 0.0003 * (1 - 0.72 * Math.min(1, far / Math.min(0.11, reachOf(ray)))), ray * 5.1 + 2, far * 55);
  });
  let ringsInside = 0;
  if (before >= 0 && after >= 0 && far < 0.075) {
    RINGS.forEach((_, ring) => {
      const [a, b] = [radiusOf(ring, before), radiusOf(ring, after)];
      if (a > reachOf(before) || b > reachOf(after) || !crossed(ring, before) || before === after) return;
      const distance = besideLine([px, py], place(before, a), place(after, b));
      if (distance > 0) ringsInside = ring + 1;
      offer(distance, 0.00017, 200 + ring * 11.3 + before * 7.9, 4);
    });
  }
  return { crack, gap, catches: noise(which, out, 67) ** 1.6, piece: noise(before * 13.7 + 5, ringsInside * 9.1 + 3, 79), moved: step(0.085, 0.004, far), far };
}

/** The edge along which the corner fell out, from the top of the glass to its right side. It follows two of the cracks. */
export const EDGE: readonly Vec2[] = [
  [0.0405, 0.0965], [0.0418, 0.0856], [0.0392, 0.0758], [0.0447, 0.0712], [0.0506, 0.0688], [0.0524, 0.0612], [0.0585, 0.0561], [0.0668, 0.0528], [0.079, 0.0494],
];
/** The same, and on beyond the glass at both ends. */
const FENCE: readonly Vec2[] = [[0.04, 1], ...EDGE, [1, 0.0494]];
/** Metres into the hole, and less than 0 on the glass that is still there. Nobody needs to know it further away than this. */
const FAR = 0.03;
export function inHole(x: number, y: number): number {
  if (x < EDGE[2]![0] - FAR || y < EDGE.at(-1)![1] - FAR) return -FAR;
  let near = FAR;
  for (let i = 1; i < EDGE.length; i++) near = Math.min(near, Math.abs(besideLine([x, y], EDGE[i - 1]!, EDGE[i]!)));
  // Whoever goes from inside the hole to its corner does not have to cross its edge.
  const [dx, dy] = [0.085 - x, 0.1025 - y];
  let inside = true;
  for (let i = 1; i < FENCE.length && inside; i++) {
    const [ax, ay] = FENCE[i - 1]!;
    const [bx, by] = FENCE[i]!;
    const cross = dx * (by - ay) - dy * (bx - ax);
    if (Math.abs(cross) < 1e-12) continue;
    const s = ((ax - x) * (by - ay) - (ay - y) * (bx - ax)) / cross;
    const t = ((ax - x) * dy - (ay - y) * dx) / cross;
    if (s > 0 && s < 1 && t >= 0 && t < 1) inside = false;
  }
  return inside ? near : -near;
}
