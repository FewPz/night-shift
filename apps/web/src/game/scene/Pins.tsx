import { type Pin, SURVIVOR_COUNT } from "@night-shift/shared";
import { useFrame, useThree } from "@react-three/fiber";
import { type RefObject, useEffect, useState } from "react";
import { Vector3 } from "three";
import { PIN_ICONS, pinTells, pinText } from "../../lib/pin-text";
import type { PinFace, PinsHandle } from "../hud/PinMarks";
import { isTyping } from "../match/controls";
import type { MatchSession, RosterEntry } from "../match/match-session";
import { speakers } from "../sound/speakers";
import { keepApart, onScreen } from "./on-screen";
import { type Side, sideOf } from "./pin-side";

/** The middle button of the mouse. */
const MIDDLE = 1;
/** The room that a mark with its words takes, in pixels. */
const ROOM = [290, 92] as const;
/** Metres from the feet of a friend to their name, see `NameTag`. */
const NAME = 2.05;
/** The ghost sounds lower than everything else. */
const LOWER = 0.7;

interface PinsProps {
  session: MatchSession;
  roster: readonly RosterEntry[];
  eyes: Vector3;
  marks: RefObject<PinsHandle | null>;
}

/**
 * X and the middle button of the mouse pin what is in the middle of the screen. The server says what that is, and this shows it and the
 * pins of the friends, also through walls. Only survivors have it.
 */
export function Pins({ session, roster, eyes, marks }: PinsProps) {
  const camera = useThree((state) => state.camera);
  const surface = useThree((state) => state.gl).domElement;
  const [now] = useState(() => ({ pins: [] as readonly Pin[], roster, shown: [] as { at: Vector3; face: PinFace; side?: Side }[], newest: 0, pose: { x: 0, y: 0, z: 0, yaw: 0 }, name: new Vector3() }));

  useEffect(() => {
    const pin = () => {
      const { x, y, z } = camera.getWorldDirection(new Vector3());
      session.pin(camera.position, Math.atan2(-x, -z), Math.asin(Math.max(-1, Math.min(1, y))));
    };
    // The letters of a command never get here, see `Repairing`.
    const press = (event: KeyboardEvent) => {
      if (event.code !== "KeyX" || event.repeat || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || isTyping(event.target)) return;
      pin();
    };
    const click = (event: MouseEvent) => {
      if (event.button !== MIDDLE) return;
      // The browser would scroll with it.
      event.preventDefault();
      if (event.type === "mousedown" && document.pointerLockElement === surface) pin();
    };
    window.addEventListener("keydown", press);
    surface.addEventListener("mousedown", click);
    surface.addEventListener("auxclick", click);
    return () => {
      window.removeEventListener("keydown", press);
      surface.removeEventListener("mousedown", click);
      surface.removeEventListener("auxclick", click);
    };
  }, [session, camera, surface]);

  useEffect(() => {
    const page = marks.current;
    return () => {
      for (let i = 0; i < SURVIVOR_COUNT; i++) page?.hide(i);
    };
  }, [marks]);

  useFrame(({ camera, size }) => {
    const { pins } = session;
    if (pins !== now.pins || roster !== now.roster) {
      const nameOf = (id: string) => roster.find((player) => player.id === id)?.name ?? "เพื่อน";
      now.shown = pins.slice(0, SURVIVOR_COUNT).map((pin) => ({
        at: new Vector3(pin.x, pin.y, pin.z),
        face: { icon: PIN_ICONS[pin.kind], says: pinText(pin, nameOf), tells: pinTells(pin, session.selfId, nameOf), over: pin.kind === "card" || (pin.kind === "exit" && pin.what === "open") },
      }));
      const newest = pins.reduce((last, pin) => (pin.id > last.id ? pin : last), { id: now.newest, kind: "floor" } as Pick<Pin, "id" | "kind">);
      if (newest.id > now.newest) speakers.mixer?.play("pin", { faster: newest.kind === "ghost" ? LOWER : 1 });
      Object.assign(now, { pins, roster, newest: newest.id });
      for (let i = now.shown.length; i < SURVIVOR_COUNT; i++) marks.current?.hide(i);
    }
    if (now.shown.length === 0) return;
    const places = now.shown.map(({ at }) => onScreen(camera, size, at));
    if (places.length > 1) keepApart(places, ROOM);
    const names = roster
      .filter(({ isSelf, role, life }) => !isSelf && role === "survivor" && life !== "dead")
      .flatMap(({ id }) => (session.readPose(id, now.pose) ? onScreen(camera, size, now.name.copy(now.pose).setY(now.pose.y + NAME)) : []))
      .filter(({ isInView }) => isInView);
    now.shown.forEach((pin, i) => {
      pin.side = sideOf(places[i]!, names, size.width, pin.side);
      marks.current?.show(i, pin.face, places[i]!, pin.side, Math.round(eyes.distanceTo(pin.at)));
    });
  });
  return null;
}
