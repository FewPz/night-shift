import { MATCH_PLAYER_COUNT, PUBLIC_ROOM } from "@night-shift/shared";

/** Somebody in the line-up. */
export interface Waiting {
  readonly connected: boolean;
  readonly ready: boolean;
}

export interface Countdown {
  /** Seconds until whoever is not ready has to go, or 0 as long as too few are there. */
  left: number;
  begins: boolean;
  /** Who has to go now. */
  late: string[];
}

/** Decides when the match of a public room begins, and for whom it does not wait. All times are milliseconds. */
export class Gathering {
  /** When everybody sees the line-up, or is taken to see it. That is still to come while their page loads. */
  private readonly arrivals = new Map<string, number>();
  /** When the time to get ready is up, or 0 as long as too few are there. */
  private until = 0;

  /** Somebody has joined, or is about to come back from a match: their page shows something else first. */
  expect(id: string, now: number): void {
    this.arrivals.set(id, now + PUBLIC_ROOM.loads);
  }

  arrive(id: string, now: number): void {
    const arrival = this.arrivals.get(id);
    if (arrival !== undefined) this.arrivals.set(id, Math.min(arrival, now));
  }

  forget(id: string): void {
    this.arrivals.delete(id);
  }

  /** Called on every tick before a match. */
  update(players: readonly (readonly [id: string, player: Waiting])[], now: number): Countdown {
    const here = players.filter(([, { connected }]) => connected);
    if (here.length >= PUBLIC_ROOM.least && here.every(([, { ready }]) => ready)) {
      this.until = 0;
      return { left: 0, begins: true, late: [] };
    }
    const arrivals = here.map(([id]) => this.arrivals.get(id) ?? now);
    const inside = arrivals.filter((at) => at <= now).length;
    if (inside < PUBLIC_ROOM.least) {
      this.until = 0;
      return { left: 0, begins: false, late: [] };
    }
    this.until ||= now + PUBLIC_ROOM.waits;
    if (inside === MATCH_PLAYER_COUNT) this.until = Math.min(this.until, now + PUBLIC_ROOM.waitsFull);
    // Whoever has only just come needs a moment as well, and as long as a page still loads the clock stops before that.
    this.until = Math.max(this.until, ...arrivals.map((at) => Math.min(at, now) + PUBLIC_ROOM.waitsFull));
    const left = Math.ceil((this.until - now) / 1000);
    return left > 0 ? { left, begins: false, late: [] } : { left: 0, begins: false, late: players.filter(([, { ready }]) => !ready).map(([id]) => id) };
  }
}
