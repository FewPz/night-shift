import type { Role } from "@night-shift/shared";
import { IT_BUILDING } from "@night-shift/shared/map";
import type { PerspectiveCamera, SpotLight } from "three";
import { Hand } from "../menu/shot";
import type { Shaft } from "./shaft";

const { camera: VIEW, lamp: LAMP } = IT_BUILDING.data.lineUp;
const MIDDLE = { x: 0, y: 0 };
/** Width of the picture for a height of 1. Narrower pages see more above and below, instead of cutting off somebody at the side. */
const WIDE = 16 / 9;
/** Far thicker than during a match, in which people have to find each other. */
export const LINE_UP_HAZE = { color: "#122123", density: 0.075 } as const;
export const LINE_UP_LAMP = { color: "#e4efe9", brightness: 95, angle: 0.47 } as const;

/** Looks at everybody in the line-up before a match. */
export class LineUpView {
  private readonly hand: Hand;
  private seconds = 0;

  constructor(private readonly camera: PerspectiveCamera) {
    this.hand = new Hand(camera);
  }

  /** `pointer` is where the mouse is, from -1 to 1 in both directions, or nothing for people whom it makes ill when the camera moves. */
  update(lamp: SpotLight | null, shaft: Shaft, role: Role, pointer: { x: number; y: number } | undefined, delta: number): void {
    if (pointer) this.seconds += delta;
    this.hand.point(VIEW, Math.max(1, WIDE / this.camera.aspect), this.seconds, delta, pointer ?? MIDDLE);
    const { at, look } = LAMP[role];
    shaft.fallOn(look[0], 0, look[2], 1);
    lamp?.position.set(...at);
    lamp?.target.position.set(...look);
    lamp?.target.updateMatrixWorld();
  }
}
