/** Below this, a recording is silent, and it is cut where that lasts for so many seconds. A little of the silence is kept on both sides. */
const [SILENT, PAUSE, KEPT] = [0.004, 0.2, 0.004];

/** The takes of a sound that one file has one after another. Every browser adds another little silence when it unpacks a file, and this takes it away. */
export function takesOf(recording: Float32Array, rate: number): Float32Array<ArrayBuffer>[] {
  const takes: Float32Array<ArrayBuffer>[] = [];
  let [first, last] = [-1, -1];
  for (let i = 0; i <= recording.length; i++) {
    if (Math.abs(recording[i] ?? 0) > SILENT) {
      if (first < 0) first = i;
      last = i;
    } else if (first >= 0 && (i === recording.length || i - last > PAUSE * rate)) {
      takes.push(new Float32Array(recording.slice(Math.max(0, first - KEPT * rate), last + KEPT * rate)));
      first = -1;
    }
  }
  return takes;
}

/** How much is left of a sound so many metres away, from 1 beside it to 0 where it ends. A little more than in the open, because walls send it back. */
export function leftAt(distance: number, reach: number): number {
  const share = Math.min(1, distance / Math.max(reach, 0.01));
  return Math.max(1, distance) ** -0.75 * (1 - share * share);
}

/**
 * Which one of the sounds that play now gives way to another one, if there is room for `most`: nobody as long as there is room, or the
 * faintest one. The new one has to be louder than that, or it is not heard itself.
 */
export function givesWay<T extends { loud: number }>(playing: Iterable<T>, loud: number, most: number): T | "room" | "none" {
  const all = [...playing];
  if (all.length < most) return "room";
  const faintest = all.reduce((least, one) => (one.loud < least.loud ? one : least));
  return faintest.loud < loud ? faintest : "none";
}

type Place = { x: number; y: number; z: number };
/** Whatever is told again so soon and so near is the same. */
const [SOON, NEAR] = [0.05, 1.5];
/** A box that is slammed is told by the page of whoever does it, by the server and by its lid, one after another. */
const SLAMS: ReadonlySet<string> = new Set(["slam", "lid-shut"]);
const SLAM_LASTS = 1.2;

/** Remembers what was heard, so that nothing is heard twice because two of them tell it. */
export class Told {
  private last: (Place & { what: string; until: number })[] = [];

  /** Whether that is new. */
  isNew(what: string, { x, y, z }: Place, now: number): boolean {
    this.last = this.last.filter(({ until }) => until > now);
    const is = SLAMS.has(what) ? "slam" : what;
    if (this.last.some((one) => one.what === is && Math.hypot(one.x - x, one.y - y, one.z - z) < NEAR)) return false;
    // A lid that only falls shut may do so again.
    this.last.push({ x, y, z, what: is, until: now + (what === "slam" ? SLAM_LASTS : SOON) });
    return true;
  }
}
