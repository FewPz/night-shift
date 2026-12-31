interface Wish {
  /** How many steps of the player have to be behind them first. */
  after: number;
  does: () => void;
}

/**
 * Lets what somebody wants wait for the steps that they took before. Steps wait for the next ticks, and many of them do when
 * the net has held them back, but a message comes at once: whoever has just got to a friend would still be far away from them.
 */
export class InTurn {
  private wishes: Wish[] = [];

  /** `taken` is how many steps are behind them, and `waiting` how many still wait. */
  add(taken: number, waiting: number, does: () => void): void {
    if (waiting === 0 && this.wishes.length === 0) does();
    else this.wishes.push({ after: taken + waiting, does });
  }

  /** Called after every step, and in every tick. */
  goOn(taken: number, waiting: number): void {
    while (this.wishes[0] && (waiting === 0 || taken >= this.wishes[0].after)) this.wishes.shift()!.does();
  }

  forget(): void {
    this.wishes = [];
  }
}
