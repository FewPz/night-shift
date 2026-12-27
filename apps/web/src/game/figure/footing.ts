import { MathUtils, type Object3D, Quaternion, Vector3 } from "three";
import { wrapAngle } from "../match/facing";
import type { Motion } from "./motion";
import type { Place } from "./limb";

const { clamp, euclideanModulo, lerp, smoothstep } = MathUtils;
const [RIGHT, UP] = [new Vector3(1, 0, 0), new Vector3(0, 1, 0)];
/** Whoever is suddenly so many metres away did not walk there. */
const JUMP = 1;

/** The floor around the figure. Feet and cables stay where they are on it while the figure moves on. */
export class Ground {
  heading = 0;
  private x = 0;
  private z = 0;
  private readonly last = { x: 0, z: 0, yaw: 0 };

  /** Goes where the figure went, and returns how far it turned to the left. Whoever jumps takes the floor along. */
  follow({ position: { x, z }, rotation: { y: yaw } }: Object3D): number {
    const { last } = this;
    const [right, back, turned] = [x - last.x, z - last.z, wrapAngle(yaw - last.yaw)];
    const [s, c] = [Math.sin(this.heading - last.yaw), Math.cos(this.heading - last.yaw)];
    [last.x, last.z, last.yaw] = [x, z, yaw];
    if (Math.hypot(right, back) > JUMP) return 0;
    this.x += right * c + back * s;
    this.z += back * c - right * s;
    this.heading += turned;
    return turned;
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
/** The foot on the inside of a turn goes first, so that the legs do not cross. */
const ORDER = { left: ["L", "R"], right: ["R", "L"] } as const;
/** Seconds for a whole cycle of the small steps with which it gets its feet under itself again. */
const SHUFFLE = 1.5;
/** Slower than this it only shuffles. */
const SLOW = 0.3;
/** How far a foot is put ahead of a turn, in seconds, and at most, in radians. */
const [LEADS, LEAD] = [0.15, 0.8];
/** So far a foot can be turned against the hips. Beyond that it spins on its toes. */
const TWIST = 1;
/** So many metres a foot can be on the wrong side of the body until it should go, and until it has to. */
const CROSSED = [0.06, 0.12] as const;
/** A foot that points across the way cannot roll over its toes, so it stays behind for so many metres less. */
const ACROSS = 0.15;
/** The middles of the feet are never closer to each other. */
const APART = 0.17;
/** Seconds for the shortest step. */
const HASTE = 0.17;
/** What the bare foot rolls over, as seen from the ankle: its round heel and the tips of its toes. How high they are, and how far back. */
const ANKLE = 0.09;
const HEEL = [-ANKLE, 0] as const;
const TOES = [0.004 - ANKLE, -0.207] as const;
const MIDDLE = -0.08;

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
  /** How fast it spins on its toes, in radians a second. */
  private spins = 0;
  private readonly from = new Vector3();
  private turned = 0;
  private readonly rolled = new Quaternion();

  constructor(private readonly side: Side) {}

  lift(): void {
    this.way = 0;
    this.from.copy(this.at);
    this.turned = this.heading;
  }

  /** The hips take a leg along that is in the air. */
  carry(middle: Vector3, turned: number): void {
    this.from.sub(middle).applyAxisAngle(UP, turned).add(middle);
    this.turned += turned;
  }

  /** Goes around the other foot. */
  avoid(other: Foot): void {
    const x = this.at.x - other.at.x + MIDDLE * (Math.sin(this.heading) - Math.sin(other.heading));
    const z = this.at.z - other.at.z + MIDDLE * (Math.cos(this.heading) - Math.cos(other.heading));
    const far = Math.max(Math.hypot(x, z), 1e-4);
    if (far > APART) return;
    this.at.x += x * (APART / far - 1);
    this.at.z += z * (APART / far - 1);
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

  /** Spins on its toes when it is turned too far from where it belongs. */
  spin(straight: number, delta: number): void {
    const { at, heading } = this;
    this.heading = clamp(heading, straight - TWIST, straight + TWIST);
    at.x += TOES[1] * (Math.sin(heading) - Math.sin(this.heading));
    at.z += TOES[1] * (Math.cos(heading) - Math.cos(this.heading));
    this.spins = delta > 0 ? Math.abs(this.heading - heading) / delta : 0;
  }

  /** Rolls over the toes as the body gets ahead of it, in metres. `onto` is how much it goes ahead onto its heel. */
  roll(behind: number, onto: number, fast: number, delta: number): void {
    const { way, side } = this;
    let wanted = Math.min(-0.72 * smoothstep(behind, 0.12, 0.58), -0.3 * smoothstep(this.spins, 0.5, 4));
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
  /** How far the body is in the step cycle, from 0 to 1. */
  beat = 0;
  /** The same for the feet, which can be early or late. */
  private phase = 0;
  private walks = false;
  private lunge = 0;
  /** Which way the hips were turned on the floor. */
  private hips = 0;
  private readonly feet: Record<Side, Foot> = { L: new Foot("L"), R: new Foot("R") };
  private readonly goal = new Vector3();
  private readonly middle = new Vector3();

  constructor() {
    for (const side of ORDER.left) this.home(side, 0, 0, this.feet[side].at);
  }

  /**
   * `fast` goes from a walk to a run, `aims` is how far the hips want to be turned from where the body faces,
   * and `swerve` how far they are. For a `lunge` the left foot is put so many metres further ahead.
   */
  update(motion: Motion, fast: number, aims: number, swerve: number, lunge: number, delta: number): void {
    const { ground, feet, goal, middle } = this;
    const { speed, forward, side: right, turn } = motion;
    this.lunge = lunge;
    const walks = speed > SLOW;
    const stride = 0.75 + 0.62 * speed ** 0.8;
    const cycle = Math.min(stride / Math.max(speed, 0.01), SHUFFLE / (1 + Math.abs(turn) * 0.25 + lunge * 1.6));
    const standing = (side: Side) => Math.min(STEPS[side].carries / stride, STEPS[side].most);
    const lands = (side: Side) => lerp(...STEPS[side].lands, fast);
    const lifts = (side: Side) => (lands(side) + standing(side)) % 1;
    // The first step is a long one on the left leg, unless the right one is already on its way.
    if (walks && !this.walks) {
      const first = feet.R.way < 1 ? "R" : "L";
      this.phase = lifts(first) + (feet[first].way % 1) * (1 - standing(first));
    }
    this.walks = walks;
    if (walks) this.phase = (this.phase + delta / cycle) % 1;
    const idle = 1 - smoothstep(speed, SLOW, 1.6);
    // A foot is put where the hips will be turned to, which is ahead of a turn.
    const leads = clamp(aims + clamp(turn * LEADS, -LEAD, LEAD), swerve - TWIST, swerve + TWIST);
    const turned = ground.heading + swerve - this.hips;
    this.hips += turned;
    ground.toFloor(middle.set(0, 0, 0));

    for (const side of ORDER[turn < 0 ? "right" : "left"]) {
      const twin = side === "L" ? "R" : "L";
      const [foot, other] = [feet[side], feet[twin]];
      const { front, home } = STEPS[side];
      const share = standing(side);
      if (foot.way < 1) {
        // It hurries if the other one cannot wait for so long.
        const usual = (1 - share) * cycle;
        const gap = walks ? euclideanModulo(lands(side) - lifts(twin), 1) * cycle : 0;
        const left = other.way < 1 ? usual : this.lasts(twin, motion, leads, fast) + gap;
        const pace = Math.max(1 / usual, Math.min((1 - foot.way) / Math.max(left, 1e-3), 1 / HASTE));
        foot.way = Math.min(1, foot.way + pace * delta);
        // It aims for where the body will be, and ahead of that.
        const ahead = (1 - foot.way) / pace + share * cycle * front;
        ground.fromFloor(this.home(side, leads, 1 - idle, goal));
        goal.x += right * ahead;
        goal.z -= forward * ahead;
        foot.carry(middle, turned);
        foot.swing(ground.toFloor(goal), ground.heading + leads + home[2] * lerp(0.6, 1, idle), fast);
        foot.avoid(other);
        if (foot.way === 1 && walks) this.phase = lands(side);
      } else {
        const since = euclideanModulo(this.phase - lands(side), 1);
        const lasts = this.lasts(side, motion, leads, fast);
        if ((walks && since >= share && since < (1 + share) / 2) || lasts < 0 || (lasts === 0 && other.way === 1)) {
          this.phase = lifts(side);
          foot.lift();
        }
      }
      if (foot.way === 1) foot.spin(ground.heading + swerve + home[2], delta);
      ground.fromFloor(goal.copy(foot.at));
      const facing = foot.heading - ground.heading;
      foot.roll(goal.x * Math.sin(facing) + goal.z * Math.cos(facing), clamp(forward / 1.5, 0, 1), fast, delta);
    }
    // The body waits for the feet, or hurries after them, but never goes back.
    const behind = this.phase - this.beat;
    this.beat = (this.beat + (delta / cycle) * (1 + clamp((behind - Math.round(behind)) * 5, -1, 1))) % 1;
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

  /** For how many seconds a foot can stay where it is: 0 if it should go once the other one stands, and less if it cannot wait for that. */
  private lasts(side: Side, { speed, forward, side: right }: Motion, leads: number, fast: number): number {
    const { ground, goal } = this;
    const { at, heading } = this.feet[side];
    const { home, carries, front } = STEPS[side];
    const turned = Math.abs(heading - ground.heading - leads - home[2]);
    if (speed <= SLOW) return turned > 0.4 || this.home(side, leads, 0, goal).distanceTo(at) > 0.09 ? 0 : Number.POSITIVE_INFINITY;
    const most = carries * (1 - front) + home[1] * 0.4 - ACROSS * (1 - Math.cos(turned));
    ground.fromFloor(goal.copy(at));
    if (Math.hypot(goal.x, goal.z) > most + 0.01) return -1;
    const behind = (goal.z * forward - goal.x * right) / speed;
    goal.applyAxisAngle(UP, -leads);
    const crossed = goal.x * (side === "L" ? 1 : -1);
    if (crossed > CROSSED[1] && fast > 0) return -1;
    if (crossed > CROSSED[0] || turned > 1) return 0;
    // Whoever turns back will soon be as fast the other way.
    return Math.max((most - Math.max(behind, goal.z)) / Math.max(speed, 2), 1e-3);
  }
}
