import { SEARCH_KEYS, searchPace } from "@night-shift/shared";
import { useFrame } from "@react-three/fiber";
import { type RefObject, useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { Vector3 } from "three";
import { Boxes } from "../boxes/Boxes";
import type { BarHandle } from "../boxes/OpeningBar";
import type { SearchBox } from "../boxes/search-box";
import type { PromptHandle } from "../boxes/SearchPrompt";
import type { RingHandle } from "../boxes/SkillRing";
import type { Controls } from "../match/controls";
import type { MatchSession, Pose, RosterEntry } from "../match/match-session";
import type { OwnSearch } from "../match/own-search";
import { hasRoom } from "../things/loose-things";

/** The bar follows what the server says, which comes in steps, in shares a second. */
const BAR_FOLLOWS = 12;

/** What a search shows on the page around the canvas. */
export interface SearchPage {
  prompt: RefObject<PromptHandle | null>;
  ring: RefObject<RingHandle | null>;
  bar: RefObject<BarHandle | null>;
}

interface SearchingProps {
  session: MatchSession;
  roster: readonly RosterEntry[];
  boxes: ReadonlyMap<string, SearchBox>;
  /** What the player does. */
  own: OwnSearch;
  controls: RefObject<Controls | null>;
  eyes: Vector3;
  /** The ghost cannot. */
  canSearch: boolean;
  /** Something else is done with E right now. */
  isBusy: () => boolean;
  page: SearchPage;
}

/** All boxes, and everybody who searches one. */
export function Searching({ session, roster, boxes, own, controls, eyes, canSearch, isBusy, page: { prompt, ring, bar } }: SearchingProps) {
  const open = useSyncExternalStore(session.subscribe, () => session.getSnapshot().openBoxes);
  const [now] = useState(() => ({ pose: { x: 0, y: 0, z: 0, yaw: 0 } satisfies Pose, bar: -1 }));

  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      // As long as the mouse is caught, Tab must not take the player out of the game.
      if (event.code === "Tab" && document.pointerLockElement) event.preventDefault();
      if (event.repeat) return;
      const key = SEARCH_KEYS.find((letter) => event.code === `Key${letter}`);
      if (key) own.press(key, event.timeStamp);
    };
    window.addEventListener("keydown", press);
    const detach = [
      session.onSearchCheck((check) => own.jam(check, performance.now())),
      session.onBoxSlammed((id) => own.hear(id, performance.now()) || boxes.get(id)?.slam()),
      () => window.removeEventListener("keydown", press),
    ];
    return () => {
      for (const stop of detach) stop();
    };
  }, [session, own, boxes]);

  useFrame((_, delta) => {
    const time = performance.now();
    if (own.box && controls.current?.takeLeave()) own.stop(time);
    // Somebody else was faster.
    if (own.box && roster.some(({ id, isSelf }) => !isSelf && session.boxOf(id) === own.box)) own.stop(time);
    if (controls.current && session.readPose(session.selfId, now.pose)) own.update(time, now.pose, controls.current);
    for (const [id, box] of boxes) {
      box.worked = session.openedShare(id);
      box.held = false;
    }
    for (const player of roster) {
      const id = player.isSelf ? (own.kneels ? own.box : "") : session.boxOf(player.id);
      const [box, kind] = [boxes.get(id), session.things.get(id)?.kind];
      if (box) Object.assign(box, { held: true, pace: searchPace(player.perk), found: kind && hasRoom(player, kind) ? kind : undefined });
    }

    const shown = own.ring(time);
    if (shown) ring.current?.show(shown);
    else ring.current?.hide();
    const box = own.kneels ? boxes.get(own.box) : undefined;
    if (box) {
      now.bar = now.bar < 0 ? box.worked : now.bar + (box.worked - now.bar) * (1 - Math.exp(-BAR_FOLLOWS * delta));
      bar.current?.show("กำลังเปิดกล่อง", box.worked === 1 ? 1 : now.bar, "เปิดแล้ว");
    } else {
      // Somebody who repairs a server needs it as well.
      if (now.bar >= 0) bar.current?.hide();
      now.bar = -1;
    }
  });

  const isFree = useCallback(
    (id: string) => canSearch && !isBusy() && own.mayBegin(performance.now()) && !roster.some(({ id: other, isSelf }) => !isSelf && session.boxOf(other) === id),
    [canSearch, isBusy, own, roster, session],
  );
  const press = useCallback((id: string) => !open.has(id) && own.begin(id, performance.now()), [open, own]);
  return <Boxes open={open} prompt={prompt} eyes={eyes} isFree={isFree} onPress={press} />;
}
