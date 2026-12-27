import { type BoxKind, IT_BUILDING } from "@night-shift/shared/map";
import type { WebGLRenderer } from "three";
import { loadBuilding } from "../building/building-view";
import { textureLoader } from "../building/textures";
import { LightAround } from "../figure/light-around";
import { type Figure, loadFigure } from "../figure/load";
import { SearchBox } from "./search-box";

const loaded = new WeakMap<WebGLRenderer, Promise<ReadonlyMap<string, SearchBox>>>();

/** Loads both models once for every canvas, and puts a box at each of its places. They are listed by their ids. */
export function loadBoxes(renderer: WebGLRenderer): Promise<ReadonlyMap<string, SearchBox>> {
  let boxes = loaded.get(renderer);
  if (!boxes) {
    boxes = load(renderer);
    loaded.set(renderer, boxes);
  }
  return boxes;
}

async function load(renderer: WebGLRenderer): Promise<ReadonlyMap<string, SearchBox>> {
  const loader = textureLoader(renderer);
  const [{ uniforms }, general, equipment] = await Promise.all([
    loadBuilding(renderer), loadFigure("general-box", loader, renderer), loadFigure("equipment-box", loader, renderer),
  ]);
  loader.dispose();
  const light = await LightAround.load(uniforms);
  const figures: Record<BoxKind, Figure> = { general, equipment };
  return new Map(
    IT_BUILDING.data.boxes.map(({ id, kind, at, turn }) => {
      const box = new SearchBox(kind, figures[kind], uniforms, light);
      box.group.position.set(...at);
      // On the map a thing that is not turned looks to the south, but models look to the north.
      box.group.rotation.y = (turn * Math.PI) / 180 + Math.PI;
      return [id, box];
    }),
  );
}
