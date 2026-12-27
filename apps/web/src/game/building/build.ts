import type { CompiledMap } from "@night-shift/shared/map";
import { leaveBehind } from "./clutter";
import { placeFurniture } from "./furniture";
import { buildGround } from "./ground";
import { hangLamps, type Lamp, spotlight } from "./lamps";
import { type Chart, MeshWriter, type MeshData, type Pane } from "./mesh";
import { hangPictures } from "./pictures";
import { FINISHES } from "./finishes";
import { spaceAt } from "./spaces";
import { band, buildStructure } from "./structure";

export interface Building {
  meshes: MeshData[];
  charts: Chart[];
  panes: Pane[];
  lamps: Lamp[];
  things: number;
  /** Things that throw no shadow on what they are fixed to. */
  flat: ReadonlySet<number>;
}

/**
 * Makes the whole building from the map file. The game does this while it loads, and the tool
 * that works out the light does the same, so the result must never depend on chance.
 */
export function buildBuilding(map: CompiledMap): Building {
  const mesh = new MeshWriter();
  const { data } = map;
  buildStructure({ map, mesh });
  for (const { points, w, y, m, under } of data.ribbons) {
    if (!under || m === "glass") continue;
    const [x, z] = points[points.length >> 1]!;
    mesh.thing(spaceAt(data, x, y - 0.7, z), () => band(mesh, FINISHES[m], points, w, y - 0.004, -1), true);
  }
  const lamps = hangLamps(data, mesh);
  hangPictures(data, mesh);
  lamps.push(...spotlight(data), ...placeFurniture(data, mesh), ...leaveBehind(data, mesh));
  buildGround(mesh);
  return { meshes: mesh.done(), charts: mesh.charts, panes: mesh.panes, lamps, things: mesh.things, flat: mesh.flat };
}
