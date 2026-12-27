import { IT_BUILDING } from "@night-shift/shared/map";
import { Box3, type Camera, Ray, Vector3 } from "three";
import type { SearchBox } from "./search-box";

/** Metres along the floor from which a box can be searched. */
const REACH = 2.2;
/** Eyes are so much higher than the floor that a box stands on. */
const EYES = [0.3, 2.8] as const;

const toVector = ({ x, y, z }: { x: number; y: number; z: number }) => new Vector3(x, y, z);
const walls = IT_BUILDING.opaque.solids.map(({ center, size }) => new Box3().setFromCenterAndSize(toVector(center), toVector(size)));
const ray = new Ray();
const [lid, hit] = [new Vector3(), new Vector3()];

/** The box that somebody who looks through the camera has in front of them, closely enough to open it. */
export function boxInReach(boxes: Iterable<[id: string, box: SearchBox]>, camera: Camera): [id: string, box: SearchBox] | undefined {
  const eye = camera.position;
  // What is to the right of the camera is always level. What is ahead of it is not.
  const [rightX, , rightZ] = camera.matrixWorld.elements;
  let best: [id: string, box: SearchBox] | undefined;
  let least = 1;
  for (const entry of boxes) {
    const { position, rotation } = entry[1].group;
    const [x, up, z] = [position.x - eye.x, eye.y - position.y, position.z - eye.z];
    if (up < EYES[0] || up > EYES[1] || Math.hypot(x, z) > REACH) continue;
    // Nobody opens it from behind, and most of them have a wall there with another room on its other side.
    if (x * Math.sin(rotation.y) + z * Math.cos(rotation.y) < 0) continue;
    const ahead = x * rightZ - z * rightX;
    const aside = Math.abs(x * rightX + z * rightZ) / (0.35 + 0.6 * Math.max(0, ahead));
    if (ahead > -0.1 && aside < least && !isBehindWall(eye, lid.copy(position).setY(position.y + 0.5))) [best, least] = [entry, aside];
  }
  return best;
}

function isBehindWall(eye: Vector3, place: Vector3): boolean {
  const far = eye.distanceTo(place);
  ray.set(eye, place.sub(eye).divideScalar(far));
  return walls.some((wall) => ray.intersectBox(wall, hit) && hit.distanceTo(eye) < far);
}
