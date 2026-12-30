import { EXITS_PER_MATCH } from "@night-shift/shared";
import { IT_BUILDING } from "@night-shift/shared/map";
import { useFrame } from "@react-three/fiber";
import { type RefObject, useEffect } from "react";
import { Vector3 } from "three";
import type { AlarmsHandle } from "../boxes/BoxAlarms";
import type { MatchSession } from "../match/match-session";
import { keepApart, onScreen } from "./on-screen";

/** The ways out, with the middle of their marks a little above the floor. */
const EXITS = IT_BUILDING.data.exits.map(({ id, name, at: [x, y, z] }) => ({ id, name, at: new Vector3(x, y + 1.3, z) }));

/** Metres from a way out where nobody has to be told any more. */
const THERE = 3;

/** Shows survivors in the finale which ways out are open, also through walls, and how far it is. */
export function WaysOut({ session, eyes, marks }: { session: MatchSession; eyes: Vector3; marks: RefObject<AlarmsHandle | null> }) {
  useEffect(() => {
    const page = marks.current;
    return () => {
      for (let i = 0; i < EXITS_PER_MATCH; i++) page?.hide(i);
    };
  }, [marks]);
  useFrame(({ camera, size }) => {
    const open = EXITS.filter(({ id }) => session.waysOut.has(id)).map(({ name, at }, i) => ({ i, room: name, far: eyes.distanceTo(at), ...onScreen(camera, size, at) }));
    keepApart(open.filter(({ far }) => far >= THERE));
    for (const { i, far, ...mark } of open) {
      if (far < THERE) marks.current?.hide(i);
      else marks.current?.show(i, { kind: "exit", ...mark, far: Math.round(far) });
    }
  });
  return null;
}
