import { type Group, Sphere, Vector3 } from "three";
import type { SearchBox } from "../boxes/search-box";
import type { BuildingUniforms } from "../building/uniforms";
import { Gait } from "./gait";
import { Kneel } from "./kneel";
import type { LightAround } from "./light-around";
import type { Figure } from "./load";
import type { Motion } from "./motion";
import { Puppet } from "./puppet";

/** Arms and legs reach further than the figure at rest. */
const REACH = new Sphere(new Vector3(0, 0.9, 0), 1.3);

/** Somebody who stands or walks in the building. Move the `group` to move them. */
export class Person {
  readonly group: Group;
  /** The box that they kneel at, if they do. */
  searches: SearchBox | undefined;
  private readonly puppet: Puppet;
  private readonly gait: Gait;
  private readonly kneel: Kneel;

  constructor(
    figure: Figure,
    private readonly building: BuildingUniforms,
    light: LightAround,
    /** Which of the people in the building this is, for the shadow on the floor. */
    private readonly number: number,
  ) {
    this.puppet = new Puppet(figure, building, light, REACH);
    this.group = this.puppet.group;
    this.gait = new Gait(this.puppet.bones as never, number);
    this.kneel = new Kneel(this.puppet.bones);
  }

  set shown(value: boolean) {
    this.puppet.shown = value;
  }

  update(motion: Motion, seconds: number, delta: number): void {
    this.shown = true;
    this.gait.update(motion, seconds, delta);
    this.kneel.update(this.searches, this.group, seconds, delta);
    this.puppet.shine();
    const { x, y, z } = this.group.position;
    this.building.people.value[this.number]!.set(x, y, z, 0.8);
  }

  /** Takes their shadow off the floor. */
  leave(): void {
    this.building.people.value[this.number]!.w = 0;
  }
}
