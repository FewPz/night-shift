import { type Camera, Vector3 } from "three";

/** A mark stays so many pixels away from the edge of the screen, and above the lowest share of it, where the HUD is. */
const [EDGE, LOWEST] = [84, 0.32];

export interface OnScreen {
  /** In pixels, from the upper left. */
  x: number;
  y: number;
  /** The way to it from there in degrees, clockwise from the top, if it is not on the screen. */
  way: number | undefined;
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
  let way: number | undefined;
  if (!isAhead || Math.abs(right) >= wide || Math.abs(up) >= high) {
    way = (Math.atan2(right, up) * 180) / Math.PI;
    const scale = Math.min(wide / Math.max(1e-3, Math.abs(right)), high / Math.max(1e-3, Math.abs(up)));
    right *= scale;
    up *= scale;
  }
  return { x: halfWide + right, y: halfHigh - up, way };
}

const seen = new Vector3();
