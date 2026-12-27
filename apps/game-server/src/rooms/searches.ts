import {
  drawCheck,
  FIRST_WAIT_MS,
  isSearchKey,
  NEXT_WAIT_MS,
  type SearchCheck,
  SearchRun,
} from "@night-shift/shared";
import { IT_BUILDING, type SearchSpot } from "@night-shift/shared/map";
import type { MatchState, PlayerState } from "@night-shift/shared/net";

/** Metres from the middle of a box from which it can be searched. The page leads the player much closer. */
const REACH = 1.6;
const HEIGHT = 1;
/** So much delay is believed. It covers slow connections, and is too little to make a game of skill easy. */
const MOST_DELAY_MS = 350;
/** Two clocks never run quite the same. */
const EARLY_MS = 40;
/** Whoever opened a box looks into it for so long. */
const LOOK_MS = 900;

const SPOTS = new Map(IT_BUILDING.data.boxes.map((spot) => [spot.id, spot]));

interface Search {
  run: SearchRun;
  /** When its check was sent. */
  since: number;
  openedAt?: number;
}

/** What the players have to be told. */
interface Voice {
  check(sessionId: string, check: SearchCheck): void;
  slam(boxId: string): void;
}

/** Everybody who kneels at a box. `now` is always in milliseconds. */
export class Searches {
  private readonly all = new Map<string, Search>();

  constructor(
    private readonly state: MatchState,
    private readonly voice: Voice,
    private readonly random: () => number = Math.random,
  ) {}

  begin(sessionId: string, boxId: unknown, now: number): void {
    const player = this.state.players.get(sessionId);
    const spot = typeof boxId === "string" ? SPOTS.get(boxId) : undefined;
    if (!player || !spot || player.role !== "survivor" || player.searching) return;
    if (this.state.openBoxes.has(spot.id) || !isInFront(player, spot)) return;
    if ([...this.state.players.values()].some(({ searching }) => searching === spot.id)) return;
    player.searching = spot.id;
    this.check(sessionId, player, 0, FIRST_WAIT_MS, now);
  }

  /** `press` comes from a client and can be anything. */
  press(sessionId: string, press: unknown, now: number): void {
    const search = this.all.get(sessionId);
    const player = this.state.players.get(sessionId);
    const { key, at } = (press ?? {}) as { key?: unknown; at?: unknown };
    if (!search || !player || !isSearchKey(key) || typeof at !== "number" || !Number.isFinite(at)) return;
    const passed = now - search.since;
    const result = search.run.press(key, Math.max(passed - MOST_DELAY_MS, Math.min(passed + EARLY_MS, at)));
    if (result === "miss") this.miss(sessionId, player, search, now);
    if (result !== "hit") return;
    player.searchHits = search.run.allHits;
    if (!search.run.done) return;
    this.state.openBoxes.add(player.searching);
    search.openedAt = now;
  }

  /** Lets somebody stand up again. */
  stop(sessionId: string): void {
    this.all.delete(sessionId);
    const player = this.state.players.get(sessionId);
    if (!player) return;
    player.searching = "";
    player.searchHits = 0;
  }

  /** Called on every tick, because a mark can also be missed without a press. */
  update(now: number): void {
    for (const [sessionId, search] of this.all) {
      const player = this.state.players.get(sessionId);
      if (!player || (search.openedAt !== undefined && now - search.openedAt > LOOK_MS)) this.stop(sessionId);
      else if (search.run.isLate(now - search.since - MOST_DELAY_MS)) this.miss(sessionId, player, search, now);
    }
  }

  /** The lid slams shut, which can be heard, and the round begins again. */
  private miss(sessionId: string, player: PlayerState, { run }: Search, now: number): void {
    this.voice.slam(player.searching);
    this.check(sessionId, player, run.round, NEXT_WAIT_MS, now);
  }

  private check(sessionId: string, player: PlayerState, round: number, wait: number, now: number): void {
    const run = new SearchRun(drawCheck(round, wait, this.random));
    this.all.set(sessionId, { run, since: now });
    player.searchHits = run.allHits;
    this.voice.check(sessionId, run.check);
  }
}

/** Boxes stand with their backs to a wall, so nobody in front of one can be in another room. */
function isInFront({ x, y, z }: PlayerState, { at, turn }: SearchSpot): boolean {
  const angle = (turn * Math.PI) / 180;
  const [awayX, awayZ] = [x - at[0], z - at[2]];
  const ahead = awayX * Math.sin(angle) + awayZ * Math.cos(angle);
  return ahead > 0 && Math.hypot(awayX, awayZ) < REACH && Math.abs(y - at[1]) < HEIGHT;
}
