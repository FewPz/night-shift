import type { Vec3 } from "@night-shift/shared/movement";
import type { Controls } from "./controls";
import type { Pose } from "./match-session";

/** Metres from the place where something is done within which somebody is there, and within which they may begin anyway. */
const [THERE, CLOSE] = [0.05, 0.6];
/** Milliseconds after which nobody tries any longer to get there, or waits for an answer. */
const [WALK_MS, ANSWER_MS] = [1600, 2000];

/** Leads the player to a place where they need both hands, and keeps them there until they are done. */
export class Errand {
  /** They are there. */
  there = false;
  /** Whether the server has heard that they are there, see `asks`. */
  private isAnswered: (() => boolean) | undefined;

  constructor(
    private readonly place: Vec3,
    /** The way they look there. */
    private readonly facing: number,
    /** When they set out, and later when they got there. */
    private since: number,
    /** Asks the server whether it has heard everything so far, see `MatchSession`. */
    private readonly asks: () => () => boolean,
  ) {}

  /** Called in every frame, with where the player is. `isOn` says whether they are at work, as far as the server knows. */
  update(now: number, pose: Pose, controls: Controls, isOn: boolean): "walks" | "arrives" | "stays" | "over" {
    const { place, facing } = this;
    const arrives = !this.there;
    if (arrives) {
      const [x, z] = [place.x - pose.x, place.z - pose.z];
      controls.guide = { x, z, facing };
      const left = Math.hypot(x, z);
      if (left > THERE && now - this.since < WALK_MS) return "walks";
      if (left > CLOSE) return "over";
      [this.there, this.since] = [true, now];
    }
    controls.guide = { x: 0, z: 0, facing };
    // Whoever leads them tells the server only now that they are there, so the question comes with the next frame.
    if (arrives) return "arrives";
    this.isAnswered ??= this.asks();
    // Until then the server may still speak of the last time, if they walked away and came back at once.
    const isOver = this.isAnswered() ? !isOn : !isOn && now - this.since > ANSWER_MS;
    return isOver ? "over" : "stays";
  }
}
