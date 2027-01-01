import type { Life } from "@night-shift/shared";
import { MathUtils } from "three";

/** Seconds after somebody has died, or after the ghost has let go of them, until they fall apart, in how many they do, and in how many they are whole again. */
const [WAITS, FALLS_APART, COMES_BACK] = [1, 1.7, 1.1];
/** Whoever is dead when they are seen for the first time has died before. */
const EARLY = 0.1;

/** How much of somebody has fallen apart into pixels, from 0 to 1. */
export class Dissolve {
  gone = 0;
  private since = 0;
  private seen = 0;

  /** `held` says whether the ghost still has them in its hands. Returns whether they begin to fall apart right now. */
  update(life: Life, held: boolean, delta: number): boolean {
    this.seen += delta;
    if (life !== "dead") {
      this.since = 0;
      this.gone = life === "up" ? Math.max(0, this.gone - delta / COMES_BACK) : 0;
      return false;
    }
    if (this.seen <= EARLY) this.since = WAITS + FALLS_APART;
    const before = this.since;
    this.since = held ? 0 : before + delta;
    this.gone = Math.max(this.gone, MathUtils.clamp((this.since - WAITS) / FALLS_APART, 0, 1));
    return before < WAITS && this.since >= WAITS;
  }
}
