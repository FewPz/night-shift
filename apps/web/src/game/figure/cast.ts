import type { Look } from "@night-shift/shared";
import type { Group, WebGLRenderer } from "three";
import { loadBuilding } from "../building/building-view";
import type { BuildingUniforms } from "../building/uniforms";
import type { Motion } from "./motion";
import { Blood } from "./blood";
import { LightAround } from "./light-around";
import { type Figure, loadFigure } from "./load";
import { NightShift } from "./night-shift";
import { Person } from "./person";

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
  /** What they lose of it. It has to be in the scene with them. */
  readonly blood = new Blood();

  constructor(
    private readonly uniforms: BuildingUniforms,
    private readonly light: LightAround,
    private readonly figures: Record<"student" | "nightShift", Figure>,
  ) {}

  /** Until the second student is made, both looks are the same one. */
  survivor(_look: Look, number: number): Person {
    return new Person(this.figures.student, this.uniforms, this.light, number, this.blood);
  }

  ghost(number: number): NightShift {
    return new NightShift(this.figures.nightShift, this.uniforms, this.light, number);
  }
}

const casts = new WeakMap<WebGLRenderer, Promise<Cast>>();

/** Loads everybody once for every canvas. */
export function loadCast(renderer: WebGLRenderer): Promise<Cast> {
  let cast = casts.get(renderer);
  if (!cast) {
    cast = Promise.all([loadBuilding(renderer), loadFigure("student", renderer), loadFigure("night-shift", renderer)]).then(
      async ([{ uniforms }, student, nightShift]) => new Cast(uniforms, await LightAround.load(uniforms), { student, nightShift }),
    );
    casts.set(renderer, cast);
  }
  return cast;
}
