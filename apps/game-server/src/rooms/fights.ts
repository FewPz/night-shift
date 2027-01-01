import {
  ATTACK,
  CABLES,
  CLOSET,
  damageTo,
  FRIGHT,
  FULL_HEALTH,
  GHOST_FALLS_MS,
  isInBlow,
  isInCables,
  isInSight,
  KILL,
  MOST_ATTACK_DELAY_MS,
  type Role,
  STUN_REST_MS,
  type Weapon,
} from "@night-shift/shared";
import { throwSpeed, type Vec3 } from "@night-shift/shared/movement";
import { CHEST, isBusy, isHeld, isOpenTo, type MatchState, type PlayerState, runningRacks } from "@night-shift/shared/net";
import { move } from "./tricks";

/** What a fight needs from the rest of the match. */
interface Surroundings {
  /** Whether nothing solid is between two points. */
  isOpen(from: Vec3, to: Vec3): boolean;
  /** The same for looking, which glass does not stop. */
  isVisible(from: Vec3, to: Vec3): boolean;
  /** Somebody was hit, and lets go of whatever they were doing. */
  interrupt(sessionId: string): void;
  /** They are dead, and leave behind what they had. */
  bury(sessionId: string): void;
  /** Somebody has done something that is worth a score, see `SCORES`. */
  earn(sessionId: string, deed: "blows" | "kills"): void;
}

/** Where the ghost has its eyes, in metres above the feet. */
const EYES = 1.6;
/** Two people who are not even so many metres apart are at the same place. */
const SAME_PLACE = 0.3;

/** Where everybody was at one moment. */
interface Moment {
  at: number;
  places: Map<string, Vec3>;
}

/** The ghost kills somebody: since how many milliseconds, and whether the last stab was seen. */
interface Scene {
  ghost: string;
  victim: string;
  done: number;
  isStabbed: boolean;
}

/** Blows, health, and how the ghost kills somebody. `now` is always in milliseconds. */
export class Fights {
  /** The blow that is on its way, and when the next one may begin. */
  private blow: { by: string; hitsAt: number; delay: number } | undefined;
  private nextBlow = 0;
  private stunRestsUntil = 0;
  /** Until when the ghost wipes its blade. */
  private wipesUntil = 0;
  /** When the ghost lies on the floor for good, or nothing as long as nobody has defeated it. */
  private fallenAt: number | undefined;
  /** The last moments, oldest first, to judge a blow by what the ghost saw. */
  private moments: Moment[] = [];
  private scene: Scene | undefined;
  private last = 0;

  constructor(
    private readonly state: MatchState,
    private readonly around: Surroundings,
  ) {}

  /** Everybody gets up with full health, for a new match or after one. */
  reset(): void {
    this.blow = undefined;
    this.nextBlow = this.stunRestsUntil = 0;
    this.fallenAt = undefined;
    this.moments = [];
    this.scene = undefined;
    for (const player of this.state.players.values()) {
      player.life = "up";
      player.health = FULL_HEALTH[player.role];
      player.victim = "";
      player.stamina = 1;
      player.slow = player.stun = player.haste = player.seek = player.lingers = 0;
      player.sees = player.chased = player.wipes = false;
    }
  }

  /** `delay` comes from a client and can be anything. */
  attack(sessionId: string, delay: unknown, now: number): void {
    const ghost = this.state.players.get(sessionId);
    if (ghost?.role !== "ghost" || this.state.phase !== "playing") return;
    if (now < this.nextBlow || ghost.wipes || ghost.stun > 0 || isHeld(this.state, ghost) || isBusy(ghost)) return;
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
    this.around.interrupt(hit.id);
    const far = Math.hypot(ghost.x - player.x, ghost.z - player.z);
    slide(player, wayFrom(player, ghost), Math.max(0, Math.min(CABLES.pulls, far - CABLES.leaves)));
    player.stun = CABLES.holds;
    player.slow = CABLES.holds + CABLES.slow;
    return hit;
  }

  /** The survivors that a ghost sees that looks there. */
  seenBy(ghost: PlayerState, view: number): PlayerState[] {
    if (isHeld(this.state, ghost)) return [];
    const { x, y, z } = ghost;
    return [...this.state.players.values()].filter(
      (other) =>
        other.role === "survivor" && other.life === "up" && !other.hidden && isInSight({ x, y, z, yaw: view }, other) &&
        this.around.isVisible({ x, y: y + EYES, z }, { x: other.x, y: other.y + CHEST, z: other.z }),
    );
  }

  /** Where somebody saw the ghost who presses a key now, unless it is under the floor or defeated. `delay` comes from a client and can be anything. */
  ghostSeen(delay: unknown, now: number): Vec3 | undefined {
    const [id, ghost] = [...this.state.players].find(([, { role }]) => role === "ghost") ?? [];
    if (!id || !ghost || ghost.health === 0 || (this.state.screen !== "" && !this.state.emerges)) return undefined;
    return this.placesAt(now - believed(delay)).get(id);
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
    if (!id || !ghost || this.isBeaten) return;
    ghost.health = Math.max(0, ghost.health - damageTo(damage, runningRacks(this.state)));
    if (ghost.health === 0) this.beat(id, ghost, now);
    else if (stuns > 0) this.stun(id, stuns, now);
  }

  /** The ghost falls. Whom it kills is dead all the same, and nobody gets out any more, because everybody has won. */
  private beat(sessionId: string, ghost: PlayerState, now: number): void {
    this.fallenAt = now + GHOST_FALLS_MS;
    this.blow = undefined;
    ghost.wipes = false;
    ghost.stun = 0;
    this.cut();
    this.around.interrupt(sessionId);
    halt(ghost);
    for (const [id, { doing }] of this.state.players) if (doing === "escapes") this.around.interrupt(id);
  }

  /** Somebody has defeated the ghost. */
  get isBeaten(): boolean {
    return this.fallenAt !== undefined;
  }

  /** It was defeated, and everybody has seen it fall. */
  hasFallen(now: number): boolean {
    return this.fallenAt !== undefined && now >= this.fallenAt;
  }

  /** Returns whether it worked. The ghost cannot be stunned again until it had time to recover, or while it kills somebody. */
  stun(sessionId: string, seconds: number, now: number): boolean {
    const ghost = this.state.players.get(sessionId);
    if (ghost?.role !== "ghost" || this.state.phase !== "playing" || now < this.stunRestsUntil || ghost.victim) return false;
    ghost.stun = seconds;
    ghost.wipes = false;
    this.blow = undefined;
    this.around.interrupt(sessionId);
    this.stunRestsUntil = now + seconds * 1000 + STUN_REST_MS;
    return true;
  }

  /** The ghost has struck somebody for the last time, and kills them in front of everybody. Nothing stops that any more. */
  private kill(ghostId: string, ghost: PlayerState, victimId: string, victim: PlayerState): void {
    this.blow = undefined;
    this.around.earn(ghostId, "kills");
    // It can only have begun something else since the blow. Under the floor it has no hands for anybody.
    if (!isHeld(this.state, ghost)) this.around.interrupt(ghostId);
    if (isHeld(this.state, ghost) || isBusy(ghost)) return this.around.bury(victimId);
    this.face(ghost, victim);
    ghost.victim = victimId;
    this.scene = { ghost: ghostId, victim: victimId, done: 0, isStabbed: false };
  }

  /** The ghost has its hands free. If that is too early, its victim is dead all the same. */
  private cut(): void {
    const { scene } = this;
    this.scene = undefined;
    if (!scene) return;
    const ghost = this.state.players.get(scene.ghost);
    if (ghost) ghost.victim = "";
    if (!scene.isStabbed) this.around.bury(scene.victim);
  }

  /** Whom the ghost has got hold of looks at it, and is right in front of it. */
  private face(ghost: PlayerState, target: PlayerState): void {
    const way = wayFrom(ghost, target);
    const far = Math.hypot(target.x - ghost.x, target.z - ghost.z) - KILL.far;
    target.yaw = Math.atan2(way.x, way.z);
    // It pulls them nearer, or steps back from somebody who is too close, because a wall may be behind them.
    slide(far > 0 ? target : ghost, way, -Math.abs(far));
  }

  /** The ghost has opened a closet with somebody in it, who stands in front of it then. That is as good as a blow, and they cannot run at once. */
  pullOut(ghostId: string, sessionId: string, now: number): void {
    const [ghost, player] = [this.state.players.get(ghostId), this.state.players.get(sessionId)];
    if (!ghost || !player) return;
    this.nextBlow = now + ATTACK.pause;
    ghost.slow = ATTACK.slowAfterHit;
    this.hurt(sessionId, CLOSET.damage);
    if (player.life !== "up") return this.kill(ghostId, ghost, sessionId, player);
    player.stun = CLOSET.stuns;
    player.slow = CLOSET.stuns + CLOSET.slow;
    this.face(ghost, player);
  }

  /** To be called when somebody is gone for good. */
  forget(sessionId: string): void {
    if (this.scene?.ghost === sessionId || this.scene?.victim === sessionId) this.cut();
    if (this.blow?.by === sessionId) this.blow = undefined;
  }

  /** Called on every tick, after everybody has moved. */
  update(now: number): void {
    const passed = this.last ? now - this.last : 0;
    this.last = now;
    if (this.state.phase !== "playing" || this.isBeaten) return;
    for (const player of this.state.players.values()) if (player.wipes && now >= this.wipesUntil) player.wipes = false;
    const places = new Map([...this.state.players].map(([id, { x, y, z }]) => [id, { x, y, z }]));
    this.moments.push({ at: now, places });
    // The oldest one that is still needed was before the longest delay.
    while (this.moments[1] && this.moments[1].at <= now - MOST_ATTACK_DELAY_MS) this.moments.shift();

    if (this.blow && now >= this.blow.hitsAt) this.land(now);
    if (this.scene) this.goOn(this.scene, passed);
  }

  private land(now: number): void {
    const { by, delay } = this.blow!;
    this.blow = undefined;
    const ghost = this.state.players.get(by);
    if (!ghost) return;
    const hit = this.firstHit(ghost, "survivor", now - delay, (at) => isInBlow(ghost, at));
    ghost.slow = hit ? ATTACK.slowAfterHit : ATTACK.slowAfterMiss;
    if (!hit) return;
    this.hurt(hit.id, ATTACK.damage);
    this.around.earn(by, "blows");
    const player = this.state.players.get(hit.id)!;
    if (player.life === "up") {
      player.stamina = Math.min(1, player.stamina + FRIGHT.stamina);
      player.haste = FRIGHT.hastens;
      player.slow = 0;
    }
    if (player.life !== "up") return this.kill(by, ghost, hit.id, player);
    if (isHeld(this.state, ghost) || isBusy(ghost)) return;
    ghost.wipes = true;
    this.wipesUntil = now + ATTACK.wipes;
  }

  /** The nearest one of a side who was hit at a moment, with nothing in between. */
  private firstHit(from: PlayerState, side: Role, time: number, isHit: (at: Vec3) => boolean): { id: string; at: Vec3 } | undefined {
    const seen = this.placesAt(time);
    let hit: { id: string; at: Vec3 } | undefined;
    let least = Number.POSITIVE_INFINITY;
    for (const [id, other] of this.state.players) {
      const at = seen.get(id);
      if (other.role !== side || isHeld(this.state, other) || !at || !isHit(at) || !isOpenTo(this.state, this.around, from, at)) continue;
      const far = Math.hypot(at.x - from.x, at.z - from.z);
      if (far < least) [hit, least] = [{ id, at }, far];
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
    this.around.interrupt(sessionId);
    if (player.health > 0) return;
    player.life = "dead";
    halt(player);
  }

  private goOn(scene: Scene, passed: number): void {
    const [ghost, victim] = [this.state.players.get(scene.ghost), this.state.players.get(scene.victim)];
    if (!ghost || !victim) return this.cut();
    const before = scene.done;
    scene.done += passed;
    if (before < KILL.takes && scene.done >= KILL.takes) this.take(ghost, victim);
    if (!scene.isStabbed && scene.done >= KILL.takes + KILL.hits) {
      scene.isStabbed = true;
      this.around.bury(scene.victim);
    }
    if (scene.done >= KILL.ms) this.cut();
  }

  /** Something on the way has held them up, or they had run on before the blow was seen. The ghost has them in front of it all the same. */
  private take(ghost: PlayerState, victim: PlayerState): void {
    const way = wayFrom(ghost, victim);
    const at = { x: ghost.x + way.x * KILL.far, y: Math.max(ghost.y, victim.y), z: ghost.z + way.z * KILL.far };
    if (Math.hypot(at.x - victim.x, at.z - victim.z) > SAME_PLACE && isOpenTo(this.state, this.around, ghost, at)) move(victim, at);
  }
}

/** How much of the delay that a page tells is believed, in milliseconds. */
const believed = (delay: unknown): number =>
  typeof delay === "number" && Number.isFinite(delay) ? Math.max(0, Math.min(MOST_ATTACK_DELAY_MS, delay)) : 0;

function halt(player: PlayerState): void {
  player.vx = player.vz = 0;
}

/** The way from one to the other, one metre long. If they are at the same place it is where the first one faces. */
function wayFrom(from: PlayerState, to: PlayerState): { x: number; z: number } {
  const [x, z] = [to.x - from.x, to.z - from.z];
  const far = Math.hypot(x, z);
  return far > SAME_PLACE ? { x: x / far, z: z / far } : { x: -Math.sin(from.yaw), z: -Math.cos(from.yaw) };
}

/** Lets somebody slide so many metres along a way, or against it when they are below 0. */
function slide(player: PlayerState, way: { x: number; z: number }, metres: number): void {
  const speed = Math.sign(metres) * throwSpeed(Math.abs(metres));
  [player.vx, player.vz] = [way.x * speed, way.z * speed];
}
