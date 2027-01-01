import { SURVIVOR_COUNT } from "@night-shift/shared";
import { useFrame } from "@react-three/fiber";
import { useState } from "react";
import { Group, MathUtils, type Object3D, Quaternion, Vector3 } from "three";
import type { Bursts } from "../figure/bursts";
import type { Person } from "../figure/person";
import type { MatchSession } from "../match/match-session";
import type { Beams } from "../things/beams";
import { CardView } from "../things/card-view";

interface CardsProps {
  session: MatchSession;
  people: ReadonlyMap<string, Person>;
  beams: Beams;
  bursts: Bursts;
}

/** The cards of everybody who has died and can still be brought back, on the floor or in the hand of a friend. */
export function Cards({ session, people, beams, bursts }: CardsProps) {
  // All of them are in the scene from the start, so that the graphics card has met them before a match begins.
  const [views] = useState(() => Array.from({ length: SURVIVOR_COUNT }, () => new CardView()));
  const [group] = useState(() => new Group().add(...views.map((view) => view.group)));
  const [now] = useState(() => ({ at: new Vector3(), turn: new Quaternion() }));
  // It comes after everybody has moved. That does not keep the canvas from being drawn, because `Pictures` does that anyway.
  useFrame(({ camera, clock }) => {
    const seconds = clock.elapsedTime;
    let used = 0;
    for (const [ownerId, card] of session.cards) {
      const view = views[used++];
      if (!view) break;
      const carrier = people.get(session.carrierOf(ownerId));
      if (carrier) {
        carrier.cardInHand.read(carrier.group, now.at, now.turn);
        view.hold(now.at, now.turn, card.left, seconds, carrier.group.position.y, camera, bursts);
        continue;
      }
      // It comes out of them while they fall apart.
      const share = MathUtils.smoothstep(people.get(ownerId)?.gone ?? 1, 0.25, 0.9);
      view.float(card, share, card.left, seconds, camera, beams, bursts);
    }
    for (const view of views.slice(used)) view.hide();
  }, 0.5);
  return <primitive object={group as Object3D} />;
}
