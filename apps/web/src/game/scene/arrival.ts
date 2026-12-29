import { COMIC_MS, INTRO_MS } from "@night-shift/shared";
import { wrapAngle } from "../match/facing";
import { LINE_UP_HAZE, LINE_UP_LAMP } from "./line-up";

/** For this share of the time the camera goes on as fast as at first. Then it comes to rest. */
const STEADY = 0.72;
/** For the last share of its way it moves back to where it is during the match, and the haze thins out. */
const SETTLES = 0.2;
/** How fast that happens for whoever has not seen all of it when the match begins, in shares a second. */
const LEAVES = 4;

/** What everybody sees between the comic and the match, in the light of the line-up. */
export const ARRIVAL = {
  /** Near enough to the player that nobody who stands beside them gets in between. */
  camera: { back: 1.55, up: 1.4, aside: 0.3, pitch: 0.06 },
  haze: { ...LINE_UP_HAZE, density: 0.05 },
  /** It hangs so far away from the head of the player, or below the ceiling: up, and `ahead` as far to where they look. */
  lamp: { ...LINE_UP_LAMP, brightness: 72, angle: 1, far: 4.5, ahead: 0.7 },
} as const;

/** How much of its way around the player the camera has left so many milliseconds after the intro began, from 1 to 0. */
export function wayLeft(since: number): number {
  const time = Math.max(0, Math.min(1, (since - COMIC_MS) / (INTRO_MS - COMIC_MS)));
  const speed = 2 / (1 + STEADY);
  return time < STEADY ? 1 - speed * time : (speed * (1 - time) ** 2) / (2 * (1 - STEADY));
}

/** Goes once around the player after the comic, and shows them where they are. */
export class Arrival {
  /** How far around the player the camera still is, in radians. */
  around = 0;
  /** How much it is where `ARRIVAL` says, from 0 to 1. At 0 it is where it stays during the match. */
  near = 0;
  /** The same for the haze, and the light that comes down on them. */
  lit = 0;
  private beganAt = 0;

  /** `isCalm` is for people whom it makes ill when the camera moves by itself. */
  update(isOn: boolean, isCalm: boolean, now: number, delta: number): void {
    if (isOn) {
      this.beganAt ||= now;
      const left = wayLeft(now - this.beganAt);
      const share = Math.min(1, left / SETTLES);
      this.lit = share * share * (3 - 2 * share);
      if (!isCalm) [this.around, this.near] = [wrapAngle(left * 2 * Math.PI), this.lit];
      return;
    }
    this.beganAt = 0;
    const share = Math.exp(-LEAVES * delta);
    for (const part of ["around", "near", "lit"] as const) this[part] = Math.abs(this[part]) < 1e-3 ? 0 : this[part] * share;
  }
}
