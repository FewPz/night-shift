import { type Matrix4, type Object3D, Vector3 } from "three";
import { wallBetween } from "./sight";

/** Metres along the floor from which a box can be searched, or something done at a rack. */
const REACH = 2.2;
/** Eyes are so much higher than the floor that it stands on. */
const EYES = [0.3, 2.8] as const;

const middle = new Vector3();

/** The thing that somebody has in front of them, closely enough to walk up to it. Its front looks to -z. `view` is the matrix of the camera, which looks where they look. */
export function inReach<Thing extends { readonly group: Object3D }>(things: Iterable<[id: string, thing: Thing]>, eye: Vector3, view: Matrix4): [id: string, thing: Thing] | undefined {
  // What is to the right of the camera is always level. What is ahead of it is not.
  const [rightX, , rightZ] = view.elements;
  let best: [id: string, thing: Thing] | undefined;
  let least = 1;
  for (const entry of things) {
    const { position, rotation } = entry[1].group;
    const [x, up, z] = [position.x - eye.x, eye.y - position.y, position.z - eye.z];
    if (up < EYES[0] || up > EYES[1] || Math.hypot(x, z) > REACH) continue;
    // Nobody reaches it from behind, and most of them have a wall there with another room on its other side.
    if (x * Math.sin(rotation.y) + z * Math.cos(rotation.y) < 0) continue;
    const ahead = x * rightZ - z * rightX;
    const aside = Math.abs(x * rightX + z * rightZ) / (0.25 + 0.6 * Math.max(0, ahead));
    if (ahead > -0.1 && aside < least && !wallBetween(eye, middle.copy(position).setY(position.y + 0.5))) [best, least] = [entry, aside];
  }
  return best;
}
