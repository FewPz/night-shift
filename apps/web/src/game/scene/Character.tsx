import type { Look, Role } from "@night-shift/shared";
import { NightShift } from "./NightShift";
import { Student } from "./Student";

/** Written every frame by whoever moves the character, read by its walk animation. */
export interface Motion {
  /** Metres per second. */
  speed: number;
  /** The same velocity as seen by the character: ahead and to its right. */
  forward: number;
  side: number;
  /** Radians per second, positive to the left. */
  turn: number;
}

/** Stands on y = 0 and faces -z. */
export function Character({ role, look, motion }: { role: Role; look: Look; motion?: Motion }) {
  return role === "ghost" ? <NightShift motion={motion} /> : <Student look={look} motion={motion} />;
}
