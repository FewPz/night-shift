import type { Role } from "@night-shift/shared";
import type { MovementWorld, Vec3 } from "@night-shift/shared/movement";
import { MathUtils, PerspectiveCamera, type SpotLight, Vector3 } from "three";
import type { Point } from "../figure/hand";
import { DROPS, type Held, type Way } from "../figure/kill";

const { clamp, lerp, smootherstep, smoothstep } = MathUtils;

/** Where the camera is and what it looks at, seen from the feet of the ghost. Whom it holds is ahead of it, to -z. */
export interface Shot {
  readonly eye: Point;
  readonly aim: Point;
  /** How much it sees from top to bottom, in degrees. */
  readonly fov: number;
}
/** It moves slowly from the first one to the second. */
type Take = readonly [Shot, Shot];

/** Until the ghost has them in front of it: through its own eyes, down into their face, nearer and nearer. */
const LOOKS_DOWN: Take = [
  { eye: [0.12, 1.52, -0.12], aim: [0.02, 1.08, -0.66], fov: 48 },
  { eye: [0.08, 1.44, -0.26], aim: [0.02, 1.08, -0.68], fov: 40 },
];
/** The same for whom it holds: over their shoulder, up to what bends over them. */
const LOOKS_UP: Take = [
  { eye: [0.42, 0.98, -1.22], aim: [-0.04, 1.22, -0.1], fov: 52 },
  { eye: [0.36, 0.98, -1.1], aim: [-0.04, 1.26, -0.1], fov: 46 },
];
/** While it kills them: on the side of its blade, near enough to see nothing else. Whom it lifts is seen from below, and whom it presses down from low above the floor. */
const KILLS: Readonly<Record<Way, Take>> = {
  0: [
    { eye: [1.28, 1.3, -1.12], aim: [0, 1.06, -0.4], fov: 46 },
    { eye: [1.06, 1.24, -1], aim: [0, 1.08, -0.42], fov: 42 },
  ],
  1: [
    { eye: [1.5, 0.92, -1.3], aim: [0, 1.12, -0.42], fov: 52 },
    { eye: [1.36, 0.72, -1.24], aim: [0, 1.22, -0.42], fov: 50 },
  ],
  2: [
    { eye: [-1.2, 1.1, -1.75], aim: [0, 0.75, -0.4], fov: 50 },
    { eye: [-0.85, 0.78, -2.05], aim: [0.1, 0.52, -0.42], fov: 45 },
  ],
};
/** When it has let go of them: further away, and down with them. */
const FALLS: Take = [
  { eye: [1.5, 1.3, -1.9], aim: [0, 0.95, -0.4], fov: 50 },
  { eye: [1.42, 1.2, -1.85], aim: [0.02, 0.5, -0.62], fov: 50 },
];
/** The same for whom it has pressed onto the floor. */
const LEAVES_THEM: Take = [
  { eye: [-1.75, 1, -1.95], aim: [0, 0.75, -0.4], fov: 50 },
  { eye: [-1.8, 1.15, -2.05], aim: [0.02, 0.6, -0.45], fov: 50 },
];
const fallsOf = (way: Way): Take => (way === 2 ? LEAVES_THEM : FALLS);
/** Seconds in which it would get all the way there before the first stab, from the eyes of the ghost to its side, and until somebody who falls is on the floor. */
const [NEARS, SWINGS, DOWN] = [3.5, 0.35, 0.9];

const mix = (from: Shot, to: Shot, share: number): Shot => {
  const between = (part: "eye" | "aim") => from[part].map((at, i) => lerp(at, to[part][i]!, share)) as unknown as Point;
  return { eye: between("eye"), aim: between("aim"), fov: lerp(from.fov, to.fov, share) };
};

/**
 * What the camera shows of somebody whom the ghost holds. `isHeld` is for whoever sees it with their eyes, and `isCalm` for people
 * whom it makes ill when the camera moves by itself: for them it only jumps from one picture to the next.
 */
export function shotOf({ since, kills, way = 0 }: Held, isHeld: boolean, isCalm: boolean): Shot {
  const during = ([from, to]: Take, share: number) => mix(from, to, isCalm ? 1 : clamp(share, 0, 1));
  const holds = during(isHeld ? LOOKS_UP : LOOKS_DOWN, since / NEARS);
  if (kills < 0) return holds;
  if (kills >= DROPS) return during(fallsOf(way), smoothstep(kills - DROPS, 0.1, DOWN));
  const stabs = during(KILLS[way], kills / DROPS);
  return isCalm ? stabs : mix(holds, stabs, smootherstep(kills, 0, SWINGS));
}

/** The light on them: over the right shoulder of whoever films it, and softer than a torch, which would leave nothing of a white shirt. */
export const FILM_LAMP = { color: "#e9f0ff", brightness: 60, angle: 0.6 } as const;
const LAMP_AT = new Vector3(0.6, 0.45, 0.2);
/** Seconds in which the camera gets there, and back to where it is during the match. */
const [COMES, LEAVES] = [0.18, 0.5];
/** Metres that it keeps from what is in its way, and from the middle of whom it looks past. Nearer than that they are not drawn. */
const [MARGIN, SKIN] = [0.2, { ghost: 0.75, survivor: 0.3 }] as const;

/** Takes the camera over while the ghost holds somebody, and gives it back afterwards. */
export class Film {
  /** How far the camera has left its usual place, from 0 to 1. */
  private share = 0;
  /** Whether the ghost is seen from its right side, or from its left one, which is -1. */
  private side = 1;
  private was: Held | undefined;
  private shot: Shot | undefined;
  private readonly from = new Vector3();
  private readonly eye = new Vector3();
  private readonly aim = new Vector3();
  private readonly way = new Vector3();
  private readonly shows = new PerspectiveCamera();

  constructor(private readonly world: Pick<MovementWorld, "raycast">) {}

  get isOn(): boolean {
    return this.share > 0;
  }

  /** Nothing is seen of where the camera is during the match. */
  get isAll(): boolean {
    return this.share === 1;
  }

  /** Somebody else is watched from now on, somewhere else. */
  cut(): void {
    this.share = 0;
  }

  /** Moves a camera that is where it should be during the match. `held` is missing when it goes back there. */
  update(camera: PerspectiveCamera, fov: number, held: Held | undefined, ghost: Vec3, victim: Vec3, isHeld: boolean, isCalm: boolean, delta: number): void {
    if (held) {
      // The side with more room, and the one of its blade if there is enough.
      if (!this.was) this.side = this.roomOn(1, held, ghost, victim) + 0.3 > this.roomOn(-1, held, ghost, victim) ? 1 : -1;
      this.shot = shotOf(held, isHeld, isCalm);
      this.place(this.shot, ghost, victim);
    }
    this.was = held;
    const change = isCalm ? 1 : delta / (held ? COMES : LEAVES);
    this.share = clamp(this.share + (held ? change : -change), 0, 1);
    const { shot, shows, share } = this;
    if (share === 0 || !shot) return void zoom(camera, fov);
    const there = smootherstep(share, 0, 1);
    camera.position.lerp(shows.position, there);
    camera.quaternion.slerp(shows.quaternion, there);
    zoom(camera, lerp(fov, shot.fov, there));
  }

  /** Lights what is seen. */
  light(lamp: SpotLight, camera: PerspectiveCamera): void {
    const { way, aim, share, world } = this;
    way.copy(LAMP_AT).applyQuaternion(camera.quaternion);
    const far = way.length();
    way.divideScalar(far);
    const free = Math.max(0, Math.min(far, world.raycast(camera.position, way, far + MARGIN) - MARGIN));
    lamp.position.lerp(way.multiplyScalar(free).add(camera.position), share);
    lamp.target.position.lerp(aim, share);
  }

  /** Whether the camera is inside of somebody, whom it would only see from within. */
  isInside({ x, z }: Vec3, role: Role, camera: PerspectiveCamera): boolean {
    return Math.hypot(camera.position.x - x, camera.position.z - z) < SKIN[role];
  }

  private place({ eye, aim }: Shot, ghost: Vec3, victim: Vec3): void {
    const { shows, side, way, world } = this;
    toWorld(aim, side, ghost, victim, this.aim);
    toWorld(eye, side, ghost, victim, this.eye);
    way.subVectors(this.eye, this.aim);
    const far = way.length();
    way.divideScalar(far);
    const free = Math.max(MARGIN, Math.min(far, world.raycast(this.aim, way, far + MARGIN) - MARGIN));
    shows.position.copy(this.aim).addScaledVector(way, free);
    shows.lookAt(this.aim);
  }

  /** How far the camera could go back on one side, in metres. */
  private roomOn(side: 1 | -1, { way = 0 }: Held, ghost: Vec3, victim: Vec3): number {
    const [{ eye, aim }] = fallsOf(way);
    toWorld(aim, side, ghost, victim, this.from);
    this.way.copy(toWorld(eye, side, ghost, victim, this.eye)).sub(this.from);
    const far = this.way.length();
    return this.world.raycast(this.from, this.way.divideScalar(far), far);
  }
}

function toWorld([x, y, z]: Point, side: number, ghost: Vec3, victim: Vec3, out: Vector3): Vector3 {
  out.set(x * side, y, z).applyAxisAngle(UP, Math.atan2(ghost.x - victim.x, ghost.z - victim.z));
  return out.set(out.x + ghost.x, out.y + ghost.y, out.z + ghost.z);
}

function zoom(camera: PerspectiveCamera, fov: number): void {
  if (camera.fov === fov) return;
  camera.fov = fov;
  camera.updateProjectionMatrix();
}

const UP = new Vector3(0, 1, 0);
