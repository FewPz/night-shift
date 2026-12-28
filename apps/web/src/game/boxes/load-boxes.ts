import { type BoxKind, IT_BUILDING } from "@night-shift/shared/map";
import type { WebGLRenderer } from "three";
import { loadBuilding } from "../building/building-view";
import { LightAround } from "../figure/light-around";
import { type Figure, loadFigure } from "../figure/load";
import { SearchBox } from "./search-box";

const loaded = new WeakMap<WebGLRenderer, Promise<ReadonlyMap<string, SearchBox>>>();

/** Puts a box at each of its places, once for every canvas. They are listed by their ids. */
export function loadBoxes(renderer: WebGLRenderer): Promise<ReadonlyMap<string, SearchBox>> {
  let boxes = loaded.get(renderer);
  if (!boxes) {
    boxes = load(renderer);
    loaded.set(renderer, boxes);
  }
  return boxes;
}

/** The models of both boxes. */
export async function loadBoxFigures(renderer: WebGLRenderer): Promise<Record<BoxKind, Figure>> {
  const [general, equipment] = await Promise.all([loadFigure("general-box", renderer), loadFigure("equipment-box", renderer)]);
  return { general, equipment };
}

async function load(renderer: WebGLRenderer): Promise<ReadonlyMap<string, SearchBox>> {
  const [{ uniforms }, figures] = await Promise.all([loadBuilding(renderer), loadBoxFigures(renderer)]);
  const light = await LightAround.load(uniforms);
  return new Map(
    IT_BUILDING.data.boxes.map(({ id, kind, at, turn }) => {
      const box = new SearchBox(kind, figures[kind], uniforms, light);
      // What somebody finds in it floats over it, see `LooseThings`.
      box.inside = [];
      box.group.position.set(...at);
      // On the map a thing that is not turned looks to the south, but models look to the north.
      box.group.rotation.y = (turn * Math.PI) / 180 + Math.PI;
      return [id, box];
    }),
  );
}
