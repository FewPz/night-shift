import { BOX_SIZES, IT_BUILDING } from "@night-shift/shared/map";
import { Box3, type Camera, Frustum, Matrix4, Ray, Sphere, Vector3 } from "three";
import type { SearchBox } from "./search-box";

/** Metres from which a box is only a few pixels in the haze. */
const FAR = 40;
/** Metres around a box that its lid reaches when it opens, and its shadow in the light of a torch. */
const AROUND = 1.6;
/** Metres beside a box where it is looked for as well, so that it is there before somebody has come around the corner. */
const BESIDE = 0.2;
/** Metres above the floor where it is looked for, up to the handle of the case and a lid that stands open. */
const HEIGHTS = [0.05, 0.5, 1];

/** A place at a box, and the wall that was in front of it the last time. */
interface Spot {
  at: Vector3;
  wall: Box3 | undefined;
}

const toVector = ({ x, y, z }: { x: number; y: number; z: number }) => new Vector3(x, y, z);
const walls = IT_BUILDING.opaque.solids.map(({ center, size }) => new Box3().setFromCenterAndSize(toVector(center), toVector(size)));
const [ray, hit] = [new Ray(), new Vector3()];
const [frustum, matrix, sphere] = [new Frustum(), new Matrix4(), new Sphere(new Vector3(), AROUND)];
const spots = new WeakMap<SearchBox, Spot[]>();

/** Tells of a wall whether it is between two places. */
function between(eye: Vector3, place: Vector3): (wall: Box3) => boolean {
  const far = eye.distanceTo(place);
  ray.origin.copy(eye);
  ray.direction.subVectors(place, eye).divideScalar(far);
  // A camera that was pushed into a wall still shows what is behind it.
  return (wall) => ray.intersectBox(wall, hit) !== null && hit.distanceTo(eye) < far && !wall.containsPoint(eye);
}

/** A wall between two places, if there is one. The one that is most likely is tried first, because that is much faster. */
export function wallBetween(eye: Vector3, place: Vector3, likely?: Box3): Box3 | undefined {
  const isBetween = between(eye, place);
  return likely && isBetween(likely) ? likely : walls.find(isBetween);
}

/** How many walls and floors are between two places. Nobody has to know about more than `most`. */
export function wallsBetween(eye: Vector3, place: Vector3, most: number): number {
  const isBetween = between(eye, place);
  let count = 0;
  for (const wall of walls) if (isBetween(wall) && ++count === most) break;
  return count;
}

/** Tells whether a camera can see a box, which has to stay where it is. Most of them are in other rooms. */
export function sightOf(camera: Camera): (box: SearchBox) => boolean {
  frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  return (box) => {
    sphere.center.copy(box.group.position);
    if (sphere.center.distanceTo(camera.position) > FAR || !frustum.intersectsSphere(sphere)) return false;
    return spotsOf(box).some((spot) => {
      spot.wall = wallBetween(camera.position, spot.at, spot.wall);
      return !spot.wall;
    });
  };
}

function spotsOf(box: SearchBox): Spot[] {
  let all = spots.get(box);
  if (!all) {
    const [width, , depth] = BOX_SIZES[box.kind];
    const [aside, ahead] = [width / 2 + BESIDE, depth / 2 + BESIDE];
    all = [-aside, 0, aside].flatMap((x) => [-ahead, ahead].flatMap((z) => HEIGHTS.map((y) => ({ at: box.group.localToWorld(new Vector3(x, y, z)), wall: undefined }))));
    spots.set(box, all);
  }
  return all;
}
