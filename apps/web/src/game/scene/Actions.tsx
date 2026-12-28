import { canReach, canTake, LIFT, RACKS_NEEDED } from "@night-shift/shared";
import { IT_BUILDING, toVec3 } from "@night-shift/shared/map";
import { useFrame } from "@react-three/fiber";
import { type RefObject, useEffect, useState } from "react";
import type { Vector3 } from "three";
import { PART_TEXT } from "../../lib/part-text";
import { inReach } from "../boxes/reach";
import type { SearchBox } from "../boxes/search-box";
import type { ActionHandle } from "../hud/ActionHint";
import type { Controls } from "../match/controls";
import type { MatchSession, Pose, RosterEntry } from "../match/match-session";
import type { OwnRepair } from "../match/own-repair";
import type { RackView } from "../racks/rack-view";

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
  boxes: ReadonlyMap<string, SearchBox>;
  racks: ReadonlyMap<string, RackView>;
  /** What the player does at a rack. */
  repair: OwnRepair;
  eyes: Vector3;
  hint: RefObject<ActionHandle | null>;
}

/** Everything that E does apart from boxes: it helps others up, picks up parts, begins with a server, and calls the lift. It has to run after the boxes, which let go of the player in every frame. */
export function Actions({ session, roster, controls, next, searches, boxes, racks, repair, eyes, hint }: ActionsProps) {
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

  useFrame(({ camera }) => {
    const { self, other, pressed, stops } = now;
    now.pressed = now.stops = false;
    const time = performance.now();
    const me = roster.find(({ isSelf }) => isSelf);
    if (!me || me.life !== "up" || !session.readPose(me.id, self) || searches() || repair.rack) {
      now.helps = "";
      next.busy = repair.rack !== "";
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

    const survives = me.role === "survivor";
    const fallen = survives && roster.find(({ id, life }) => life === "down" && session.readPose(id, other) && canReach(self, other));
    const lying = survives ? [...session.parts].filter(([, part]) => canTake(self, part)) : [];
    const part = lying.find(([, { kind }]) => !me[kind]) ?? lying[0];
    // A box that is still shut may stand beside a rack. What they look at counts.
    const [id = "", thing] = (survives && inReach<RackView | SearchBox>([...racks, ...[...boxes].filter(([, box]) => !box.open)], eyes, camera.matrixWorld)) || [];
    const rack = thing && racks.get(id) === thing ? atRack(id, self, time) : undefined;
    const stop = STOPS.findIndex(({ at }) => Math.hypot(self.x - at.x, self.z - at.z) < LIFT.reach && Math.abs(self.y - at.y) < 1);
    next.busy = true;
    if (fallen) {
      hint.current?.show("E", `ช่วย ${fallen.name}`);
      if (!pressed) return;
      session.help(fallen.id);
      Object.assign(now, { helps: fallen.id, since: time, confirmed: false });
    } else if (part && !me[part[1].kind]) {
      hint.current?.show("E", `หยิบ${PART_TEXT[part[1].kind]}`);
      if (pressed) session.take(part[0]);
    } else if (rack) {
      next.busy = rack.key !== "";
      hint.current?.show(rack.key, rack.does);
      if (pressed && next.busy) repair.begin(id, self, time);
    } else if (stop >= 0) {
      const { lift, liftAt } = session.haunting;
      const goes = `ชั้น ${STOPS[1 - stop]!.floor}`;
      if (lift === "waits") hint.current?.show("E", liftAt === stop ? `ขึ้นลิฟต์ไป${goes}` : "เรียกลิฟต์");
      else hint.current?.show("", { leaves: liftAt === stop ? `ลิฟต์กำลังจะไป${goes} ยืนรอหน้าลิฟต์` : "ลิฟต์อยู่อีกชั้น", comes: "ลิฟต์กำลังมา…", dead: "ลิฟต์ไม่มีไฟ" }[lift]);
      if (pressed && lift === "waits") session.useLift();
    } else {
      next.busy = false;
      // Nobody can carry two of the same.
      if (part) hint.current?.show("", `มี${PART_TEXT[part[1].kind]} อยู่แล้ว`);
      else hint.current?.hide();
    }
  });

  /** What E does at a rack, or why it does nothing. */
  function atRack(id: string, from: Pose, time: number): { key: string; does: string } | undefined {
    const { needs, done } = session.rack(id)!;
    if (needs === "nothing" || session.getSnapshot().running.length >= RACKS_NEEDED || !repair.mayBegin(time)) return undefined;
    if (!repair.seatFor(id, from)) return { key: "", does: needs === "repair" ? `ซ่อมเครื่องนี้ได้ครั้งละ ${repair.seatsAt(id)} คน` : `มีคนกำลังเสียบ${PART_TEXT[needs]}` };
    const missing = session.missingAt(id);
    if (missing) return { key: "", does: `เซิร์ฟเวอร์เครื่องนี้ต้องใช้${PART_TEXT[missing]} หาในกล่องสีน้ำเงิน` };
    if (needs !== "repair") return { key: "E", does: `เสียบ${PART_TEXT[needs]}` };
    if (roster.some((player) => session.rackOf(player.id) === id)) return { key: "E", does: `ช่วยซ่อม ${done}%` };
    return { key: "E", does: done > 0 ? `ซ่อมต่อ ${done}%` : "ซ่อมเซิร์ฟเวอร์" };
  }

  return null;
}
