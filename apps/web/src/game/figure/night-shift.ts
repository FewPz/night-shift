import { type Bone, type Group, MathUtils, Sphere, SpotLight, Vector3 } from "three";
import type { BuildingUniforms } from "../building/uniforms";
import type { Blood } from "./blood";
import { BurningEyes } from "./burning-eyes";
import type { Bursts } from "./bursts";
import { cue } from "../sound/cues";
import { lightOf } from "./defeat";
import { Flinch } from "./flinch";
import type { Motion } from "./motion";
import type { Held, Way } from "./kill";
import type { LightAround } from "./light-around";
import type { Figure } from "./load";
import { chance, Prowl } from "./prowl";
import { Puppet } from "./puppet";
import { TIPS } from "./wipe";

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
/** How many drops it shakes off its blade. */
const DROPS = 9;
const UP = new Vector3(0, 1, 0);
/** Seconds from one handful of ashes to the next. */
const FLAKES = 0.06;
/** How much is left of its light as long as it cannot move. */
const DIMMED = 0.35;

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
  /** Its screen is out, and only its eyes can be seen. */
  isDark = false;
  /** It dives through the floor, and stays below until this is over. */
  dives = false;
  /** Something has hit it so hard that it cannot move. */
  stunned = false;
  /** Nothing is left of it. It falls, and is gone a little later. */
  falls = false;
  /** In the scene after a match it stays on its knees, and this is how much of it has burnt to ashes, from 0 to 1. */
  burnt: number | undefined;
  /** Holds the weapon up, as it does in the line-up when it is ready. */
  rears = false;
  /** It wipes its blade after a blow that has hit. */
  wipes = false;
  /** What it does with somebody whom it has in its hands, and their neck. */
  held: Held | undefined;
  neck: Bone | undefined;
  private readonly flinch: Flinch;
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
    /** What it shakes off its blade. */
    private readonly blood?: Blood,
  ) {
    this.puppet = new Puppet(figure, building, light, REACH);
    this.group = this.puppet.group;
    this.ghostly = this.puppet.through("#ff2a1e");
    this.ghostly.visible = false;
    this.group.add(this.eyes.group);
    this.prowl = new Prowl(this.puppet.bones);
    this.flinch = new Flinch(this.puppet.bones);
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
    [this.prowl.rears, this.prowl.held, this.prowl.wipes] = [this.rears, this.held, this.wipes];
    if (this.held && this.neck) this.group.worldToLocal(this.neck.getWorldPosition(this.prowl.throat));
    this.prowl.defeat.kneels = this.burnt !== undefined;
    this.prowl.update(motion, this.group, seconds, delta, this.dives);
    this.flinch.update(this.stunned, seconds, delta);
    const { defeat } = this.prowl;
    if (this.falls && !this.prowl.falls && this.burnt === undefined) cue("collapse", this.group.position);
    this.prowl.falls = this.falls;
    if (this.prowl.flicks) this.shakeOff();
    this.puppet.shine();
    const { x, y, z } = this.group.position;
    // It sinks with all its cables. Whoever moves it puts it back on the floor in every frame.
    this.group.position.y -= defeat.sunk;
    // In the room below nobody sees what sticks out of their ceiling.
    this.puppet.cutAt(this.under > 0 || defeat.sunk > 0 ? y : undefined);
    const level = this.calm.matches ? 1 : flicker(seconds);
    const head = this.puppet.bones["head"]!;
    head.updateWorldMatrix(true, false);
    const isBelow = head.matrixWorld.elements[13]! < y;
    const burnt = (this.puppet.burnt = this.burnt ?? 0);
    if (this.burnt !== undefined) this.burn(burnt, seconds, delta);
    // The fire gets to its face last.
    const dies = this.burnt === undefined ? lightOf(defeat.since, this.calm.matches) : 1 - MathUtils.smoothstep(burnt, 0.45, 0.8);
    if (isBelow || (this.burnt === undefined ? defeat.since > 0.9 : dies < 0.05)) this.eyes.putOut();
    else this.eyes.update(head, defeat.since < 0 || this.burnt !== undefined ? this.seek * dies : 0, seconds, delta);
    const left = this.isDark ? 0 : MathUtils.lerp(level, DIMMED, this.flinch.bent) * dies;
    this.puppet.glow = GLOW * left;
    this.light.intensity = isBelow ? 0 : LIGHT * left;
    this.building.people.value[this.number]!.set(x, y, z, 0.8 * (1 - this.under) * (1 - defeat.gone) * (1 - burnt));
  }

  /** Ashes and sparks rise from where the fire is. */
  private burn(burnt: number, seconds: number, delta: number): void {
    if (burnt <= 0 || burnt >= 0.95 || Math.floor(seconds / FLAKES) === Math.floor((seconds - delta) / FLAKES)) return;
    const { x, y, z } = this.group.position;
    from.set(x, y + 0.1 + 1.15 * burnt, z);
    for (const kind of ["ash", "sparks"] as const) this.bursts?.burst(kind, from, UP, y);
  }

  /** Whether it can be seen through walls. */
  set exposed(value: boolean) {
    this.ghostly.visible = value;
  }

  /** Something hits it that comes from a place in the world, or from ahead if nobody knows from where. */
  hit(by?: Vector3): void {
    const { group, bursts } = this;
    const { position, rotation } = group;
    // The last hit throws it to the floor.
    if (this.falls) this.prowl.defeat.fromBehind = by !== undefined && isBehind(by, group);
    else this.flinch.hit(by, group);
    from.copy(position).y += CHEST;
    if (by) way.subVectors(by, position).setY(0).normalize();
    else way.set(-Math.sin(rotation.y), 0, -Math.cos(rotation.y));
    way.y = 0.35;
    bursts?.burst("shock", from, way, position.y);
  }

  /** A few drops fly off the blade, ahead and out to the right. */
  private shakeOff(): void {
    const { group: { position, rotation }, puppet: { bones } } = this;
    for (let i = 0; i < DROPS; i++) {
      bones["weapon"]!.localToWorld(from.copy(TIPS[0]).multiplyScalar(0.5 + (0.5 * i) / DROPS));
      way.set(0.5 + 0.9 * chance(i), 0.2 + 0.7 * chance(i + 9), -1 - 1.2 * chance(i + 20)).applyAxisAngle(UP, rotation.y);
      this.blood?.drop(from, way, position.y, 0.014 + 0.022 * chance(i + 30));
    }
  }

  /** Nobody sees it until it is updated again. */
  leave(): void {
    this.shown = this.dives = this.stunned = this.falls = this.exposed = this.rears = this.wipes = this.isDark = false;
    this.held = this.burnt = undefined;
    this.seek = this.puppet.burnt = 0;
    this.eyes.putOut();
    this.light.intensity = 0;
    this.building.people.value[this.number]!.w = 0;
  }

  /** Swings the weapon once. */
  strike(way: Way = 0): void {
    this.prowl.strike(way);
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
/** Whether a place in the world is behind somebody. */
const isBehind = ({ x, z }: Vector3, { position, rotation }: Group) => (x - position.x) * Math.sin(rotation.y) + (z - position.z) * Math.cos(rotation.y) > 0;
