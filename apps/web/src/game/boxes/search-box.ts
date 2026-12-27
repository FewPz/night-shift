import type { BoxKind } from "@night-shift/shared/map";
import { type Bone, type Group, Sphere, Vector3 } from "three";
import type { BuildingUniforms } from "../building/uniforms";
import type { LightAround } from "../figure/light-around";
import type { Figure } from "../figure/load";
import { Puppet } from "../figure/puppet";
import { floorShadow } from "./floor-shadow";
import { addLampGlow } from "./lamp-glow";

/** What can be taken out of a box, by the names of the bones. */
export const CONTENTS: Record<BoxKind, readonly string[]> = {
  general: ["keyboard", "mouse"],
  equipment: ["usb1", "usb2", "usb3", "lan"],
};

/** Something that holds the lid: how far it turns, and the seconds after which it is let go and caught again. */
interface Fastening {
  bone: string;
  turn: number;
  opens: number;
  shuts: number;
}
interface Manner {
  fastenings: readonly Fastening[];
  /** How far the lid turns. Beyond the top it leans against its stop, still in front of the wall. */
  wide: number;
  /** Seconds after which somebody lifts the lid, and after which it knocks against its stop. */
  lifts: number;
  knocks: number;
  /** How far the things inside are thrown up by that, in metres, and how far the box rocks. */
  throws: number;
  rocks: number;
}
const MANNERS: Record<BoxKind, Manner> = {
  general: { fastenings: [{ bone: "hasp", turn: 2.7, opens: 0, shuts: 0.42 }], wide: 1.7, lifts: 0.15, knocks: 0.82, throws: 0.008, rocks: 0.004 },
  equipment: {
    fastenings: [{ bone: "latchR", turn: -2.2, opens: 0, shuts: 0.7 }, { bone: "latchL", turn: -2.2, opens: 0.08, shuts: 0.77 }],
    wide: 1.75, lifts: 0.22, knocks: 0.82, throws: 0.004, rocks: 0.012,
  },
};
/** Seconds that a closing lid falls. */
const FALL = 0.52;
/** Seconds after which nothing moves any more, whether it was opened or closed. */
const STILL = 1.5;

/** Also with its lid up. */
const REACH = new Sphere(new Vector3(0, 0.45, 0), 0.85);
/** How bright the two link lamps are. Any brighter, and they would look white. */
const LAMPS = 1.1;
/** Metres in front of the box where its light is measured. */
const AHEAD = 0.6;

/** From 0 to 1 while `t` goes from one moment to another. */
const between = (from: number, to: number, t: number) => Math.max(0, Math.min(1, (t - from) / (to - from)));
/** Goes to 1, a little too far, and comes to rest there. */
const spring = (t: number) => (t <= 0 ? 0 : 1 - Math.exp(-20 * t) * (Math.cos(32 * t) + 0.62 * Math.sin(32 * t)));
/** Trembles for a moment. */
const tremble = (t: number, speed: number) => (t <= 0 ? 0 : Math.exp(-9 * t) * Math.sin(speed * t));
/** What a knock throws up falls back and hops once or twice more, always lower. */
function hops(t: number, high: number, long: number): number {
  if (t <= 0 || high < 1e-4) return 0;
  return t < long ? (4 * high * t * (long - t)) / long ** 2 : hops(t - long, high * 0.24, long * 0.5);
}

/** A box that can be searched. Move the `group` to put it somewhere: its front looks to -z. */
export class SearchBox {
  readonly group: Group;
  /** Whether it should stand open. A movement that has begun is finished first. */
  open = false;
  private readonly puppet: Puppet;
  /** What lies in it, and where. */
  private readonly things: { bone: Bone; at: Vector3 }[];
  /** The movement that it is in or came from, and for how many seconds. */
  private opens = false;
  private time = STILL;

  constructor(readonly kind: BoxKind, figure: Figure, building: BuildingUniforms, light: LightAround) {
    this.puppet = new Puppet(figure, building, light, REACH);
    this.puppet.glow = LAMPS;
    this.group = this.puppet.group;
    this.group.add(floorShadow(kind));
    addLampGlow(figure, this.puppet.bones);
    this.things = CONTENTS[kind].flatMap((name) => {
      const bone = this.puppet.bones[name];
      return bone ? [{ bone, at: bone.position.clone() }] : [];
    });
  }

  /** The things that nobody has taken yet. All of them at first. */
  set inside(names: readonly string[]) {
    for (const { bone } of this.things) bone.scale.setScalar(names.includes(bone.name) ? 1 : 0);
  }

  update(seconds: number, delta: number): void {
    if (this.time === STILL && this.open !== this.opens) {
      this.opens = this.open;
      this.time = 0;
    }
    if (this.time < STILL) {
      this.time = Math.min(this.time + delta, STILL);
      this.move(this.time);
    }
    if (!this.group.visible) return;
    this.blink(seconds);
    this.shine();
  }

  private move(t: number): void {
    const { bones } = this.puppet;
    const { fastenings, wide, lifts, knocks, throws, rocks } = MANNERS[this.kind];
    const knock = this.opens ? knocks : FALL;
    bones["lid"]!.rotation.x = this.opens ? wide * lift(between(lifts, knocks, t)) - hops(t - knocks, 0.075, 0.2) : wide * (1 - between(0, FALL, t) ** 2.4) + hops(t - FALL, 0.05, 0.14);
    for (const { bone, turn, opens, shuts } of fastenings) {
      const fastening = bones[bone];
      if (fastening) fastening.rotation.x = turn * (this.opens ? spring(t - opens) : 1 - spring(t - shuts));
    }
    // Backwards when the lid is thrown open, and forwards when it falls shut.
    bones["base"]!.rotation.x = (this.opens ? rocks : -rocks) * tremble(t - knock, 30);
    this.things.forEach(({ bone, at }, i) => {
      // One after the other, and not all of them equally far.
      const after = t - knock - i * 0.012;
      const far = 1 - 0.18 * (i % 3);
      bone.position.y = at.y + hops(after, throws * far, 0.11);
      bone.rotation.x = throws * 6 * far * tremble(after, 38 + 5 * i);
      bone.rotation.z = throws * 5 * far * tremble(after, 31 - 4 * i);
    });
  }

  /** The amber lamp goes on and off like a line on which little is said: never more than once in a second. */
  private blink(seconds: number): void {
    const { x, z } = this.group.position;
    const t = seconds + x * 1.7 + z * 2.3;
    this.puppet.bones["amber"]?.scale.setScalar(Math.sin(t * 2.3) + Math.sin(t * 3.9) > -0.35 ? 1 : 0);
  }

  /** The nearest place where the light is known may be in the room behind the wall. */
  private shine(): void {
    const { position, rotation } = this.group;
    const { x, z } = position;
    position.x -= Math.sin(rotation.y) * AHEAD;
    position.z -= Math.cos(rotation.y) * AHEAD;
    this.puppet.shine();
    position.x = x;
    position.z = z;
  }
}

/** The lid is heavy at first, stands by itself in the middle, and falls the rest of the way. */
function lift(x: number): number {
  return 0.55 * x * x * (3 - 2 * x) + 0.45 * x * x;
}
