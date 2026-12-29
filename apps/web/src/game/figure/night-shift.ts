import { type Bone, type Group, MathUtils, Sphere, SpotLight, Vector3 } from "three";
import type { BuildingUniforms } from "../building/uniforms";
import { Sway } from "../scene/sway";
import { BurningEyes } from "./burning-eyes";
import type { Bursts } from "./bursts";
import type { Motion } from "./motion";
import type { Held } from "./kill";
import type { LightAround } from "./light-around";
import type { Figure } from "./load";
import { chance, Prowl } from "./prowl";
import { Puppet } from "./puppet";

/** Also with the weapon over its head, and with the cables that trail behind. */
const REACH = new Sphere(new Vector3(0, 0.95, 0.35), 2.2);
/** The middle of the broken screen and the way it looks, seen from the bone of the head. They follow from `body.ts` of the model. */
const SCREEN = { at: new Vector3(0, 0.052, -0.142), way: new Vector3(0, -0.16, -0.987) } as const;
/** How bright the screen is, and the light that comes from it. */
const GLOW = 1.6;
const LIGHT = 1.5;
/** Eyes adapt to a light as they do to a torch. With less than the full fall-off it reaches the floor, and does not burn out the chest. */
const FALL_OFF = 1.2;
/** The light starts a little in front of the screen, and looks further down, so that chest and hands get some of it. */
const AHEAD = 0.1;
const AIM = new Vector3(0, -0.87, -0.5);

/** Metres above the floor where things hit it. */
const CHEST = 1.15;
/** How far it is bent as long as it cannot move, in radians, and how much is left of its light then. */
const [BENT, DIMMED] = [0.95, 0.35];

/** Seconds in which the light drops once or twice. */
const SLOT = 2.6;
/**
 * How bright the broken screen is right now, from 0 to 1. It breathes slowly, and drops for a moment now and then.
 * Drops are at least half a second apart, because more than three flashes a second can cause seizures.
 */
function flicker(seconds: number): number {
  const slot = Math.floor(seconds / SLOT);
  const since = seconds - slot * SLOT;
  const first = 0.3 + 1.2 * chance(slot);
  const drop = (at: number, deep: number) => deep * Math.max(0, 1 - Math.abs(since - at) / 0.1);
  const breath = 0.5 + 0.28 * Math.sin(seconds * 2.1) + 0.22 * Math.sin(seconds * 3.7 + 1);
  return (0.84 + 0.16 * breath) * (1 - drop(first, 0.8 * chance(slot + 20)) - drop(first + 0.55, 0.6 * chance(slot + 40)));
}

/** The ghost of the operator who never came home from the night shift. Move the `group` to move them. */
export class NightShift {
  readonly group: Group;
  /**
   * Comes from the screen. It has to stay in the scene for good, because three.js builds every shader again for
   * another number of lamps.
   */
  readonly light = new SpotLight("#a8caff", LIGHT, 6, 1.5, 1, FALL_OFF);
  private readonly puppet: Puppet;
  private readonly prowl: Prowl;
  private readonly eyes = new BurningEyes();
  private readonly calm = matchMedia("(prefers-reduced-motion: reduce)");
  private readonly seen = { at: new Vector3(), way: new Vector3() };
  /** Blood seek, from 0 to 1. The more of it, the more its eyes burn. */
  seek = 0;
  /** It dives through the floor, and stays below until this is over. */
  dives = false;
  /** Something has hit it so hard that it cannot move. */
  stunned = false;
  /** Holds the weapon up, as it does in the line-up when it is ready. */
  rears = false;
  /** What it does with somebody whom it has in its hands, and their neck. */
  held: Held | undefined;
  neck: Bone | undefined;
  private bent = 0;
  /** How far a blow throws its upper body back. */
  private readonly flinch = new Sway(150, 13, -0.3, 0.7);
  private flinches = 0;
  /** The same once more, through every wall. */
  private readonly ghostly: Group;

  constructor(
    figure: Figure,
    private readonly building: BuildingUniforms,
    light: LightAround,
    /** Which of the people in the building this is, for the shadow on the floor. */
    public number: number,
    /** What flies out of it when something hits it. */
    private readonly bursts?: Bursts,
  ) {
    this.puppet = new Puppet(figure, building, light, REACH);
    this.group = this.puppet.group;
    this.ghostly = this.puppet.through("#ff2a1e");
    this.ghostly.visible = false;
    this.group.add(this.eyes.group);
    this.prowl = new Prowl(this.puppet.bones);
    this.light.position.copy(SCREEN.at).addScaledVector(SCREEN.way, AHEAD);
    this.light.target.position.addVectors(this.light.position, AIM);
    this.puppet.bones["head"]!.add(this.light, this.light.target);
  }

  set shown(value: boolean) {
    this.puppet.shown = value;
    // If they still burn, the next update shows them again.
    if (!value) this.eyes.group.visible = false;
  }

  update(motion: Motion, seconds: number, delta: number): void {
    this.shown = true;
    [this.prowl.rears, this.prowl.held] = [this.rears, this.held];
    if (this.held && this.neck) this.group.worldToLocal(this.neck.getWorldPosition(this.prowl.throat));
    this.prowl.update(motion, this.group, seconds, delta, this.dives);
    this.suffer(seconds, delta);
    this.puppet.shine();
    const { x, y, z } = this.group.position;
    // In the room below nobody sees what sticks out of their ceiling.
    this.puppet.cutAt(this.under > 0 ? y : undefined);
    const level = this.calm.matches ? 1 : flicker(seconds);
    const head = this.puppet.bones["head"]!;
    head.updateWorldMatrix(true, false);
    const isBelow = head.matrixWorld.elements[13]! < y;
    if (isBelow) this.eyes.putOut();
    else this.eyes.update(head, this.seek, seconds, delta);
    const left = MathUtils.lerp(level, DIMMED, this.bent);
    this.puppet.glow = GLOW * left;
    this.light.intensity = isBelow ? 0 : LIGHT * left;
    this.building.people.value[this.number]!.set(x, y, z, 0.8 * (1 - this.under));
  }

  /** Whether it can be seen through walls. */
  set exposed(value: boolean) {
    this.ghostly.visible = value;
  }

  /** Something hits it, from ahead. */
  hit(): void {
    this.flinches = 0.12;
    const { group: { position, rotation }, bursts } = this;
    from.copy(position).y += CHEST;
    bursts?.burst("shock", from, way.set(-Math.sin(rotation.y), 0.35, -Math.cos(rotation.y)), position.y);
  }

  /** What a blow does to a body that already walks or stands. */
  private suffer(seconds: number, delta: number): void {
    this.bent += (Number(this.stunned) - this.bent) * (1 - Math.exp(-9 * delta));
    this.flinches = Math.max(0, this.flinches - delta);
    const back = this.flinch.update(this.flinches > 0 ? 0.6 : 0, delta) - this.bent * BENT;
    if (Math.abs(back) < 0.001) return;
    const shakes = Math.sin(seconds * 37) * 0.018 * this.bent;
    for (const [name, share] of [["spine", 0.36], ["chest", 0.36], ["neck", 0.1], ["head", 0.18]] as const) {
      const bone = this.puppet.bones[name]!;
      bone.rotation.x += back * share;
      bone.rotation.z += shakes;
    }
  }

  /** Nobody sees it until it is updated again. */
  leave(): void {
    this.shown = this.dives = this.stunned = this.exposed = this.rears = false;
    this.held = undefined;
    this.seek = 0;
    this.eyes.putOut();
    this.light.intensity = 0;
    this.building.people.value[this.number]!.w = 0;
  }

  /** Swings the weapon once. */
  strike(): void {
    this.prowl.strike();
  }

  /** Throws its left arm forward, and the cables with it. */
  throwCables(): void {
    this.prowl.throw();
  }

  /** How far it is on its way under the floor, from 0 to 1. */
  get under(): number {
    return this.prowl.under;
  }

  /** How far the swing of the weapon is, from 0 to 1, or 0 when it is not swung. */
  get striking(): number {
    return this.prowl.striking;
  }

  /** Writes where in the world its left hand is, out of which the cables come. */
  readHand(to: Vector3): Vector3 {
    return this.puppet.bones["handL"]!.getWorldPosition(to);
  }

  /** Where the middle of the screen is in the world, and which way it looks. The next call changes what this one returned. */
  get face(): { readonly at: Vector3; readonly way: Vector3 } {
    const { seen, puppet: { bones } } = this;
    const head = bones["head"]!;
    head.updateWorldMatrix(true, false);
    head.localToWorld(seen.at.copy(SCREEN.at));
    seen.way.copy(SCREEN.way).transformDirection(head.matrixWorld);
    return seen;
  }
}

const [from, way] = [new Vector3(), new Vector3()];
