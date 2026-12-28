import { RACKS_PER_MATCH } from "@night-shift/shared";
import { IT_BUILDING } from "@night-shift/shared/map";
import type { WebGLRenderer } from "three";
import { loadBoxFigures } from "../boxes/load-boxes";
import { loadBuilding } from "../building/building-view";
import { zonesOf } from "../building/spaces";
import { LightAround } from "../figure/light-around";
import { RackView } from "./rack-view";

/** The server racks, which stand at other places in every match. */
export interface Servers {
  /** Those that stand now, by their ids. */
  racks: ReadonlyMap<string, RackView>;
  /** As many as a match has, wherever they are. */
  views: readonly RackView[];
  /** From now on these are the ones that stand. */
  stand(ids: readonly string[]): void;
}

export async function loadServers(renderer: WebGLRenderer): Promise<Servers> {
  const [building, { equipment }] = await Promise.all([loadBuilding(renderer), loadBoxFigures(renderer)]);
  const light = await LightAround.load(building.uniforms);
  const { data } = IT_BUILDING;
  const racks = new Map<string, RackView>();
  const views = Array.from({ length: RACKS_PER_MATCH }, () => new RackView(equipment, building.uniforms, light));
  return {
    racks,
    views,
    stand: (ids) => {
      building.stand(ids);
      racks.clear();
      for (const { group, plugs } of views) group.visible = plugs.visible = false;
      data.racks.forEach((spot, i) => {
        const view = ids.includes(spot.id) ? views[racks.size] : undefined;
        if (!view) return;
        view.moveTo(spot, building.lampOf(zonesOf(data).racks + i));
        racks.set(spot.id, view);
      });
    },
  };
}
