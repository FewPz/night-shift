import { IT_BUILDING } from "@night-shift/shared/map";
import type { WebGLRenderer } from "three";
import { loadBoxFigures } from "../boxes/load-boxes";
import { loadBuilding } from "../building/building-view";
import { zonesOf } from "../building/spaces";
import { LightAround } from "../figure/light-around";
import { LooseParts } from "./parts";
import { RackView } from "./rack-view";

/** Every server rack by its id, and the drives and cables that lie on the floor. */
export interface Servers {
  racks: ReadonlyMap<string, RackView>;
  loose: LooseParts;
}

export async function loadServers(renderer: WebGLRenderer): Promise<Servers> {
  const [building, { equipment }] = await Promise.all([loadBuilding(renderer), loadBoxFigures(renderer)]);
  const light = await LightAround.load(building.uniforms);
  const { racks, boxes } = IT_BUILDING.data;
  const first = zonesOf(IT_BUILDING.data).racks;
  return {
    racks: new Map(racks.map((spot, i) => [spot.id, new RackView(spot, building.lampOf(first + i), equipment, building.uniforms, light)])),
    // There is one in every equipment box, and no more.
    loose: new LooseParts(boxes.filter(({ kind }) => kind === "equipment").length, equipment, building.uniforms, light),
  };
}
