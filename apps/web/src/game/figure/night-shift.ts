import { type Group, Sphere, SpotLight, Vector3 } from "three";
import type { BuildingUniforms } from "../building/uniforms";
import type { Motion } from "./motion";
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
  private readonly calm = matchMedia("(prefers-reduced-motion: reduce)");
  private readonly seen = { at: new Vector3(), way: new Vector3() };

  constructor(
    figure: Figure,
    private readonly building: BuildingUniforms,
    light: LightAround,
    /** Which of the people in the building this is, for the shadow on the floor. */
    public number: number,
  ) {
    this.puppet = new Puppet(figure, building, light, REACH);
    this.group = this.puppet.group;
    this.prowl = new Prowl(this.puppet.bones);
    this.light.position.copy(SCREEN.at).addScaledVector(SCREEN.way, AHEAD);
    this.light.target.position.addVectors(this.light.position, AIM);
    this.puppet.bones["head"]!.add(this.light, this.light.target);
  }

  set shown(value: boolean) {
    this.puppet.shown = value;
  }

  update(motion: Motion, seconds: number, delta: number): void {
    this.shown = true;
    this.prowl.update(motion, this.group, seconds, delta);
    this.puppet.shine();
    const level = this.calm.matches ? 1 : flicker(seconds);
    this.puppet.glow = GLOW * level;
    this.light.intensity = LIGHT * level;
    const { x, y, z } = this.group.position;
    this.building.people.value[this.number]!.set(x, y, z, 0.8);
  }

  /** Nobody sees it until it is updated again. */
  leave(): void {
    this.shown = false;
    this.light.intensity = 0;
    this.building.people.value[this.number]!.w = 0;
  }

  /** Swings the weapon once. */
  strike(): void {
    this.prowl.strike();
  }

  /** How far the swing of the weapon is, from 0 to 1, or 0 when it is not swung. */
  get striking(): number {
    return this.prowl.striking;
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
