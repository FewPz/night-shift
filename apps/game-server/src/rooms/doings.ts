import { type Doing, DOING_MS } from "@night-shift/shared";
import type { MatchState } from "@night-shift/shared/net";

type What = Exclude<Doing, "">;

/** Whoever stands still until something is done, such as a meal, or a door out of the building. `now` is always in milliseconds. */
export class Doings {
  private readonly all = new Map<string, { what: What; until: number }>();

  constructor(
    private readonly state: MatchState,
    private readonly done: (sessionId: string, what: What) => void,
  ) {}

  /** Whoever asks has made sure that they can. `ms` is for those who are quicker than others. */
  begin(sessionId: string, what: What, now: number, ms: number = DOING_MS[what]): void {
    const player = this.state.players.get(sessionId);
    if (!player) return;
    player.doing = what;
    this.all.set(sessionId, { what, until: now + ms });
  }

  stop(sessionId: string): void {
    this.all.delete(sessionId);
    const player = this.state.players.get(sessionId);
    if (player) player.doing = "";
  }

  reset(): void {
    for (const sessionId of [...this.all.keys()]) this.stop(sessionId);
  }

  /** Called on every tick. */
  update(now: number): void {
    for (const [sessionId, { what, until }] of [...this.all]) {
      if (now < until) continue;
      this.stop(sessionId);
      this.done(sessionId, what);
    }
  }
}
