import { type Deed, GUARDS_MS, NO_PARTS, type Parts, partsOf, REPAIR_MS, TOGETHER_MS } from "@night-shift/shared";
import type { MatchState, PlayerState } from "@night-shift/shared/net";

/** What everybody has done in a match. Nobody gets to know it before the end. `now` is always in milliseconds. */
export class Scores {
  private readonly done = new Map<string, Map<Deed, number>>();
  /** Milliseconds of every repair that somebody has done themselves, and those that they had a friend beside them, by their session id and the rack. */
  private readonly own = new Map<string, number>();
  private readonly beside = new Map<string, number>();
  /** When the ghost has chased somebody last. */
  private readonly chased = new Map<string, number>();
  private last = 0;

  constructor(private readonly state: MatchState) {}

  reset(): void {
    for (const all of [this.done, this.own, this.beside, this.chased]) all.clear();
  }

  /** `times` can also be a part of it. */
  earn(sessionId: string, deed: Deed, times = 1): void {
    const done = this.done.get(sessionId) ?? new Map<Deed, number>();
    this.done.set(sessionId, done.set(deed, (done.get(deed) ?? 0) + times));
  }

  /** The ghost has done something. There is only one. */
  ghostEarns(deed: Deed): void {
    for (const [id, { role }] of this.state.players) if (role === "ghost") this.earn(id, deed);
  }

  /** Somebody has brought a repair so many milliseconds further, or back if they are below 0. */
  worked(sessionId: string, rackId: string, milliseconds: number): void {
    const key = `${sessionId} ${rackId}`;
    const before = this.own.get(key) ?? 0;
    const after = Math.max(0, Math.min(REPAIR_MS, before + milliseconds));
    this.own.set(key, after);
    this.earn(sessionId, "repairs", (after - before) / REPAIR_MS);
  }

  /** Somebody has hit the ghost. */
  struck(sessionId: string, now: number): void {
    this.earn(sessionId, "strikes");
    if ([...this.chased].some(([id, at]) => id !== sessionId && now - at <= GUARDS_MS)) this.earn(sessionId, "guards");
  }

  /** Called on every tick, with the survivors whom the ghost sees. */
  update(seen: readonly PlayerState[], now: number): void {
    const passed = this.last ? now - this.last : 0;
    this.last = now;
    if (this.state.phase !== "playing") return;
    const players = [...this.state.players];
    this.chase(players, seen, passed, now);
    for (const [id, { repairing }] of players) {
      if (!repairing || this.state.racks.get(repairing)?.needs !== "repair" || !players.some(([other, player]) => other !== id && player.repairing === repairing)) continue;
      const key = `${id} ${repairing}`;
      const before = this.beside.get(key) ?? 0;
      this.beside.set(key, before + passed);
      if (before < TOGETHER_MS && before + passed >= TOGETHER_MS) this.earn(id, "together");
    }
  }

  partsOf(sessionId: string, { role }: PlayerState): Parts {
    const done = this.done.get(sessionId);
    return done ? partsOf(role, done) : NO_PARTS;
  }

  killsOf(sessionId: string): number {
    return this.done.get(sessionId)?.get("kills") ?? 0;
  }

  /** The nearest one runs, and everybody else has time. Nobody is chased while the ghost kills somebody, or once it falls. */
  private chase(players: readonly (readonly [string, PlayerState])[], seen: readonly PlayerState[], passed: number, now: number): void {
    const [ghostId, ghost] = players.find(([, { role }]) => role === "ghost") ?? [];
    if (!ghostId || !ghost || ghost.victim || ghost.health === 0) return;
    const far = ({ x, y, z }: PlayerState) => Math.hypot(x - ghost.x, y - ghost.y, z - ghost.z);
    const [nearest] = players.filter(([, player]) => seen.includes(player)).sort(([, a], [, b]) => far(a) - far(b));
    if (!nearest) return;
    this.chased.set(nearest[0], now);
    this.earn(nearest[0], "delays", passed / 1000);
    this.earn(ghostId, "chases", passed / 1000);
  }
}
