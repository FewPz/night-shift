import { MathUtils, Quaternion, Vector3 } from "three";
import type { Motion } from "./motion";
import type { Place } from "./limb";

const { clamp, euclideanModulo, lerp, smoothstep } = MathUtils;
const [RIGHT, UP] = [new Vector3(1, 0, 0), new Vector3(0, 1, 0)];

/** The floor that it has walked over. Feet and cables stay where they are on it while the figure moves on. */
export class Ground {
  heading = 0;
  private x = 0;
  private z = 0;

  move({ forward, side, turn }: Motion, delta: number): void {
    const way = this.heading + (turn * delta) / 2;
    const [s, c] = [Math.sin(way), Math.cos(way)];
    this.x += (side * c - forward * s) * delta;
    this.z -= (forward * c + side * s) * delta;
    this.heading += turn * delta;
  }

  /** Where a point of the figure is on the floor. */
  toFloor(v: Vector3): Vector3 {
    const [s, c] = [Math.sin(this.heading), Math.cos(this.heading)];
    return v.set(this.x + v.x * c + v.z * s, v.y, this.z + v.z * c - v.x * s);
  }

  /** Where the figure sees a point of the floor. */
  fromFloor(v: Vector3): Vector3 {
    const [s, c] = [Math.sin(this.heading), Math.cos(this.heading)];
    const [x, z] = [v.x - this.x, v.z - this.z];
    return v.set(x * c - z * s, v.y, x * s + z * c);
  }
}

export type Side = "L" | "R";
/** What one leg does in a step cycle, which begins when the left foot lands. */
interface Step {
  /** Where the foot belongs when it stands still: to the right, back, and how far it is turned to the left. */
  home: readonly [x: number, z: number, turned: number];
  /** When it lands, at a walk and at a run. */
  lands: readonly [walk: number, run: number];
  /** How many metres the body gets ahead while the foot carries it, and which part of that lies in front of the body. */
  carries: number;
  front: number;
  /** The longest part of the cycle in which it stands. */
  most: number;
  /** How high the foot is lifted, at a walk and at a run. */
  high: readonly [walk: number, run: number];
}
/** It walks on the left leg. The right one, with the cable around it, is dragged along. */
const STEPS: Record<Side, Step> = {
  L: { home: [-0.1, 0.055, 0.06], lands: [0, 0], carries: 1, front: 0.43, most: 0.62, high: [0.11, 0.2] },
  R: { home: [0.125, 0.175, -0.38], lands: [0.54, 0.43], carries: 0.84, front: 0.32, most: 0.55, high: [0, 0.07] },
};
/** Seconds for a whole cycle of the small steps with which it gets its feet under itself again. */
const SHUFFLE = 1.5;
/** Slower than this it only shuffles. */
const SLOW = 0.3;
/** What the bare foot rolls over, as seen from the ankle: its round heel and the tips of its toes. How high they are, and how far back. */
const ANKLE = 0.09;
const HEEL = [-ANKLE, 0] as const;
const TOES = [0.004 - ANKLE, -0.207] as const;

/** From 0 to 1, slow at the end, and also at the start unless it is thrown off with some speed. */
const ease = (t: number, thrown = 0) => t * t * (3 - 2 * t) + thrown * t * (1 - t) ** 2;

class Foot {
  /** On the floor, below the ankle. */
  readonly at = new Vector3();
  heading = 0;
  /** How far it is on its way to the next place, or 1 while it stands. */
  way = 1;
  /** Of the sole over the floor. */
  private height = 0;
  /** More than 0 when the toes look up. */
  private pitch = 0;
  private readonly from = new Vector3();
  private turned = 0;
  private readonly rolled = new Quaternion();

  constructor(private readonly side: Side) {}

  lift(): void {
    this.way = 0;
    this.from.copy(this.at);
    this.turned = this.heading;
  }

  /** On its way to the next place: the left foot is lifted, and the toes of the right one scrape over the floor. */
  swing(to: Vector3, heading: number, fast: number): void {
    const { way, side } = this;
    const [walk, run] = STEPS[side].high;
    // What is dragged comes in two tugs.
    const tugged = way < 0.5 ? 0.42 * ease(way * 2) : 0.42 + 0.58 * ease(way * 2 - 1);
    // At a run it has to come along at once, or it would be left behind.
    const thrown = ease(way, 0.6 * fast);
    const done = side === "L" ? thrown : lerp(tugged, thrown, fast);
    this.at.lerpVectors(this.from, to, done);
    this.heading = lerp(this.turned, heading, done);
    this.height = lerp(walk, run, fast) * Math.sin(Math.PI * way ** 0.8);
  }

  /** Rolls over the toes as the body gets ahead of it, in metres. `onto` is how much it goes ahead onto its heel. */
  roll(behind: number, onto: number, fast: number, delta: number): void {
    const { way, side } = this;
    let wanted = -0.72 * smoothstep(behind, 0.12, 0.58);
    if (way < 1) wanted = side === "L" ? lerp(-1, 0.3 * onto, smoothstep(way, 0.15, 0.85)) : -lerp(0.95, 0.7, fast) * (1 - smoothstep(way, 0.8, 1));
    this.pitch += (wanted - this.pitch) * (1 - Math.exp(-30 * delta));
  }

  /** Where the ankle is, and how the foot is turned. */
  read(ground: Ground, out: Place): void {
    const { pitch } = this;
    const [y, z] = pitch > 0 ? HEEL : TOES;
    const [s, c] = [Math.sin(pitch), Math.cos(pitch)];
    out.at.set(0, this.height + ANKLE + y - (y * c - z * s), z - (y * s + z * c)).applyAxisAngle(UP, this.heading).add(this.at);
    ground.fromFloor(out.at);
    out.turn.setFromAxisAngle(UP, this.heading - ground.heading).multiply(this.rolled.setFromAxisAngle(RIGHT, pitch));
  }
}

/** Decides where the feet go, and keeps them there while the body moves on. */
export class Footing {
  readonly ground = new Ground();
  /** How far it is in the step cycle, from 0 to 1. */
  phase = 0;
  private walks = false;
  private lunge = 0;
  private readonly feet: Record<Side, Foot> = { L: new Foot("L"), R: new Foot("R") };
  private readonly goal = new Vector3();

  constructor() {
    for (const side of ["L", "R"] as const) this.home(side, 0, 0, this.feet[side].at);
  }

  /**
   * `fast` goes from a walk to a run, and `swerve` is how far the hips are turned towards where it goes.
   * For a `lunge` the left foot is put so many metres further ahead.
   */
  update(motion: Motion, fast: number, swerve: number, lunge: number, delta: number): void {
    const { ground, feet, goal } = this;
    const { speed, forward, side: right, turn } = motion;
    ground.move(motion, delta);
    this.lunge = lunge;
    const walks = speed > SLOW;
    const stride = 0.75 + 0.62 * speed ** 0.8;
    const cycle = Math.min(stride / Math.max(speed, 0.01), SHUFFLE / (1 + Math.abs(turn) * 0.5 + lunge * 1.6));
    const standing = (side: Side) => Math.min(STEPS[side].carries / stride, STEPS[side].most);
    // The first step is a long one on the left leg.
    if (walks && !this.walks) this.phase = standing("L");
    this.walks = walks;
    if (walks) this.phase = (this.phase + delta / cycle) % 1;
    const idle = 1 - smoothstep(speed, SLOW, 1.6);

    for (const side of ["L", "R"] as const) {
      const foot = feet[side];
      const { lands, front, home } = STEPS[side];
      const share = standing(side);
      const flies = (1 - share) * cycle;
      if (foot.way < 1) {
        foot.way = Math.min(1, foot.way + delta / flies);
        // It aims for where the body will be, and ahead of that.
        const left = (1 - foot.way) * flies;
        const ahead = left + share * cycle * front;
        this.home(side, swerve + turn * left, 1 - idle, goal);
        ground.fromFloor(goal);
        goal.x += right * ahead;
        goal.z -= forward * ahead;
        foot.swing(ground.toFloor(goal), ground.heading + swerve + turn * left + home[2] * lerp(0.6, 1, idle), fast);
      } else if (walks) {
        const since = euclideanModulo(this.phase - lerp(...lands, fast), 1);
        if (since >= share && since < (1 + share) / 2) foot.lift();
      } else if (feet[side === "L" ? "R" : "L"].way === 1 && this.isAstray(side, swerve)) {
        foot.lift();
      }
      // Nobody can turn a foot any further.
      const straight = ground.heading + swerve + home[2];
      foot.heading = clamp(foot.heading, straight - 1.1, straight + 1.1);
      ground.fromFloor(goal.copy(foot.at));
      const facing = foot.heading - ground.heading;
      foot.roll(goal.x * Math.sin(facing) + goal.z * Math.cos(facing), clamp(forward / 1.5, 0, 1), fast, delta);
    }
  }

  /** Where the ankle of a foot is, as the figure sees it, and how the foot is turned. */
  read(side: Side, out: Place): void {
    this.feet[side].read(this.ground, out);
  }

  /** How far a foot is on its way to its next place, or 1 while it stands. */
  wayOf(side: Side): number {
    return this.feet[side].way;
  }

  /** Where a foot belongs on the floor. At a walk they come closer together. */
  private home(side: Side, turned: number, walking: number, out: Vector3): Vector3 {
    const [x, z] = STEPS[side].home;
    out.set(x * lerp(1, 0.75, walking), 0, z * lerp(1, 0.4, walking) - (side === "L" ? this.lunge : 0)).applyAxisAngle(UP, turned);
    return this.ground.toFloor(out);
  }

  private isAstray(side: Side, swerve: number): boolean {
    const { at, heading } = this.feet[side];
    const turned = heading - this.ground.heading - swerve - STEPS[side].home[2];
    return Math.abs(turned) > 0.4 || this.home(side, swerve, 0, this.goal).distanceTo(at) > 0.09;
  }
}
