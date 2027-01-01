import { SURVIVOR_COUNT } from "@night-shift/shared";
import { SCREENS } from "@night-shift/shared/map";
import { useFrame } from "@react-three/fiber";
import { type RefObject, useEffect } from "react";
import { Vector3 } from "three";
import { behindThai } from "../../lib/thing-text";
import type { AlarmsHandle, AlarmState } from "../boxes/BoxAlarms";
import type { MatchSession, RosterEntry } from "../match/match-session";
import { CARD_FLOATS } from "../things/card-view";
import { keepApart, onScreen } from "./on-screen";

/** Whoever carries a card is told of so many screens, the nearest ones. */
const NEAREST = 2;
/** Another floor is further away than it looks: so many metres of a way for every metre of height. */
const STAIRS = 4;
/** Nearer than this, in metres, nobody has to be told any more. */
const THERE = { card: 1.6, screen: 2.6 };

interface CardMarksProps {
  session: MatchSession;
  roster: readonly RosterEntry[];
  eyes: Vector3;
  marks: RefObject<AlarmsHandle | null>;
}

/**
 * Shows where the cards are of those who have died, also through walls: survivors see whose it is and for how long, and whoever carries
 * one is led to the nearest screens. The ghost only sees where one lies that nobody carries.
 */
export function CardMarks({ session, roster, eyes, marks }: CardMarksProps) {
  useEffect(() => {
    const page = marks.current;
    return () => {
      for (let i = 0; i < SURVIVOR_COUNT; i++) page?.hide(i);
    };
  }, [marks]);
  useFrame(({ camera, size }) => {
    const me = roster.find(({ isSelf }) => isSelf);
    const all: { kind: AlarmState["kind"]; room: string; at: Vector3; far: number }[] = [];
    const add = (kind: "card" | "screen", room: string, at: Vector3) => {
      const far = eyes.distanceTo(at);
      if (far > THERE[kind]) all.push({ kind, room, at, far });
    };
    for (const [ownerId, { x, y, z, left }] of session.cards) {
      const carrier = session.carrierOf(ownerId);
      if (carrier === me?.id || (carrier && me?.role === "ghost")) continue;
      const at = new Vector3(x, y + CARD_FLOATS, z);
      if (carrier && session.readPose(carrier, pose)) at.set(pose.x, pose.y + 1.2, pose.z);
      const name = roster.find(({ id }) => id === ownerId)?.name ?? "";
      add("card", me?.role === "ghost" ? "บัตรที่ไม่มีใครถือ" : `บัตรของ ${name} · ${left} วิ ·`, at);
    }
    if (me?.card && me.doing === "") {
      const wayTo = ({ aid }: (typeof SCREENS)[number]) => Math.hypot(aid.x - eyes.x, aid.z - eyes.z) + STAIRS * Math.abs(aid.y + 1.5 - eyes.y);
      const free = SCREENS.filter((screen) => session.isScreenFree(screen)).sort((a, b) => wayTo(a) - wayTo(b));
      for (const { name, middle } of free.slice(0, NEAREST)) add("screen", `จอ${behindThai(name)}`, new Vector3(middle.x, middle.y, middle.z));
    }
    const seen = all.slice(0, SURVIVOR_COUNT).map(({ at, ...mark }) => ({ ...mark, ...onScreen(camera, size, at) }));
    keepApart(seen);
    for (let i = 0; i < SURVIVOR_COUNT; i++) {
      const mark = seen[i];
      if (mark) marks.current?.show(i, { ...mark, far: Math.round(mark.far) });
      else marks.current?.hide(i);
    }
  });
  return null;
}

const pose = { x: 0, y: 0, z: 0, yaw: 0 };
