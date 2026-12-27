import { SURVIVOR_COUNT } from "@night-shift/shared";
import { IT_BUILDING, roomAt } from "@night-shift/shared/map";
import { useFrame } from "@react-three/fiber";
import { type RefObject, useEffect, useState } from "react";
import { Vector3 } from "three";
import type { AlarmsHandle } from "../boxes/BoxAlarms";
import type { SearchBox } from "../boxes/search-box";
import type { MatchSession } from "../match/match-session";

/** Milliseconds for which the ghost sees where the noise came from. */
const SHOWN = 8000;
/** An alarm stays so many pixels away from the edge of the screen. */
const EDGE = 84;
/** Metres above the floor of a box. */
const HEIGHT = 0.5;

interface Noise {
  id: string;
  at: Vector3;
  room: string;
  until: number;
}

interface AlarmsProps {
  session: MatchSession;
  boxes: ReadonlyMap<string, SearchBox>;
  /** Of the ghost. */
  eyes: Vector3;
  alarms: RefObject<AlarmsHandle | null>;
}

/** Shows the ghost where somebody has let the lid of a box slip, also through walls. */
export function Alarms({ session, boxes, eyes, alarms }: AlarmsProps) {
  const [noises] = useState<(Noise | undefined)[]>(() => Array.from({ length: SURVIVOR_COUNT }));
  const [seen] = useState(() => new Vector3());

  useEffect(() => {
    const page = alarms.current;
    const detach = session.onBoxSlammed((id) => {
      const box = boxes.get(id);
      if (!box) return;
      const at = box.group.position.clone();
      const room = roomAt(IT_BUILDING.data, at)?.name ?? "";
      at.y += HEIGHT;
      const same = noises.findIndex((noise) => noise?.id === id);
      const free = noises.indexOf(undefined);
      noises[Math.max(0, same >= 0 ? same : free)] = { id, at, room, until: performance.now() + SHOWN };
      page?.tell(room);
    });
    return () => {
      detach();
      noises.fill(undefined);
      for (let i = 0; i < noises.length; i++) page?.hide(i);
    };
  }, [session, boxes, noises, alarms]);

  useFrame(({ camera, size }) => {
    const [halfWide, halfHigh] = [size.width / 2, size.height / 2];
    const now = performance.now();
    noises.forEach((noise, i) => {
      if (!noise) return;
      if (now > noise.until) {
        noises[i] = undefined;
        return alarms.current?.hide(i);
      }
      camera.updateMatrixWorld();
      seen.copy(noise.at).applyMatrix4(camera.matrixWorldInverse);
      const isAhead = seen.z < 0;
      // What is behind them is shown at the lower edge: turn around.
      let [right, up] = [seen.x, isAhead ? seen.y : -Math.abs(seen.y)];
      if (isAhead) {
        seen.applyMatrix4(camera.projectionMatrix);
        [right, up] = [seen.x * halfWide, seen.y * halfHigh];
      }
      const [wide, high] = [halfWide - EDGE, halfHigh - EDGE];
      const inSight = isAhead && Math.abs(right) < wide && Math.abs(up) < high;
      let way: number | undefined;
      if (!inSight) {
        way = (Math.atan2(right, up) * 180) / Math.PI;
        const scale = Math.min(wide / Math.max(1e-3, Math.abs(right)), high / Math.max(1e-3, Math.abs(up)));
        right *= scale;
        up *= scale;
      }
      alarms.current?.show(i, { x: halfWide + right, y: halfHigh - up, way, room: noise.room, far: Math.round(eyes.distanceTo(noise.at)) });
    });
  });
  return null;
}
