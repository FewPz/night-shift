import { RUN_SPEED } from "@night-shift/shared/movement";
import { type Bone, MathUtils } from "three";
import { Sway } from "../scene/sway";

/** How somebody moves, in metres and radians a second. */
export interface Motion {
  speed: number;
  forward: number;
  side: number;
  turn: number;
}

const { lerp, smoothstep } = MathUtils;
const RAD = Math.PI / 180;

/**
 * One leg over a whole step cycle, from the moment when its heel lands, in degrees. The knee bends
 * backwards, and the sole looks up in front of the body and down behind it.
 */
interface Cycle {
  hip: readonly number[];
  knee: readonly number[];
  sole: readonly number[];
  /** How long the foot carries the body. */
  carries: number;
  /** Metres for the whole cycle. */
  stride: number;
}
const WALK: Cycle = {
  hip: [28, 25, 17, 7, -3, -10, -8, 9, 24, 30], knee: [5, 16, 17, 10, 7, 15, 40, 60, 44, 13], sole: [19, 2, 0, 0, -3, -18, -44, -36, -8, 13], carries: 0.58, stride: 1.62,
};
const RUN: Cycle = {
  hip: [30, 27, 15, 1, -12, -8, 10, 34, 45, 40], knee: [18, 34, 40, 31, 27, 50, 84, 100, 76, 34], sole: [6, 0, 0, -12, -42, -62, -72, -58, -18, 8], carries: 0.36, stride: 2.5,
};
/** From the hip to the knee, on to the ankle, and from there to heel and ball of the foot. */
const [THIGH, SHIN, ANKLE, HEEL, BALL] = [0.427, 0.4, 0.088, -0.044, 0.125];

/** Reads a closed curve that is given by equally spaced points, smoothly. */
function read(points: readonly number[], turn: number): number {
  const at = (((turn % 1) + 1) % 1) * points.length;
  const i = Math.floor(at);
  const t = at - i;
  const p = (k: number) => points[(i + k + points.length) % points.length]!;
  const [a, b, c, d] = [p(-1), p(0), p(1), p(2)];
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
}

type Name = "hips" | "spine" | "chest" | "neck" | "head" | "tie" | `${"arm" | "elbow" | "hand" | "leg" | "knee" | "foot"}${"L" | "R"}`;

/** Moves the bones of a person who stands, walks or runs. For looks only. */
export class Gait {
  /** In whole cycles. */
  private phase = 0;
  private effort = 0;
  private readonly hipsY: number;
  private readonly lean = new Sway(70, 9, -0.2, 0.2);
  private readonly bank = new Sway(60, 10, -0.14, 0.14);
  private readonly tie = new Sway(60, 3.4, -0.9, 0.05);
  private readonly tieSide = new Sway(60, 3.4, -0.5, 0.5);

  constructor(
    private readonly bones: Record<Name, Bone>,
    /** Two people never do the same at the same time. */
    private readonly seed = 0,
  ) {
    this.hipsY = bones.hips.position.y;
  }

  update({ speed, forward, turn }: Motion, seconds: number, delta: number): void {
    const { bones } = this;
    const time = seconds + this.seed * 7.3;
    this.effort += (Math.min(speed / RUN_SPEED, 1) - this.effort) * (1 - Math.exp(-9 * delta));
    const { effort } = this;
    const moving = smoothstep(effort, 0.02, 0.36);
    const still = 1 - moving;
    const running = smoothstep(effort, 0.35, 1);
    this.phase = (this.phase + (speed / lerp(WALK.stride, RUN.stride, running)) * delta) % 1;
    const breath = Math.sin(time * lerp(1.7, 4.2, effort));
    // Nobody stands quite still, least of all in a place like this.
    const drift = Math.sin(time * 0.43) * 0.6 + Math.sin(time * 0.71 + 2) * 0.4;
    const shiver = Math.sin(time * 31) * Math.max(0, Math.sin(time * 0.37) - 0.55) * 0.004;

    const lean = this.lean.update(-forward * 0.024 - still * 0.035, delta);
    const bank = this.bank.update(turn * effort * 0.018, delta);
    const tilt = lean * 0.35;
    const cycle = (name: "hip" | "knee" | "sole", at: number) => lerp(read(WALK[name], at), read(RUN[name], at), running) * RAD * moving;

    let [height, carried] = [0, 0];
    for (const side of ["R", "L"] as const) {
      const sign = side === "R" ? 1 : -1;
      const at = (this.phase + (sign > 0 ? 0 : 0.5)) % 1;
      // Standing, one leg carries more than the other.
      const rest = still * Math.max(0.03, 0.09 + sign * (0.05 + drift * 0.05));
      const hip = cycle("hip", at) + rest;
      const knee = Math.max(0, cycle("knee", at)) + rest * 2;
      const sole = cycle("sole", at);
      bones[`leg${side}`].rotation.set(hip - tilt, -sign * 0.1, sign * (0.015 - drift * 0.012 * still));
      bones[`knee${side}`].rotation.x = -knee;
      bones[`foot${side}`].rotation.x = Math.max(-0.8, Math.min(0.5, sole - hip + knee));

      // How far below the hip the floor is, by the foot that carries.
      const foot = ANKLE * Math.cos(sole) + Math.max(-HEEL * Math.sin(sole), -BALL * Math.sin(sole));
      const long = lerp(WALK.carries, RUN.carries, running);
      const share = 0.001 + smoothstep(at < 0.8 ? at : at - 1, -0.08, 0.04) * (1 - smoothstep(at < 0.8 ? at : 0, long - 0.12, long + 0.05));
      height += (THIGH * Math.cos(hip) + SHIN * Math.cos(hip - knee) + foot) * share;
      carried += share;

      // The arms go against the legs, and further back than to the front.
      const swing = Math.cos(at * 2 * Math.PI);
      const arm = -swing * lerp(0.3, 0.62, running) * moving - lerp(0.03, 0.2, running) * moving;
      const bent = lerp(0.24, lerp(0.34, 1.5, running), moving) + Math.max(0, -swing) * lerp(0.14, 0.24, running) * moving;
      bones[`arm${side}`].rotation.set(arm + 0.05 * still + shiver, sign * (0.12 + 0.1 * running), -sign * (0.15 - 0.012 * breath * still - 0.05 * running));
      bones[`elbow${side}`].rotation.set(bent, 0, -sign * 0.25 * running);
      bones[`hand${side}`].rotation.set(0.04, 0, sign * 0.05);
    }

    bones.hips.position.y = this.hipsY + height / carried - (THIGH + SHIN + ANKLE);
    // Side to side over the leg that carries, and turned towards the one in front.
    const [ahead, aside] = [Math.cos(this.phase * 2 * Math.PI) * moving, Math.sin(this.phase * 2 * Math.PI) * moving];
    bones.hips.position.x = aside * lerp(0.018, 0.008, running) - drift * 0.012 * still;
    bones.hips.rotation.set(tilt, ahead * 0.1, bank * 0.5 + aside * 0.045 + drift * 0.014 * still);
    bones.spine.rotation.set(lean * 0.4, -ahead * 0.1, -aside * 0.04 - drift * 0.016 * still);
    bones.chest.rotation.set(lean * 0.3 - 0.02 + breath * 0.008 + shiver, -ahead * lerp(0.08, 0.14, running), bank * 0.4 - aside * 0.015);
    // Looks around when standing, and ahead when moving.
    const glance = Math.sin(time * 0.31) * Math.sin(time * 0.17 + 1.3);
    bones.neck.rotation.set(-lean * 0.45 - 0.03, glance * 0.28 * still + ahead * 0.04, drift * 0.02 * still);
    bones.head.rotation.set(-lean * 0.45 + 0.04 + Math.sin(time * 0.53) * 0.035 * still, glance * 0.42 * still + ahead * 0.04, -bank * 0.5);
    bones.tie.rotation.x = this.tie.update(-(lean + bones.chest.rotation.x) - forward * 0.03 + Math.cos(this.phase * 4 * Math.PI) * 0.12 * effort, delta);
    bones.tie.rotation.z = this.tieSide.update(turn * 0.05 + aside * 0.1, delta);
  }
}
