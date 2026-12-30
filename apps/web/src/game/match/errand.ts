import type { Vec3 } from "@night-shift/shared/movement";
import type { Controls } from "./controls";
import type { Pose } from "./match-session";

/** Metres from the place where something is done within which somebody is there, and within which they may begin anyway. */
const [THERE, CLOSE] = [0.05, 0.6];
/** Milliseconds after which nobody tries any longer to get there, or waits for an answer. */
const [WALK_MS, ANSWER_MS] = [1600, 2000];
/** An answer comes at most so many milliseconds later than a message needs for the way there and back. */
const LATE_MS = 120;

/** Leads the player to a place where they need both hands, and keeps them there until they are done. */
export class Errand {
  /** They are there. */
  there = false;
  /** The server has said that they may. */
  private confirmed = false;

  constructor(
    private readonly place: Vec3,
    /** The way they look there. */
    private readonly facing: number,
    /** When they set out, and later when they got there. */
    private since: number,
    /** Milliseconds for a message to the server and back. */
    private readonly ping: number,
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
    if (arrives) return "arrives";
    // Until then the server may still speak of the last time, if they walked away and came back at once. What it says last counts.
    const mayBeOld = now - this.since < this.ping + LATE_MS;
    this.confirmed = isOn || (this.confirmed && !mayBeOld);
    if (mayBeOld) return "stays";
    return (this.confirmed ? !isOn : now - this.since > ANSWER_MS) ? "over" : "stays";
  }
}
