import type { Point3 } from "@night-shift/shared/map";
import type { PerspectiveCamera } from "three";

/** Where somebody stands: in front of the lift on the left, below the lamp. */
export const PLACE: Point3 = [13.05, 4.8, 27.4];
/** From their feet to the top of their head, in metres. */
export const TALL = 1.8;

/** A place for the camera. */
interface View {
  at: Point3;
  /** What is in the middle of the picture, as far away as whoever stands there. */
  look: Point3;
  /** From the top of the picture to its bottom, in degrees. */
  fov: number;
}
/** For the launch page. The still pictures were taken from there as well. */
interface Shot extends View {
  /** Width of the still picture for a height of 1. */
  aspect: number;
}
const WIDE: Shot = { at: [12.5, 7.1, 36.2], look: [13.05, 5.62, 27.4], fov: 22, aspect: 2.4 };
/** For telephones and tablets that are held upright. `Backdrop` changes over at the same width. */
const UPRIGHT: Shot = { at: [12.5, 7.1, 36.2], look: [13.05, 5.385, 27.4], fov: 24.5, aspect: 0.62 };
const UPRIGHT_UNTIL = 4 / 5;

/** How somebody is seen who stands next to a sheet of the binder. */
interface Stand {
  /** Where their middle is in the picture, from -1 to 1. */
  x: number;
  y: number;
  /** How much of its height they take up. */
  share: number;
  fov: number;
}
const BESIDE: Stand = { x: 0.46, y: -0.14, share: 0.66, fov: 22 };
/** The sheet begins below their feet. */
const ABOVE: Stand = { x: 0, y: 0.5, share: 0.34, fov: 32 };
/** Width of a page for a height of 1 that has no room beside a sheet. The styles change over at the same width. */
const ABOVE_UNTIL = 6 / 5;
/** Seconds until the camera is there. */
const WALK = 1.5;

/** Where the camera has to be for that, on a page of this width for a height of 1. */
export function standing(aspect: number): View {
  const { x, y, share, fov } = aspect <= ABOVE_UNTIL ? ABOVE : BESIDE;
  const half = Math.tan((fov * Math.PI) / 360);
  const far = TALL / share / (2 * half);
  // It comes closer on the line from which the launch page looks.
  const middle: Point3 = [PLACE[0], PLACE[1] + TALL / 2, PLACE[2]];
  const way = middle.map((value, i) => value - WIDE.at[i]!) as [number, number, number];
  const long = Math.hypot(...way);
  const at = middle.map((value, i) => value - (way[i]! / long) * far) as [number, number, number];
  // Then it turns away from them to the other side.
  const aside = Math.atan(x * half * aspect);
  const turn = Math.atan2(way[0], way[2]) + aside;
  const rise = Math.asin(way[1] / long) - Math.atan(y * half * Math.cos(aside));
  return { at, look: [at[0] + Math.sin(turn) * Math.cos(rise) * far, at[1] + Math.sin(rise) * far, at[2] + Math.cos(turn) * Math.cos(rise) * far], fov };
}

/** How far the camera leans to the side and up when the pointer is at the edge of the page, in metres. */
const LEAN = [0.2, 0.09] as const;

/** The angle from top to bottom when only a share of the height is shown, or more than all of it. */
const shown = (fov: number, share: number) => (Math.atan(Math.tan((fov * Math.PI) / 360) * share) * 360) / Math.PI;

/** A view on the way from one to another, which begins and ends gently. */
function between(from: View, to: View, way: number): View {
  const gone = way * way * (3 - 2 * way);
  const mix = (a: number, b: number) => a + (b - a) * gone;
  const point = (a: Point3, b: Point3): Point3 => [mix(a[0], b[0]), mix(a[1], b[1]), mix(a[2], b[2])];
  return { at: point(from.at, to.at), look: point(from.look, to.look), fov: mix(from.fov, to.fov) };
}

/** Holds the camera like somebody who breathes and tries not to move. */
export class Hand {
  private readonly lean = { x: 0, y: 0 };
  /** How far it has walked to the place beside a sheet, from 0 to 1. */
  private walked = 0;

  constructor(private readonly camera: PerspectiveCamera) {}

  /**
   * `pointer` goes from -1 to 1 in both directions. At second 0 the picture is exactly the still one,
   * from which the scene fades in. `beside` makes room for a sheet, at once if nothing may move.
   */
  update(seconds: number, delta: number, pointer: { x: number; y: number }, beside = false, still = false): void {
    const { aspect } = this.camera;
    const shot = aspect < UPRIGHT_UNTIL ? UPRIGHT : WIDE;
    // Like a picture that covers the page: narrow pages lose the sides, very wide ones top and bottom.
    const home = { ...shot, fov: shown(shot.fov, Math.min(1, shot.aspect / aspect)) };
    const goal = beside ? 1 : 0;
    this.walked = still ? goal : Math.max(0, Math.min(1, this.walked + (beside ? delta : -delta) / WALK));
    this.point(this.walked > 0 ? between(home, standing(aspect), this.walked) : home, 1, seconds, delta, pointer);
  }

  /** `share` is how much more or less than the whole height of the view this page shows. */
  point({ at, look, fov }: View, share: number, seconds: number, delta: number, pointer: { x: number; y: number }): void {
    const { camera, lean } = this;
    const follow = 1 - Math.exp(-1.6 * delta);
    lean.x += (pointer.x - lean.x) * follow;
    lean.y += (pointer.y - lean.y) * follow;
    const awake = 1 - Math.exp(-seconds / 5);
    const aside = lean.x * LEAN[0] + (Math.sin(seconds * 0.21) * 0.07 + Math.sin(seconds * 0.47) * 0.018) * awake;
    const up = lean.y * LEAN[1] + (Math.sin(seconds * 0.33) * 0.03 + Math.sin(seconds * 1.05) * 0.006) * awake;
    // To the side is along the picture, wherever the camera looks.
    const [x, z] = [at[0] - look[0], at[2] - look[2]];
    const far = Math.hypot(x, z);
    camera.position.set(at[0] + (aside * z) / far, at[1] + up, at[2] - (aside * x) / far);
    camera.lookAt(...look);
    camera.fov = shown(fov, share);
    camera.updateProjectionMatrix();
  }
}
