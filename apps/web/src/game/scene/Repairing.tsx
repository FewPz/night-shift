import { COMMAND_LOSS, SPOIL_LOSS } from "@night-shift/shared";
import { useFrame } from "@react-three/fiber";
import { type RefObject, useEffect, useState } from "react";
import type { Object3D } from "three";
import { behindThai, THING_TEXT } from "../../lib/thing-text";
import type { BarHandle } from "../boxes/OpeningBar";
import { type Controls, isTyping } from "../match/controls";
import type { MatchSession, Pose, RosterEntry } from "../match/match-session";
import type { OwnRepair } from "../match/own-repair";
import type { CardHandle } from "../racks/CommandCard";
import type { Servers } from "../racks/load-racks";

/** The bar follows what the server says, which comes in steps, in shares a second. */
const BAR_FOLLOWS = 5;

/** What a repair shows on the page around the canvas. */
export interface RepairPage {
  card: RefObject<CardHandle | null>;
  bar: RefObject<BarHandle | null>;
}

interface RepairingProps {
  session: MatchSession;
  roster: readonly RosterEntry[];
  servers: Servers;
  /** What the player does. */
  own: OwnRepair;
  controls: RefObject<Controls | null>;
  page: RepairPage;
}

/** The server racks of the match with everybody who works on one. It has to run after the boxes, which let go of the player in every frame. */
export function Repairing({ session, roster, servers, own, controls, page: { card, bar } }: RepairingProps) {
  const { racks, views } = servers;
  const [now] = useState(() => ({ pose: { x: 0, y: 0, z: 0, yaw: 0 } satisfies Pose, bar: -1, needs: "", carded: false }));

  useEffect(() => {
    // Before anything else hears of a key, because letters of a command must not switch the torch off as well.
    const press = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || isTyping(event.target)) return;
      const { rack, place } = own;
      if (!own.press(event, event.timeStamp)) return;
      if (!event.repeat) racks.get(rack)?.tap(place);
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener("keydown", press, { capture: true });
    const detach = [
      session.onRepairCommand((command) => own.ask(command, performance.now())),
      session.onRackSparked((spark) => own.hear(spark, performance.now()) || racks.get(spark.rack)?.spark(session.isGhost(spark.by) ? SPOIL_LOSS : COMMAND_LOSS)),
      () => window.removeEventListener("keydown", press, { capture: true }),
    ];
    return () => {
      for (const stop of detach) stop();
    };
  }, [session, own, racks]);

  useFrame(({ clock }, delta) => {
    const time = performance.now();
    const standing = [...session.racks.keys()];
    if (standing.length !== racks.size || !standing.every((id) => racks.has(id))) servers.stand(standing);
    const others = roster.filter(({ isSelf }) => !isSelf).map(({ id }) => ({ at: session.rackOf(id), place: session.placeOf(id) }));
    // As long as a command is on the screen, the letters of it do not count as a wish to leave.
    if (own.rack && controls.current?.takeLeave()) own.stop(time);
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
      bar.current?.show(`กำลังเสียบ${behindThai(THING_TEXT[needs])}`, now.bar);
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
      {views.map(({ group, plugs }) => (
        <group key={group.id}>
          <primitive object={group as Object3D} />
          <primitive object={plugs as Object3D} />
        </group>
      ))}
    </>
  );
}
