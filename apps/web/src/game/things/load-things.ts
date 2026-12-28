import type { WebGLRenderer } from "three";
import { loadBoxFigures } from "../boxes/load-boxes";
import { loadBuilding } from "../building/building-view";
import { LightAround } from "../figure/light-around";
import { loadFigure } from "../figure/load";
import { type ThingKind, THINGS, ThingView } from "./thing-view";

/** Makes one more thing of a kind. */
export type MakeThing = (kind: ThingKind) => ThingView;

export async function loadThings(renderer: WebGLRenderer): Promise<MakeThing> {
  const [{ uniforms }, { general, equipment }, items] = await Promise.all([loadBuilding(renderer), loadBoxFigures(renderer), loadFigure("items", renderer)]);
  const figures = { "general-box": general, "equipment-box": equipment, items };
  const light = await LightAround.load(uniforms);
  return (kind) => new ThingView(kind, figures[THINGS[kind].figure], uniforms, light);
}
