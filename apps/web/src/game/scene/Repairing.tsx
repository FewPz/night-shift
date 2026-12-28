import type { Part } from "@night-shift/shared";
import { useFrame } from "@react-three/fiber";
import { type RefObject, useEffect, useState } from "react";
import type { Object3D } from "three";
import { PART_TEXT } from "../../lib/part-text";
import type { BarHandle } from "../boxes/OpeningBar";
import type { SearchBox } from "../boxes/search-box";
import { type Controls, isTyping } from "../match/controls";
import type { MatchSession, Pose, RosterEntry } from "../match/match-session";
import type { OwnRepair } from "../match/own-repair";
import type { CardHandle } from "../racks/CommandCard";
import type { Servers } from "../racks/load-racks";
import type { Dropped } from "../racks/parts";

/** The bar follows what the server says, which comes in steps, in shares a second. */
const BAR_FOLLOWS = 5;
/** What is seen in an equipment box with a part in it, and in one without. */
const SEEN: Record<Part | "nothing", readonly string[]> = { usb: ["usb1"], lan: ["lan"], nothing: [] };

/** What a repair shows on the page around the canvas. */
export interface RepairPage {
  card: RefObject<CardHandle | null>;
  bar: RefObject<BarHandle | null>;
}

interface RepairingProps {
  session: MatchSession;
  roster: readonly RosterEntry[];
  servers: Servers;
  boxes: ReadonlyMap<string, SearchBox>;
  /** What the player does. */
  own: OwnRepair;
  controls: RefObject<Controls | null>;
  page: RepairPage;
}

/** All server racks with everybody who works on one, and the parts for them. It has to run after the boxes, which let go of the player in every frame. */
export function Repairing({ session, roster, servers: { racks, loose }, boxes, own, controls, page: { card, bar } }: RepairingProps) {
  const [now] = useState(() => ({ pose: { x: 0, y: 0, z: 0, yaw: 0 } satisfies Pose, bar: -1, needs: "", carded: false }));

  useEffect(() => {
    // Before anything else hears of a key, because letters of a command must not switch the torch off as well.
    const press = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || isTyping(event.target)) return;
      if (event.code === "Tab" && !event.repeat && own.stop(performance.now())) event.preventDefault();
      const { rack, place } = own;
      if (!own.press(event, event.timeStamp)) return;
      if (!event.repeat) racks.get(rack)?.tap(place);
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener("keydown", press, { capture: true });
    const detach = [
      session.onRepairCommand((command) => own.ask(command, performance.now())),
      session.onRackSparked((spark) => own.hear(spark, performance.now()) || racks.get(spark.rack)?.spark()),
      () => window.removeEventListener("keydown", press, { capture: true }),
    ];
    return () => {
      for (const stop of detach) stop();
    };
  }, [session, own, racks]);

  useFrame(({ clock, camera }, delta) => {
    const time = performance.now();
    const others = roster.filter(({ isSelf }) => !isSelf).map(({ id }) => ({ at: session.rackOf(id), place: session.placeOf(id) }));
    if (controls.current && session.readPose(session.selfId, now.pose)) {
      const { rack, place } = own;
      if (rack && others.some((other) => other.at === rack && other.place === place)) {
        // Somebody else was faster. There may be another place.
        own.stop(time);
        own.begin(rack, now.pose, time);
      }
      own.update(time, now.pose, controls.current);
    }
    const works = own.works ? own.rack : "";
    const everybody = [...others, { at: works, place: own.place }];
    for (const [id, rack] of racks) {
      const { needs, done } = session.rack(id) ?? rack;
      Object.assign(rack, { needs, done });
      rack.workers.fill(false);
      for (const { at, place } of everybody) if (at === id) rack.workers[place] = true;
      rack.update(clock.elapsedTime, Math.min(delta, 0.1));
    }

    const dropped: Dropped[] = [];
    for (const [id, part] of session.parts) if (!boxes.has(id)) dropped.push(part);
    loose.update(dropped, camera.position, clock.elapsedTime);
    for (const [id, box] of boxes) {
      if (box.kind === "equipment") box.inside = SEEN[session.parts.get(id)?.kind ?? "nothing"];
    }

    const shown = own.card(time);
    if (shown) card.current?.show(shown);
    else if (now.carded) card.current?.hide();
    now.carded = shown !== undefined;
    const rack = racks.get(works);
    if (!rack) {
      if (now.bar >= 0) bar.current?.hide();
      now.bar = -1;
      return;
    }
    const { needs } = rack;
    if (needs === "usb" || needs === "lan") {
      now.bar = rack.plugShare;
      bar.current?.show(`กำลังเสียบ${PART_TEXT[needs]}`, now.bar);
    } else {
      const share = rack.done / 100;
      // It begins where somebody has left it, and not where the part before it was.
      const jumps = now.bar < 0 || now.needs !== needs;
      now.bar = jumps ? share : now.bar + (share - now.bar) * (1 - Math.exp(-BAR_FOLLOWS * delta));
      bar.current?.show("กำลังซ่อมเซิร์ฟเวอร์", now.bar);
    }
    now.needs = needs;
  });

  return (
    <>
      {[...racks].map(([id, { group, plugs }]) => (
        <group key={id}>
          <primitive object={group as Object3D} />
          <primitive object={plugs as Object3D} />
        </group>
      ))}
      <primitive object={loose.group as Object3D} />
    </>
  );
}
