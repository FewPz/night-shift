import { type SearchCheck, type SearchKey, SearchRun } from "@night-shift/shared";
import { IT_BUILDING, placeAtBox, type SearchSpot } from "@night-shift/shared/map";
import type { Vec3 } from "@night-shift/shared/movement";
import type { RingState } from "../boxes/SkillRing";
import type { Controls } from "./controls";
import type { MatchSession, Pose } from "./match-session";

/** Metres from the place in front of a box within which somebody is there, and within which they may begin anyway. */
const [THERE, CLOSE] = [0.05, 0.6];
/** Milliseconds after which nobody tries any longer to get to a box, or waits for an answer. */
const [WALK_MS, ANSWER_MS] = [1600, 2000];
/**
 * Milliseconds for which the ring still shows a miss, and a check that was passed. After a miss nobody can begin again
 * for as long, because the same key opens boxes and answers checks, and must not do both.
 */
const [MISS_SHOWN, DONE_SHOWN] = [1300, 450];

/**
 * What the player does at a box, from the press of a key until they stand up again: they walk up to it, kneel down, and
 * work on it. Whoever misses a mark on the way gets up at once. The server decides about everything. This shows at once
 * what it is going to say.
 */
export class OwnSearch {
  /** The player is on their knees. */
  kneels = false;
  private spot: SearchSpot | undefined;
  private place: Vec3 = { x: 0, y: 0, z: 0 };
  /** When they set out, or knelt down. */
  private since = 0;
  /** The server has said that they may. */
  private confirmed = false;
  private check: { run: SearchRun; began: number } | undefined;
  /** The end of the last check, for as long as the ring shows it. */
  private last: { until: number; shown: RingState } | undefined;
  /** The box whose lid slipped, until the server says the same. */
  private slipped = "";
  /** When they are back on their feet after a miss. */
  private upAt = 0;

  constructor(
    private readonly session: MatchSession,
    /** The lid has slipped out of their hands. */
    private readonly onSlip: (boxId: string) => void,
  ) {}

  /** The box that they search or walk up to, or nothing. */
  get box(): string {
    return this.spot?.id ?? "";
  }

  /** Whether they could begin with a box now. */
  mayBegin(now: number): boolean {
    return !this.spot && now >= this.upAt;
  }

  begin(boxId: string, now: number): void {
    const spot = IT_BUILDING.data.boxes.find(({ id }) => id === boxId);
    if (!spot || !this.mayBegin(now)) return;
    this.spot = spot;
    this.place = placeAtBox(spot);
    this.since = now;
    this.confirmed = false;
    this.last = undefined;
  }

  /** Called in every frame, with where the player is. */
  update(now: number, pose: Pose, controls: Controls): void {
    const { spot, place } = this;
    controls.guide = undefined;
    if (!spot) return;
    const [x, z] = [place.x - pose.x, place.z - pose.z];
    const facing = (spot.turn * Math.PI) / 180;
    if (!this.kneels) {
      controls.guide = { x, z, facing };
      const left = Math.hypot(x, z);
      if (left > THERE && now - this.since < WALK_MS) return;
      if (left > CLOSE) return this.end();
      this.kneels = true;
      this.since = now;
      this.session.search(spot.id);
    }
    controls.guide = { x: 0, z: 0, facing };
    const isOn = this.session.boxOf(this.session.selfId) === spot.id;
    this.confirmed ||= isOn;
    if (this.confirmed ? !isOn : now - this.since > ANSWER_MS) return this.end();
    if (this.check?.run.isLate(now - this.check.began)) this.slip(now);
  }

  /** The lid jams, and the server has drawn the marks. */
  jam(check: SearchCheck, now: number): void {
    if (this.kneels) this.check = { run: new SearchRun(check), began: now };
  }

  press(key: SearchKey, now: number): void {
    const { check } = this;
    if (!check) return;
    const at = now - check.began;
    const result = check.run.press(key, at);
    if (result === "nothing") return;
    this.session.pressAtBox({ key, at });
    if (result === "miss") return this.slip(now);
    if (!check.run.done) return;
    this.last = { until: now + DONE_SHOWN, shown: ringOf(check, now) };
    this.check = undefined;
  }

  /** They do not want to go on. During a check that is a miss. Returns false when there was nothing to stop. */
  stop(now: number): boolean {
    if (!this.spot) return false;
    if (this.check) this.slip(now);
    else this.end();
    return true;
  }

  /** The server says that a lid has slipped. Returns whether it was theirs, which the screen has shown by then. */
  hear(boxId: string, now: number): boolean {
    if (this.box === boxId) this.slip(now);
    if (this.slipped !== boxId) return false;
    this.slipped = "";
    return true;
  }

  /** What the ring shows, if it is there. */
  ring(now: number): RingState | undefined {
    if (this.check) return ringOf(this.check, now);
    return this.last && now < this.last.until ? this.last.shown : undefined;
  }

  /** A mark was missed. They get up at once. */
  private slip(now: number): void {
    const { check, box, last } = this;
    // On a slow connection the page can take something for a hit, and the server not.
    const shown = check ? ringOf(check, now) : last?.shown;
    if (shown) this.last = { until: now + MISS_SHOWN, shown: { ...shown, missed: true } };
    this.slipped = box;
    this.upAt = now + MISS_SHOWN;
    this.onSlip(box);
    this.end();
  }

  /** Whoever was on their knees tells the server that they are not any more. It could hold them there otherwise. */
  private end(): void {
    if (this.kneels) this.session.stopSearch(this.check !== undefined);
    this.spot = this.check = undefined;
    this.kneels = false;
  }
}

function ringOf({ run, began }: { run: SearchRun; began: number }, now: number): RingState {
  const { index, marks } = run.check;
  return { index, marks, turn: run.lightAt(now - began), hits: run.hits, missed: false };
}
