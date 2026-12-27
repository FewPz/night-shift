// How sharp the picture may be so that the game stays fluent. Only decides, and knows nothing of any graphics card.

/** Longest time between two pictures, on average, that still feels fluent. Screens that show 50 a second pass. */
const FLUENT = 20.5;
/** What the graphics card may need for a picture, in milliseconds, to have some to spare at 60 a second. */
const BUDGET = 13.5;
/** Fewer pixels than this share, across and down, would be too blurry to play. */
export const LEAST = 0.5;
/** Pictures and seconds that one decision is based on. Whoever is really slow does not have to wait for so many. */
const PICTURES = 30;
const SECONDS = 1.2;
const PATIENCE = 2.5;
/** Pictures after a change that say nothing, because memory for the new size is made first. */
const SETTLE = 8;
/** Seconds of quiet before a sharper picture is tried, and before one that was too slow is tried again. */
const CALM = 5;
const FORGIVEN = 90;

/** Longer pauses come from loading, or from a tab that nobody looked at. */
const PAUSE = 250;

const steps = (share: number) => Math.round(Math.min(1, Math.max(LEAST, share)) * 20) / 20;

export class Pace {
  /** Share of the full resolution, across and down. */
  share: number;
  private times: number[] = [];
  private costs: number[] = [];
  private last = 0;
  private skip = SETTLE;
  private calm = 0;
  /** What was too slow, and how many seconds ago. */
  private failed = { share: Number.POSITIVE_INFINITY, ago: 0 };

  constructor(share = 1) {
    this.share = steps(share);
  }

  /** What the graphics card needed for one picture, where the browser tells. Comes some pictures late. */
  cost(ms: number): void {
    if (this.skip === 0) this.costs.push(ms);
  }

  /** Called for every picture with the time since the last one. Says whether the share has changed. */
  picture(ms: number): boolean {
    const paused = ms > PAUSE && this.last <= PAUSE;
    this.last = ms;
    if (paused) return this.start();
    if (this.skip > 0) {
      this.skip--;
      return false;
    }
    this.times.push(ms);
    const passed = this.times.reduce((sum, time) => sum + time, 0);
    if ((this.times.length < PICTURES || passed < SECONDS * 1000) && passed < PATIENCE * 1000) return false;
    const usual = passed / this.times.length;
    const cost = this.costs.length > 1 ? this.costs.sort((a, b) => a - b)[this.costs.length >> 1]! : undefined;
    this.times = [];
    this.costs = [];
    this.failed.ago += passed / 1000;
    this.calm += passed / 1000;
    return usual > FLUENT ? this.slower(usual, cost) : this.sharper(cost);
  }

  private slower(usual: number, cost: number | undefined): boolean {
    this.calm = 0;
    // Fewer pixels are of no use to a processor that cannot keep up.
    if (cost !== undefined && cost < BUDGET) return false;
    this.failed = { share: this.share, ago: 0 };
    return this.change(this.share * Math.max(0.65, Math.sqrt(BUDGET / (cost ?? usual * 0.8))));
  }

  private sharper(cost: number | undefined): boolean {
    if (this.calm < CALM) return false;
    const next = steps(this.share + 0.1);
    if (next >= this.failed.share && this.failed.ago < FORGIVEN) return false;
    // Chips that have little to do run slowly, so what they need says little about what they could do.
    if (cost !== undefined && cost * (next / this.share) ** 2 > BUDGET && this.calm < CALM * 4) return false;
    return this.change(next);
  }

  private change(share: number): boolean {
    const next = steps(share);
    const changed = next !== this.share;
    this.share = next;
    this.start();
    return changed;
  }

  private start(): false {
    this.skip = SETTLE;
    this.times = [];
    this.costs = [];
    this.calm = 0;
    return false;
  }
}
