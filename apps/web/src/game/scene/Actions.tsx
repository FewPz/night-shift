import { type Barrier, canTake, CLOSET, type Doing, DOING_MS, GRIP, isBarrier, type Item, type Part, RACKS_NEEDED } from "@night-shift/shared";
import { exitAt, gateAt, GATES, IT_BUILDING, liftAt, screenAt, SCREENS } from "@night-shift/shared/map";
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
import { placeAtGate } from "../match/gate-work";
import { CLOSETS, type ClosetSpot, type Hiding } from "../match/hiding";
import type { Grip, MatchSession, Pose, RosterEntry } from "../match/match-session";
import type { OwnRepair } from "../match/own-repair";
import { placeAtExit } from "../match/way-out";
import type { RackView } from "../racks/rack-view";
import { hasRoom } from "../things/loose-things";

/** What the bar says while somebody stands still for something. Whoever gets into a closet or a lift, or out of it, sees that. */
const DOING_TEXT: Readonly<Partial<Record<Doing, string>>> = { eats: "กำลังกินมาม่าคัพ", ties: "กำลังขึงสายสิญจน์", lights: "กำลังตั้ง Firewall", escapes: "กำลังผลักประตู", opens: "กำลังงัดตู้", recovers: "กำลังกู้คืนผู้ใช้" };

/** How the hint calls the button that uses an item, and milliseconds for which it says where that has to be done. */
const [CLICK, SAYS] = ["คลิกซ้าย", 1800];
const PUTS_UP: Readonly<Record<Barrier, string>> = { trap: "ขึงสายสิญจน์กั้นประตู", firewall: "ตั้ง Firewall กั้นประตู" };

const isPart = (kind: Part | Item): kind is Part => kind === "usb" || kind === "lan";

const newPose = (): Pose => ({ x: 0, y: 0, z: 0, yaw: 0 });
const facingTo = (from: Pose, to: Pose): number => Math.atan2(from.x - to.x, from.z - to.z);

/** Something that E does here, besides opening a box. It comes first. */
export interface NextAction {
  /** Nothing else may use E now. */
  busy: boolean;
  /** The thing that E would take. */
  offers: string;
  /** The gate where a click would put up what they carry. */
  gate: string;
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
 * Everything that E does apart from boxes: it helps others up or kills them, picks things up, brings back whose card they carry, begins with a server, gets into a closet
 * or opens it as the ghost, uses the lifts, and pushes a way out open. G lays things down, and a click puts something up at a gate. It has to run after the boxes, which let go
 * of the player in every frame.
 */
export function Actions({ session, hiding, roster, controls, next, searches, boxes, racks, repair, eyes, hint, bar, choice }: ActionsProps) {
  const [now] = useState(() => ({
    self: newPose(), other: newPose(), pressed: false, drops: false,
    /** Whom on the floor they help up. */
    tends: undefined as { id: string; errand: Errand } | undefined,
    /** What they stand still for, since when, and which way they look meanwhile. */
    doing: "" as Doing, began: 0, facing: 0,
    /** They walk up to a way out, a closet or a gate, and begin with it there. */
    goes: undefined as { errand: Errand; doing: Doing; begin: () => void } | undefined,
    /** Their closet has made a noise. */
    creaked: false,
    /** Until when the page says that they have to be at a gate. */
    saysUntil: 0,
  }));

  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.repeat || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.code === "KeyE") now.pressed = true;
      if (event.code === "KeyG") now.drops = true;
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
    const { self, other, pressed, drops, tends } = now;
    now.pressed = now.drops = false;
    next.offers = next.gate = "";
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
    // The ghost has nothing left to do when it is beaten.
    if (!me || me.life !== "up" || me.health === 0 || !session.readPose(me.id, self) || searches() || repair.rack) {
      next.busy = repair.rack !== "";
      return hint.current?.hide();
    }

    if (drops && survives) session.drop();
    // Whoever holds a card has no hand for anything else.
    const barrier = survives && !me.card && me.item && isBarrier(me.item) ? me.item : undefined;
    const gate = barrier && gateAt(GATES, self);
    const isFree = gate !== undefined && session.isGateFree(gate);
    if (gate && isFree) next.gate = gate.id;
    // Everything else is used where they stand, see `Survivor`.
    if (barrier && controls.current?.takeStrike()) {
      if (gate && isFree) {
        const { place, facing } = placeAtGate(gate, self);
        now.goes = { errand: new Errand(place, facing, time, session.asks), doing: barrier === "trap" ? "ties" : "lights", begin: () => void session.useItem() };
        next.busy = true;
        return hint.current?.hide();
      }
      if (!gate) now.saysUntil = time + SAYS;
    }
    if (time < now.saysUntil && !gate && !pressed) {
      next.busy = false;
      return hint.current?.show("", "ต้องวางที่จุดกั้น มองหาประตูที่มีหลักสองข้าง");
    }
    const fallen = roster.find(({ id }) => session.canTend(id));
    const exit = survives && session.finale ? exitAt(IT_BUILDING.data, self) : undefined;
    const isOpen = exit !== undefined && session.waysOut.has(exit.id);
    // The nearest one first, so that they can choose between two that lie side by side.
    const farTo = ({ x, z }: Omit<Pose, "yaw">) => Math.hypot(x - self.x, z - self.z);
    const lying = survives ? [...session.things].filter(([, thing]) => canTake(self, thing)).sort(([, a], [, b]) => farTo(a) - farTo(b)) : [];
    const free = lying.find(([, { kind }]) => hasRoom(me, kind));
    const [ownerId] = (survives && !me.card && [...session.cards].filter(([id, card]) => !session.carrierOf(id) && canTake(self, card)).sort(([, a], [, b]) => farTo(a) - farTo(b))[0]) || [];
    const screen = survives && me.card ? screenAt(SCREENS, self) : undefined;
    const second = lying.find(([, { kind }]) => !isPart(kind)) ?? lying[0];
    // A box that is still shut may stand beside a rack or a closet. What they look at counts. The ghost needs its hands for its blade after a blow, but not to use a lift.
    const near: Iterable<[string, RackView | SearchBox | ClosetSpot]> = survives ? [...racks, ...[...boxes].filter(([, box]) => !box.open), ...CLOSETS] : me.wipes ? [] : CLOSETS;
    const [id = "", thing] = inReach(near, eyes, camera.matrixWorld) ?? [];
    const rack = thing && racks.get(id) === thing ? atRack(id, self, time) : undefined;
    const closet = thing && CLOSETS.get(id) === thing ? CLOSETS.get(id) : undefined;
    const inFront = liftAt(IT_BUILDING.data, self);
    next.busy = true;
    if (fallen) {
      // The ghost does not get to know their names.
      hint.current?.show("E", survives ? `ช่วย ${fallen.name}` : "สังหาร");
      if (!pressed || !session.readPose(fallen.id, other)) return;
      if (survives) now.tends = { id: fallen.id, errand: new Errand({ ...self }, facingTo(self, other), time, session.asks) };
      else session.help(fallen.id);
    } else if (screen) {
      const [isFree, name] = [session.isScreenFree(screen), roster.find(({ id }) => id === me.card)?.name ?? "เพื่อน"];
      hint.current?.show(isFree ? "E" : "", isFree ? `กู้คืน ${name}` : "มีคนใช้จอนี้อยู่");
      if (pressed && isFree) now.goes = { errand: new Errand(screen.aid, screen.faces, time, session.asks), doing: "recovers", begin: () => session.recover() };
    } else if (ownerId) {
      hint.current?.show("E", `เก็บบัตรของ ${roster.find(({ id }) => id === ownerId)?.name ?? "เพื่อน"}`);
      if (pressed) session.takeCard(ownerId);
    } else if (isOpen) {
      hint.current?.show("E", "ผลักประตูหนีออกไป");
      if (!pressed) return;
      const { place, facing } = placeAtExit(exit.id, self);
      now.goes = { errand: new Errand(place, facing, time, session.asks), doing: "escapes", begin: () => session.escape() };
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
      now.goes = { errand: new Errand(closet.place, closet.out + Math.PI, time, session.asks), doing: survives ? "hides" : "opens", begin: () => session.useCloset(id) };
    } else if (inFront) atLift(inFront, pressed);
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
      } else if (barrier && gate) hint.current?.show(isFree ? CLICK : "", isFree ? PUTS_UP[barrier] : "ประตูนี้ถูกกั้นอยู่แล้ว");
      else hint.current?.hide();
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

  /** Calls a lift, or goes to its other floor with it. */
  function atLift({ lift: { id, stops }, stop }: NonNullable<ReturnType<typeof liftAt>>, pressed: boolean): void {
    const { does, at } = session.lifts.get(id)!;
    const goal = `ชั้น ${stops[stop === 0 ? 1 : 0].floor}`;
    const isHere = at === stop;
    if (does === "dead") return hint.current?.show("", "ลิฟต์ไม่มีไฟ");
    if (does === "leaves" && isHere) return hint.current?.show("", `ลิฟต์กำลังจะไป${goal} ยืนรอหน้าลิฟต์`);
    if (does !== "waits") return hint.current?.show("", isHere ? `ลิฟต์กำลังไป${goal}` : "ลิฟต์กำลังมา…");
    hint.current?.show("E", isHere ? `ขึ้นลิฟต์ไป${goal}` : `เรียกลิฟต์ไป${goal}`);
    if (pressed) session.useLift();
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
