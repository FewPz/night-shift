import { ATTACK } from "@night-shift/shared";
import { type Bone, CatmullRomCurve3, Euler, MathUtils, type Object3D, Quaternion, Vector3 } from "three";
import { Sway } from "../scene/sway";
import { cue } from "../sound/cues";
import { Defeat } from "./defeat";
import { Dive } from "./dive";
import { Footing, type Side } from "./footing";
import type { Motion } from "./motion";
import { Hem } from "./hem";
import { DROPS, type Held, STABS } from "./kill";
import { Limb, newPlace, type Place, placeOf } from "./limb";
import { type Nature, Strand } from "./strand";
import { ELBOWS, TIPS, Wipe, WIPE } from "./wipe";

const { clamp, lerp, smootherstep, smoothstep } = MathUtils;
const SIDES = ["L", "R"] as const;

/** Seconds that the weapon needs to go up and to come down, that it stays where it hit, and until it is pulled free. The server decides when it hits. */
export const SWING = { up: ATTACK.hits / 1000 - 0.12, down: 0.12, stays: 0.18, freed: 0.5 } as const;
const HITS = SWING.up + SWING.down;
const PULLED = HITS + SWING.stays;
const WHOLE = PULLED + SWING.freed;
/** Seconds for which its left arm stays stretched out when it has thrown the cables. */
const THROWN = 0.75;
/** Seconds in which it lifts the weapon to hold it up, and lets it sink again. */
const REARS = 0.7;
/** Seconds in which its left hand takes somebody by the throat, and lets go of them, and in which it points its blade at them, and lets that sink. */
const [SEIZES, FREES, POINTS, SINKS] = [0.28, 0.3, 0.45, 0.6];
/** A stab needs so many seconds to go in, and the blade stays there. It is drawn out just before the ghost lets go. */
const STAB = { goes: 0.1, stays: 0.12, leaves: DROPS - 0.12, left: DROPS + 0.1 } as const;
/**
 * Where the wrist goes during a strike, as the chest sees it from the right shoulder: out to the side, up over the
 * shoulder, in front, down across the body, and back. It comes from where the hand hangs, and goes there again.
 */
const HAND = [[0.5, -0.16, 0.14], [0.24, 0.42, 0.06], [0.02, 0.16, -0.6], [-0.34, -0.44, -0.34], [0.24, -0.52, 0.04]] as const;
/** On which side the elbow is at the same moments, and how far the wrist is bent and the forearm turned. */
const ELBOW = [[0.1, -0.6, 1], [1, 0.1, -0.2], [1, -0.4, 0.1], [0.9, 0.5, -0.2], [0.5, -0.2, 1]] as const;
const WRIST = [[-0.1, 0], [-0.3, 0.7], [0.1, 0.85], [-0.3, 1.6], [0, 0.6]] as const;
/** The left wrist at the throat of somebody, seen from there, how that hand is turned, and on which side the elbow is. */
const SEIZED = { at: new Vector3(-0.055, -0.03, 0.085), turn: new Quaternion().setFromEuler(new Euler(1.3, -0.3, 0)), elbow: new Vector3(-0.7, -0.7, 0.3) } as const;
/** The point of the blade, seen from their throat, and how far it is turned up and to the left: before the ghost kills them, drawn back, and in their belly. */
const [POINTED, DRAWN, SUNK] = ([[[0.05, -0.12, 0.2], 0.75, 0.3], [[0.1, -0.34, 0.42], 0.62, 0.32], [[0, -0.36, -0.06], 0.8, 0.2]] as const).map(([at, up, left]) => ({
  at: new Vector3(...at), turn: new Quaternion().setFromEuler(new Euler(up, left, 0, "YXZ")),
})) as [Place, Place, Place];
/** On which side the right elbow is meanwhile. */
const STABBING = new Vector3(0.6, -0.15, 1);
/** The way to the left thumb, around which the fingers of that hand close. */
const LEFT_THUMB = new Vector3(0.014, 0.415, -0.91).normalize();
/** What it holds somebody with, closed. */
const CLOSED = new Quaternion().setFromAxisAngle(LEFT_THUMB, -0.75);
/** From the hip joint to the ankle with the knee almost straight. */
const LEG = 0.886;

type Point = readonly [x: number, y: number, z: number];
/** Hair, cables and what else hangs on it. What they lie on is given by a point of its surface and the way out of it. */
const HANGING: readonly (Omit<Nature, "tail" | "on"> & { bones: readonly string[]; tail: Point; on?: { bone: string; at: Point; out: Point; to: number } })[] = [
  { bones: ["hairBack1", "hairBack2"], tail: [-0.02, -0.14, 0.03], stiff: 90, calm: 4, air: 0.8, on: { bone: "chest", at: [0, 1.36, 0.17], out: [0, 0.35, 0.94], to: 0 } },
  { bones: ["hairRight1", "hairRight2"], tail: [-0.02, -0.21, 0.04], stiff: 50, calm: 4, air: 0.8, on: { bone: "chest", at: [0, 1.3, -0.12], out: [0, 0, -1], to: 2 } },
  { bones: ["hairLeft1", "hairLeft2"], tail: [0.03, -0.28, 0.04], stiff: 50, calm: 4, air: 0.8, on: { bone: "chest", at: [0, 1.3, -0.12], out: [0, 0, -1], to: 2 } },
  { bones: ["hairFront1", "hairFront2"], tail: [0, -0.28, 0], stiff: 60, calm: 5, air: 0.8, on: { bone: "head", at: [0, 1.558, -0.302], out: [0, -0.16, -0.987], to: 2 } },
  { bones: ["card"], tail: [0, -0.09, 0], stiff: 0, calm: 1.2, air: 0.2, on: { bone: "chest", at: [0.02, 1.27, -0.112], out: [0, 0, -1], to: 1 } },
  { bones: ["plug"], tail: [0.02, -0.16, 0.01], stiff: 0, calm: 0.8, air: 0.2 },
  ...([["trailRight", [0.01, 0, 0.34]], ["trailLeft", [-0.15, 0, 0.32]]] as const).map(([name, tail]) => ({
    bones: [1, 2, 3, 4, 5].map((n) => name + n), tail, stiff: 2, calm: 0, air: 0.3, thick: 0.012, rises: 0.8, on: { bone: "hemBack", at: [0, 0.6, 0.23] as const, out: [0, 0.1, 0.995] as const, to: 2 },
  })),
];

/** From 0 to 1 while `t` goes from one moment to another. */
const between = (from: number, to: number, t: number) => clamp((t - from) / (to - from), 0, 1);
const pathThrough = (points: readonly Point[]) => new CatmullRomCurve3([new Vector3(), ...points.map((at) => new Vector3(...at)), new Vector3()]);
/** Looks random from 0 to 1, but is always the same for the same number. */
export const chance = (n: number) => {
  const value = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
};
/** How deep the blade is after so many seconds of a kill: 1 when it is in, -1 when it is drawn back, and 0 as it is before. */
export function depthAt(kills: number): number {
  let [depth, since] = [0, 0];
  for (const at of STABS) {
    const goes = at - STAB.goes;
    if (kills < goes) return lerp(depth, -1, smoothstep(kills, since, goes - 0.03));
    if (kills < at) return lerp(-1, 1, between(goes, at, kills) ** 1.7);
    if (kills < at + STAB.stays) return 1;
    [depth, since] = [1, at + STAB.stays];
  }
  return lerp(1, -1, smoothstep(kills, STAB.leaves, STAB.left));
}
/** Quiet for about three seconds, and then a short jerk. */
function twitch(seconds: number): number {
  const turn = Math.floor(seconds / 3.1);
  const since = seconds - (turn + 0.1 + 0.6 * chance(turn)) * 3.1;
  return since < 0 || since > 0.42 ? 0 : Math.sin(since * 46) * (1 - since / 0.42) ** 1.5 * (0.5 + 0.5 * chance(turn + 50));
}
/** How far the open hand closes: twice, and once more when nobody expects it. */
function grasp(seconds: number): number {
  const since = seconds % 5.3;
  const once = (at: number) => smoothstep(since, at, at + 0.09) * (1 - smoothstep(since, at + 0.12, at + 0.5));
  return Math.max(once(1), once(1.55) * 0.8, once(2.6));
}

/**
 * Moves the bones of the ghost: dead weight that is pulled along by something. It walks on the left leg
 * and drags the right one, and what it does with its head and shoulders does not belong to a living body.
 * For looks only.
 */
export class Prowl {
  private readonly footing = new Footing();
  private readonly legs: Record<Side, Limb>;
  private readonly arms: Record<Side, Limb>;
  private readonly strands: readonly Strand[];
  private readonly hems: readonly Hem[];
  private readonly dive: Dive;
  private readonly wipe = new Wipe();
  /** What happens to it when nothing is left of it, and whether that is so. */
  readonly defeat: Defeat;
  falls = false;
  private readonly hips = new Vector3();
  /** Speed and direction as the body follows them. */
  private pace = 0;
  private swerve = 0;
  /** How much lower the hips are because a foot is far away, in metres. */
  private sunk = 0;
  /** Seconds since the weapon began to swing. */
  private struck = WHOLE;
  /** It holds the weapon up over its shoulder, and looks at whom it waits for. */
  rears = false;
  /** How far the weapon is up for that, from 0 to 1. */
  private reared = 0;
  /** It wipes its blade, for as long as the server says so. */
  wipes = false;
  /** It has somebody by the throat, and where that is, as the figure sees it. */
  held: Held | undefined;
  readonly throat = new Vector3();
  /** How far its left hand is there, and how far it points the blade at them, from 0 to 1. */
  private seized = 0;
  private pointed = 0;
  /** For how many seconds it has been killing them. */
  private kills = -1;
  /** Seconds since it threw the cables. */
  private thrown = THROWN;
  private readonly pitch = new Sway(170, 11, -1.1, 0.5);
  private readonly roll = new Sway(150, 9, -0.4, 0.4);
  private readonly nod = new Sway(90, 7, -0.6, 0.6);
  private readonly glance = [new Sway(300, 21, -0.7, 0.7), new Sway(300, 21, -1.3, 1.3), new Sway(300, 21, -0.6, 0.6)] as const;
  private readonly dangle = { L: new Sway(38, 3.2, -0.8, 0.8), R: new Sway(30, 3, -0.7, 0.7) };
  /** How far the left arm reaches out for whom it hunts. It takes its time to fall down again. */
  private readonly grab = new Sway(60, 9, -0.08, 1.1);
  private readonly place = newPlace();
  private readonly pole = new Vector3();
  private readonly goal = new Vector3();
  private readonly wrist = newPlace();
  private readonly aim = newPlace();
  private readonly undo = new Quaternion();
  private readonly fist = new Vector3();
  private readonly elbow = new Vector3();
  /** The way of the wrist and of the elbow through a strike. The first and the last point are where the arm hangs. */
  private readonly swings = { hand: pathThrough(HAND), elbow: pathThrough(ELBOW) };

  constructor(private readonly bones: Readonly<Record<string, Bone>>) {
    const bone = (name: string) => bones[name]!;
    this.hips.copy(bone("hips").position);
    this.legs = { L: new Limb(bone("legL"), bone("kneeL"), bone("footL")), R: new Limb(bone("legR"), bone("kneeR"), bone("footR")) };
    this.arms = { L: new Limb(bone("armL"), bone("elbowL"), bone("handL")), R: new Limb(bone("armR"), bone("elbowR"), bone("handR")) };
    this.dive = new Dive(bones);
    this.defeat = new Defeat(bones);
    this.hems = [new Hem(bone("hemFront"), -1, 0.14), new Hem(bone("hemBack"), 1, 0.1)];
    this.strands = HANGING.map(({ bones: [first, ...more], tail, on, ...nature }) => new Strand([bone(first!), ...more.map(bone)], {
      ...nature, tail: new Vector3(...tail), ...(on && { on: { bone: bone(on.bone), at: new Vector3(...on.at), out: new Vector3(...on.out), to: on.to } }),
    }));
  }

  /** Swings the weapon once. A swing that has begun is finished first. */
  strike(): void {
    if (this.struck >= WHOLE) this.struck = 0;
  }

  /** Stretches the left arm out at once, and holds it there for a moment. */
  throw(): void {
    this.thrown = 0;
  }

  /** How far the swing of the weapon is, from 0 to 1, or 0 when it is not swung. */
  get striking(): number {
    return this.struck < WHOLE ? this.struck / WHOLE : 0;
  }

  /** Whether it has begun to shake off its blade with the last update. */
  get flicks(): boolean {
    return this.wipe.comes(WIPE.turns);
  }

  /** How far it is on its way under the floor, from 0 to 1. */
  get under(): number {
    return this.dive.under;
  }

  /** `group` is where the figure is now, and `dives` whether it goes under the floor or stays there. */
  update(motion: Motion, group: Object3D, seconds: number, delta: number, dives = false): void {
    const { speed, forward, side } = motion;
    const follow = (rate: number) => 1 - Math.exp(-rate * delta);
    const pulls = speed - this.pace;
    this.pace += pulls * follow(5);
    const walking = smoothstep(this.pace, 0.2, 1.6);
    const fast = smoothstep(this.pace, 2.9, 4.7);
    // Hips and legs turn towards the way it goes, as long as that is not behind it. When the body turns they are pulled after it.
    const ahead = Math.max(forward, 0);
    const aims = speed > 0.3 ? (-Math.atan2(side, ahead) * ahead) / speed : 0;
    this.swerve -= this.footing.ground.follow(group);
    this.swerve = clamp(this.swerve + (aims - this.swerve) * follow(9), -1.1, 1.1);
    this.lift(delta);
    this.seize(delta);
    this.wipe.update(this.wipes && !this.held, fast, delta);
    this.thrown = Math.min(this.thrown + delta, THROWN);
    const lunge = (this.struck < PULLED + 0.12 ? 0.36 : this.held ? 0.16 : 0) * (1 - walking);
    const [left, right] = [this.footing.wayOf("L"), this.footing.wayOf("R")];
    this.footing.update(motion, fast, aims, this.swerve, lunge, delta);
    if (this.under === 0 && !this.falls) this.tell(group.position, left < 1 && this.footing.wayOf("L") === 1, right === 1 && this.footing.wayOf("R") < 1, delta);

    const raised = Math.sin((between(0, SWING.up, this.struck) * Math.PI) / 2) * (1 - between(SWING.up, HITS, this.struck));
    // It comes up again at once when it has got hold of somebody.
    const fallen = between(SWING.up, HITS, this.struck) ** 1.4 * (1 - smoothstep(this.struck, PULLED + 0.05, WHOLE)) * (1 - smootherstep(this.seized, 0, 1));
    const still = 1 - walking;
    const jerk = twitch(seconds) * lerp(1, 0.4, fast);

    const mood: Mood = { walking, still, fast, raised, fallen, jerk, pulls };
    this.bend(motion, seconds, mood, delta);
    this.stand(delta);
    this.hang(motion, seconds, mood, delta);
    this.swing(this.struck);
    this.hold(seconds);
    this.clean(fast);
    this.liftBlade(lerp(0.03, 0.06, walking));
    this.dive.update(dives, delta);
    this.defeat.update(this.falls, delta);
    for (const strand of this.strands) strand.update(this.footing.ground, delta);
  }

  /** Holds the weapon up for as long as it is wanted there. */
  private lift(delta: number): void {
    const { rears } = this;
    const sinks = !rears && this.reared > 0;
    this.reared = clamp(this.reared + (rears ? delta : -delta) / REARS, 0, 1);
    // A weapon that has only sunk again does not swing after that.
    this.struck = this.reared > 0 ? this.reared * SWING.up : sinks ? WHOLE : Math.min(this.struck + delta, WHOLE);
  }

  /** How far both hands are with whom it holds. */
  private seize(delta: number): void {
    const { held } = this;
    this.kills = held?.kills ?? -1;
    const holds = held !== undefined && this.kills < DROPS;
    this.seized = clamp(this.seized + (holds ? delta / SEIZES : -delta / FREES), 0, 1);
    // The last blow is finished first.
    const points = held !== undefined && this.kills < STAB.left && this.struck >= PULLED;
    this.pointed = clamp(this.pointed + (points ? delta / POINTS : -delta / SINKS), 0, 1);
  }

  /** Lets everybody hear it: the left foot that lands, the right one that is dragged along, and what it does with the weapon. */
  private tell(at: Vector3, lands: boolean, drags: boolean, delta: number): void {
    const loud = lerp(0.35, 1, smoothstep(this.pace, 0.3, 4));
    if (lands) cue("stomp", at, loud);
    if (drags) cue("drag", at, loud);
    const comes = (moment: number) => this.struck > moment && this.struck - delta <= moment;
    if (comes(0) && (this.rears || this.reared === 0)) cue("growl", at);
    if (comes(SWING.up)) cue("swing", at);
    if (this.wipe.comes(WIPE.grips)) cue("wipe", at);
    if (this.flicks) cue("flick", at);
    const { kills } = this;
    if (kills >= 0 && kills - delta < 0) cue("growl", at);
    if (STABS.some((moment) => kills >= moment - STAB.goes && kills - delta < moment - STAB.goes)) cue("swing", at);
  }

  /** Hips, back, neck and head. */
  private bend({ forward, turn }: Motion, seconds: number, { walking, still, fast, raised, fallen, jerk, pulls }: Mood, delta: number): void {
    const { bones, swerve } = this;
    const { beat } = this.footing;
    /** It bends over whom it holds, the lower they are the more, and puts its weight behind the blade. */
    const over = smootherstep(this.seized, 0, 1);
    const low = clamp((1.3 - this.throat.y) / 0.25, 0, 1);
    const stabs = this.pointed * depthAt(this.kills);
    const wave = (at: number, times = 1) => Math.cos((beat - at) * times * 2 * Math.PI) * walking;
    // It hangs more than it stands, and drifts like something on a rope.
    const drift = Math.sin(seconds * 0.9) * 0.6 + Math.sin(seconds * 1.43 + 2) * 0.4;
    const circle = Math.sin(seconds * 0.77 + 1);

    // Rises over the left leg, and collapses on the right one. At a run it flies before it lands on the left.
    const down = 0.07 + 0.035 * walking + 0.02 * fast - lerp(0.03 * wave(0.27) + 0.03 * wave(0.27, 2), -0.036 * wave(0.32) - 0.014 * wave(0.1, 2), fast) - 0.02 * raised + 0.15 * fallen;
    bones["hips"]!.position.set(
      -0.034 * wave(0.25) + still * (0.012 * drift - 0.02),
      this.hips.y - down,
      this.hips.z + still * 0.01 * circle - 0.02 * walking - 0.03 * fast + 0.012 * wave(0.05, 2) + 0.03 * raised - 0.16 * fallen,
    );
    const lean = -0.13 - 0.03 * walking - 0.4 * fast * clamp(forward / 4, 0, 1) - 0.05 * Math.min(Math.abs(pulls), 3);
    // At a run the head has to stay on whom it hunts.
    const steady = lerp(1, 0.5, fast);
    const pitch = this.pitch.update(lean - (0.075 * wave(0.13) + 0.04 * wave(0.1, 2)) * steady + still * 0.02 * circle, delta) + 0.24 * raised - 0.72 * fallen - (0.06 + 0.3 * low) * over - 0.1 * stabs;
    const bank = clamp(turn * this.pace * 0.022, -0.22, 0.22);
    const roll = this.roll.update(0.085 * wave(0.24) - 0.03 - 0.03 * still + bank + still * 0.03 * drift, delta) + 0.12 * raised - 0.14 * fallen;
    const yaw = -0.17 * wave(0) - 0.04 * wave(0.5, 2);
    const twist = -0.5 * raised + 0.55 * fallen + 0.32 * stabs;
    bones["hips"]!.rotation.set(pitch * 0.25, swerve + yaw + twist * 0.25, roll * 0.3 + 0.05 * wave(0.2));
    bones["spine"]!.rotation.set(pitch * 0.35, -swerve * 0.3 - yaw * 0.7 + twist * 0.35, roll * 0.3);
    bones["chest"]!.rotation.set(pitch * 0.4 + jerk * 0.02, -swerve * 0.3 - yaw * 0.8 + twist * 0.4 + jerk * 0.05, roll * 0.4 + jerk * 0.045);

    // The head hangs, and comes up when it hunts.
    const [up, aside, tilt] = this.glance;
    const slot = Math.floor(seconds / 4.3);
    const sinks = smoothstep(seconds - slot * 4.3, 1.5, 3.6);
    const looks = slot === 0 ? 0.22 : chance(slot * 3) * 0.5 - 0.25;
    const hunting = Math.max(fast, raised, fallen);
    up.update(lerp(lerp(lerp(looks, -0.55, sinks), -0.1, walking), 0.12, hunting), delta);
    aside.update(lerp((slot === 0 ? -0.12 : (chance(slot * 3 + 1) - 0.5) * 1.5) * (1 - 0.5 * sinks) * still, 0, hunting) + turn * 0.08 - swerve * 0.4, delta);
    tilt.update(lerp(lerp(slot === 0 ? 0.2 : (chance(slot * 3 + 2) - 0.5) * 0.6, 0.16, walking), 0.3, over), delta);
    const nod = this.nod.update((-0.1 * wave(0.2) - 0.07 * wave(0.17, 2)) * steady, delta);
    const level = -pitch * lerp(0.35, 1, hunting);
    const back = -twist * 0.85;
    // It looks into the face of whom it holds, and nowhere else.
    const nods = lerp(level + up.value + nod, -0.2 - 0.4 * low - pitch, over);
    const turns = aside.value * (1 - over);
    bones["neck"]!.rotation.set(nods * 0.5, back * 0.5 + turns * 0.4 - jerk * 0.05, tilt.value * 0.4 - roll * 0.4);
    bones["head"]!.rotation.set(nods * 0.5, back * 0.5 + turns * 0.6 - jerk * 0.08, tilt.value * 0.6 - roll * 0.4 + jerk * 0.08);
  }

  /** Both arms hang down by their own weight, until the left one reaches out for somebody. */
  private hang({ turn }: Motion, seconds: number, { walking, still, fast, raised, fallen, jerk, pulls }: Mood, delta: number): void {
    const { bones, arms, dangle } = this;
    const { beat } = this.footing;
    const wave = (at: number, times = 1) => Math.cos((beat - at) * times * 2 * Math.PI) * walking;
    const [hips, spine, chest] = [bones["hips"]!, bones["spine"]!, bones["chest"]!];
    const pitch = hips.rotation.x + spine.rotation.x + chest.rotation.x;
    const roll = hips.rotation.z + spine.rotation.z + chest.rotation.z;
    // In a turn they are left behind, and fly out to the sides.
    const left = dangle.L.update(0.1 * wave(0.66) - 0.12 * pulls + 0.03 * turn, delta);
    const right = dangle.R.update(0.15 * wave(0.16) - 0.1 * pulls - 0.03 * turn, delta);
    const flung = Math.min(Math.abs(turn) * 0.025, 0.25);
    const drift = Math.sin(seconds * 0.83 + 4) * 0.02 * still;
    const closes = grasp(seconds) * lerp(1, 0.4, walking);

    const throws = this.thrown < THROWN;
    // The spring alone would be too slow for a throw.
    const reach = Math.min(this.grab.update(throws ? 1.1 : fast, throws ? delta * 2 : delta) + raised * 0.75, 1.1) * (1 - 0.7 * fallen);
    bones["armL"]!.rotation.set(lerp(left - pitch * 0.8 + drift - 0.1 * walking, 1.42 - pitch * 0.9 + 0.08 * wave(0.4), reach), lerp(0, -0.2, reach), -roll * 0.8 - 0.05 - flung + jerk * 0.06);
    arms.L.bend(lerp(0.1 + left * 0.6, 0.24 - 0.12 * wave(0.4), reach) + jerk * 0.08);
    bones["handL"]!.rotation.set(lerp(-0.12 + left * 0.5, 0.5, reach), lerp(0, -0.5, reach), 0.1 * closes);
    bones["fingersL"]!.quaternion.setFromAxisAngle(LEFT_THUMB, -lerp(0.1 + 0.55 * closes, -0.25 + 0.35 * wave(0.4), reach));

    bones["armR"]!.rotation.set(right - pitch * 0.8 + drift - 0.04 * walking - 0.5 * fast, 0, -roll * 0.8 + 0.06 + 0.05 * walking + 0.22 * fast + flung - jerk * 0.05);
    arms.R.bend(0.03 + Math.max(0, right) * 0.5);
    bones["handR"]!.rotation.set(lerp(-0.62, -0.37, walking) + right * 0.5 - 0.05 * fast, 0, 0);
  }

  /** The left hand is at the throat of somebody, and the right one points the blade at them, or stabs. */
  private hold(seconds: number): void {
    const { bones, throat, goal, pole, seized, pointed, kills, aim } = this;
    if (seized > 0) {
      const share = smootherstep(seized, 0, 1);
      const wrist = this.readArm("L");
      goal.copy(throat).add(SEIZED.at);
      this.bring("L", goal.lerpVectors(wrist.at, goal, share), wrist.turn.slerp(SEIZED.turn, share), pole.lerp(SEIZED.elbow, share));
      bones["fingersL"]!.quaternion.slerp(CLOSED, share);
    }
    if (pointed === 0) return;
    const share = smootherstep(pointed, 0, 1);
    const depth = depthAt(kills);
    const to = depth > 0 || kills >= STABS[0] ? SUNK : POINTED;
    const back = kills < 0 ? 0 : to === SUNK ? (1 - depth) / 2 : -depth;
    aim.at.lerpVectors(to.at, DRAWN.at, back);
    aim.turn.slerpQuaternions(to.turn, DRAWN.turn, back);
    // From the point of the blade back to the wrist.
    goal.copy(TIPS[0]).add(bones["weapon"]!.position).applyQuaternion(aim.turn);
    goal.subVectors(aim.at, goal).add(throat).y += 0.006 * Math.sin(seconds * 9);
    const wrist = this.readArm("R");
    this.bring("R", goal.lerpVectors(wrist.at, goal, share), wrist.turn.slerp(aim.turn, share), pole.lerp(STABBING, share));
  }

  /** Draws the blade through the left hand in front of the chest, whatever the legs do meanwhile. */
  private clean(fast: number): void {
    const { bones, goal, pole, place, aim, wipe, fist, elbow } = this;
    const { right, left, closes } = wipe.shares;
    if (right === 0 && left === 0) return;
    // It looks at its blade, but not for long when it runs.
    const looks = Math.min(right, left) * lerp(1, 0.4, fast);
    bones["neck"]!.rotation.x -= 0.14 * looks;
    bones["head"]!.rotation.x -= 0.2 * looks;
    for (const [side, share, { at, turn }] of [["R", right, wipe.fist], ["L", left, wipe.left]] as const) {
      const wrist = this.readArm(side);
      placeOf(bones["chest"]!, place);
      aim.turn.copy(place.turn).multiply(turn);
      goal.copy(at).applyQuaternion(place.turn).add(place.at);
      // The blade is guided by the middle of the fist.
      if (side === "R") goal.sub(fist.copy(bones["weapon"]!.position).applyQuaternion(aim.turn));
      elbow.copy(ELBOWS[side]).applyQuaternion(place.turn);
      this.bring(side, goal.lerpVectors(wrist.at, goal, share), wrist.turn.slerp(aim.turn, share), pole.lerp(elbow, share));
    }
    bones["fingersL"]!.quaternion.slerp(CLOSED, closes);
  }

  /** Brings a wrist to a place, and turns the hand there. */
  private bring(side: Side, at: Vector3, turn: Quaternion, elbow: Vector3): void {
    const { bones, place } = this;
    this.arms[side].reach(at, elbow);
    placeOf(bones[`elbow${side}`]!, place);
    bones[`hand${side}`]!.quaternion.copy(place.turn.invert()).multiply(turn);
  }

  /** The strike, with the whole arm, `t` seconds after it has begun. */
  private swing(t: number): void {
    if (t >= WHOLE) return;
    const { bones, place, goal, pole, swings } = this;
    const [arm, hand] = [bones["armR"]!, bones["handR"]!];
    // It trembles while it is stuck.
    const tugs = between(HITS, HITS + 0.03, t) * (1 - between(PULLED, PULLED + 0.06, t)) * Math.sin(t * 75) * 0.008;
    const along = 2 * (1 - (1 - between(0, SWING.up, t)) ** 1.5) + 2 * between(SWING.up, HITS, t) ** 1.5 + 2 * smoothstep(t, PULLED, WHOLE) + tugs;

    const wrist = this.readArm("R");
    placeOf(bones["chest"]!, place);
    const undo = this.undo.copy(place.turn).invert();
    for (const [path, hangs] of [[swings.hand, wrist.at.sub(place.at).applyQuaternion(undo).sub(arm.position)], [swings.elbow, pole.applyQuaternion(undo)]] as const) {
      path.points[0]!.copy(hangs);
      path.points.at(-1)!.copy(hangs);
    }
    swings.hand.getPoint(along / 6, goal).add(arm.position).applyQuaternion(place.turn).add(place.at);
    this.arms.R.reach(goal, swings.elbow.getPoint(along / 6, pole).applyQuaternion(place.turn));
    const key = Math.min(Math.floor(along), 5);
    const [from, to] = [WRIST[key - 1] ?? [hand.rotation.x, 0], WRIST[key] ?? [hand.rotation.x, 0]];
    // Half of it in the forearm, so that nothing is wrung out.
    const turned = lerp(from[1], to[1], along - key) / 2;
    bones["elbowR"]!.rotateOnAxis(goal.copy(hand.position).normalize(), turned);
    hand.rotation.set(lerp(from[0], to[0], along - key), -turned, 0);
  }

  /** Lifts the hand, just as it is, until the blade is at least so high over the floor. */
  private liftBlade(high: number): void {
    const { bones, place, goal, pole } = this;
    placeOf(bones["weapon"]!, place);
    const lifts = high - Math.min(...TIPS.map((tip) => goal.copy(tip).applyQuaternion(place.turn).add(place.at).y));
    if (lifts <= 0) return;
    const wrist = this.readArm("R");
    wrist.at.y += lifts;
    this.bring("R", wrist.at, wrist.turn, pole);
  }

  /** Where a wrist is. Leaves in `pole` on which side of the arm the elbow is. */
  private readArm(side: Side): Place {
    const { bones, place, pole, wrist } = this;
    pole.copy(placeOf(bones[`elbow${side}`]!, place).at);
    pole.addScaledVector(placeOf(bones[`arm${side}`]!, place).at, -0.5);
    pole.addScaledVector(placeOf(bones[`hand${side}`]!, wrist).at, -0.5).normalize();
    return wrist;
  }

  /** Puts the hips no higher than the legs can reach, the feet where they stand, and the gown around the knees. */
  private stand(delta: number): void {
    const { bones, footing, place, pole, goal } = this;
    const hips = bones["hips"]!;
    const high = hips.position.y;
    for (const side of SIDES) {
      footing.read(side, place);
      const { x, y, z } = place.at;
      const joint = goal.copy(bones[`leg${side}`]!.position).applyQuaternion(hips.quaternion);
      const far = Math.min(Math.hypot(x - joint.x - hips.position.x, z - joint.z - hips.position.z), LEG - 0.1);
      // A leg in the air holds nobody back, as long as it is there when it lands.
      const loose = 0.35 * (1 - footing.wayOf(side));
      hips.position.y = Math.min(hips.position.y, y + Math.sqrt(LEG * LEG - far * far) - joint.y + loose);
    }
    // It goes down faster than it gets up again.
    const sinks = high - hips.position.y - this.sunk;
    this.sunk += sinks * (1 - Math.exp((sinks > 0 ? -45 : -12) * delta));
    hips.position.y = high - this.sunk;
    for (const side of SIDES) {
      const [leg, knee, foot] = [bones[`leg${side}`]!, bones[`knee${side}`]!, bones[`foot${side}`]!];
      footing.read(side, place);
      // The right knee falls in.
      pole.set(side === "R" ? 0.05 : -0.08, 0, -1).applyQuaternion(hips.quaternion);
      this.legs[side].reach(place.at, pole);
      foot.quaternion.copy(hips.quaternion).multiply(leg.quaternion).multiply(knee.quaternion).invert().multiply(place.turn);
      for (const down of [0, 0.3, 0.6]) {
        goal.copy(foot.position).multiplyScalar(down).applyQuaternion(knee.quaternion).add(knee.position).applyQuaternion(leg.quaternion).add(leg.position);
        for (const hem of this.hems) hem.lieOn(goal, leg.position.x + knee.position.x);
      }
    }
    for (const hem of this.hems) hem.hang(hips.rotation.x + 0.03 * this.pace, hips.rotation.z, delta);
  }
}

/** What it is doing: how much of each, from 0 to 1. */
interface Mood {
  walking: number;
  still: number;
  fast: number;
  raised: number;
  fallen: number;
  jerk: number;
  /** How much faster it is pulled than it moves, in metres a second. */
  pulls: number;
}
