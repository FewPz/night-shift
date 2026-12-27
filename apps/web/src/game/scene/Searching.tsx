import { SEARCH_KEYS } from "@night-shift/shared";
import { useFrame } from "@react-three/fiber";
import { type RefObject, useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { Vector3 } from "three";
import { Boxes } from "../boxes/Boxes";
import type { SearchBox } from "../boxes/search-box";
import type { PromptHandle } from "../boxes/SearchPrompt";
import type { RingHandle } from "../boxes/SkillRing";
import type { Controls } from "../match/controls";
import type { MatchSession, Pose, RosterEntry } from "../match/match-session";
import type { OwnSearch } from "../match/own-search";

/** What a search shows on the page around the canvas. */
export interface SearchPage {
  prompt: RefObject<PromptHandle | null>;
  ring: RefObject<RingHandle | null>;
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
  page: SearchPage;
}

/** All boxes, and everybody who searches one. */
export function Searching({ session, roster, boxes, own, controls, eyes, canSearch, page: { prompt, ring } }: SearchingProps) {
  const open = useSyncExternalStore(session.subscribe, () => session.getSnapshot().openBoxes);
  const [pose] = useState<Pose>(() => ({ x: 0, y: 0, z: 0, yaw: 0 }));

  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      const key = SEARCH_KEYS.find((letter) => event.code === `Key${letter}`);
      if (key) own.press(key, event.timeStamp);
      if (event.code === "Tab" && controls.current && own.stop(controls.current)) event.preventDefault();
    };
    window.addEventListener("keydown", press);
    const detach = [
      session.onSearchCheck((check) => own.check(check, performance.now())),
      session.onBoxSlammed((id) => (id === own.box ? own.slip(performance.now()) : boxes.get(id)?.slam())),
      () => window.removeEventListener("keydown", press),
    ];
    return () => {
      for (const stop of detach) stop();
    };
  }, [session, own, boxes, controls]);

  useFrame(() => {
    const now = performance.now();
    if (controls.current && session.readPose(session.selfId, pose)) own.update(now, pose, controls.current);
    for (const box of boxes.values()) box.hits = 0;
    for (const { id, isSelf } of roster) {
      const { box, hits } = isSelf ? own : session.searchOf(id);
      const searched = boxes.get(box);
      if (searched) searched.hits = hits;
    }
    const shown = own.ring(now);
    if (shown) ring.current?.show(shown);
    else ring.current?.hide();
  });

  const isFree = useCallback(
    (id: string) => canSearch && !own.box && !roster.some((player) => session.searchOf(player.id).box === id),
    [canSearch, own, roster, session],
  );
  const press = useCallback((id: string) => !open.has(id) && own.begin(id, performance.now()), [open, own]);
  return <Boxes open={open} prompt={prompt} eyes={eyes} isFree={isFree} onPress={press} />;
}
