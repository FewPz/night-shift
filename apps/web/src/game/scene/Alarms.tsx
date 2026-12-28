import { SURVIVOR_COUNT } from "@night-shift/shared";
import { IT_BUILDING, roomAt } from "@night-shift/shared/map";
import { useFrame } from "@react-three/fiber";
import { type RefObject, useEffect, useState } from "react";
import { Vector3 } from "three";
import type { AlarmsHandle, AlarmState } from "../boxes/BoxAlarms";
import type { SearchBox } from "../boxes/search-box";
import type { MatchSession } from "../match/match-session";
import type { RackView } from "../racks/rack-view";

/** Milliseconds for which the ghost sees where the noise came from. */
const SHOWN = 8000;
/** An alarm stays so many pixels away from the edge of the screen, and above the lowest share of it, where the tricks of the ghost are. */
const [EDGE, LOWEST] = [84, 0.32];
/** Metres above the floor where the middle of each of them is. */
const HEIGHTS = { box: 0.5, rack: 1.2 } as const;
const NEWS = { box: "มีคนเปิดกล่องพลาด", rack: "มีคนซ่อมเซิร์ฟเวอร์พลาด" } as const;

interface Noise {
  id: string;
  kind: AlarmState["kind"];
  at: Vector3;
  room: string;
  until: number;
}

interface AlarmsProps {
  session: MatchSession;
  boxes: ReadonlyMap<string, SearchBox>;
  racks: ReadonlyMap<string, RackView>;
  /** Of the ghost. */
  eyes: Vector3;
  alarms: RefObject<AlarmsHandle | null>;
}

/** Shows the ghost where somebody has let the lid of a box slip, or missed a command at a rack, also through walls. */
export function Alarms({ session, boxes, racks, eyes, alarms }: AlarmsProps) {
  const [noises] = useState<(Noise | undefined)[]>(() => Array.from({ length: SURVIVOR_COUNT }));
  const [seen] = useState(() => new Vector3());

  useEffect(() => {
    const page = alarms.current;
    // A box and a rack can have the same name.
    const hear = (kind: Noise["kind"], name: string) => {
      const thing = (kind === "box" ? boxes : racks).get(name);
      if (!thing) return;
      const id = `${kind} ${name}`;
      const at = thing.group.position.clone();
      const room = roomAt(IT_BUILDING.data, at)?.name ?? "";
      at.y += HEIGHTS[kind];
      const same = noises.findIndex((noise) => noise?.id === id);
      const free = noises.indexOf(undefined);
      noises[Math.max(0, same >= 0 ? same : free)] = { id, kind, at, room, until: performance.now() + SHOWN };
      page?.tell(`${NEWS[kind]}${room && ` ที่${room}`}`);
    };
    const detach = [session.onBoxSlammed((id) => hear("box", id)), session.onRackSparked(({ rack }) => hear("rack", rack))];
    return () => {
      for (const stop of detach) stop();
      noises.fill(undefined);
      for (let i = 0; i < noises.length; i++) page?.hide(i);
    };
  }, [session, boxes, racks, noises, alarms]);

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
      const [wide, high] = [halfWide - EDGE, up > 0 ? halfHigh - EDGE : halfHigh - size.height * LOWEST];
      const inSight = isAhead && Math.abs(right) < wide && Math.abs(up) < high;
      let way: number | undefined;
      if (!inSight) {
        way = (Math.atan2(right, up) * 180) / Math.PI;
        const scale = Math.min(wide / Math.max(1e-3, Math.abs(right)), high / Math.max(1e-3, Math.abs(up)));
        right *= scale;
        up *= scale;
      }
      alarms.current?.show(i, { kind: noise.kind, x: halfWide + right, y: halfHigh - up, way, room: noise.room, far: Math.round(eyes.distanceTo(noise.at)) });
    });
  });
  return null;
}
