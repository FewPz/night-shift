import { SIGHT } from "@night-shift/shared";
import { MathUtils } from "three";
import { BEATS, COMES, GOES } from "../hud/Hunt";
import { AFRAID, STARTLED } from "./table";

/** The heart of the ghost while it hunts. It beats together with the red edges on its screen. */
export class Heart {
  private loud = 0;
  private beats = 0;

  /** `lust` is how much reason for it there is right now, from 0 to 1. Returns how loud the beat is that begins now, or 0 between two of them. */
  beat(lust: number, seconds: number, delta: number): number {
    this.loud += MathUtils.clamp(lust - this.loud, -delta / GOES, delta / COMES);
    // The edges are brightest in the middle of each beat.
    const beats = Math.floor(seconds * BEATS + 0.5);
    const begins = beats !== this.beats;
    this.beats = beats;
    return begins ? this.loud : 0;
  }
}

/** Beats in a second of a survivor who is a little afraid, and of one who has the ghost right behind them. */
const [CALM, RACES] = [1.1, 2.4];
/** Seconds until somebody is as afraid as they can be, and until they have calmed down. A corner between both is not enough for that. */
const [SCARES, CALMS] = [0.4, 6];

/**
 * How afraid a survivor is, from 0 to 1. `seen` is how many metres away they see the ghost, and `chased` from how far away it sees them,
 * whether they look at it or not. Nobody is afraid of what is infinitely far away.
 */
export function fearOf(seen: number, chased: number): number {
  const sight = seen > AFRAID ? 0 : MathUtils.mapLinear(seen, 0, AFRAID, 1, 0.3);
  const chase = chased > SIGHT.far ? 0 : MathUtils.mapLinear(chased, 0, SIGHT.far, 1, 0.5);
  return Math.max(sight, chase);
}

/** The heart of a survivor. The more afraid they are, the louder and faster it beats. */
export class Fright {
  private fear = 0;
  /** The share of the way to the next beat. */
  private turned = 1;

  /** Called for every picture. Returns how the beat sounds that begins now, or nothing between two of them. */
  beat(fear: number, delta: number): { strength: number; faster: number } | undefined {
    this.fear += MathUtils.clamp(fear - this.fear, -delta / CALMS, delta / SCARES);
    if (this.fear === 0) {
      // The next time it begins at once.
      this.turned = 1;
      return undefined;
    }
    this.turned += delta * MathUtils.lerp(CALM, RACES, this.fear);
    if (this.turned < 1) return undefined;
    this.turned %= 1;
    // Its two halves come closer together as well.
    return { strength: MathUtils.lerp(0.3, 1, this.fear), faster: MathUtils.lerp(1, 1.3, this.fear) };
  }
}

/** Tells when a survivor sees the ghost after a while without it. */
export class Startle {
  private seenAt = Number.NEGATIVE_INFINITY;

  /** Called for every picture. `far` is how many metres away they see it, and `now` is in seconds. */
  meets(far: number, now: number): boolean {
    if (far > STARTLED.far) return false;
    const isNew = now - this.seenAt > STARTLED.after;
    this.seenAt = now;
    return isNew;
  }
}
