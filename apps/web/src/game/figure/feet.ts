import { CROUCH_SPEED, RUN_SPEED, WALK_SPEED } from "@night-shift/shared/movement";
import { type Group, MathUtils, Quaternion, Vector3 } from "three";
import { cue } from "../sound/cues";
import type { Place } from "./limb";

const { clamp, euclideanModulo, lerp, smoothstep } = MathUtils;
const [RIGHT, UP] = [new Vector3(1, 0, 0), new Vector3(0, 1, 0)];
/** The same angle between half a turn to the right and half a turn to the left. */
export const wrap = (angle: number) => angle - Math.PI * 2 * Math.round(angle / (Math.PI * 2));

export type Side = "L" | "R";
export const SIDES = ["L", "R"] as const;
const OTHER = { L: "R", R: "L" } as const;
/** Which way is outwards. */
export const OUT = { L: -1, R: 1 } as const;

/** Where the feet of somebody stand: metres to the side and back, and how far they are turned outwards. */
const HOME = { aside: 0.1, back: 0.02, turned: 0.12 } as const;
/** At a walk and at a run they come closer to the middle. */
const NARROW = [0.62, 0.35] as const;
/** When a foot lands, in the cycle of the steps. */
const LANDS = { L: 0.5, R: 0 } as const;
/** Whole cycles a second: when they hardly move, at a walk, at a jog, at a run, and at most. A jog has long steps, not many. */
const CADENCE = [1.05, 1.31, 1.25, 1.67, 3] as const;
/** For which part of the cycle a foot carries the body in the same four ways. At a jog and at a run there are moments when none does. */
const CARRIES = [0.55, 0.51, 0.36, 0.27] as const;
/** How high a foot is lifted in the same four ways, in metres. */
const LIFTS = [0.04, 0.06, 0.18, 0.24] as const;
/** The part of its way under the body that a foot has in front of the hips. */
const FRONT = 0.45;
/** They never put a foot further ahead than this, in metres. */
const LONG = 0.42;
/** Seconds for a small step on the spot, and the shortest time in which a foot gets anywhere. */
const [STEP, QUICK] = [0.28, 0.16];
/** How far a foot may be from its place, in metres and radians, before somebody who stands takes a step. */
const ASTRAY = [0.1, 0.33] as const;
/** How far a foot can be turned against the hips. */
const TWIST = 0.87;
/** How far to the side the legs begin, and how far away from there a foot can stand flat on the floor, and on its toes. */
const HIP = 0.084;
const FAR = [0.43, 0.57] as const;
/** Whoever goes another way than a moment ago lifts a foot that is further away than this, before the leg is stretched. */
const STRAINED = 0.38;
/** So many times less far does a leg go to the side than to the front and back. */
const SPREAD = 1.9;
/** They do so once the other foot is so far on its way. */
const SOON = 0.5;
/** They are somewhere else after more than so many metres in one picture. */
const JUMP = 0.5;
/** How loud a step is for somebody who sneaks, how much a walk adds to that, and a run to a walk. */
const LOUD = [0.2, 0.3, 0.5] as const;

/** What the shoe rolls over, as seen from the ankle: its heel, and what is left of the sole when the toes bend. How high, and how far back. */
const ANKLE = 0.088;
const HEEL = 0.044;
const TOES = -0.18;

/** One foot, on the floor or on its way to the next place. */
class Foot {
  /** On the floor of the world, below the ankle. */
  readonly at = new Vector3();
  /** Against the body, to the left. */
  turned = 0;
  /** How far it is on its way, or 1 while it stands. */
  way = 1;
  /** When it was lifted, in the cycle of its steps. */
  lifted = 0;
  /** Of the sole over the floor, in metres. */
  height = 0;
  /** More than 0 when the toes look up. */
  pitch = 0;
  /** Place, turn and pitch when it was lifted. */
  private readonly from = new Vector3();
  private began = 0;
  bent = 0;
  /** Place and turn when it lands. */
  private readonly to = new Vector3();
  private ends = 0;

  put(at: Vector3, turned: number): void {
    this.at.copy(at);
    this.turned = turned;
    this.way = 1;
    this.height = this.pitch = 0;
  }

  lift(since: number): void {
    this.way = 0;
    this.lifted = since;
    this.from.copy(this.at);
    this.to.copy(this.at);
    this.began = this.ends = this.turned;
    this.bent = this.pitch;
  }

  /** The body has turned, and the foot has not. */
  turn(angle: number): void {
    this.turned -= angle;
    this.began -= angle;
    this.ends -= angle;
  }

  /** The nearer it is to the floor, the less can change where it goes. */
  aim(to: Vector3, turned: number, delta: number): void {
    const share = 1 - Math.exp(-60 * (1 - this.way) * delta);
    this.to.lerp(to, share);
    this.ends = lerp(this.ends, turned, share);
  }

  swing(high: number, spring: number): void {
    // At a run it stays behind for longer, and comes to the front fast.
    const way = this.way ** lerp(1.1, 1.25, spring);
    const done = way * way * (3 - 2 * way - lerp(0.1, 0.35, spring) * (1 - way));
    this.at.lerpVectors(this.from, this.to, done);
    this.turned = lerp(this.began, this.ends, done);
    this.height = high * Math.sin(Math.PI * this.way ** 0.85) ** 1.3;
  }

  /** Turns it on its ball. */
  pivot(yaw: number, to: number): void {
    const from = yaw + this.turned;
    this.at.x += TOES * (Math.sin(from) - Math.sin(yaw + to));
    this.at.z += TOES * (Math.cos(from) - Math.cos(yaw + to));
    this.turned = to;
  }
}

/**
 * Decides when somebody lifts a foot and where it lands, and keeps it there on the floor of the world while the body
 * moves on. For looks only.
 */
export class Feet {
  /** Where they are in the cycle of their steps, from 0 to 1. The right foot lands at 0. */
  phase = 0;
  /** How they move, as their body sees it, in metres a second. */
  forward = 0;
  side = 0;
  /** How much faster they are than a moment ago, in the same way. */
  readonly pull = { forward: 0, side: 0 };
  /** How far hips and legs are turned towards the way that they go. */
  swerve = 0;
  /** How fast the body turns to the left, in radians a second. */
  turn = 0;
  /** From a jog to a run. */
  running = 0;
  /** How much spring is in their steps: none at a walk, half of it at a jog, and all of it at a run. */
  spring = 0;
  private walks = false;
  /** Seconds since they stopped. */
  private stopped = 0;
  private yaw = 0;
  private readonly body = new Vector3(Number.POSITIVE_INFINITY);
  /** Along the floor of the world, now and a moment ago. */
  private readonly flow = new Vector3();
  private readonly drag = new Vector3();
  private readonly feet: Record<Side, Foot> = { L: new Foot(), R: new Foot() };
  private readonly goal = new Vector3();
  private readonly rolled = new Quaternion();

  get speed(): number {
    return Math.hypot(this.forward, this.side);
  }

  /** How far the feet are turned against the hips. */
  get twist(): number {
    return (this.feet.L.turned + this.feet.R.turned) / 2 - this.swerve;
  }

  /** How far a foot is on its way to the next place, or 1 while it stands. */
  wayOf(side: Side): number {
    return this.feet[side].way;
  }

  /** How far a foot is turned to the left, against the body. */
  turnOf(side: Side): number {
    return this.feet[side].turned;
  }

  /** Puts both feet under the body at once. */
  place({ position, rotation }: Group): void {
    this.body.copy(position);
    this.yaw = rotation.y;
    this.flow.set(0, 0, 0);
    this.drag.set(0, 0, 0);
    this.swerve = this.turn = 0;
    this.walks = false;
    for (const side of SIDES) this.feet[side].put(this.aim(side, 0, 0), this.straight(side));
  }

  /** The group is where the body is now. */
  update(group: Group, delta: number): void {
    const { body, feet } = this;
    const { position, rotation } = group;
    if (!(body.distanceTo(position) < JUMP)) this.place(group);
    if (delta === 0) return;
    this.follow(position, delta);
    const spun = wrap(rotation.y - this.yaw);
    this.yaw = rotation.y;
    this.turn += (spun / delta - this.turn) * (1 - Math.exp(-30 * delta));
    body.copy(position);
    for (const side of SIDES) feet[side].turn(spun);
    this.see(delta);

    const { speed } = this;
    this.running = smoothstep(speed, WALK_SPEED * 1.1, RUN_SPEED * 0.95);
    this.spring = lerp(jogs(speed) / 2, 1, this.running);
    const slow = Math.min(speed / WALK_SPEED, 1);
    const walking = lerp(CARRIES[0], CARRIES[1], Math.max(slow, Math.min(Math.abs(this.turn) / 4, 1)));
    const carries = lerp(lerp(walking, CARRIES[2], jogs(speed)), CARRIES[3], this.running);
    // Whoever turns back does not stand in between.
    this.stopped = speed > (this.walks ? 0.2 : 0.3) ? 0 : this.stopped + delta;
    const walks = this.stopped < (this.walks ? 0.09 : delta);
    if (walks && !this.walks) this.setOut(carries);
    this.walks = walks;
    const rate = this.rate(speed, carries);
    if (walks) this.phase = (this.phase + rate * delta) % 1;

    // A foot has to land before the other one is lifted.
    for (const side of SIDES) if (feet[side].way < 1) this.swing(side, rate, carries, delta);
    for (const side of SIDES) if (feet[side].way === 1) this.stand(side, carries, delta);
    for (const side of SIDES) this.roll(side, delta);
  }

  /** Where the ankle of a foot is, as the figure sees it, and how the foot is turned. */
  read(side: Side, out: Place): void {
    const { at, turned, height, pitch } = this.feet[side];
    const over = pitch > 0 ? HEEL : TOES;
    const [s, c] = [Math.sin(pitch), Math.cos(pitch)];
    out.at.set(0, height + ANKLE * c + over * s, over * (1 - c) + ANKLE * s).applyAxisAngle(UP, turned);
    const [x, z] = [at.x - this.body.x, at.z - this.body.z];
    const [sin, cos] = [Math.sin(this.yaw), Math.cos(this.yaw)];
    out.at.x += x * cos - z * sin;
    out.at.z += x * sin + z * cos;
    out.turn.setFromAxisAngle(UP, turned).multiply(this.rolled.setFromAxisAngle(RIGHT, pitch));
  }

  /** Measures how the body moves on. */
  private follow(to: Vector3, delta: number): void {
    const { flow, drag, body } = this;
    const [x, z] = [(to.x - body.x) / delta, (to.z - body.z) / delta];
    const share = (1 - Math.exp(-16 * delta)) / Math.max(1, Math.hypot(x, z) / (RUN_SPEED * 1.2));
    const kept = Math.exp(-16 * delta);
    flow.set(flow.x * kept + x * share, 0, flow.z * kept + z * share);
    drag.lerp(flow, 1 - Math.exp(-6 * delta));
  }

  /** Works out what the body sees of it. */
  private see(delta: number): void {
    const { flow, drag, pull, yaw } = this;
    const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
    this.forward = -flow.x * s - flow.z * c;
    this.side = flow.x * c - flow.z * s;
    pull.forward = this.forward + drag.x * s + drag.z * c;
    pull.side = this.side - drag.x * c + drag.z * s;
    const way = Math.atan2(-this.side, this.forward);
    const wanted = towards(Math.abs(way)) * Math.sign(way) * smoothstep(this.speed, 0.3, 1.5);
    this.swerve += (wanted / (1 + 0.1 * Math.abs(this.turn)) - this.swerve) * (1 - Math.exp(-10 * delta));
  }

  /** Where a foot is in its own cycle, which begins when it lands. */
  private since(side: Side): number {
    return euclideanModulo(this.phase - LANDS[side], 1);
  }

  /** How far a foot is ahead of its place under the body, along the way that they go. */
  private ahead(side: Side): number {
    const { flow, goal } = this;
    this.aim(side, 0, 0);
    const { at } = this.feet[side];
    return ((at.x - goal.x) * flow.x + (at.z - goal.z) * flow.z) / Math.max(flow.length(), 0.01);
  }

  /** Begins with the foot that is in the air already, or with the one that is behind, or on the side to which they go. */
  private setOut(carries: number): void {
    const { feet } = this;
    const flying = SIDES.find((side) => feet[side].way < 1);
    if (flying) {
      feet[flying].lifted = Math.min(feet[flying].lifted || 1, 0.6);
      this.phase = euclideanModulo(LANDS[flying] - (1 - feet[flying].way) * (1 - feet[flying].lifted), 1);
      return;
    }
    const lead = (side: Side) => -this.ahead(side) + OUT[side] * (0.1 * this.side / Math.max(this.speed, 0.01) - 0.02 * this.turn);
    const first = lead("L") > lead("R") ? "L" : "R";
    const stands = OTHER[first];
    const since = clamp(carries * FRONT - this.ahead(stands) / (WALK_SPEED / CADENCE[1]), 0.05, carries - 0.05);
    this.phase = (LANDS[stands] + since) % 1;
    feet[first].lift(this.since(first));
  }

  /** Whole cycles a second. They hurry when a foot that stands is left behind, and when they turn or stop. */
  private rate(speed: number, carries: number): number {
    const { feet, pull } = this;
    const usual = usualRate(speed);
    let rate = usual;
    const [left, right] = [this.since("L"), this.since("R")];
    const oldest = feet.L.way === 1 && (feet.R.way < 1 || (left < 0.9 && (left > right || right > 0.9))) ? "L" : "R";
    if (this.walks && feet[oldest].way === 1) {
      const stride = speed / usual;
      const left = Math.max(carries - this.since(oldest), 0) + 0.12;
      const way = this.ahead(oldest) + ((1 - FRONT) * carries + 0.12) * stride;
      rate = (speed * left) / Math.max(way, 0.02);
    }
    return clamp(Math.max(rate, CADENCE[0] + 0.12 * Math.abs(this.turn) + 0.45 * Math.hypot(pull.forward, pull.side)), usual * 0.8, CADENCE[4]);
  }

  private swing(side: Side, rate: number, carries: number, delta: number): void {
    const { spring, turn } = this;
    const foot = this.feet[side];
    const hurry = this.feet[OTHER[side]].way === 1 && this.isLeft(OTHER[side]) ? 1.4 : 1;
    const pace = this.walks ? Math.min((rate * hurry) / (1 - foot.lifted), 1 / QUICK) : (1 + 0.08 * Math.abs(turn)) / STEP;
    // It lands where the body will be when half of its weight is over it, or between two pictures a little earlier.
    const left = (1 - foot.way) / pace - delta;
    const ahead = left + (this.walks ? Math.min((FRONT * carries) / usualRate(this.speed), LONG / this.speed) : 0);
    const lead = clamp(turn * Math.min(ahead, this.walks ? 0.1 : 0.2), -TWIST, TWIST);
    const high = lerp(lerp(lerp(LIFTS[0], LIFTS[1], Math.min(this.speed / WALK_SPEED, 1)), LIFTS[2], jogs(this.speed)), LIFTS[3], this.running);
    foot.aim(this.aim(side, ahead, lead), lead + this.straight(side), delta);
    foot.way = Math.min(1, foot.way + pace * delta);
    foot.swing(high, spring);
    if (foot.way < 1) return;
    const { speed } = this;
    const loud = LOUD[0] + LOUD[1] * clamp((speed - CROUCH_SPEED) / (WALK_SPEED - CROUCH_SPEED), 0, 1) + LOUD[2] * clamp((speed - WALK_SPEED) / (RUN_SPEED - WALK_SPEED), 0, 1);
    cue("step", this.goal.set(foot.at.x, this.body.y, foot.at.z), loud);
  }

  private stand(side: Side, carries: number, delta: number): void {
    const { feet, yaw, body } = this;
    const foot = feet[side];
    const isFree = feet[OTHER[side]].way === 1;
    if (this.walks) {
      const since = this.since(side);
      if (since >= carries && since < carries + 0.3 && (isFree || carries < 0.5)) return foot.lift(since);
    } else if (isFree && this.isAstray(side)) return foot.lift(0);

    foot.height = 0;
    const straight = this.straight(side);
    const turned = clamp(foot.turned, straight - TWIST, straight + TWIST);
    if (turned !== foot.turned) foot.pivot(yaw, turned);
    if (this.walks && (isFree || carries < 0.5 || feet[OTHER[side]].way > SOON) && this.isLeft(side)) return foot.lift(Math.min(this.since(side), 0.6));
    const out = HIP * OUT[side];
    const [x, z] = [foot.at.x - body.x - out * Math.cos(yaw), foot.at.z - body.z + out * Math.sin(yaw)];
    // Where the leg would not get there it is dragged along.
    const most = lerp(FAR[0], FAR[1], clamp(-foot.pitch / 0.7, 0, 1));
    const excess = 1 - most / Math.hypot(x, z);
    if (excess > 0) {
      const share = excess * (1 - Math.exp(-25 * delta));
      foot.at.x -= x * share;
      foot.at.z -= z * share;
    }
  }

  /** Whether the body goes away from a foot that is far from it already. */
  private isLeft(side: Side): boolean {
    const { yaw, body, flow } = this;
    const { at } = this.feet[side];
    const out = HIP * OUT[side];
    const [x, z] = [at.x - body.x - out * Math.cos(yaw), at.z - body.z + out * Math.sin(yaw)];
    const [sin, cos] = [Math.sin(yaw + this.swerve), Math.cos(yaw + this.swerve)];
    return Math.hypot(x * sin + z * cos, (x * cos - z * sin) * SPREAD) > STRAINED && x * flow.x + z * flow.z < 0;
  }

  /** Whether somebody who stands should take a step. The foot that is further away goes first. */
  private isAstray(side: Side): boolean {
    const off = (of: Side) => {
      const { at, turned } = this.feet[of];
      const lead = clamp(this.turn * 0.2, -0.6, 0.6);
      return Math.max(this.aim(of, 0, lead).distanceTo(at) / ASTRAY[0], Math.abs(turned - lead - this.straight(of)) / ASTRAY[1]) - OUT[of] * this.turn * 0.05;
    };
    const own = off(side);
    return own > 1 && own >= off(OTHER[side]);
  }

  /** The heel comes up as the body gets ahead of a foot, and the toes come up before it lands. */
  private roll(side: Side, delta: number): void {
    const { flow, body, spring, yaw } = this;
    const foot = this.feet[side];
    const [s, c] = [Math.sin(yaw + foot.turned), Math.cos(yaw + foot.turned)];
    const [x, z] = [foot.at.x - body.x, foot.at.z - body.z];
    // They push themselves off to the side in the same way.
    const along = x * s + z * c;
    const behind = lerp(along, Math.hypot(x, z), 0.8 * smoothstep(along, -0.4, -0.15));
    let wanted = -0.9 * smoothstep(behind, lerp(0.18, 0.08, spring), lerp(0.5, 0.6, spring)) + 0.3 * smoothstep(-behind, 0.3, 0.6);
    if (foot.way < 1) {
      const onto = clamp((-flow.x * s - flow.z * c) / WALK_SPEED, -0.5, 1);
      const off = lerp(foot.bent, -lerp(lerp(0.35, 0.8, Math.abs(onto)), 1.25, spring), smoothstep(foot.way, 0, 0.25));
      wanted = lerp(off, lerp(0.33, 0.12, spring) * onto, smoothstep(foot.way, lerp(0.1, 0.35, spring), 0.88));
    }
    foot.pitch += (wanted - foot.pitch) * (1 - Math.exp(-lerp(40, 70, spring) * delta));
  }

  /** How a foot is turned when it stands well. */
  private straight(side: Side): number {
    return this.swerve - OUT[side] * HOME.turned;
  }

  /** Where a foot belongs on the floor so many seconds from now, when the body will have turned by `lead`. */
  private aim(side: Side, seconds: number, lead: number): Vector3 {
    const { flow, drag, goal, body } = this;
    const slow = 1 - Math.min(this.speed / WALK_SPEED, 1);
    const narrow = lerp(lerp(NARROW[0], 1, slow), NARROW[1], this.spring);
    goal.set(HOME.aside * OUT[side] * narrow, 0, HOME.back * slow).applyAxisAngle(UP, this.yaw + lead);
    goal.x += body.x + flow.x * seconds - (flow.x - drag.x) * 0.02;
    goal.z += body.z + flow.z * seconds - (flow.z - drag.z) * 0.02;
    return goal;
  }
}

/** Whoever sneaks walks, and everybody who is faster than that is in a hurry: from a walk to a jog. */
const jogs = (speed: number) => smoothstep(speed, CROUCH_SPEED * 1.15, WALK_SPEED * 0.9);

/** Whole cycles a second at a speed that stays the same. */
function usualRate(speed: number): number {
  const [least, walk, jog, run] = CADENCE;
  return speed < WALK_SPEED ? lerp(lerp(least, walk, speed / WALK_SPEED), jog, jogs(speed)) : lerp(jog, run, (speed - WALK_SPEED) / (RUN_SPEED - WALK_SPEED));
}

/** How far the hips turn for a way that is so far to one side. Backwards they turn away from it. */
function towards(way: number): number {
  if (way < TWIST) return way;
  if (way > Math.PI - TWIST) return way - Math.PI;
  return TWIST * Math.cos((Math.PI * (way - TWIST)) / (Math.PI - 2 * TWIST));
}
