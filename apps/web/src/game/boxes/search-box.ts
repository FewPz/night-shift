import { BOX_SIZES, type BoxKind } from "@night-shift/shared/map";
import { type Bone, type Group, MathUtils, Sphere, Vector3 } from "three";
import type { BuildingUniforms } from "../building/uniforms";
import type { LightAround } from "../figure/light-around";
import type { Figure } from "../figure/load";
import { Puppet } from "../figure/puppet";
import { Sway } from "../scene/sway";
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
/** After this share of the work nothing holds the lid any more. From then on every pull lifts it a little further. */
const LOOSENED = 0.18;
const GIVES = 0.26;
/** How often somebody has to pull at it until it opens. */
const PULLS: Record<BoxKind, number> = { general: 8, equipment: 20 };
/** Where a hand holds the front edge of the lid, as the lid sees it, and where it lies when the lid is up, as the box sees it. */
const GRIPS: Record<BoxKind, { lid: Vector3; rim: Vector3 }> = {
  general: { lid: new Vector3(0.2, 0.02, -0.475), rim: new Vector3(0.24, 0.32, -0.2) },
  equipment: { lid: new Vector3(0.12, -0.01, -0.36), rim: new Vector3(0.14, 0.47, -0.17) },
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
  /** How far it is open, from 0 to 1, and whether somebody works on it right now. */
  worked = 0;
  held = false;
  private readonly puppet: Puppet;
  /** How far everything that holds the lid is loose, and how far the lid is lifted. */
  private readonly loose: readonly Sway[];
  private readonly ajar = new Sway(420, 24, 0, 0.4);
  /** Seconds since the lid slipped out of somebody's hands. */
  private slammed = STILL;
  /** What lies in it, and where. */
  private readonly things: { bone: Bone; at: Vector3 }[];
  /** The movement that it is in or came from, and for how many seconds. */
  private opens = false;
  private time = STILL;

  constructor(readonly kind: BoxKind, figure: Figure, building: BuildingUniforms, light: LightAround) {
    this.puppet = new Puppet(figure, building, light, REACH);
    this.puppet.glow = LAMPS;
    this.loose = MANNERS[kind].fastenings.map(() => new Sway(900, 26, -0.1, 1.2));
    this.group = this.puppet.group;
    this.group.add(floorShadow(BOX_SIZES[kind]));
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

  /** How high its edge is, in metres. */
  get edge(): number {
    return GRIPS[this.kind].rim.y;
  }

  /** The lid falls shut again, with a bang. */
  slam(): void {
    this.slammed = 0;
  }

  /** How often somebody has pulled at its lid until now. */
  get pulls(): number {
    return Math.floor(this.worked * PULLS[this.kind]);
  }

  get isSlammed(): boolean {
    return this.slammed < 0.1;
  }

  /** Where the hand of somebody who kneels in front of it belongs. */
  grip(hand: "L" | "R", out: Vector3): Vector3 {
    const { lid, base } = this.puppet.bones;
    const { lid: edge, rim } = GRIPS[this.kind];
    // They look at each other, so its left is on their right.
    const side = hand === "R" ? -1 : 1;
    lid!.updateWorldMatrix(true, false);
    lid!.localToWorld(out.set(edge.x * side, edge.y, edge.z));
    const up = MathUtils.smoothstep(lid!.rotation.x, 0.2, 0.9);
    return up > 0 ? out.lerp(base!.localToWorld(inside.set(rim.x * side, rim.y, rim.z)), up) : out;
  }

  update(seconds: number, delta: number): void {
    if (this.time === STILL && this.open !== this.opens) {
      this.opens = this.open;
      this.time = 0;
    }
    if (this.time < STILL) {
      this.time = Math.min(this.time + delta, STILL);
      this.move(this.time);
    } else if (!this.opens) this.loosen(delta);
    if (!this.group.visible) return;
    this.blink(seconds);
    this.shine();
  }

  /** What is seen of a search before the box opens. */
  private loosen(delta: number): void {
    const { bones } = this.puppet;
    const { fastenings, rocks } = MANNERS[this.kind];
    const pulled = this.pulls / PULLS[this.kind];
    fastenings.forEach(({ bone, turn }, i) => {
      const loose = this.loose[i]!.update(this.worked > (LOOSENED * (i + 1)) / fastenings.length ? 1 : 0, delta);
      const fastening = bones[bone];
      if (fastening) fastening.rotation.x = turn * loose;
    });
    this.slammed = Math.min(this.slammed + delta, STILL);
    const t = this.slammed - 0.05;
    const lifted = this.held ? (GIVES * Math.max(0, pulled - LOOSENED)) / (1 - LOOSENED) : 0;
    bones["lid"]!.rotation.x = this.ajar.update(lifted, delta) + hops(t, 0.05, 0.13);
    bones["base"]!.rotation.x = -rocks * 1.6 * tremble(t, 30);
  }

  private move(t: number): void {
    const { bones } = this.puppet;
    const { fastenings, wide, lifts, knocks, throws, rocks } = MANNERS[this.kind];
    const knock = this.opens ? knocks : FALL;
    bones["lid"]!.rotation.x = this.opens ? Math.max(this.ajar.value, wide * lift(between(lifts, knocks, t)) - hops(t - knocks, 0.075, 0.2)) : wide * (1 - between(0, FALL, t) ** 2.4) + hops(t - FALL, 0.05, 0.14);
    fastenings.forEach(({ bone, turn, opens, shuts }, i) => {
      const fastening = bones[bone];
      if (fastening) fastening.rotation.x = turn * (this.opens ? Math.max(this.loose[i]!.value, spring(t - opens)) : 1 - spring(t - shuts));
    });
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
    const { position: { x, y, z }, rotation } = this.group;
    this.puppet.shine(ahead.set(x - Math.sin(rotation.y) * AHEAD, y, z - Math.cos(rotation.y) * AHEAD));
  }
}

const [inside, ahead] = [new Vector3(), new Vector3()];

/** The lid is heavy at first, stands by itself in the middle, and falls the rest of the way. */
function lift(x: number): number {
  return 0.55 * x * x * (3 - 2 * x) + 0.45 * x * x;
}
