import { SERVER_TICK_RATE } from "@night-shift/shared";

/** How much delayed input may be replayed at once after a network hiccup. */
const MAX_CREDIT = SERVER_TICK_RATE / 3;

/**
 * Every input moves a player by one fixed step, so a client sending inputs faster than real
 * time would move faster. A player earns one step for the time of each and may save up a few.
 * Time counts, and not ticks: the server leaves some out after a hitch of its own, and the steps
 * that came meanwhile would wait for the rest of the match, with everything that has to come after them.
 */
export class InputBudget {
  private credit = 1;
  private last: number | undefined;

  /** `now` is in milliseconds. Several ticks can have the same. */
  startTick(now: number): void {
    const earned = this.last === undefined ? 1 : ((now - this.last) * SERVER_TICK_RATE) / 1000;
    this.last = now;
    this.credit = Math.min(this.credit + earned, Math.max(MAX_CREDIT, earned));
  }

  trySpend(): boolean {
    if (this.credit < 1) return false;
    this.credit -= 1;
    return true;
  }
}
