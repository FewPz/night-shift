import type { Look } from "@night-shift/shared";
import type { Group, WebGLRenderer } from "three";
import { loadBuilding } from "../building/building-view";
import type { BuildingUniforms } from "../building/uniforms";
import type { Motion } from "./motion";
import { Blood } from "./blood";
import { Bursts } from "./bursts";
import { LightAround } from "./light-around";
import { type Figure, loadFigure } from "./load";
import { NightShift } from "./night-shift";
import { Person } from "./person";
import { loadThings, type MakeThing } from "../things/load-things";

/** Somebody in the building, whoever it is. Move the `group` to move them, and update them in every frame. */
export interface Actor {
  readonly group: Group;
  update(motion: Motion, seconds: number, delta: number): void;
  /** Whether they can be seen, until the next update. */
  shown: boolean;
  /** To be called when they are taken out of the scene, or their shadow stays behind. */
  leave(): void;
}

/** Everybody who can be in the building. `number` says which of the people there they are, from 0 on. */
export class Cast {
  /** What they lose of it, and what flies when they use something or are hit. Both have to be in the scene with them. */
  readonly blood = new Blood();
  readonly bursts: Bursts;

  constructor(
    private readonly uniforms: BuildingUniforms,
    private readonly light: LightAround,
    private readonly students: Readonly<Record<Look, Figure>>,
    private readonly nightShift: Figure,
    readonly make: MakeThing,
  ) {
    this.bursts = new Bursts(light);
  }

  survivor(look: Look, number: number): Person {
    return new Person(this.students[look], this.uniforms, this.light, number, this.make, this.blood, this.bursts);
  }

  ghost(number: number): NightShift {
    return new NightShift(this.nightShift, this.uniforms, this.light, number, this.bursts, this.blood);
  }
}

const casts = new WeakMap<WebGLRenderer, Promise<Cast>>();

/** Loads everybody once for every canvas. */
export function loadCast(renderer: WebGLRenderer): Promise<Cast> {
  let cast = casts.get(renderer);
  if (!cast) {
    cast = Promise.all([loadBuilding(renderer), loadFigure("student", renderer, "trousers"), loadFigure("student", renderer, "skirt"), loadFigure("night-shift", renderer), loadThings(renderer)]).then(
      async ([{ uniforms }, trousers, skirt, nightShift, make]) => new Cast(uniforms, await LightAround.load(uniforms), { trousers, skirt }, nightShift, make),
    );
    casts.set(renderer, cast);
  }
  return cast;
}
