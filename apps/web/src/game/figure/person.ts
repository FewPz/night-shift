import { bloodOf, type Life, type Part } from "@night-shift/shared";
import { Color, type Group, MathUtils, Quaternion, Sphere, Vector3 } from "three";
import type { BuildingUniforms } from "../building/uniforms";
import { AtWork, KNEELING, newEffort, STANDING, type Workable } from "./at-work";
import { Bleeding, type Blood } from "./blood";
import type { Bursts } from "./bursts";
import { Fall } from "./fall";
import { OUT } from "./feet";
import { Gait, type Look } from "./gait";
import { aiming, Hand, type Hands, type Point } from "./hand";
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
/** Where both palms are, how they are turned, see `aiming`, how much weight is behind them, and how much of it comes and goes how fast: on a friend on the floor, and on a door. */
interface Palms {
  at: Point;
  aims: Point;
  weight: number;
  pushes: readonly [much: number, speed: number];
}
const FRIEND: Palms = { at: [0.1, 0.2, -0.5], aims: [-32, 24, 0], weight: 0.1, pushes: [0.3, 5] };
const DOOR: Palms = { at: [0.19, 1.24, -0.5], aims: [72, 12, 0], weight: -0.6, pushes: [0.35, 4.2] };

/** Somebody who feels better: seconds for which they look warm, for which something rises around them, and from one bit of it to the next. */
const [GLOWS, RISES, STEP] = [2, 0.9, 0.1];
/** The light on them then. */
const WARM = new Color(0.9, 0.5, 0.17);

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
  private readonly friend = this.flatOn(FRIEND);
  private readonly door = this.flatOn(DOOR);
  private readonly hands: Hands;
  private seconds = 0;
  /** For how many seconds they have been down there. */
  private knelt = 0;
  private wounds = 0;
  /** Seconds since they felt better. */
  private healed = GLOWS;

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
    private readonly bursts?: Bursts,
  ) {
    this.puppet = new Puppet(figure, building, light, REACH);
    this.group = this.puppet.group;
    this.gait = new Gait(this.puppet.bones as never, number);
    const hands = (this.hands = { L: new Hand(this.puppet.bones, "L"), R: new Hand(this.puppet.bones, "R") });
    this.kneel = new AtWork(this.puppet.bones, hands, KNEELING);
    this.stand = new AtWork(this.puppet.bones, hands, STANDING);
    this.fall = new Fall(this.puppet.bones);
    this.hand = new InHand(this.puppet.bones, hands, make, bursts);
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

  /** They feel better. */
  heal(): void {
    this.healed = 0;
  }

  /** Something pulls them to a place in the world. */
  pull(to: Vector3): void {
    this.hurt.hit(to, this.group, -0.7);
  }

  update(motion: Motion, seconds: number, delta: number): void {
    this.shown = true;
    this.seconds = seconds;
    const kneelsAt = this.kneelsAt ?? (this.helps ? this.friend : undefined);
    const standsAt = this.standsAt ?? (this.pushes ? this.door : undefined);
    this.gait.crouches = this.crouches || this.hand.low;
    this.gait.update(motion, this.group, this.looks, seconds, delta);
    this.hurt.update(seconds, delta, this.crouches);
    this.hand.update(!kneelsAt && !standsAt && this.life === "up", this.group, delta);
    this.kneel.update(kneelsAt, this.group, seconds, delta);
    this.stand.update(standsAt, this.group, seconds, delta);
    for (const hand of Object.values(this.hands)) hand.update(delta);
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
    this.warm(delta);
    const { carries, held } = this.hand;
    this.back.carries = carries && carries !== held ? [carries, ...this.parts] : this.parts;
    this.back.update(this.group.position, delta);
    const { x, y, z } = this.group.position;
    this.building.people.value[this.number]!.set(x, y, z, 0.8);
  }

  /** Lets them glow while they begin to feel better. */
  private warm(delta: number): void {
    const step = Math.floor(this.healed / STEP);
    this.healed += delta;
    if (this.healed < RISES && Math.floor(this.healed / STEP) > step) {
      const { x, y, z } = this.group.position;
      this.bursts?.burst("glow", whither.set(x, y + 1, z), UP, y);
      this.bursts?.burst("motes", whither.setY(y + 0.2 + Math.random()), UP, y);
    }
    const share = MathUtils.smoothstep(this.healed, 0, 0.5) * (1 - MathUtils.smoothstep(this.healed, 0.7, GLOWS));
    this.puppet.shine(undefined, share > 0 ? shine.copy(WARM).multiplyScalar(share) : undefined);
  }

  /** Both palms on something in front of them, which they push. */
  private flatOn({ at: [aside, y, z], aims: [pitch, yaw, roll], weight, pushes: [much, speed] }: Palms): Workable {
    const effort = newEffort();
    return {
      isSlammed: false,
      effort,
      hold: (side, out) => {
        const push = Math.sin(this.seconds * speed);
        effort.back = weight - much * push;
        this.group.localToWorld(effort.sees.set(0, y + 0.1, z));
        this.group.localToWorld(out.at.set(aside * OUT[side], y, z));
        aiming(side, pitch, yaw, roll, out.turn).premultiply(this.group.getWorldQuaternion(whole));
        out.shape = "flat";
      },
    };
  }

  /** Takes their shadow off the floor. */
  leave(): void {
    this.building.people.value[this.number]!.w = 0;
  }
}

const [whole, whither, shine] = [new Quaternion(), new Vector3(), new Color()];
const UP = new Vector3(0, 1, 0);
