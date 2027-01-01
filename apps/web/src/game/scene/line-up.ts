import type { Role } from "@night-shift/shared";
import { IT_BUILDING, type Point3 } from "@night-shift/shared/map";
import { MathUtils, type PerspectiveCamera, type SpotLight, Vector3 } from "three";
import { Hand } from "../menu/shot";
import type { Shaft } from "./shaft";

const { camera: VIEW, lamp: LAMP, ghost: GHOST } = IT_BUILDING.data.lineUp;
const MIDDLE = { x: 0, y: 0 };
/** What one of them takes up, in metres: to each side of their middle, and above the floor. */
const SIZE = { survivor: { aside: 0.36, tall: 1.92 }, ghost: { aside: 0.7, tall: 2.1 } } as const;
/** How fast the camera makes room for somebody who has come, in shares a second. */
const MAKES_ROOM = 3;
/** Far thicker than during a match, in which people have to find each other. */
export const LINE_UP_HAZE = { color: "#122123", density: 0.075 } as const;
export const LINE_UP_LAMP = { color: "#e4efe9", brightness: 95, angle: 0.47 } as const;

/** The part of the page with nothing in front of it, from -1 to 1 to the right and up. */
export interface Room {
  left: number;
  right: number;
  bottom: number;
  top: number;
}
export const WHOLE_PAGE: Room = { left: -0.95, right: 0.95, bottom: -0.9, top: 0.8 };

/** How the picture is cut out of what the camera sees: how much larger, and how far to the right and up. */
interface Cut {
  zoom: number;
  x: number;
  y: number;
}

const ahead = new Vector3().subVectors(new Vector3(...VIEW.look), new Vector3(...VIEW.at)).normalize();
const right = new Vector3(0, 1, 0).cross(ahead).negate().normalize();
const up = new Vector3().crossVectors(right, ahead);

/**
 * Shows everybody as large as the room allows, and with their feet at the bottom of it. The picture is moved and the camera is not turned for
 * that, so that the walls stay upright.
 */
export function cutFor(people: readonly Point3[], room: Room, aspect: number): Cut {
  const [across, along] = [[] as number[], [] as number[]];
  for (const at of people) {
    const { aside, tall } = SIZE[at === GHOST.at ? "ghost" : "survivor"];
    const feet = new Vector3(...at).sub(new Vector3(...VIEW.at));
    const far = feet.dot(ahead);
    across.push((feet.dot(right) - aside) / far, (feet.dot(right) + aside) / far);
    along.push(feet.dot(up) / far, (feet.dot(up) + tall) / far);
  }
  const [from, to, low, high] = [Math.min(...across), Math.max(...across), Math.min(...along), Math.max(...along)];
  const zoom = Math.min(((room.right - room.left) * aspect) / (to - from), (room.top - room.bottom) / (high - low));
  return {
    zoom,
    x: (room.left + room.right) / 2 - (((from + to) / 2) * zoom) / aspect,
    y: room.bottom - low * zoom,
  };
}

/** Looks at everybody in the line-up before a match. */
export class LineUpView {
  private readonly hand: Hand;
  private seconds = 0;
  private cut?: Cut;

  constructor(private readonly camera: PerspectiveCamera) {
    this.hand = new Hand(camera);
  }

  /** `pointer` is where the mouse is, from -1 to 1 in both directions, or nothing for people whom it makes ill when the camera moves. */
  update(people: readonly Point3[], room: Room, pointer: { x: number; y: number } | undefined, delta: number): void {
    const { camera } = this;
    if (pointer) this.seconds += delta;
    if (people.length > 0) {
      const goal = cutFor(people, room, camera.aspect);
      const now = this.cut ?? goal;
      const way = pointer ? 1 - Math.exp(-MAKES_ROOM * delta) : 1;
      this.cut = { zoom: MathUtils.lerp(now.zoom, goal.zoom, way), x: MathUtils.lerp(now.x, goal.x, way), y: MathUtils.lerp(now.y, goal.y, way) };
    }
    const { zoom, x, y } = this.cut ?? { zoom: 1 / Math.tan((VIEW.fov * Math.PI) / 360), x: 0, y: 0 };
    camera.setViewOffset(camera.aspect, 1, (-x * camera.aspect) / 2, y / 2, camera.aspect, 1);
    this.hand.point({ ...VIEW, fov: (Math.atan(1 / zoom) * 360) / Math.PI }, 1, this.seconds, delta, pointer ?? MIDDLE);
  }

  /** The lamp of the side that somebody is on. */
  light(lamp: SpotLight | null, shaft: Shaft, role: Role): void {
    const { at, look } = LAMP[role];
    shaft.fallOn(look[0], 0, look[2], 1);
    lamp?.position.set(...at);
    lamp?.target.position.set(...look);
    lamp?.target.updateMatrixWorld();
  }

  /** Every other picture is as large as its page. */
  leave(): void {
    if (this.camera.view?.enabled) this.camera.clearViewOffset();
  }
}
