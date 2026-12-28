import {
  ATTACK,
  BLEED_OUT_MS,
  CABLES,
  canReach,
  damageTo,
  FULL_HEALTH,
  isBehindFire,
  isInBlow,
  isInCables,
  isInSight,
  MOST_ATTACK_DELAY_MS,
  REVIVE,
  type Role,
  STUN_REST_MS,
  type Weapon,
} from "@night-shift/shared";
import { throwSpeed, type Vec3 } from "@night-shift/shared/movement";
import { isBusy, isHeld, type MatchState, type PlayerState, runningRacks } from "@night-shift/shared/net";

/** What a fight needs from the rest of the match. */
interface Surroundings {
  /** Whether nothing solid is between two points. */
  isOpen(from: Vec3, to: Vec3): boolean;
  /** The same for looking, which glass does not stop. */
  isVisible(from: Vec3, to: Vec3): boolean;
  /** Somebody was hit, and lets go of whatever they were doing. */
  interrupt(sessionId: string): void;
  /** Nobody can save them any more. */
  bury(sessionId: string): void;
}

/** Where a blow starts, where it hits, and where the ghost has its eyes, in metres above the feet. */
const [SHOULDER, CHEST, EYES] = [1.35, 0.95, 1.6];

/** Where everybody was at one moment. */
interface Moment {
  at: number;
  places: Map<string, Vec3>;
}

interface Help {
  target: string;
  /** Milliseconds. */
  done: number;
}

/** Blows, health, and everybody who lies on the floor. `now` is always in milliseconds. */
export class Fights {
  /** The blow that is on its way, and when the next one may begin. */
  private blow: { by: string; hitsAt: number; delay: number } | undefined;
  private nextBlow = 0;
  private stunRestsUntil = 0;
  /** The last moments, oldest first, to judge a blow by what the ghost saw. */
  private moments: Moment[] = [];
  private readonly helps = new Map<string, Help>();
  /** How many milliseconds everybody on the floor has left. */
  private readonly bleeding = new Map<string, number>();
  private last = 0;

  constructor(
    private readonly state: MatchState,
    private readonly around: Surroundings,
  ) {}

  /** Everybody gets up with full health, for a new match or after one. */
  reset(): void {
    this.blow = undefined;
    this.nextBlow = this.stunRestsUntil = 0;
    this.moments = [];
    this.helps.clear();
    this.bleeding.clear();
    for (const player of this.state.players.values()) {
      player.life = "up";
      player.health = FULL_HEALTH[player.role];
      player.helping = "";
      player.helped = 0;
      player.stamina = 1;
      player.slow = player.stun = player.haste = player.seek = 0;
      player.sees = false;
    }
  }

  /** `delay` comes from a client and can be anything. */
  attack(sessionId: string, delay: unknown, now: number): void {
    const ghost = this.state.players.get(sessionId);
    if (ghost?.role !== "ghost" || this.state.phase !== "playing") return;
    if (now < this.nextBlow || ghost.stun > 0 || isHeld(this.state, ghost)) return;
    this.blow = { by: sessionId, hitsAt: now + ATTACK.hits, delay: believed(delay) };
    this.nextBlow = now + ATTACK.pause;
    ghost.blows = (ghost.blows + 1) % 256;
  }

  /** Pulls whoever the cables of a ghost hit first. Returns who that is, and where they were. `delay` can be anything. */
  catch(ghost: PlayerState, yaw: number, delay: unknown, now: number): { id: string; at: Vec3 } | undefined {
    const from = { x: ghost.x, y: ghost.y, z: ghost.z, yaw };
    const hit = this.firstHit(ghost, "survivor", now - believed(delay), (at) => isInCables(from, at));
    if (!hit) return undefined;
    const player = this.state.players.get(hit.id)!;
    this.letGo(hit.id);
    const [x, z] = [ghost.x - player.x, ghost.z - player.z];
    const far = Math.hypot(x, z);
    const speed = throwSpeed(Math.max(0, Math.min(CABLES.pulls, far - CABLES.leaves))) / Math.max(far, 0.01);
    [player.vx, player.vz] = [x * speed, z * speed];
    player.stun = CABLES.holds;
    player.slow = CABLES.holds + CABLES.slow;
    return hit;
  }

  /** Whether a ghost that looks there sees a survivor. */
  sees(ghost: PlayerState, view: number): boolean {
    if (this.state.phase !== "playing" || isHeld(this.state, ghost)) return false;
    const { x, y, z } = ghost;
    return [...this.state.players.values()].some(
      (other) =>
        other.role === "survivor" && other.life === "up" && isInSight({ x, y, z, yaw: view }, other) &&
        this.around.isVisible({ x, y: y + EYES, z }, { x: other.x, y: other.y + CHEST, z: other.z }),
    );
  }

  /** A survivor strikes at the ghost. Returns whether it was hit. `delay` comes from a client and can be anything. */
  strike(sessionId: string, weapon: Weapon, yaw: number, delay: unknown, now: number): boolean {
    const player = this.state.players.get(sessionId);
    if (!player || this.state.phase !== "playing") return false;
    const from = { x: player.x, y: player.y, z: player.z, yaw };
    if (!this.firstHit(player, "ghost", now - believed(delay), (at) => isInBlow(from, at, weapon))) return false;
    this.hurtGhost(weapon.damage, weapon.stuns ?? 0, now);
    return true;
  }

  /** The more servers run, the more it hurts. A stun is for so many seconds. */
  hurtGhost(damage: number, stuns: number, now: number): void {
    const [id, ghost] = [...this.state.players].find(([, { role }]) => role === "ghost") ?? [];
    if (!id || !ghost) return;
    ghost.health = Math.max(0, ghost.health - damageTo(damage, runningRacks(this.state)));
    if (stuns > 0) this.stun(id, stuns, now);
  }

  /** Returns whether it worked. The ghost cannot be stunned again until it had time to recover. */
  stun(sessionId: string, seconds: number, now: number): boolean {
    const ghost = this.state.players.get(sessionId);
    if (ghost?.role !== "ghost" || this.state.phase !== "playing" || now < this.stunRestsUntil) return false;
    ghost.stun = seconds;
    this.blow = undefined;
    this.stunRestsUntil = now + seconds * 1000 + STUN_REST_MS;
    return true;
  }

  help(sessionId: string, targetId: unknown): void {
    const helper = this.state.players.get(sessionId);
    const target = typeof targetId === "string" ? this.state.players.get(targetId) : undefined;
    if (!helper || !target || typeof targetId !== "string" || this.state.phase !== "playing") return;
    if (helper.role !== "survivor" || helper.life !== "up" || isBusy(helper)) return;
    if (target.life !== "down" || !canReach(helper, target)) return;
    if ([...this.helps.values()].some((help) => help.target === targetId)) return;
    helper.helping = targetId;
    this.helps.set(sessionId, { target: targetId, done: 0 });
  }

  stopHelp(sessionId: string): void {
    const help = this.helps.get(sessionId);
    if (!help) return;
    this.helps.delete(sessionId);
    const helper = this.state.players.get(sessionId);
    if (helper) helper.helping = "";
    const target = this.state.players.get(help.target);
    if (target) target.helped = 0;
  }

  /** To be called when somebody is gone for good. */
  forget(sessionId: string): void {
    this.stopHelp(sessionId);
    for (const [helper, { target }] of [...this.helps]) if (target === sessionId) this.stopHelp(helper);
    this.bleeding.delete(sessionId);
    if (this.blow?.by === sessionId) this.blow = undefined;
  }

  /** Called on every tick, after everybody has moved. */
  update(now: number): void {
    const passed = this.last ? now - this.last : 0;
    this.last = now;
    if (this.state.phase !== "playing") return;
    const places = new Map([...this.state.players].map(([id, { x, y, z }]) => [id, { x, y, z }]));
    this.moments.push({ at: now, places });
    // The oldest one that is still needed was before the longest delay.
    while (this.moments[1] && this.moments[1].at <= now - MOST_ATTACK_DELAY_MS) this.moments.shift();

    if (this.blow && now >= this.blow.hitsAt) this.land(now);
    for (const [helper, help] of [...this.helps]) this.goOn(helper, help, passed);
    const helped = new Set([...this.helps.values()].map(({ target }) => target));
    for (const [id, left] of [...this.bleeding]) {
      if (helped.has(id)) continue;
      this.bleeding.set(id, left - passed);
      if (left - passed <= 0) this.die(id);
    }
  }

  private land(now: number): void {
    const { by, delay } = this.blow!;
    this.blow = undefined;
    const ghost = this.state.players.get(by);
    if (!ghost) return;
    const hit = this.firstHit(ghost, "survivor", now - delay, (at) => isInBlow(ghost, at));
    ghost.slow = hit ? ATTACK.slowAfterHit : ATTACK.slowAfterMiss;
    if (hit) this.hurt(hit.id, ATTACK.damage);
  }

  /** The nearest one of a side who was hit at a moment, with nothing solid in between. The ghost does not reach through a fire. */
  private firstHit(from: PlayerState, side: Role, time: number, isHit: (at: Vec3) => boolean): { id: string; at: Vec3 } | undefined {
    const fires = from.role === "ghost" ? [...this.state.fires.values()] : [];
    const seen = this.placesAt(time);
    let hit: { id: string; at: Vec3 } | undefined;
    let least = Number.POSITIVE_INFINITY;
    for (const [id, other] of this.state.players) {
      const at = seen.get(id);
      if (other.role !== side || isHeld(this.state, other) || !at || !isHit(at) || fires.some((fire) => isBehindFire(fire, from, at))) continue;
      const far = Math.hypot(at.x - from.x, at.z - from.z);
      const isOpen = this.around.isOpen({ x: from.x, y: from.y + SHOULDER, z: from.z }, { ...at, y: at.y + CHEST });
      if (far < least && isOpen) [hit, least] = [{ id, at }, far];
    }
    return hit;
  }

  /** Where everybody was at a moment, in between two ticks if need be. */
  private placesAt(time: number): Map<string, Vec3> {
    const after = this.moments.findIndex(({ at }) => at >= time);
    const [a, b] = [this.moments[Math.max(0, after - 1)], this.moments.at(after)];
    // Nothing has been noted yet in the first moment of a match.
    if (!a || !b) return new Map();
    const share = b.at > a.at ? Math.max(0, Math.min(1, (time - a.at) / (b.at - a.at))) : 1;
    return new Map(
      [...b.places].map(([id, to]) => {
        const from = a.places.get(id) ?? to;
        const mix = (key: "x" | "y" | "z") => from[key] + (to[key] - from[key]) * share;
        return [id, { x: mix("x"), y: mix("y"), z: mix("z") }];
      }),
    );
  }

  private hurt(sessionId: string, damage: number): void {
    const player = this.state.players.get(sessionId)!;
    player.health = Math.max(0, player.health - damage);
    this.letGo(sessionId);
    if (player.health > 0) return;
    player.life = "down";
    player.crouched = false;
    player.helped = 0;
    halt(player);
    this.bleeding.set(sessionId, BLEED_OUT_MS);
  }

  /** Somebody cannot go on with what they were doing. */
  private letGo(sessionId: string): void {
    this.stopHelp(sessionId);
    this.around.interrupt(sessionId);
  }

  private goOn(helperId: string, help: Help, passed: number): void {
    const helper = this.state.players.get(helperId);
    const target = this.state.players.get(help.target);
    if (!helper || target?.life !== "down" || !canReach(helper, target)) return this.stopHelp(helperId);
    help.done += passed;
    target.helped = Math.min(100, Math.floor((help.done / REVIVE.ms) * 100));
    if (help.done < REVIVE.ms) return;
    this.stopHelp(helperId);
    this.bleeding.delete(help.target);
    target.life = "up";
    target.health = REVIVE.health;
  }

  private die(sessionId: string): void {
    this.bleeding.delete(sessionId);
    const player = this.state.players.get(sessionId);
    if (player) player.life = "dead";
    this.around.bury(sessionId);
  }
}

/** How much of the delay that a page tells is believed, in milliseconds. */
const believed = (delay: unknown): number =>
  typeof delay === "number" && Number.isFinite(delay) ? Math.max(0, Math.min(MOST_ATTACK_DELAY_MS, delay)) : 0;

function halt(player: PlayerState): void {
  player.vx = player.vz = 0;
}
