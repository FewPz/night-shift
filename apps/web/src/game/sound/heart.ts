import { MathUtils } from "three";
import { BEATS, COMES, GOES } from "../hud/Hunt";

/** The heart of whoever is afraid, or hunts. It beats together with the red edges on the screen of the ghost. */
export class Heart {
  private loud = 0;
  private beats = 0;

  /** `fear` is how much reason for it there is right now, from 0 to 1. Returns how loud the beat is that begins now, or 0 between two of them. */
  beat(fear: number, seconds: number, delta: number): number {
    this.loud += MathUtils.clamp(fear - this.loud, -delta / GOES, delta / COMES);
    // The edges are brightest in the middle of each beat.
    const beats = Math.floor(seconds * BEATS + 0.5);
    const begins = beats !== this.beats;
    this.beats = beats;
    return begins ? this.loud : 0;
  }
}
