import type { Look, Role } from "@night-shift/shared";
import type { Group, WebGLRenderer } from "three";
import { loadBuilding } from "../building/building-view";
import { textureLoader } from "../building/textures";
import type { Motion } from "./gait";
import { LightAround } from "./light-around";
import { type Figure, loadFigure } from "./load";
import { Person } from "./person";

/** Somebody in the building, whoever it is. Move the `group` to move them, and update them in every frame. */
export interface Actor {
  readonly group: Group;
  update(motion: Motion, seconds: number, delta: number): void;
}

/** What everybody in one canvas shares. */
interface Shared {
  light: Promise<LightAround>;
  figures: Map<string, Promise<Figure>>;
}
const shared = new WeakMap<WebGLRenderer, Shared>();

function sharedBy(renderer: WebGLRenderer): Shared {
  let found = shared.get(renderer);
  if (!found) {
    found = { light: loadBuilding(renderer).then(({ uniforms }) => LightAround.load(uniforms)), figures: new Map() };
    shared.set(renderer, found);
  }
  return found;
}

function figureOf(name: string, renderer: WebGLRenderer): Promise<Figure> {
  const { figures } = sharedBy(renderer);
  let figure = figures.get(name);
  if (!figure) {
    const loader = textureLoader(renderer);
    figure = loadFigure(name, loader, renderer).finally(() => loader.dispose());
    figures.set(name, figure);
  }
  return figure;
}

/** Brings somebody into the building. `number` says which of the people there they are, from 0 on. */
export async function loadActor(_role: Role, _look: Look, renderer: WebGLRenderer, number: number): Promise<Actor> {
  // Until the others are made, everybody is the same student.
  const [{ uniforms }, light, figure] = await Promise.all([loadBuilding(renderer), sharedBy(renderer).light, figureOf("student", renderer)]);
  return new Person(figure, uniforms, light, number);
}
