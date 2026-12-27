import { useFrame, useThree } from "@react-three/fiber";
import { use, useEffect, useState } from "react";
import { type Object3D, Vector3, type WebGLRenderer } from "three";
import { LightAround } from "../figure/light-around";
import { loadFigure } from "../figure/load";
import { NightShift } from "../figure/night-shift";
import { loadBuilding } from "./building-view";
import type { ViewerPlace } from "./Viewer";

/** Where the number key 9 leads to. */
export const GHOST_PLACE: ViewerPlace = { name: "เวรดึก", at: [10.45, 2.75, 44.3], look: [10.55, 2.25, 58] };

/** Where it stands in the dark, and how far it comes. */
const [FAR, NEAR] = [new Vector3(10.6, 1.2, 56.4), new Vector3(10.5, 1.2, 46.7)];
const LONG = FAR.distanceTo(NEAR);
/** What it does one after the other: goes to a part of the way at so many metres a second, turns around, or stands for some seconds. */
const ACTS = [
  { act: "stand", seconds: 5 }, { act: "go", to: 0.45, speed: 2.2 }, { act: "go", to: 1, speed: 4.9 }, { act: "strike", seconds: 3 },
  { act: "turn", seconds: 1.5 }, { act: "go", to: 0, speed: 2.6 }, { act: "turn", seconds: 1.8 },
] as const;
/** How fast it changes its speed, in metres a second for every second. */
const PULL = 9;

const ghosts = new WeakMap<WebGLRenderer, Promise<NightShift | undefined>>();

function loadGhost(renderer: WebGLRenderer): Promise<NightShift | undefined> {
  let found = ghosts.get(renderer);
  if (!found) {
    found = (async () => {
      // While it is being made its files are not always there.
      const [{ uniforms }, figure] = await Promise.all([loadBuilding(renderer), loadFigure("night-shift", renderer).catch(() => undefined)]);
      return figure && new NightShift(figure, uniforms, await LightAround.load(uniforms), 2);
    })();
    ghosts.set(renderer, found);
  }
  return found;
}

/** The ghost, for the preview page: comes out of the dark, strikes, and goes back. */
export function Ghost() {
  const { gl } = useThree();
  const { air } = use(loadBuilding(gl));
  const ghost = use(loadGhost(gl));
  const [now] = useState(() => ({ act: 0, since: 0, gone: 0, way: 1, speed: 0, heading: Math.atan2(FAR.x - NEAR.x, FAR.z - NEAR.z) }));
  useEffect(() => {
    if (!ghost) return;
    air.carried.add(ghost.light);
    Object.assign(window, { ghost });
    return () => void air.carried.delete(ghost.light);
  }, [air, ghost]);
  useFrame(({ clock }, delta) => {
    if (!ghost) return;
    const step = Math.min(delta, 0.1);
    const doing = ACTS[now.act]!;
    const next = (now.act + 1) % ACTS.length;
    const wanted = doing.act === "go" ? doing.speed : 0;
    const turn = doing.act === "turn" ? Math.PI / doing.seconds : 0;
    now.since += step;
    now.speed += Math.max(-PULL * step, Math.min(PULL * step, wanted - now.speed));
    now.gone += (now.speed * step * now.way) / LONG;
    now.heading += turn * step;
    ghost.group.position.lerpVectors(FAR, NEAR, now.gone);
    ghost.group.rotation.y = now.heading;
    ghost.update({ speed: now.speed, forward: now.speed, side: 0, turn }, clock.elapsedTime, step);

    // It has to slow down before it gets there, unless it goes on from there.
    const brakes = ACTS[next]!.act === "go" ? 0 : now.speed ** 2 / (2 * PULL);
    if (doing.act === "go" ? (doing.to - now.gone) * now.way * LONG > brakes : now.since < doing.seconds) return;
    const { act, ...then } = ACTS[next]!;
    now.act = next;
    now.since = 0;
    if ("to" in then) now.way = Math.sign(then.to - now.gone);
    if (act === "strike") ghost.strike();
  });
  return ghost ? <primitive object={ghost.group as Object3D} /> : null;
}
