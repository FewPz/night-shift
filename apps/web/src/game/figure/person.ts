import { bloodOf, type Life, type Part } from "@night-shift/shared";
import { type Bone, Color, type Group, MathUtils, Sphere, Vector3 } from "three";
import type { BuildingUniforms } from "../building/uniforms";
import { AtWork, KNEELING, STANDING, type Workable } from "./at-work";
import { Bleeding, type Blood } from "./blood";
import type { Bursts } from "./bursts";
import { CardInHand } from "./card-in-hand";
import { Fall } from "./fall";
import { Gait, type Look } from "./gait";
import { Hand, type Hands } from "./hand";
import { Hurt } from "./hurt";
import { InHand } from "./in-hand";
import { type Held, stabsAt, stabsOf } from "./kill";
import type { LightAround } from "./light-around";
import type { Figure } from "./load";
import type { Motion } from "./motion";
import { OnBack } from "./on-back";
import { OnDoor, OnFriend } from "./palms";
import { Puppet } from "./puppet";
import { type Line, Stance } from "./stance";
import { cue } from "../sound/cues";
import type { MakeThing } from "../things/load-things";
import type { ThingKind } from "../things/thing-view";

/** Arms and legs reach further than the figure at rest, and most of all when it lies on the floor. */
const REACH = new Sphere(new Vector3(0, 0.7, -0.3), 1.8);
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
  /** The friend on the floor whom they help up. */
  helps: Person | undefined;
  /** They push something open that is right in front of them. This moves a place in the world onto it. */
  pushes: ((at: Vector3) => void) | undefined;
  life: Life = "up";
  /** The ghost has them in its hands. */
  held: Held | undefined;
  crouches = false;
  /** How much of them has fallen apart into pixels, from 0 to 1. Nothing is left at 1. */
  gone = 0;
  /** They come out of a screen: the way that it looks, and its middle. Until they get up they crawl. */
  comes: { facing: Vector3; at: Vector3 } | undefined;
  /** They carry the card of a friend, and hold it out to a screen. */
  card: "" | "carries" | "shows" = "";
  /** What shines on them besides the lamps. */
  lit: Color | undefined;
  /** How they stand in the line-up before a match. */
  line: Line | undefined;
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
  /** They get into a lift or out of it, with nothing in their hands. */
  rides = false;
  /** What they carry for a server, apart from what they are plugging in. */
  parts: readonly Part[] = [];
  private readonly back: OnBack;
  /** Where the card is that they carry. */
  readonly cardInHand: CardInHand;
  private readonly hurt: Hurt;
  private readonly bleeding: Bleeding | undefined;
  private readonly friend: OnFriend;
  private readonly door: OnDoor;
  private readonly stance: Stance;
  private readonly hands: Hands;
  /** For how many seconds they have been down there. */
  private knelt = 0;
  /** How many stabs have hit them. */
  private stabs = 0;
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
    [this.friend, this.door] = [new OnFriend(this.group), new OnDoor(this.group)];
    this.gait = new Gait(this.puppet.bones as never, number);
    const hands = (this.hands = { L: new Hand(this.puppet.bones, "L"), R: new Hand(this.puppet.bones, "R") });
    this.kneel = new AtWork(this.puppet.bones, hands, KNEELING);
    this.stand = new AtWork(this.puppet.bones, hands, STANDING);
    this.fall = new Fall(this.puppet.bones);
    this.hand = new InHand(this.puppet.bones, hands, make, bursts);
    this.back = new OnBack(this.puppet.bones, make);
    this.cardInHand = new CardInHand(this.puppet.bones, hands);
    this.stance = new Stance(this.puppet.bones, hands);
    this.gait.hurt = this.hurt = new Hurt(this.puppet.bones);
    this.bleeding = blood && new Bleeding(blood, this.group, this.puppet.bones);
  }

  get head(): Bone {
    return this.puppet.bones["head"]!;
  }

  get neck(): Bone {
    return this.puppet.bones["neck"]!;
  }

  set shown(value: boolean) {
    this.puppet.shown = this.hand.shown = this.back.shown = value && this.gone < 1;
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
    const { friend, door, helps, pushes } = this;
    friend.seconds = door.seconds = seconds;
    if (helps) friend.kneelAt(helps);
    if (pushes) door.onto = pushes;
    const kneelsAt: Workable | undefined = this.kneelsAt ?? (helps && friend);
    const standsAt = this.standsAt ?? (pushes && door);
    this.gait.crouches = this.crouches || this.hand.low;
    this.gait.update(motion, this.group, this.looks, seconds, delta);
    this.hurt.update(seconds, delta, this.crouches);
    const free = !kneelsAt && !standsAt && !this.rides && this.life === "up";
    this.hand.update(free && this.card === "", this.group, seconds, delta);
    this.cardInHand.update(free && this.card !== "", this.card === "shows", delta);
    this.kneel.update(kneelsAt, this.group, seconds, delta);
    this.stand.update(standsAt, this.group, seconds, delta);
    this.hand.find(kneelsAt?.finds, this.group, delta);
    if (this.line) this.stance.update(this.line, this.group.position, seconds, delta);
    for (const hand of Object.values(this.hands)) hand.update(delta);
    const stabs = this.held ? stabsAt(this.held) : 0;
    const isStabbed = stabs > this.stabs;
    this.stabs = stabs;
    if (isStabbed) this.fall.stab();
    this.fall.crawls = this.comes !== undefined;
    this.fall.update(this.life, this.held, seconds, delta);
    this.puppet.pixels = this.gone;
    this.puppet.cutBehind(this.comes?.facing, this.comes?.at);
    if (isStabbed) {
      // Now their body is where the ghost has it.
      this.bleeding?.stab(stabs === stabsOf(this.held?.way).length);
      cue("stab", this.group.position);
    }
    // Once they are down on their knee, their feet wait below them for when they get up.
    this.knelt = kneelsAt || this.life !== "up" ? this.knelt + delta : 0;
    if (this.knelt > 0.5) this.gait.settle(this.group);
    const { lost } = this.hurt;
    this.bleeding?.update(lost, this.life, delta, this.held !== undefined);
    // It takes a moment until the cloth is soaked, and it stays so after a friend has helped them up.
    const soaked = lost > 0 ? Math.max(this.wounds, bloodOf(lost)) : 0;
    this.wounds += (soaked - this.wounds) * (1 - Math.exp(-3 * delta));
    this.puppet.wounds = this.wounds < 0.01 ? 0 : this.wounds;
    this.warm(delta);
    const { carries, held } = this.hand;
    const all: readonly ThingKind[] = carries ? [carries, ...this.parts] : this.parts;
    this.back.carries = all.filter((kind) => kind !== held);
    this.back.update(this.group.position, delta);
    const { x, y, z } = this.group.position;
    this.building.people.value[this.number]!.set(x, y, z, 0.8 * (1 - this.gone));
    this.poses?.();
    this.puppet.hang(delta);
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
    shine.copy(WARM).multiplyScalar(share);
    if (this.lit) shine.add(this.lit);
    this.puppet.shine(undefined, share > 0 || this.lit ? shine : undefined);
  }

  /** Takes their shadow off the floor. */
  leave(): void {
    this.building.people.value[this.number]!.w = 0;
  }
}

const [whither, shine] = [new Vector3(), new Color()];
const UP = new Vector3(0, 1, 0);
