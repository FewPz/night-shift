import { SERVER_TICK_RATE } from "@night-shift/shared";

/** How much delayed input may be replayed at once after a network hiccup. */
const MAX_CREDIT = SERVER_TICK_RATE / 3;

/**
 * Every input moves a player by one fixed step, so a client sending inputs faster than real
 * time would move faster. A player earns one step per tick and may save up a few.
 */
export class InputBudget {
  private credit = 1;

  startTick(): void {
    this.credit = Math.min(this.credit + 1, MAX_CREDIT);
  }

  trySpend(): boolean {
    if (this.credit < 1) return false;
    this.credit -= 1;
    return true;
  }
}
