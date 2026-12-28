import {
  drawCheck,
  drawMoments,
  isSearchKey,
  OPENING_MS,
  RINGS_MS,
  type SearchCheck,
  SearchRun,
} from "@night-shift/shared";
import { IT_BUILDING, placeAtBox, type SearchSpot } from "@night-shift/shared/map";
import { isHeld, type MatchState, type PlayerState } from "@night-shift/shared/net";

/** Metres from the place in front of a box. The page leads the player much closer, and behind a wall nobody gets so close. */
const REACH = 1.1;
const HEIGHT = 1;
/** So much delay is believed. It covers slow connections, and is too little to make a game of skill easy. */
const MOST_DELAY_MS = 350;
/** Two clocks never run quite the same. */
const EARLY_MS = 40;
/** Whoever opened a box looks into it for so long. */
const LOOK_MS = 900;

const SPOTS = new Map(IT_BUILDING.data.boxes.map((spot) => [spot.id, spot]));

/** What was done at a box by everybody who worked on it. It stays when they go away. */
interface Work {
  /** Milliseconds. */
  done: number;
  /** Checks that are over. */
  passed: number;
}

interface Search {
  spot: SearchSpot;
  work: Work;
  /** When the work was counted last. */
  counted: number;
  /** After how much work the checks begin that are left. */
  moments: number[];
  /** The check that runs now, and when it was sent. */
  check?: { run: SearchRun; since: number };
  openedAt?: number;
}

/** What the players have to be told. */
interface Voice {
  check(sessionId: string, check: SearchCheck): void;
  /** The lid of a box has slipped out of somebody's hands. */
  slam(boxId: string): void;
}

/** Everybody who kneels at a box. `now` is always in milliseconds. */
export class Searches {
  private readonly all = new Map<string, Search>();
  private readonly works = new Map<string, Work>();

  constructor(
    private readonly state: MatchState,
    private readonly voice: Voice,
    private readonly random: () => number = Math.random,
  ) {}

  begin(sessionId: string, boxId: unknown, now: number): void {
    const player = this.state.players.get(sessionId);
    const spot = typeof boxId === "string" ? SPOTS.get(boxId) : undefined;
    if (!player || !spot || player.role !== "survivor" || isHeld(this.state, player) || player.searching || player.helping) return;
    if (this.state.boxes.get(spot.id) === 100 || !isInFront(player, spot)) return;
    if ([...this.state.players.values()].some(({ searching }) => searching === spot.id)) return;
    let work = this.works.get(spot.id);
    if (!work) this.works.set(spot.id, (work = { done: 0, passed: 0 }));
    player.searching = spot.id;
    const moments = drawMoments(spot.kind, work.done, work.passed, this.random);
    this.all.set(sessionId, { spot, work, counted: now, moments });
  }

  /** `press` comes from a client and can be anything. */
  press(sessionId: string, press: unknown, now: number): void {
    const search = this.all.get(sessionId);
    const { key, at } = (press ?? {}) as { key?: unknown; at?: unknown };
    if (!search?.check || !isSearchKey(key) || typeof at !== "number" || !Number.isFinite(at)) return;
    const { run, since } = search.check;
    const passed = now - since;
    const result = run.press(key, Math.max(passed - MOST_DELAY_MS, Math.min(passed + EARLY_MS, at)));
    if (result === "miss") this.miss(sessionId, search);
    if (!run.done) return;
    search.work.passed++;
    search.check = undefined;
  }

  /**
   * Somebody does not want to go on, or is gone. With a check on their screen that is as good as a miss. `jammed` says
   * whether there was one, and "no" is only believed for as long as a check can be on its way to them.
   */
  quit(sessionId: string, jammed: boolean, now: number): void {
    const search = this.all.get(sessionId);
    if (search?.check && (jammed || now - search.check.since > MOST_DELAY_MS)) this.miss(sessionId, search);
    else this.stop(sessionId);
  }

  /** Lets somebody stand up again, and nobody hears it. */
  stop(sessionId: string): void {
    this.all.delete(sessionId);
    const player = this.state.players.get(sessionId);
    if (player) player.searching = "";
  }

  /** All boxes are shut again, for a new match. */
  reset(): void {
    for (const sessionId of [...this.all.keys()]) this.stop(sessionId);
    this.works.clear();
    this.state.boxes.clear();
  }

  /** Called on every tick. */
  update(now: number): void {
    for (const [sessionId, search] of this.all) {
      const { check, openedAt } = search;
      if (openedAt !== undefined) {
        if (now - openedAt > LOOK_MS) this.stop(sessionId);
      } else if (check?.run.isLate(now - check.since - MOST_DELAY_MS)) this.miss(sessionId, search);
      else this.goOn(sessionId, search, now);
    }
  }

  private goOn(sessionId: string, search: Search, now: number): void {
    const { spot, work, moments, check } = search;
    const all = OPENING_MS[spot.kind];
    work.done += now - search.counted;
    search.counted = now;
    if (!check && moments[0] !== undefined && work.done >= moments[0]) {
      moments.shift();
      const next = drawCheck(spot.kind, work.passed, this.random);
      search.check = { run: new SearchRun(next), since: now };
      this.voice.check(sessionId, next);
    }
    const isOpen = work.done >= all && work.passed === RINGS_MS[spot.kind].length;
    if (isOpen) search.openedAt = now;
    this.state.boxes.set(spot.id, isOpen ? 100 : Math.min(99, Math.floor((work.done / all) * 100)));
  }

  /** The lid slams shut, which can be heard, and they have to get up. */
  private miss(sessionId: string, { spot }: Search): void {
    this.voice.slam(spot.id);
    this.stop(sessionId);
  }
}

function isInFront({ x, y, z }: PlayerState, spot: SearchSpot): boolean {
  const place = placeAtBox(spot);
  return Math.hypot(x - place.x, z - place.z) < REACH && Math.abs(y - place.y) < HEIGHT;
}
