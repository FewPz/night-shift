import { COFFEE, FIREWALL, FULL_HEALTH, isWeapon, NOODLES, TRAP, type Weapon, WEAPONS } from "@night-shift/shared";
import type { Vec3 } from "@night-shift/shared/movement";
import { canUse, FireState, isHeld, type ItemUse, type MatchState, type PlayerState, TrapState, type UseWish } from "@night-shift/shared/net";

/** What items need from the rest of the match. */
interface Surroundings {
  /** Lets everybody see that somebody uses one. */
  show(use: ItemUse): void;
  /** Strikes at the ghost, and returns whether that hit it. `delay` can be anything. */
  strike(sessionId: string, weapon: Weapon, yaw: number, delay: unknown, now: number): boolean;
  hurt(damage: number, stuns: number, now: number): void;
  /** Somebody begins to eat. */
  eat(sessionId: string, now: number): void;
  /** How many metres are free from a point on, in this direction and at most so many. */
  reach(from: Vec3, way: Vec3, most: number): number;
}

interface Blow {
  by: string;
  weapon: Weapon;
  yaw: number;
  delay: unknown;
  hitsAt: number;
}

/** Metres over the floor where it is measured how much room there is. */
const CHEST = 1;
/** Metres in front of themselves where somebody puts something down. The ghost cannot be as near as that. */
const AHEAD = 0.5;
const EFFECTS = ["blurred", "blocked", "exposed"] as const;

/** What comes of the items that somebody uses. `now` is always in milliseconds. */
export class Items {
  private blows: Blow[] = [];
  /** When each trap catches the ghost, and when each fire goes out. */
  private readonly armedAt = new Map<string, number>();
  private readonly outAt = new Map<string, number>();
  /** Until when each effect on the ghost lasts. */
  private readonly until = { blurred: 0, blocked: 0, exposed: 0 };
  private count = 0;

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
    if (item === "") return;
    this.around.show({ by: sessionId, item, yaw });
    // It is gone once somebody has eaten it.
    if (item === "noodles") return this.around.eat(sessionId, now);
    player.item = "";
    if (isWeapon(item)) this.blows.push({ by: sessionId, weapon: WEAPONS[item], yaw, delay, hitsAt: now + WEAPONS[item].hits });
    else if (item === "trap") this.layTrap(this.inFrontOf(player, yaw), now);
    else if (item === "firewall") this.light(this.inFrontOf(player, yaw), yaw, now);
    else {
      player.stamina = Math.min(1, player.stamina + COFFEE.stamina);
      player.haste = COFFEE.hastens;
      player.slow = 0;
    }
  }

  /** Somebody has eaten. */
  feed(sessionId: string): void {
    const player = this.state.players.get(sessionId);
    if (player?.item !== "noodles") return;
    player.item = "";
    player.health = Math.min(FULL_HEALTH[player.role], player.health + NOODLES.health);
  }

  reset(): void {
    this.blows = [];
    this.armedAt.clear();
    this.outAt.clear();
    this.state.traps.clear();
    this.state.fires.clear();
    for (const effect of EFFECTS) this.until[effect] = 0;
    for (const player of this.state.players.values()) for (const effect of EFFECTS) player[effect] = false;
  }

  /** Called on every tick, after everybody has moved. */
  update(now: number): void {
    const due = this.blows.filter(({ hitsAt }) => now >= hitsAt);
    this.blows = this.blows.filter(({ hitsAt }) => now < hitsAt);
    for (const { by, weapon, yaw, delay } of due) this.land(by, weapon, yaw, delay, now);
    for (const [id, at] of this.outAt) {
      if (now < at) continue;
      this.outAt.delete(id);
      this.state.fires.delete(id);
    }
    const ghost = [...this.state.players.values()].find(({ role }) => role === "ghost");
    if (!ghost) return;
    this.spring(ghost, now);
    for (const effect of EFFECTS) ghost[effect] = now < this.until[effect];
  }

  private land(by: string, weapon: Weapon, yaw: number, delay: unknown, now: number): void {
    // Whoever was struck down in the meantime does not strike any more.
    if (this.state.players.get(by)?.life !== "up" || !this.around.strike(by, weapon, yaw, delay, now)) return;
    this.affect("blurred", weapon.blurs, now);
    this.affect("blocked", weapon.blocks, now);
  }

  private affect(effect: (typeof EFFECTS)[number], seconds = 0, now: number): void {
    this.until[effect] = Math.max(this.until[effect], now + seconds * 1000);
  }

  /** A place on the floor right in front of somebody, or less far away if there is a wall. */
  private inFrontOf({ x, y, z }: PlayerState, yaw: number): Vec3 {
    const [chest, way, room] = [y + CHEST, { x: -Math.sin(yaw), y: 0, z: -Math.cos(yaw) }, FIREWALL.thick / 2];
    const far = Math.max(0, this.around.reach({ x, y: chest, z }, way, AHEAD + room) - room);
    const at = { x: x + way.x * far, y: chest, z: z + way.z * far };
    // They can stand on stairs.
    return { ...at, y: chest - this.around.reach(at, { x: 0, y: -1, z: 0 }, 2 * CHEST) };
  }

  private layTrap({ x, y, z }: Vec3, now: number): void {
    const id = `trap ${++this.count}`;
    this.state.traps.set(id, Object.assign(new TrapState(), { x, y, z }));
    this.armedAt.set(id, now + TRAP.arms);
  }

  /** Whether the ghost has stepped into a trap. */
  private spring(ghost: PlayerState, now: number): void {
    if (this.state.phase !== "playing" || isHeld(this.state, ghost)) return;
    for (const [id, { x, y, z }] of [...this.state.traps]) {
      if (now < this.armedAt.get(id)! || Math.hypot(ghost.x - x, ghost.z - z) > TRAP.reach || Math.abs(ghost.y - y) > TRAP.height) continue;
      this.state.traps.delete(id);
      this.armedAt.delete(id);
      this.around.hurt(TRAP.damage, TRAP.stuns, now);
      this.affect("exposed", TRAP.shows, now);
    }
  }

  /** The fire reaches from wall to wall, if they are near enough. */
  private light({ x, y, z }: Vec3, yaw: number, now: number): void {
    const [alongX, alongZ] = [Math.cos(yaw), -Math.sin(yaw)];
    const free = (side: number) => this.around.reach({ x, y: y + CHEST, z }, { x: alongX * side, y: 0, z: alongZ * side }, FIREWALL.half);
    const [right, left] = [free(1), free(-1)];
    const middle = (right - left) / 2;
    const id = `fire ${++this.count}`;
    this.state.fires.set(id, Object.assign(new FireState(), { x: x + alongX * middle, y, z: z + alongZ * middle, alongX, alongZ, half: (right + left) / 2 }));
    this.outAt.set(id, now + FIREWALL.lasts);
  }
}
