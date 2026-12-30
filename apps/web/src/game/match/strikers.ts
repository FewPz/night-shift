import { type Item, isWeapon, WEAPONS } from "@night-shift/shared";

/** A blow that somebody has aimed at the ghost is seen on it so many milliseconds earlier or later than planned, because news come in steps. */
const [EARLY, LATE] = [90, 320];

/** Everybody who strikes at the ghost. The server says who uses what, and a moment later only that the ghost has lost health. */
export class Strikers {
  private blows: { by: string; hitsAt: number }[] = [];

  /** Somebody uses an item. `now` is in milliseconds. */
  uses(by: string, item: Item, now: number): void {
    if (isWeapon(item)) this.blows.push({ by, hitsAt: now + WEAPONS[item].hits });
  }

  /** Who has just hit the ghost, or nobody when it was something on the floor. */
  whoHits(now: number): string | undefined {
    this.blows = this.blows.filter(({ hitsAt }) => now - hitsAt < LATE);
    // Whoever struck first is the first one who hits.
    const at = this.blows.reduce((best, { hitsAt }, i) => (now - hitsAt > -EARLY && (best < 0 || hitsAt < this.blows[best]!.hitsAt) ? i : best), -1);
    return at < 0 ? undefined : this.blows.splice(at, 1)[0]!.by;
  }
}
