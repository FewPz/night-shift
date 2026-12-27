import { type SearchCheck, SEARCH_KEYS, type SearchKey, SearchRun } from "@night-shift/shared";
import { IT_BUILDING, placeAtBox, type SearchSpot } from "@night-shift/shared/map";
import type { Vec3 } from "@night-shift/shared/movement";
import type { RingState } from "../boxes/SkillRing";
import type { Controls } from "./controls";
import type { MatchSession, Pose } from "./match-session";

/** Metres from the place in front of a box within which somebody is there, and within which they may begin anyway. */
const [THERE, CLOSE] = [0.05, 0.6];
/** Milliseconds after which nobody tries any longer to get to a box, or waits for an answer. */
const [WALK_MS, ANSWER_MS] = [1600, 2000];
/** Milliseconds for which the ring still shows a miss, the last mark of a round, and the last one of all. */
const [MISS_SHOWN, HIT_SHOWN, DONE_SHOWN] = [650, 170, 450];

/**
 * What the player does at a box, from the press of a key until they stand up again: they walk up to it, kneel down, and
 * have to hit the marks. The server decides about everything. This shows at once what it is going to say.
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
  private run: SearchRun | undefined;
  private began = 0;
  private hitAt = 0;
  /** The last miss, for as long as the ring shows it. */
  private miss: { at: number; shown: RingState } | undefined;
  /** The run was missed, and the server has to draw new marks. */
  private over = false;

  constructor(
    private readonly session: MatchSession,
    /** The lid has slipped out of their hands. */
    private readonly onSlip: (boxId: string) => void,
  ) {}

  /** The box that they search or walk up to, or nothing. */
  get box(): string {
    return this.spot?.id ?? "";
  }

  /** How many marks they have hit. A round that has to be done again takes its hits back. */
  get hits(): number {
    const { run } = this;
    return run ? (this.over ? run.round * SEARCH_KEYS.length : run.allHits) : 0;
  }

  begin(boxId: string, now: number): void {
    const spot = IT_BUILDING.data.boxes.find(({ id }) => id === boxId);
    if (!spot || this.spot) return;
    this.spot = spot;
    this.place = placeAtBox(spot);
    this.since = now;
    this.confirmed = false;
  }

  /** Called in every frame, with where the player is. */
  update(now: number, pose: Pose, controls: Controls): void {
    const { spot, place, run } = this;
    if (!spot) return;
    const [x, z] = [place.x - pose.x, place.z - pose.z];
    const facing = (spot.turn * Math.PI) / 180;
    if (!this.kneels) {
      controls.guide = { x, z, facing };
      const left = Math.hypot(x, z);
      if (left > THERE && now - this.since < WALK_MS) return;
      if (left > CLOSE) return this.end(controls);
      this.kneels = true;
      this.since = now;
      this.session.search(spot.id);
    }
    controls.guide = { x: 0, z: 0, facing };
    const isOn = this.session.searchOf(this.session.selfId).box === spot.id;
    this.confirmed ||= isOn;
    if (this.confirmed ? !isOn : now - this.since > ANSWER_MS) return this.end(controls);
    if (run?.isLate(now - this.began)) this.slip(now);
  }

  /** The server has drawn marks, at the beginning or after a miss. */
  check(check: SearchCheck, now: number): void {
    if (!this.spot) return;
    this.run = new SearchRun(check);
    this.began = now;
    this.over = false;
  }

  press(key: SearchKey, now: number): void {
    const { run } = this;
    if (!run || this.over) return;
    const at = now - this.began;
    const result = run.press(key, at);
    if (result === "nothing") return;
    this.session.pressAtBox({ key, at });
    if (result === "hit") this.hitAt = now;
    else this.slip(now);
  }

  /** A mark was missed. The server may be the first one to say so. */
  slip(now: number): void {
    const { run, spot } = this;
    if (!run || !spot || this.over) return;
    this.miss = { at: now, shown: { ...this.ringOf(run, now), missed: true } };
    this.over = true;
    this.onSlip(spot.id);
  }

  /** They do not want to any more. Returns false when there was nothing to stop. */
  stop(controls: Controls): boolean {
    if (!this.spot) return false;
    if (this.kneels) this.session.stopSearch();
    this.end(controls);
    return true;
  }

  /** What the ring around the marks shows, if it is there. */
  ring(now: number): RingState | undefined {
    const { run, miss } = this;
    if (!run) return undefined;
    if (miss && now - miss.at < MISS_SHOWN) return miss.shown;
    return this.over || (run.done && now - this.hitAt > DONE_SHOWN) ? undefined : this.ringOf(run, now);
  }

  private ringOf(run: SearchRun, now: number): RingState {
    const { marks, round: from } = run.check;
    // The marks of the next round are there as soon as those of this one are done, so that nobody is surprised.
    const past = run.done || (run.hits > 0 && now - this.hitAt < HIT_SHOWN) ? 1 : 0;
    const round = Math.floor((run.hits - past) / SEARCH_KEYS.length);
    const first = round * SEARCH_KEYS.length;
    return {
      round: from + round,
      turn: run.lightAt(now - this.began).turn,
      marks: [marks[first]!, marks[first + 1]!],
      hits: run.hits - first,
      missed: false,
    };
  }

  private end(controls: Controls): void {
    this.spot = this.run = this.miss = undefined;
    this.kneels = this.over = false;
    controls.guide = undefined;
  }
}
