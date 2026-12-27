import type { PerspectiveCamera } from "three";
import type { Vec3 } from "../building/mesh";

/** A place for the camera. The still pictures were taken from there as well. */
interface Shot {
  at: Vec3;
  /** What is in the middle of the picture, as far away as whoever stands there. */
  look: Vec3;
  /** From the top of the still picture to its bottom, in degrees. */
  fov: number;
  /** Width of the still picture for a height of 1. */
  aspect: number;
}
const WIDE: Shot = { at: [12.5, 7.1, 36.2], look: [13.05, 5.62, 27.4], fov: 22, aspect: 2.4 };
/** For telephones and tablets that are held upright. `Backdrop` changes over at the same width. */
const UPRIGHT: Shot = { at: [12.5, 7.1, 36.2], look: [13.05, 5.385, 27.4], fov: 24.5, aspect: 0.62 };
const UPRIGHT_UNTIL = 4 / 5;

/** How far the camera leans to the side and up when the pointer is at the edge of the page, in metres. */
const LEAN = [0.2, 0.09] as const;

/** Holds the camera like somebody who breathes and tries not to move. */
export class Hand {
  private readonly lean = { x: 0, y: 0 };

  constructor(private readonly camera: PerspectiveCamera) {}

  /**
   * `pointer` goes from -1 to 1 in both directions. At second 0 the picture is exactly the still one,
   * from which the scene fades in.
   */
  update(seconds: number, delta: number, pointer: { x: number; y: number }): void {
    const { camera, lean } = this;
    const { at, look, fov, aspect } = camera.aspect < UPRIGHT_UNTIL ? UPRIGHT : WIDE;
    const follow = 1 - Math.exp(-1.6 * delta);
    lean.x += (pointer.x - lean.x) * follow;
    lean.y += (pointer.y - lean.y) * follow;
    const awake = 1 - Math.exp(-seconds / 5);
    const aside = lean.x * LEAN[0] + (Math.sin(seconds * 0.21) * 0.07 + Math.sin(seconds * 0.47) * 0.018) * awake;
    const up = lean.y * LEAN[1] + (Math.sin(seconds * 0.33) * 0.03 + Math.sin(seconds * 1.05) * 0.006) * awake;
    camera.position.set(at[0] + aside, at[1] + up, at[2]);
    camera.lookAt(...look);
    // Like a picture that covers the page: narrow pages lose the sides, very wide ones top and bottom.
    const half = Math.tan((fov * Math.PI) / 360) * Math.min(1, aspect / camera.aspect);
    camera.fov = (Math.atan(half) * 360) / Math.PI;
    camera.updateProjectionMatrix();
  }
}
