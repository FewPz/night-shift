import { canReach, LIFT } from "@night-shift/shared";
import { IT_BUILDING, toVec3 } from "@night-shift/shared/map";
import { useFrame } from "@react-three/fiber";
import { type RefObject, useEffect, useState } from "react";
import type { ActionHandle } from "../hud/ActionHint";
import type { Controls } from "../match/controls";
import type { MatchSession, Pose, RosterEntry } from "../match/match-session";

const STOPS = IT_BUILDING.data.elevator.stops.map(({ floor, at }) => ({ floor, at: toVec3(at) }));
/** Milliseconds for which the page waits for an answer before somebody can walk again. */
const ANSWER_MS = 1500;

const newPose = (): Pose => ({ x: 0, y: 0, z: 0, yaw: 0 });

/** Something that E does here, besides opening a box. It comes first. */
export interface NextAction {
  /** Nothing else may use E now. */
  busy: boolean;
}

interface ActionsProps {
  session: MatchSession;
  roster: readonly RosterEntry[];
  controls: RefObject<Controls | null>;
  next: NextAction;
  /** Whether the player is busy with a box. */
  searches: () => boolean;
  hint: RefObject<ActionHandle | null>;
}

/** Helping others up, and the lift. It has to run after the boxes, which let go of the player in every frame. */
export function Actions({ session, roster, controls, next, searches, hint }: ActionsProps) {
  const [now] = useState(() => ({ self: newPose(), other: newPose(), pressed: false, stops: false, helps: "", since: 0, confirmed: false }));

  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.code === "KeyE") now.pressed = true;
      if (event.code === "Tab") now.stops = true;
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [now]);

  useFrame(() => {
    const { self, other, pressed, stops } = now;
    now.pressed = now.stops = false;
    const time = performance.now();
    const me = roster.find(({ isSelf }) => isSelf);
    if (!me || me.life !== "up" || !session.readPose(me.id, self) || searches()) {
      now.helps = "";
      next.busy = false;
      return hint.current?.hide();
    }

    if (now.helps) {
      const isOn = session.helpedBy(me.id) === now.helps;
      now.confirmed ||= isOn;
      if (stops) session.stopHelp();
      const isOver = stops || (now.confirmed ? !isOn : time - now.since > ANSWER_MS);
      if (!isOver && controls.current && session.readPose(now.helps, other)) {
        controls.current.guide = { x: 0, z: 0, facing: Math.atan2(self.x - other.x, self.z - other.z) };
        next.busy = true;
        hint.current?.show("Tab", "เลิกช่วย");
        return;
      }
      now.helps = "";
    }

    const fallen = me.role === "survivor" && roster.find(({ id, life }) => life === "down" && session.readPose(id, other) && canReach(self, other));
    const stop = STOPS.findIndex(({ at }) => Math.hypot(self.x - at.x, self.z - at.z) < LIFT.reach && Math.abs(self.y - at.y) < 1);
    next.busy = Boolean(fallen) || stop >= 0;
    if (fallen) {
      hint.current?.show("E", `ช่วย ${fallen.name}`);
      if (!pressed) return;
      session.help(fallen.id);
      Object.assign(now, { helps: fallen.id, since: time, confirmed: false });
    } else if (stop >= 0) {
      const { lift, liftAt } = session.haunting;
      const goes = `ชั้น ${STOPS[1 - stop]!.floor}`;
      if (lift === "waits") hint.current?.show("E", liftAt === stop ? `ขึ้นลิฟต์ไป${goes}` : "เรียกลิฟต์");
      else hint.current?.show("", { leaves: liftAt === stop ? `ลิฟต์กำลังจะไป${goes} ยืนรอหน้าลิฟต์` : "ลิฟต์อยู่อีกชั้น", comes: "ลิฟต์กำลังมา…", dead: "ลิฟต์ไม่มีไฟ" }[lift]);
      if (pressed && lift === "waits") session.useLift();
    } else hint.current?.hide();
  });
  return null;
}
