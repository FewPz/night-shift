import { type Bone, type Group, MathUtils, Vector3 } from "three";
import { Sway } from "../scene/sway";
import { Feet, OUT, SIDES, type Side, wrap } from "./feet";
import type { Hurt } from "./hurt";
import { Limb, newPlace, type Place } from "./limb";
import type { Motion } from "./motion";

const { clamp, lerp, smoothstep } = MathUtils;

/** Where somebody looks, in radians as their body sees it: to the left, and up. */
export interface Look {
  yaw: number;
  pitch: number;
}
/** How far they can look to the side, and up or down. What is further behind them than the last two they let go. */
const [ASIDE, UPWARDS, GOES, GONE] = [1.2, 0.6, 1.9, 2.8];
/** Seconds by which the head is ahead of a turn of the body. */
const LEAD = 0.07;
/** From the hip to the ankle with the knee almost straight. */
const LEG = 0.82;
/** A foot in the air comes nearer from the first of these on, and never gets as far away as the second. */
const FOLDS = [0.7, 0.78] as const;
/** The same for how far it is to the side of the hip. */
const SPREADS = [0.08, 0.16] as const;

/** How far the hips go down and back for a crouch, in metres, and how far everything is bent, in radians. */
const CROUCH = { down: 0.36, behind: 0.14, hips: 0.3, back: 0.26, neck: 0.34 };

/** Slows a length down from the first on, so that it never gets to the second. */
const within = (long: number, [from, to]: readonly [number, number]) => (long < from ? long : to - (to - from) * Math.exp((from - long) / (to - from)));

type Name = "hips" | "spine" | "chest" | "neck" | "head" | "tie" | `${"arm" | "elbow" | "hand" | "leg" | "knee" | "foot"}${Side}`;

/** Whoever is hurt goes down on their left leg, in metres, and leans over it, in radians. */
const LIMP = { down: 0.06, over: 0.12 };

/** Moves the bones of a person who stands, walks or runs. For looks only. */
export class Gait {
  private readonly feet = new Feet();
  private readonly legs: Record<Side, Limb>;
  private readonly rest: Vector3;
  /** How much of a walk it is, how much of a jog or a run, and how far the arms are up for that. They stay up in a curve. */
  private moving = 0;
  private hurries = 0;
  private raised = 0;
  /** Which leg is in front, and which one carries: more than 0 for the right one. */
  private ahead = 0;
  private aside = 0;
  /** Over the foot that stays on the floor during a step on the spot. */
  private shift = 0;
  /** How much lower the hips are than they want to be, for the sake of a leg that is far away. */
  private sunk = 0;
  /** Whether they want to be low, and how low they are, from 0 to 1. */
  crouches = false;
  private low = 0;
  /** What a wound does to them. */
  hurt: Hurt | undefined;
  private readonly lean = new Sway(80, 14, -0.62, 0.16);
  private readonly bank = new Sway(80, 14, -0.16, 0.16);
  private readonly lead = new Sway(160, 24, -0.5, 0.5);
  private readonly gaze = { yaw: new Sway(150, 24, -ASIDE, ASIDE), pitch: new Sway(150, 24, -UPWARDS, UPWARDS) };
  private readonly tie = new Sway(60, 3.4, -0.9, 0.05);
  private readonly tieSide = new Sway(60, 3.4, -0.5, 0.5);
  private readonly places: Record<Side, Place> = { L: newPlace(), R: newPlace() };
  private readonly joint = new Vector3();
  private readonly from = new Vector3();
  private readonly pole = new Vector3();

  constructor(
    private readonly bones: Record<Name, Bone>,
    /** Two people never do the same at the same time. */
    private readonly seed = 0,
  ) {
    this.rest = bones.hips.position.clone();
    this.legs = { L: new Limb(bones.legL, bones.kneeL, bones.footL), R: new Limb(bones.legR, bones.kneeR, bones.footR) };
  }

  /** Puts both feet under the body at once. */
  settle(group: Group): void {
    this.feet.place(group);
  }

  /** The group has to be where the body is now. */
  update(motion: Motion, group: Group, look: Look | undefined, seconds: number, delta: number): void {
    const { bones, feet } = this;
    feet.update(group, delta);
    const { turn } = motion;
    const { forward, running, spring, pull, phase } = feet;
    const follow = (rate: number) => 1 - Math.exp(-rate * delta);
    const time = seconds + this.seed * 7.3;
    this.moving += (smoothstep(feet.speed, 0.15, 1.9) - this.moving) * follow(12);
    const { moving } = this;
    const still = 1 - moving;
    const circle = phase * 2 * Math.PI;
    this.ahead += (Math.cos(circle) * moving - this.ahead) * follow(40);
    this.aside += (Math.sin(circle) * moving - this.aside) * follow(40);
    this.hurries += (Math.min(1, spring * 2) - this.hurries) * follow(8);
    this.raised += (Math.min(1, spring * 1.5) - this.raised) * follow(6);
    const { hurries } = this;
    const { ahead, aside, raised } = this;
    const breath = Math.sin(time * lerp(1.7, 4.2, running));
    // Nobody stands quite still, least of all in a place like this.
    const drift = Math.sin(time * 0.43) * 0.6 + Math.sin(time * 0.71 + 2) * 0.4;
    const shiver = Math.sin(time * 31) * Math.max(0, Math.sin(time * 0.37) - 0.55) * 0.004;

    // They lean into what makes them faster, slower, or go around a curve. Whoever is in a hurry goes with the head ahead.
    const lean = this.lean.update(-forward * 0.022 - hurries * 0.44 - still * 0.035 - pull.forward * 0.06, delta);
    const bank = this.bank.update(-pull.side * 0.045, delta);
    const tilt = lean * 0.35;
    const stepping = Math.sign(feet.wayOf("L") - 1) - Math.sign(feet.wayOf("R") - 1);
    this.shift += (-stepping * still - this.shift) * follow(9);
    const { shift } = this;

    // The head goes first in a turn, then the shoulders, and the hips come last with the feet.
    const lead = this.lead.update(turn * LEAD, delta);
    const hipsYaw = feet.swerve + clamp(feet.twist, -0.9, 0.9) * lerp(0.45, 0.2, moving) + ahead * lerp(0.1, 0.18, running);
    this.low += (Number(this.crouches) - this.low) * follow(9);
    const { low } = this;
    this.watch(look, time, still, turn, delta);
    const [yaw, pitch] = [this.gaze.yaw.value, this.gaze.pitch.value];
    const chestYaw = feet.swerve * 0.3 + lead * 0.4 + yaw * 0.2 - ahead * lerp(0.08, lerp(0.5, 0.46, running), hurries);
    bones.hips.rotation.set(tilt, hipsYaw, bank * 0.5 + aside * 0.045 + (drift * 0.014 - shift * 0.02) * still);
    const back = (chestYaw - hipsYaw) / 2;
    // Whoever is in a hurry throws their weight over the foot that lands.
    bones.spine.rotation.set(lean * 0.4, back, -aside * lerp(0.04, 0.08, hurries) - drift * 0.016 * still);
    bones.chest.rotation.set(lean * 0.3 - 0.02 + breath * 0.008 + shiver + pitch * 0.15, back, bank * 0.4 - aside * lerp(0.015, 0.045, hurries));
    const neck = yaw + lead - chestYaw;
    bones.neck.rotation.set(-lean * 0.45 - 0.03 + pitch * 0.3, neck * 0.42, drift * 0.02 * still - bank * 0.3);
    bones.head.rotation.set(-lean * 0.45 + 0.04 + Math.sin(time * 0.53) * 0.035 * still + pitch * 0.55, neck * 0.58, -bank * 0.4);
    bones.tie.rotation.x = this.tie.update(-(lean + bones.chest.rotation.x) - forward * 0.012 + Math.cos(circle * 2) * 0.06 * moving * (1 + running), delta);
    bones.tie.rotation.z = this.tieSide.update(turn * 0.035 + aside * 0.1, delta);

    // Bent over, with the eyes still ahead.
    bones.hips.rotation.x -= low * CROUCH.hips;
    bones.spine.rotation.x -= low * CROUCH.back;
    bones.chest.rotation.x -= low * CROUCH.back;
    bones.neck.rotation.x += low * CROUCH.neck;
    bones.head.rotation.x += low * CROUCH.neck;

    // Up over the leg that carries at a walk, and down on it at a jog and at a run.
    const hops = lerp(-0.05 - 0.036 * Math.cos((phase - 0.19) * 4 * Math.PI), -0.058 - 0.026 * Math.cos((phase - 0.13) * 4 * Math.PI), running);
    const bob = lerp(-0.041 + 0.031 * Math.cos((phase - 0.28) * 4 * Math.PI), hops, hurries);
    // The hips are slower than the rest: they stay behind when the body gets faster, and go on when it stops.
    bones.hips.position.set(
      aside * lerp(0.018, 0.008, running) + (shift * 0.03 - drift * 0.012) * still - clamp(pull.side, -2.5, 2.5) * 0.03,
      this.rest.y + lerp(-0.01 - Math.abs(shift) * 0.012, bob, moving) - Math.min(Math.abs(pull.forward), 2.5) * 0.004 - low * CROUCH.down,
      this.rest.z + clamp(pull.forward, -2.5, 2.5) * 0.03 + low * CROUCH.behind - hurries * 0.03,
    );
    if (this.hurt) {
      const { level, tilt, shift: thrown } = this.hurt;
      const limp = Math.max(0, -aside) * level;
      bones.hips.position.add(thrown).y -= limp * LIMP.down;
      bones.hips.rotation.x += tilt;
      bones.chest.rotation.z += limp * LIMP.over;
    }
    this.stand(delta);
    for (const side of SIDES) {
      const out = OUT[side];
      // The arms go against the legs, and further back than to the front. In a hurry the elbows stay behind, and the hands beside the ribs.
      const swing = ahead * out;
      const arm = -swing * lerp(0.27, lerp(0.5, 0.62, running), raised) - lerp(0.06, lerp(0.62, 0.42, running), raised) * moving - lean * 0.7 * hurries;
      const bent = lerp(0.24, lerp(0.22, lerp(2.2, 1.7, running), raised), moving) + Math.max(0, -swing) * lerp(0.16, 0.24, raised);
      // An elbow that goes back goes outwards as well, or the hand would go through the hip.
      const back = Math.max(0, swing) * raised;
      const close = 0.15 - 0.012 * breath * still - 0.05 * raised - 0.28 * back;
      bones[`arm${side}`].rotation.set(arm + 0.05 * still + shiver, out * (0.12 + 0.1 * raised), -out * close);
      bones[`elbow${side}`].rotation.set(bent, 0, -out * 0.25 * raised);
      bones[`hand${side}`].rotation.set(0.04, 0, out * 0.05);
    }
  }

  /** Works out where chest, neck and head turn to, against the body. */
  private watch(look: Look | undefined, time: number, still: number, turn: number, delta: number): void {
    let yaw = Math.sin(time * 0.31) * Math.sin(time * 0.17 + 1.3) * 0.7 * still;
    let pitch = 0;
    if (look) {
      // Where it will be when the head gets there.
      const to = wrap(look.yaw - turn * 0.16);
      const seen = 1 - smoothstep(Math.abs(to), GOES, GONE);
      yaw = clamp(to, -ASIDE, ASIDE) * seen;
      pitch = clamp(look.pitch, -UPWARDS, UPWARDS) * seen;
    }
    this.gaze.yaw.update(yaw, delta);
    this.gaze.pitch.update(pitch, delta);
  }

  /** Keeps a foot in the air so near that the knee stays bent, or the leg would look stretched whenever they go another way. `joint` is where the leg begins, seen from the hips. */
  private fold(side: Side): void {
    const way = this.feet.wayOf(side);
    if (way === 1) return;
    const { at } = this.places[side];
    const from = this.from.copy(this.joint).add(this.bones.hips.position);
    // It begins and ends where the floor has it.
    const share = smoothstep(way, 0, 0.18) * (1 - smoothstep(way, 0.6, 1));
    const { y } = this.bones.hips.rotation;
    const [sin, cos] = [Math.sin(y), Math.cos(y)];
    at.sub(from);
    const aside = at.x * cos - at.z * sin;
    const closer = (Math.sign(aside) * within(Math.abs(aside), SPREADS) - aside) * share;
    at.x += closer * cos;
    at.z -= closer * sin;
    const far = at.length();
    at.multiplyScalar(lerp(1, within(far, FOLDS) / far, share)).add(from);
  }

  /** Puts the hips no higher than the legs can reach, and the feet where they stand. */
  private stand(delta: number): void {
    const { bones, feet, places, joint, pole } = this;
    const { hips } = bones;
    let sinks = 0;
    for (const side of SIDES) {
      feet.read(side, places[side]);
      const { x, y, z } = places[side].at;
      joint.copy(bones[`leg${side}`].position).applyQuaternion(hips.quaternion);
      this.fold(side);
      const far = Math.min(Math.hypot(x - joint.x - hips.position.x, z - joint.z - hips.position.z), LEG - 0.1);
      // A leg in the air holds nobody back, as long as it gets there when it lands.
      const way = feet.wayOf(side);
      const loose = Math.min(way, 0.25) * (1 - way);
      sinks = Math.max(sinks, hips.position.y - (y + Math.sqrt(LEG * LEG - far * far) - joint.y + loose));
    }
    sinks = Math.min(sinks, 0.085);
    this.sunk += (sinks - this.sunk) * (1 - Math.exp(-(sinks > this.sunk ? 35 : 9) * delta));
    hips.position.y -= this.sunk;
    for (const side of SIDES) {
      const [leg, knee, foot] = [bones[`leg${side}`], bones[`knee${side}`], bones[`foot${side}`]];
      const { at, turn } = places[side];
      // Knees look where hips and toes do.
      const yaw = (hips.rotation.y + feet.turnOf(side)) / 2;
      this.legs[side].reach(at, pole.set(-Math.sin(yaw) + OUT[side] * 0.06, 0, -Math.cos(yaw)));
      foot.quaternion.copy(hips.quaternion).multiply(leg.quaternion).multiply(knee.quaternion).invert().multiply(turn);
    }
  }
}
