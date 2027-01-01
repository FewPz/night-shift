import { type Barrier, COFFEE, type Doing, type Fire, FIRE_STOPS, FIREWALL, FULL_HEALTH, isBarrier, isWeapon, NOODLES, type Thrown, TRAP, type Weapon, WEAPONS } from "@night-shift/shared";
import { type Gate, gateAt, GATES } from "@night-shift/shared/map";
import { canUse, FireState, isGateFree, isHeld, type ItemUse, type MatchState, type PlayerState, type UseWish } from "@night-shift/shared/net";

/** What items need from the rest of the match. */
interface Surroundings {
  /** Lets everybody see that somebody uses one. */
  show(use: ItemUse): void;
  /** Strikes at the ghost, and returns whether that hit it. `delay` can be anything. */
  strike(sessionId: string, weapon: Weapon, yaw: number, delay: unknown, now: number): boolean;
  hurt(damage: number, stuns: number, now: number): void;
  /** Somebody begins with something that takes a while. `feed` or `putUp` is called afterwards, unless something came in between. */
  begin(sessionId: string, what: Extract<Doing, "eats" | "ties" | "lights">, now: number): void;
  /** Somebody has done something that is worth a score, see `SCORES`. */
  earn(sessionId: string, deed: "traps" | "fires"): void;
}

interface Blow {
  by: string;
  weapon: Thrown;
  yaw: number;
  delay: unknown;
  hitsAt: number;
}

const EFFECTS = ["blurred", "blocked", "exposed"] as const;

/** What comes of the items that somebody uses. `now` is always in milliseconds. */
export class Items {
  private blows: Blow[] = [];
  /** When each cable falls down, and when each fire goes out, by the ids of their gates. */
  private readonly endsAt = { traps: new Map<string, number>(), fires: new Map<string, number>() };
  /** Who has put them up, as long as that has not earned them anything. */
  private readonly owners = { traps: new Map<string, string>(), fires: new Map<string, string>() };
  /** Until when each effect on the ghost lasts. */
  private readonly until = { blurred: 0, blocked: 0, exposed: 0 };
  /** When everybody who has struck can do so again, by their session id. */
  private readonly restsUntil = new Map<string, number>();

  constructor(
    private readonly state: MatchState,
    private readonly around: Surroundings,
  ) {}

  /** `wish` comes from a client and can be anything. */
  use(sessionId: string, wish: unknown, now: number): void {
    const player = this.state.players.get(sessionId);
    const { yaw, delay } = (wish ?? {}) as Partial<Record<keyof UseWish, unknown>>;
    if (!player || typeof yaw !== "number" || !Number.isFinite(yaw) || !canUse(this.state, player)) return;
    const { item } = player;
    if (item === "" || (isBarrier(item) && !this.gateFor(sessionId, player))) return;
    this.around.show({ by: sessionId, item, yaw });
    // It is gone once somebody has eaten it, or put it up.
    if (item === "noodles" || isBarrier(item)) return this.around.begin(sessionId, item === "noodles" ? "eats" : item === "trap" ? "ties" : "lights", now);
    if (isWeapon(item)) {
      const { hits, rests, lasts } = WEAPONS[item];
      this.blows.push({ by: sessionId, weapon: item, yaw, delay, hitsAt: now + hits });
      this.restsUntil.set(sessionId, now + rests * 1000);
      player.rest = rests;
      if (!lasts) this.wear(player);
      return;
    }
    this.wear(player);
    player.stamina = Math.min(1, player.stamina + COFFEE.stamina);
    player.haste = COFFEE.hastens;
    player.slow = 0;
  }

  /** Somebody has eaten. */
  feed(sessionId: string): void {
    const player = this.state.players.get(sessionId);
    if (player?.item !== "noodles") return;
    this.wear(player);
    player.health = Math.min(FULL_HEALTH[player.role], player.health + NOODLES.health);
  }

  /** Somebody has put a cable or a fire up at the gate where they stand. If somebody else was faster, they keep it. */
  putUp(sessionId: string, item: Barrier, now: number): void {
    const player = this.state.players.get(sessionId);
    const gate = player?.item === item ? this.gateFor(sessionId, player) : undefined;
    if (!player || !gate) return;
    this.wear(player);
    const { id, x, y, z, alongX, half } = gate;
    const [kind, { lasts }] = item === "trap" ? (["traps", TRAP] as const) : (["fires", FIREWALL] as const);
    this.state[kind].set(id, Object.assign(new FireState(), { x, y, z, alongX: Number(alongX), alongZ: Number(!alongX), half }));
    this.endsAt[kind].set(id, now + lasts);
    this.owners[kind].set(id, sessionId);
  }

  /** The gate that somebody stands at, if it is free. */
  private gateFor(sessionId: string, player: PlayerState): Gate | undefined {
    const gate = gateAt(GATES, player);
    return gate && isGateFree(this.state, gate, sessionId) ? gate : undefined;
  }

  /** One use less is left of what somebody carries, and nothing after the last one. */
  private wear(player: PlayerState): void {
    player.left = Math.max(0, player.left - 1);
    if (player.left === 0) player.item = "";
  }

  reset(): void {
    this.blows = [];
    this.restsUntil.clear();
    for (const kind of ["traps", "fires"] as const) {
      this.endsAt[kind].clear();
      this.owners[kind].clear();
      this.state[kind].clear();
    }
    for (const effect of EFFECTS) this.until[effect] = 0;
    for (const player of this.state.players.values()) {
      player.rest = 0;
      for (const effect of EFFECTS) player[effect] = false;
    }
  }

  /** Called on every tick, after everybody has moved. */
  update(now: number): void {
    const due = this.blows.filter(({ hitsAt }) => now >= hitsAt);
    this.blows = this.blows.filter(({ hitsAt }) => now < hitsAt);
    for (const { by, weapon, yaw, delay } of due) this.land(by, weapon, yaw, delay, now);
    for (const [id, at] of this.restsUntil) {
      const player = this.state.players.get(id);
      if (player) player.rest = Math.max(0, Math.ceil((at - now) / 1000));
      if (now >= at) this.restsUntil.delete(id);
    }
    for (const kind of ["traps", "fires"] as const) for (const [id, at] of this.endsAt[kind]) if (now >= at) this.takeDown(kind, id);
    const ghost = [...this.state.players.values()].find(({ role }) => role === "ghost");
    if (!ghost) return;
    this.spring(ghost, now);
    for (const effect of EFFECTS) ghost[effect] = now < this.until[effect];
  }

  private land(by: string, thrown: Thrown, yaw: number, delay: unknown, now: number): void {
    const [player, weapon]: [PlayerState | undefined, Weapon] = [this.state.players.get(by), WEAPONS[thrown]];
    // Whoever was struck down in the meantime does not strike any more, and neither does who has laid down what they strike with.
    if (player?.life !== "up" || (weapon.lasts && player.item !== thrown) || !this.around.strike(by, weapon, yaw, delay, now)) return;
    if (weapon.lasts) this.wear(player);
    this.affect("blurred", weapon.blurs, now);
    this.affect("blocked", weapon.blocks, now);
  }

  private affect(effect: (typeof EFFECTS)[number], seconds = 0, now: number): void {
    this.until[effect] = Math.max(this.until[effect], now + seconds * 1000);
  }

  private takeDown(kind: "traps" | "fires", id: string): void {
    this.endsAt[kind].delete(id);
    this.owners[kind].delete(id);
    this.state[kind].delete(id);
  }

  /** Whoever has put that up gets something for it, once. */
  private pay(kind: "traps" | "fires", id: string): void {
    const owner = this.owners[kind].get(id);
    if (owner) this.around.earn(owner, kind);
    this.owners[kind].delete(id);
  }

  /** Whether the ghost has walked into a cable, or stands before a fire. */
  private spring(ghost: PlayerState, now: number): void {
    if (isHeld(this.state, ghost)) return;
    for (const [id, fire] of this.state.fires) if (isWithin(FIRE_STOPS, fire, ghost)) this.pay("fires", id);
    for (const [id, trap] of [...this.state.traps]) {
      if (!isWithin(TRAP.reach, trap, ghost)) continue;
      this.pay("traps", id);
      this.takeDown("traps", id);
      this.around.hurt(TRAP.damage, TRAP.stuns, now);
      this.affect("exposed", TRAP.shows, now);
    }
  }
}

/** Whether somebody is so many metres from what fills a doorway, on either side of it. */
function isWithin(reach: number, { x, y, z, alongX, alongZ, half }: Fire, at: PlayerState): boolean {
  const [offX, offZ] = [at.x - x, at.z - z];
  return Math.abs(offZ * alongX - offX * alongZ) <= reach && Math.abs(offX * alongX + offZ * alongZ) <= half && Math.abs(at.y - y) <= 1;
}
