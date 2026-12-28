import { IT_BUILDING } from "@night-shift/shared/map";
import { useFrame } from "@react-three/fiber";
import { type RefObject, useEffect } from "react";
import { Vector3 } from "three";
import type { AlarmsHandle } from "../boxes/BoxAlarms";
import { onScreen } from "./on-screen";

/** The ways out, with the middle of their marks a little above the floor. */
const EXITS = IT_BUILDING.data.exits.map(({ name, at: [x, y, z] }) => ({ name, at: new Vector3(x, y + 1.3, z) }));

/** Metres from a way out where nobody has to be told any more. */
const THERE = 3;

/** Shows survivors in the finale where they can get out, also through walls, and how far it is. */
export function WaysOut({ eyes, marks }: { eyes: Vector3; marks: RefObject<AlarmsHandle | null> }) {
  useEffect(() => {
    const page = marks.current;
    return () => EXITS.forEach((_, i) => page?.hide(i));
  }, [marks]);
  useFrame(({ camera, size }) => {
    EXITS.forEach(({ name, at }, i) => {
      const far = eyes.distanceTo(at);
      if (far < THERE) marks.current?.hide(i);
      else marks.current?.show(i, { kind: "exit", ...onScreen(camera, size, at), room: name, far: Math.round(far) });
    });
  });
  return null;
}
