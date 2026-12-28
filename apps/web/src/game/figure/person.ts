import { bloodOf, type Life, type Part } from "@night-shift/shared";
import { type Group, Sphere, Vector3 } from "three";
import type { BuildingUniforms } from "../building/uniforms";
import { AtWork, KNEELING, STANDING, type Workable } from "./at-work";
import { Bleeding, type Blood } from "./blood";
import type { Bursts } from "./bursts";
import { Fall } from "./fall";
import { Gait, type Look } from "./gait";
import { Hurt } from "./hurt";
import { InHand } from "./in-hand";
import type { LightAround } from "./light-around";
import type { Figure } from "./load";
import type { Motion } from "./motion";
import { OnBack } from "./on-back";
import { Puppet } from "./puppet";
import type { MakeThing } from "../things/load-things";

/** Arms and legs reach further than the figure at rest, and most of all when it lies on the floor. */
const REACH = new Sphere(new Vector3(0, 0.7, -0.3), 1.8);
/** Where the hands press, seen from whoever helps a friend up, and from whoever pushes a door. */
const [PRESS, PUSH] = [new Vector3(0.1, 0.24, -0.52), new Vector3(0.2, 1.24, -0.5)];
/** How much further than at a keyboard a hand is turned that lies flat on a door, in radians. */
const FLAT = [1.15, -1.5] as const;

/** Somebody who stands or walks in the building. Move the `group` to move them. */
export class Person {
  readonly group: Group;
  /** What they have both hands on, on one knee or on their feet. */
  kneelsAt: Workable | undefined;
  standsAt: Workable | undefined;
  /** They kneel at a friend on the floor. */
  helps = false;
  /** They push a door open that is right in front of them. */
  pushes = false;
  life: Life = "up";
  crouches = false;
  /** Where they look, if somebody knows it. Otherwise they glance around by themselves. */
  looks: Look | undefined;
  /** Turns bones on top of all that they do by themselves. Hair and skirt come after that. */
  poses: (() => void) | undefined;
  private readonly puppet: Puppet;
  private readonly gait: Gait;
  private readonly kneel: AtWork;
  private readonly stand: AtWork;
  private readonly fall: Fall;
  /** The item that they carry, and what they do with it. */
  readonly hand: InHand;
  /** What they carry for a server, apart from what they are plugging in. */
  parts: readonly Part[] = [];
  private readonly back: OnBack;
  private readonly hurt: Hurt;
  private readonly bleeding: Bleeding | undefined;
  private readonly friend: Workable = {
    pulls: 0,
    isSlammed: false,
    grip: (hand, out) => this.group.localToWorld(out.set(hand === "R" ? PRESS.x : -PRESS.x, PRESS.y, PRESS.z)),
  };
  private readonly door: Workable = {
    pulls: 0,
    isSlammed: false,
    grip: (hand, out) => this.group.localToWorld(out.set(hand === "R" ? PUSH.x : -PUSH.x, PUSH.y, PUSH.z)),
    turns: () => FLAT,
  };
  /** For how many seconds they have been down there. */
  private knelt = 0;
  private wounds = 0;

  constructor(
    figure: Figure,
    private readonly building: BuildingUniforms,
    light: LightAround,
    /** Which of the people in the building this is, for the shadow on the floor. */
    private readonly number: number,
    /** Makes what they carry. */
    make: MakeThing,
    /** Where their blood goes, if they can lose any, and what flies out of what they use. */
    blood?: Blood,
    bursts?: Bursts,
  ) {
    this.puppet = new Puppet(figure, building, light, REACH);
    this.group = this.puppet.group;
    this.gait = new Gait(this.puppet.bones as never, number);
    this.kneel = new AtWork(this.puppet.bones, KNEELING);
    this.stand = new AtWork(this.puppet.bones, STANDING);
    this.fall = new Fall(this.puppet.bones);
    this.hand = new InHand(this.puppet.bones, make, bursts);
    this.back = new OnBack(this.puppet.bones, make);
    this.gait.hurt = this.hurt = new Hurt(this.puppet.bones);
    this.bleeding = blood && new Bleeding(blood, this.group, this.puppet.bones);
  }

  set shown(value: boolean) {
    this.puppet.shown = this.hand.shown = this.back.shown = value;
  }

  /** How much of their health is gone, from 0 to 1. */
  set lost(value: number) {
    this.hurt.lost = value;
  }

  /** A blow hits them that comes from a place in the world. `lost` has to be set before. */
  hit(from: Vector3): void {
    this.hurt.hit(from, this.group, 1);
    this.bleeding?.hit(from, this.hurt.lost);
  }

  /** Something pulls them to a place in the world. */
  pull(to: Vector3): void {
    this.hurt.hit(to, this.group, -0.7);
  }

  update(motion: Motion, seconds: number, delta: number): void {
    this.shown = true;
    const kneelsAt = this.kneelsAt ?? (this.helps ? this.friend : undefined);
    const standsAt = this.standsAt ?? (this.pushes ? this.door : undefined);
    this.gait.crouches = this.crouches || this.hand.low;
    this.gait.update(motion, this.group, this.looks, seconds, delta);
    this.hurt.update(seconds, delta, this.crouches);
    this.hand.update(!kneelsAt && !standsAt && this.life === "up", this.group, seconds, delta);
    this.kneel.update(kneelsAt, this.group, seconds, delta);
    this.stand.update(standsAt, this.group, seconds, delta);
    this.fall.update(this.life !== "up", this.life === "down", seconds, delta);
    // Once they are down on their knee, their feet wait below them for when they get up.
    this.knelt = kneelsAt || this.life !== "up" ? this.knelt + delta : 0;
    if (this.knelt > 0.5) this.gait.settle(this.group);
    const { lost } = this.hurt;
    this.bleeding?.update(lost, this.life, delta);
    // It takes a moment until the cloth is soaked, and it stays so after a friend has helped them up.
    const soaked = lost > 0 ? Math.max(this.wounds, bloodOf(lost)) : 0;
    this.wounds += (soaked - this.wounds) * (1 - Math.exp(-3 * delta));
    this.puppet.wounds = this.wounds < 0.01 ? 0 : this.wounds;
    this.puppet.shine();
    const { carries, held } = this.hand;
    this.back.carries = carries && carries !== held ? [carries, ...this.parts] : this.parts;
    this.back.update(this.group.position, delta);
    const { x, y, z } = this.group.position;
    this.building.people.value[this.number]!.set(x, y, z, 0.8);
    this.poses?.();
    this.puppet.hang(delta);
  }

  /** Takes their shadow off the floor. */
  leave(): void {
    this.building.people.value[this.number]!.w = 0;
  }
}
