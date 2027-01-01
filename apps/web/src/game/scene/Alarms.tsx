import { SURVIVOR_COUNT } from "@night-shift/shared";
import { IT_BUILDING, roomAt, SCREENS } from "@night-shift/shared/map";
import { useFrame } from "@react-three/fiber";
import { type RefObject, useEffect, useState } from "react";
import { Vector3 } from "three";
import { behindThai } from "../../lib/thing-text";
import type { AlarmsHandle } from "../boxes/BoxAlarms";
import type { SearchBox } from "../boxes/search-box";
import { CLOSETS } from "../match/hiding";
import type { MatchSession } from "../match/match-session";
import type { RackView } from "../racks/rack-view";
import { onScreen } from "./on-screen";

/** Milliseconds for which the ghost sees where the noise came from. */
const SHOWN = 8000;
/** What brings somebody back is at the middle of its screen, and all others stand on the floor. */
const SCREENS_AT = new Map(SCREENS.map(({ id, middle }) => [id, { group: { position: new Vector3(middle.x, middle.y, middle.z) } }]));
/** Metres above that where the middle of each of them is. */
const HEIGHTS = { box: 0.5, rack: 1.2, closet: 1.3, screen: 0 } as const;
const NEWS = { box: "มีคนเปิดกล่องพลาด", rack: "มีคนซ่อมเซิร์ฟเวอร์พลาด", closet: "ตู้ลั่น มีคนซ่อนอยู่", screen: "มีคนกำลังกู้คืนผู้ใช้" } as const;

interface Noise {
  id: string;
  kind: keyof typeof HEIGHTS;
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

/** Shows the ghost where somebody has let the lid of a box slip, missed a command at a rack, been in a closet for too long, or begun to bring a friend back, also through walls. */
export function Alarms({ session, boxes, racks, eyes, alarms }: AlarmsProps) {
  const [noises] = useState<(Noise | undefined)[]>(() => Array.from({ length: SURVIVOR_COUNT }));

  useEffect(() => {
    const page = alarms.current;
    // A box and a rack can have the same name.
    const hear = (kind: Noise["kind"], name: string) => {
      const thing = { box: boxes, rack: racks, closet: CLOSETS, screen: SCREENS_AT }[kind].get(name);
      if (!thing) return;
      const id = `${kind} ${name}`;
      const at = thing.group.position.clone();
      const room = roomAt(IT_BUILDING.data, at)?.name ?? "";
      at.y += HEIGHTS[kind];
      const same = noises.findIndex((noise) => noise?.id === id);
      const free = noises.indexOf(undefined);
      noises[Math.max(0, same >= 0 ? same : free)] = { id, kind, at, room, until: performance.now() + SHOWN };
      page?.tell(`${NEWS[kind]}${room && ` ที่${behindThai(room)}`}`);
    };
    const detach = [session.onBoxSlammed((id) => hear("box", id)), session.onRackSparked(({ rack, by }) => by !== session.selfId && hear("rack", rack)), session.onClosetCreaked((id) => hear("closet", id)), session.onRecoveryBegun((id) => hear("screen", id))];
    return () => {
      for (const stop of detach) stop();
      noises.fill(undefined);
      for (let i = 0; i < noises.length; i++) page?.hide(i);
    };
  }, [session, boxes, racks, noises, alarms]);

  useFrame(({ camera, size }) => {
    const now = performance.now();
    noises.forEach((noise, i) => {
      if (!noise) return;
      if (now > noise.until) {
        noises[i] = undefined;
        return alarms.current?.hide(i);
      }
      alarms.current?.show(i, { kind: noise.kind, ...onScreen(camera, size, noise.at), room: noise.room, far: Math.round(eyes.distanceTo(noise.at)) });
    });
  });
  return null;
}
