import { type Camera, Vector3 } from "three";

/** A mark stays so many pixels away from the edge of the screen, and above the lowest share of it, where the HUD is. */
const [EDGE, LOWEST] = [84, 0.32];

export interface OnScreen {
  /** In pixels, from the upper left. */
  x: number;
  y: number;
  /** The way to it from there in degrees, clockwise from the top, if it is not on the screen. */
  way: number | undefined;
  /** Whether the place itself is on the screen. Its mark can still be away from it, because the HUD is there. */
  isInView: boolean;
}

/** Where a place in the building is seen, also through walls. Whatever is not on the screen is shown at its edge. */
export function onScreen(camera: Camera, { width, height }: { width: number; height: number }, at: Vector3): OnScreen {
  const [halfWide, halfHigh] = [width / 2, height / 2];
  camera.updateMatrixWorld();
  seen.copy(at).applyMatrix4(camera.matrixWorldInverse);
  const isAhead = seen.z < 0;
  // What is behind them is shown at the lower edge: turn around.
  let [right, up] = [seen.x, isAhead ? seen.y : -Math.abs(seen.y)];
  if (isAhead) {
    seen.applyMatrix4(camera.projectionMatrix);
    [right, up] = [seen.x * halfWide, seen.y * halfHigh];
  }
  const [wide, high] = [halfWide - EDGE, up > 0 ? halfHigh - EDGE : halfHigh - height * LOWEST];
  const isInView = isAhead && Math.abs(right) < halfWide && Math.abs(up) < halfHigh;
  let way: number | undefined;
  if (!isAhead || Math.abs(right) >= wide || Math.abs(up) >= high) {
    way = (Math.atan2(right, up) * 180) / Math.PI;
    const scale = Math.min(wide / Math.max(1e-3, Math.abs(right)), high / Math.max(1e-3, Math.abs(up)));
    right *= scale;
    up *= scale;
  }
  return { x: halfWide + right, y: halfHigh - up, way, isInView };
}

/** The room that a mark with its label takes, in pixels. */
const ROOM = [150, 76] as const;

/** Moves marks that would lie on each other apart, each of them half of the shorter way. The ways out in the north are one above the other. */
export function keepApart(marks: readonly OnScreen[], [roomWide, roomHigh]: readonly [wide: number, high: number] = ROOM): void {
  // One that has moved can come too close to a third one.
  for (let round = 0; round < marks.length; round++) {
    marks.forEach((a, i) => {
      for (const b of marks.slice(i + 1)) {
        const [right, down] = [b.x - a.x, b.y - a.y];
        const [wide, high] = [roomWide - Math.abs(right), roomHigh - Math.abs(down)];
        if (wide <= 0 || high <= 0) continue;
        const [x, y] = high < wide ? [0, (down < 0 ? -high : high) / 2] : [(right < 0 ? -wide : wide) / 2, 0];
        Object.assign(a, { x: a.x - x, y: a.y - y });
        Object.assign(b, { x: b.x + x, y: b.y + y });
      }
    });
  }
}

const seen = new Vector3();
