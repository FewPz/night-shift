import { canTake, CLOSET, type Doing, DOING_MS, GRIP, type Item, LIFT, type Part, RACKS_NEEDED } from "@night-shift/shared";
import { exitAt, IT_BUILDING, toVec3 } from "@night-shift/shared/map";
import { useFrame } from "@react-three/fiber";
import { type RefObject, useEffect, useState } from "react";
import type { Vector3 } from "three";
import { behindThai, THING_TEXT } from "../../lib/thing-text";
import type { BarHandle } from "../boxes/OpeningBar";
import { inReach } from "../boxes/reach";
import type { SearchBox } from "../boxes/search-box";
import type { ActionHandle } from "../hud/ActionHint";
import type { ChoiceHandle } from "../hud/Choice";
import type { Controls } from "../match/controls";
import { Errand } from "../match/errand";
import { CLOSETS, type ClosetSpot, type Hiding } from "../match/hiding";
import type { Grip, MatchSession, Pose, RosterEntry } from "../match/match-session";
import type { OwnRepair } from "../match/own-repair";
import { placeAtExit } from "../match/way-out";
import type { RackView } from "../racks/rack-view";
import { hasRoom } from "../things/loose-things";

const STOPS = IT_BUILDING.data.elevator.stops.map(({ floor, at }) => ({ floor, at: toVec3(at) }));
/** What the bar says while somebody stands still for something. Whoever gets into a closet or out of it sees that. */
const DOING_TEXT: Readonly<Partial<Record<Doing, string>>> = { eats: "กำลังกินมาม่าคัพ", escapes: "กำลังผลักประตู", opens: "กำลังงัดตู้" };

const isPart = (kind: Part | Item): kind is Part => kind === "usb" || kind === "lan";

const newPose = (): Pose => ({ x: 0, y: 0, z: 0, yaw: 0 });
const facingTo = (from: Pose, to: Pose): number => Math.atan2(from.x - to.x, from.z - to.z);

/** Something that E does here, besides opening a box. It comes first. */
export interface NextAction {
  /** Nothing else may use E now. */
  busy: boolean;
  /** The thing that E would take. */
  offers: string;
}

interface ActionsProps {
  session: MatchSession;
  hiding: Hiding;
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
  bar: RefObject<BarHandle | null>;
  choice: RefObject<ChoiceHandle | null>;
}

/**
 * Everything that E does apart from boxes: it helps others up or kills them, picks things up, begins with a server, gets into a closet
 * or opens it as the ghost, calls the lift, and pushes a way out open. G lays things down. It has to run after the boxes, which let go
 * of the player in every frame.
 */
export function Actions({ session, hiding, roster, controls, next, searches, boxes, racks, repair, eyes, hint, bar, choice }: ActionsProps) {
  const [now] = useState(() => ({
    self: newPose(), other: newPose(), pressed: false, drops: false,
    /** The digit that was pressed, which is a floor. */
    digit: "",
    /** Whom on the floor they help up. */
    tends: undefined as { id: string; errand: Errand } | undefined,
    /** What they stand still for, since when, and which way they look meanwhile. */
    doing: "" as Doing, began: 0, facing: 0,
    /** They walk up to a way out or a closet, and begin with it there. */
    goes: undefined as { errand: Errand; doing: Doing; begin: () => void } | undefined,
    /** Their closet has made a noise. */
    creaked: false,
  }));

  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.repeat || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.code === "KeyE") now.pressed = true;
      if (event.code === "KeyG") now.drops = true;
      now.digit = /^(?:Digit|Numpad)([1-9])$/.exec(event.code)?.[1] ?? "";
    };
    window.addEventListener("keydown", press);
    const detach = session.onClosetCreaked((id) => {
      if (session.bodyOf(session.selfId)?.closet === id) now.creaked = true;
    });
    return () => {
      window.removeEventListener("keydown", press);
      detach();
    };
  }, [session, now]);

  // The match can end in the middle of anything, such as when the last one gets out. Then no further frame takes it off the page.
  useEffect(() => {
    const shown = [bar.current, hint.current, choice.current];
    return () => shown.forEach((one) => one?.hide());
  }, [bar, hint, choice]);

  useFrame(({ camera }) => {
    const { self, other, pressed, drops, digit, tends } = now;
    now.pressed = now.drops = false;
    now.digit = "";
    next.offers = "";
    const time = performance.now();
    const me = roster.find(({ isSelf }) => isSelf);
    const doing = me?.doing ?? "";
    if (doing !== now.doing) {
      if (!doing) bar.current?.hide();
      Object.assign(now, { doing, began: time, facing: controls.current?.facing.yaw ?? 0 });
    }
    const body = session.bodyOf(session.selfId);
    if (body?.hidden && controls.current) {
      now.goes = undefined;
      controls.current.guide = { x: 0, z: 0, facing: CLOSETS.get(body.closet)!.out };
      hint.current?.show("E", now.creaked ? "ออกจากตู้ เวรดึกได้ยินเสียงตู้ลั่นแล้ว" : "ออกจากตู้");
      if (pressed) session.stopDoing();
      next.busy = true;
      return;
    }
    now.creaked = false;
    if ((doing || now.goes) && controls.current && session.readPose(session.selfId, self)) {
      const stops = controls.current.takeLeave();
      controls.current.guide = { x: 0, z: 0, facing: now.facing };
      const went = now.goes?.errand.update(time, self, controls.current, doing === now.goes.doing);
      if (went === "arrives") now.goes!.begin();
      if (stops) session.stopDoing();
      if (stops || went === "over") now.goes = undefined;
      const says = DOING_TEXT[doing];
      if (doing && says) bar.current?.show(says, Math.min(1, (time - now.began) / DOING_MS[doing]));
      next.busy = true;
      return hint.current?.hide();
    }
    const survives = me?.role === "survivor";
    const { grip } = session;
    if (me?.role === "ghost" && grip && controls.current && session.readPose(me.id, self) && session.readPose(grip.victim, other)) return holdOn(grip, controls.current, pressed, time);
    choice.current?.hide();
    if (tends) {
      const friend = roster.find(({ id }) => id === tends.id);
      const isOn = session.helpedBy(session.selfId) === tends.id;
      const stays = me?.life === "up" && friend && controls.current && session.readPose(me.id, self) && !controls.current.takeLeave();
      const went = stays ? tends.errand.update(time, self, controls.current!, isOn) : "over";
      if (went === "over") {
        session.stopHelp();
        bar.current?.hide();
        now.tends = undefined;
      } else {
        if (went === "arrives") session.help(tends.id);
        if (went !== "walks") bar.current?.show(`กำลังช่วย ${friend!.name}`, friend!.helped / 100);
        next.busy = true;
        return hint.current?.hide();
      }
    }
    if (!me || me.life !== "up" || !session.readPose(me.id, self) || searches() || repair.rack) {
      next.busy = repair.rack !== "";
      return hint.current?.hide();
    }

    if (drops && survives) session.drop();
    const fallen = roster.find(({ id }) => session.canTend(id));
    const exit = survives && session.finale ? exitAt(IT_BUILDING.data, self) : undefined;
    const isOpen = exit !== undefined && session.waysOut.has(exit.id);
    // The nearest one first, so that they can choose between two that lie side by side.
    const farTo = ({ x, z }: Omit<Pose, "yaw">) => Math.hypot(x - self.x, z - self.z);
    const lying = survives ? [...session.things].filter(([, thing]) => canTake(self, thing)).sort(([, a], [, b]) => farTo(a) - farTo(b)) : [];
    const free = lying.find(([, { kind }]) => hasRoom(me, kind));
    const second = lying.find(([, { kind }]) => !isPart(kind)) ?? lying[0];
    // A box that is still shut may stand beside a rack or a closet. What they look at counts.
    const near: Iterable<[string, RackView | SearchBox | ClosetSpot]> = survives ? [...racks, ...[...boxes].filter(([, box]) => !box.open), ...CLOSETS] : CLOSETS;
    const [id = "", thing] = inReach(near, eyes, camera.matrixWorld) ?? [];
    const rack = thing && racks.get(id) === thing ? atRack(id, self, time) : undefined;
    const closet = thing && CLOSETS.get(id) === thing ? CLOSETS.get(id) : undefined;
    const stop = STOPS.findIndex(({ at }) => Math.hypot(self.x - at.x, self.z - at.z) < LIFT.reach && Math.abs(self.y - at.y) < 1);
    next.busy = true;
    if (fallen) {
      // The ghost does not get to know their names.
      hint.current?.show("E", survives ? `ช่วย ${fallen.name}` : "สังหาร");
      if (!pressed || !session.readPose(fallen.id, other)) return;
      if (survives) now.tends = { id: fallen.id, errand: new Errand({ ...self }, facingTo(self, other), time, session.ping) };
      else session.help(fallen.id);
    } else if (isOpen) {
      hint.current?.show("E", "ผลักประตูหนีออกไป");
      if (!pressed) return;
      const { place, facing } = placeAtExit(exit.id, self);
      now.goes = { errand: new Errand(place, facing, time, session.ping), doing: "escapes", begin: () => session.escape() };
    } else if (free) {
      next.offers = free[0];
      hint.current?.show("E", `หยิบ${behindThai(THING_TEXT[free[1].kind])}`);
      if (pressed) session.take(free[0]);
    } else if (rack) {
      next.busy = rack.key !== "";
      hint.current?.show(rack.key, rack.does);
      if (pressed && next.busy) repair.begin(id, self, time);
    } else if (closet) {
      const says = !survives ? "เปิดตู้ดู" : !session.isClosetFree(id) ? "" : hiding.wasLeft(id, CLOSET.rests) ? undefined : "เข้าไปซ่อนในตู้";
      next.busy = Boolean(says);
      hint.current?.show(says ? "E" : "", says ?? "เพิ่งมีคนออกจากตู้นี้ รอสักครู่");
      if (says === "") hint.current?.show("", "มีคนใช้ตู้นี้อยู่");
      if (!pressed || !says) return;
      now.goes = { errand: new Errand(closet.place, closet.out + Math.PI, time, session.ping), doing: survives ? "hides" : "opens", begin: () => session.useCloset(id) };
    } else if (stop >= 0) atLift(stop, pressed, digit);
    else {
      next.busy = false;
      if (exit && !second) return hint.current?.show("", "ประตูนี้ถูกปิดตาย ยังมีทางอื่นเปิดอยู่");
      // Nobody can carry two of the same part, or two items.
      if (second && isPart(second[1].kind)) hint.current?.show("", `มี${behindThai(THING_TEXT[second[1].kind])} อยู่แล้ว`);
      else if (second) {
        next.busy = true;
        next.offers = second[0];
        hint.current?.show("E", `สลับเป็น${behindThai(THING_TEXT[second[1].kind])}`);
        if (!pressed) return;
        session.drop();
        session.take(second[0]);
      } else hint.current?.hide();
    }
  });

  /** The ghost has somebody in its hands. Until it has decided it can kill them or walk away, and after that it only looks on. */
  function holdOn(grip: Grip, active: Controls, pressed: boolean, time: number): void {
    const leaves = active.takeLeave();
    active.guide = { x: 0, z: 0, facing: facingTo(now.self, now.other) };
    next.busy = true;
    hint.current?.hide();
    const held = time - grip.since;
    if (!grip.wants && pressed) session.decide("kill");
    // The keys of the chase do not count.
    else if (!grip.wants && leaves && held > GRIP.takes) session.decide("let go");
    if (grip.wants || held < GRIP.takes) return choice.current?.hide();
    // What the player wants has to get to the server before the time there is up.
    choice.current?.show((GRIP.lasts - session.ping - held) / (GRIP.lasts - GRIP.takes));
  }

  /** Calls the lift, or goes one floor up with it, and from the highest one down again. The floor that is left has its number. */
  function atLift(stop: number, pressed: boolean, digit: string): void {
    const { lift, liftAt, liftTo } = session.haunting;
    const [here, floors] = [liftAt === stop, STOPS.map(({ floor }) => floor)];
    const [first, second] = [(stop + 1) % STOPS.length, (stop + 2) % STOPS.length];
    const goal = floors[liftTo]!;
    if (lift !== "waits") {
      const comes = liftTo === stop ? "ลิฟต์กำลังมา…" : `ลิฟต์กำลังไปชั้น ${goal}`;
      return hint.current?.show("", { leaves: here ? `ลิฟต์กำลังจะไปชั้น ${goal} ยืนรอหน้าลิฟต์` : comes, comes, dead: "ลิฟต์ไม่มีไฟ" }[lift]);
    }
    if (here) hint.current?.show("E", `ขึ้นลิฟต์ไปชั้น ${floors[first]}`, floors[second], `ไปชั้น ${floors[second]}`);
    else hint.current?.show("E", "เรียกลิฟต์");
    const to = pressed ? (here ? first : stop) : here ? floors.indexOf(digit) : -1;
    if (to >= 0) session.useLift(to);
  }

  /** What E does at a rack, or why it does nothing. */
  function atRack(id: string, from: Pose, time: number): { key: string; does: string } | undefined {
    const { needs, done } = session.rack(id)!;
    if (needs === "nothing" || session.getSnapshot().running.length >= RACKS_NEEDED || !repair.mayBegin(time)) return undefined;
    if (!repair.seatFor(id, from)) return { key: "", does: needs === "repair" ? `ซ่อมเครื่องนี้ได้ครั้งละ ${repair.seatsAt(id)} คน` : `มีคนกำลังเสียบ${behindThai(THING_TEXT[needs])}` };
    const missing = session.missingAt(id);
    if (missing) return { key: "", does: `เซิร์ฟเวอร์เครื่องนี้ต้องใช้${behindThai(THING_TEXT[missing])} หาในกล่องสีน้ำเงิน` };
    if (needs !== "repair") return { key: "E", does: `เสียบ${behindThai(THING_TEXT[needs])}` };
    if (roster.some((player) => session.rackOf(player.id) === id)) return { key: "E", does: `ช่วยซ่อม ${done}%` };
    return { key: "E", does: done > 0 ? `ซ่อมต่อ ${done}%` : "ซ่อมเซิร์ฟเวอร์" };
  }

  return null;
}
