import RAPIER from "@dimforge/rapier3d-compat";
import { type Fire, FIREWALL } from "../items";
import { PERK } from "../perks";
import type { RoomLayout, Vec3 } from "./layout";

export const PLAYER_RADIUS = 0.35;
export const PLAYER_HEIGHT = 1.75;
/** How high somebody is who crouches. That is low enough for a hole to crawl through, see `crawl` on the map. */
export const CROUCH_HEIGHT = 1;
export const WALK_SPEED = 3.3;
export const RUN_SPEED = 5.5;
export const CROUCH_SPEED = 1.9;

/** How somebody gets around. */
export interface Gait {
  walk: number;
  run: number;
  /** Runs whenever it moves, without being asked to. It only walks while something slows it down. */
  alwaysRuns: boolean;
  /** Seconds that they can run at a stretch. Whoever never tires has all the time in the world. */
  breath: number;
  /** Gets faster the longer it sees somebody, see `SEEK`. */
  seeks: boolean;
  /** Locked doors do not stop them. */
  passesDoors: boolean;
  /** Can crouch, and crawls through holes that way. */
  crouches: boolean;
}
/** Seconds that somebody can run at a stretch, and that they need to get their breath back. */
export const [RUN_SECONDS, REST_SECONDS] = [8, 5.3];
export const SURVIVOR_GAIT: Gait = { walk: WALK_SPEED, run: RUN_SPEED, alwaysRuns: false, breath: RUN_SECONDS, seeks: false, passesDoors: false, crouches: true };
/** With `lungs`, see `PERK`. They get their breath back in the same time. */
export const LUNGS_GAIT: Gait = { ...SURVIVOR_GAIT, breath: PERK.lungs.runs };
/** Whoever runs gets away from it, until they are out of breath or it has all of its blood seek. */
export const GHOST_GAIT: Gait = { walk: 3.5, run: 4.5, alwaysRuns: true, breath: Number.POSITIVE_INFINITY, seeks: true, passesDoors: true, crouches: false };
/** The same ghost once enough servers run again. */
export const FINALE_GAIT: Gait = { ...GHOST_GAIT, walk: GHOST_GAIT.walk * 1.1, run: GHOST_GAIT.run * 1.1 };
/** How much faster somebody runs who has just had a coffee, or was struck. They do not get tired meanwhile. */
export const HASTE = 1.25;
/**
 * Blood seek comes in so many steps, and each makes the ghost faster by so many metres a second. While it sees a survivor the
 * first step takes `first` seconds and every other one `next`. Out of sight all of it stays for `lingers` seconds, and then
 * the steps go one by one, as slowly as they came. It counts while something slows the ghost down as well.
 */
export const SEEK = { steps: 5, faster: 0.25, first: 6, next: 4, lingers: 5 } as const;
/** How many steps of blood seek the ghost has. The little that is added makes up for rounding. */
export const seekSteps = (seek: number): number => Math.floor(seek * SEEK.steps + 1e-4);
/** How much faster so much blood seek makes the ghost, in metres a second. */
export const seekSpeed = (seek: number): number => seekSteps(seek) * SEEK.faster;

/** While the ghost sees them, they need so many times longer to get it back. */
export const CHASED_REST = 3;
/** Whoever has run out of breath cannot run at all for so many seconds. */
export const BREATHLESS_SECONDS = 2;

/** Groups of the physics: which ones a thing belongs to, and in the lower half which ones it meets. */
const ALL = 0xffff_ffff;
const DOOR = 0x0002_ffff;
const NOTHING = 0;
const ALL_BUT_DOORS = 0xffff_fffd;

/** Move axes travel as int8, so a full-speed axis is this value on the wire. */
export const MOVE_AXIS_SCALE = 127;

/** Metres per second squared. Low enough that a body has weight, high enough to stay responsive. */
const ACCELERATION = 15;
const DECELERATION = 20;
const GRAVITY = 20;
const MAX_FALL_SPEED = 30;
const CONTACT_OFFSET = 0.02;
const STEP_HEIGHT = 0.35;
const STEP_MIN_WIDTH = 0.2;
const SNAP_DISTANCE = 0.3;
const GROUND_TOLERANCE = 0.05;
/** Highest hop on level floor that is treated as a fault of the controller and undone. */
const HOP_TOLERANCE = 0.1;
/** Players closer than this push each other apart, at up to this speed. */
const BODY_DISTANCE = PLAYER_RADIUS * 2;
const MAX_PUSH_SPEED = 2.5;
/** Rising faster than this, in metres per second, means that the player is on a slope. */
const CLIMB_THRESHOLD = 0.3;

const DOWN: Vec3 = { x: 0, y: -1, z: 0 };

/** Starts the physics once. A second start, before the first one is over, breaks every world that was made in between. */
let started: Promise<void> | undefined;

/** Distance from the feet, which is what `MoveState` stores, to the middle of somebody who is so high. */
const centerOf = (height: number): number => height / 2 + CONTACT_OFFSET;
/** What the head of somebody needs who gets up: a ball of this size. It is a little larger than they are, and does not touch a wall that they stand at. */
const HEADROOM = PLAYER_RADIUS + CONTACT_OFFSET / 4;

export interface MoveState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  grounded: boolean;
  /** Breath for running, from 0 to 1. */
  stamina: number;
  /** Seconds for which they cannot run, and for which they cannot move at all. */
  slow: number;
  stun: number;
  /** Seconds for which they run faster, see `HASTE`. */
  haste: number;
  /** Blood seek of the ghost, from 0 to 1, and whether it sees a survivor. That is for the server to find out, and a step only reads it. */
  seek: number;
  sees: boolean;
  /** Seconds until blood seek begins to go. */
  lingers: number;
  /** Whether the ghost sees this survivor. The server finds that out as well. */
  chased: boolean;
  /** They are low. Whoever is in a hole stays like that until they are through it. */
  crouched: boolean;
}

/** Somebody who is well rested. */
export const RESTED: Pick<MoveState, "stamina" | "slow" | "stun" | "haste" | "seek" | "sees" | "lingers" | "chased" | "crouched"> = { stamina: 1, slow: 0, stun: 0, haste: 0, seek: 0, sees: false, lingers: 0, chased: false, crouched: false };

/** How fast somebody who cannot move has to be thrown to slide so many metres. */
export const throwSpeed = (metres: number): number => Math.sqrt(2 * DECELERATION * metres);

export interface MoveCommand {
  /** World-space direction, -127..127. The client has already applied the camera angle. */
  moveX: number;
  moveZ: number;
  run: boolean;
  crouch?: boolean;
}

/**
 * The one movement simulation, run by the game-server as the authority and by the client
 * for prediction. A step depends only on its arguments and the static layout, so replaying
 * the same commands gives the same result on both sides. Other players and walls of fire are arguments too:
 * the client knows them slightly late, and the server corrects the small difference. Avoid
 * Math.sin and friends here: their last digits differ between JavaScript engines.
 */
export class MovementWorld {
  static async create(layout: RoomLayout): Promise<MovementWorld> {
    await (started ??= RAPIER.init());
    return new MovementWorld(layout);
  }

  private readonly world = new RAPIER.World({ x: 0, y: 0, z: 0 });
  private readonly controller = this.world.createCharacterController(CONTACT_OFFSET);
  /** One capsule is enough for all who stand, and one for all who crouch. They are moved to whichever player is being stepped, and nothing else meets them. */
  private readonly upright: RAPIER.Collider;
  private readonly low: RAPIER.Collider;
  private readonly head = new RAPIER.Ball(HEADROOM);

  private readonly doors: ReadonlyMap<string, RAPIER.Collider>;
  private readonly racks: ReadonlyMap<string, RAPIER.Collider>;

  private constructor(layout: RoomLayout) {
    for (const { center, size } of layout.solids) {
      this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(size.x / 2, size.y / 2, size.z / 2).setTranslation(
          center.x,
          center.y,
          center.z,
        ),
      );
    }
    for (const { center, radius, height } of layout.columns ?? []) {
      this.world.createCollider(
        RAPIER.ColliderDesc.cylinder(height / 2, radius).setTranslation(center.x, center.y, center.z),
      );
    }
    for (const corners of layout.wedges ?? []) {
      const points = new Float32Array(corners.flatMap(({ x, y, z }) => [x, y, z]));
      const wedge = RAPIER.ColliderDesc.convexHull(points);
      if (!wedge) throw new Error("A wedge's corners do not form a solid");
      this.world.createCollider(wedge);
    }
    const comeAndGo = (things: RoomLayout["doors"] = []) =>
      new Map(things.map(({ id, box: { center, size } }) => {
        const thing = RAPIER.ColliderDesc.cuboid(size.x / 2, size.y / 2, size.z / 2)
          .setTranslation(center.x, center.y, center.z)
          .setCollisionGroups(NOTHING);
        return [id, this.world.createCollider(thing)];
      }));
    [this.doors, this.racks] = [comeAndGo(layout.doors), comeAndGo(layout.racks)];
    [this.upright, this.low] = [PLAYER_HEIGHT, CROUCH_HEIGHT].map((height) =>
      this.world.createCollider(RAPIER.ColliderDesc.capsule(height / 2 - PLAYER_RADIUS, PLAYER_RADIUS).setCollisionGroups(NOTHING))) as [RAPIER.Collider, RAPIER.Collider];
    this.controller.enableAutostep(STEP_HEIGHT, STEP_MIN_WIDTH, false);
    this.controller.enableSnapToGround(SNAP_DISTANCE);
    // Builds the query structures. The layout never moves, so once is enough.
    this.world.step();
  }

  /** Locks the door with this id, and opens all others. */
  lockOnly(id: string): void {
    put(this.doors, DOOR, (other) => other === id);
  }

  /** Puts these racks where they stand, and takes all others away. */
  standOnly(racks: { has(id: string): boolean }): void {
    put(this.racks, ALL, (id) => racks.has(id));
  }

  step(state: MoveState, command: MoveCommand, dt: number, others: readonly Vec3[] = [], gait: Gait = SURVIVOR_GAIT, fires: Iterable<Fire> = []): void {
    const wasGrounded = state.grounded;
    state.crouched = gait.crouches && (command.crouch === true || (state.crouched && !this.canStandUp(state)));
    this.accelerate(state, command, dt, gait);
    // Snap-to-ground alone keeps a walking player on the floor. Also pushing down makes the
    // controller drop the horizontal movement of some steps.
    state.vy = state.grounded ? 0 : Math.max(state.vy - GRAVITY * dt, -MAX_FALL_SPEED);

    const push = collideWithPlayers(state, others, dt);
    stopAtFires(state, fires, dt, push);
    const wantedX = state.vx * dt + push.x;
    const wantedZ = state.vz * dt + push.z;

    const [body, height] = state.crouched ? [this.low, CROUCH_HEIGHT] : [this.upright, PLAYER_HEIGHT];
    body.setTranslation({ x: state.x, y: state.y + centerOf(height), z: state.z });
    this.controller.computeColliderMovement(
      body,
      { x: wantedX, y: state.vy * dt, z: wantedZ },
      undefined,
      gait.passesDoors ? ALL_BUT_DOORS : ALL,
    );
    const movement = this.controller.computedMovement();
    state.x += movement.x;
    state.y += movement.y;
    state.z += movement.z;
    // Speed lost against a wall is gone: the player has to pick it up again. A slope only
    // turns the movement upwards, which costs nothing.
    if (movement.y < CLIMB_THRESHOLD * dt) {
      state.vx *= keptShare(movement.x, wantedX);
      state.vz *= keptShare(movement.z, wantedZ);
    }

    state.grounded = this.controller.computedGrounded();
    this.correctGround(state, wasGrounded);
    if (state.grounded) state.vy = 0;
  }

  /** Moves the velocity towards what the player asks for, without reaching it at once. */
  private accelerate(state: MoveState, command: MoveCommand, dt: number, gait: Gait): void {
    let directionX = command.moveX / MOVE_AXIS_SCALE;
    let directionZ = command.moveZ / MOVE_AXIS_SCALE;
    const length = Math.sqrt(directionX * directionX + directionZ * directionZ);
    if (length > 1) {
      directionX /= length;
      directionZ /= length;
    }
    const speed = chooseSpeed(state, command, length > 0, dt, gait);
    const changeX = directionX * speed - state.vx;
    const changeZ = directionZ * speed - state.vz;
    const change = Math.sqrt(changeX * changeX + changeZ * changeZ);
    const limit = (length > 0 && speed > 0 ? ACCELERATION : DECELERATION) * dt;
    const share = change > limit ? limit / change : 1;
    state.vx += changeX * share;
    state.vz += changeZ * share;
  }

  /**
   * Rapier 0.21 sometimes misses the floor when the capsule is closer to it than the contact
   * offset: the player slowly sinks, counts as airborne for a step, or very rarely hops a few
   * centimetres. A ray under the feet settles all three.
   */
  private correctGround(state: MoveState, wasGrounded: boolean): void {
    const origin = { x: state.x, y: state.y + STEP_HEIGHT, z: state.z };
    const hopped = wasGrounded && !state.grounded;
    const reach = STEP_HEIGHT + (hopped ? HOP_TOLERANCE : GROUND_TOLERANCE);
    const distance = this.raycast(origin, DOWN, reach);
    if (distance < reach) state.grounded = true;
    if (distance < STEP_HEIGHT || (hopped && distance < reach)) state.y = origin.y - distance;
  }

  /** Distance from `origin` to the first solid along the unit vector `direction`. */
  raycast(origin: Vec3, direction: Vec3, maxDistance: number): number {
    const hit = this.world.castRay(
      new RAPIER.Ray(origin, direction),
      maxDistance,
      true,
      undefined,
      ALL,
    );
    return hit ? hit.timeOfImpact : maxDistance;
  }

  /** Whether nothing solid is between two points. */
  isOpen(from: Vec3, to: Vec3): boolean {
    const [x, y, z] = [to.x - from.x, to.y - from.y, to.z - from.z];
    const far = Math.sqrt(x * x + y * y + z * z);
    return far < 0.01 || this.raycast(from, { x: x / far, y: y / far, z: z / far }, far) >= far;
  }

  /** Whether a player fits with their feet at `feet`. */
  isClear(feet: Vec3): boolean {
    return this.isFree(feet, centerOf(PLAYER_HEIGHT), this.upright.shape);
  }

  /** Whether nothing is where the head of somebody would be who crouches now. What is lower was not in their way before. */
  private canStandUp(feet: Vec3): boolean {
    return this.isFree(feet, CONTACT_OFFSET + PLAYER_HEIGHT - PLAYER_RADIUS, this.head);
  }

  private isFree({ x, y, z }: Vec3, up: number, shape: RAPIER.Shape): boolean {
    return this.world.intersectionWithShape({ x, y: y + up, z }, { x: 0, y: 0, z: 0, w: 1 }, shape, undefined, ALL) === null;
  }

  dispose(): void {
    this.world.free();
  }
}

/** Those that are there get these groups. The others are in nobody's way. */
function put(things: ReadonlyMap<string, RAPIER.Collider>, groups: number, isThere: (id: string) => boolean): void {
  for (const [id, thing] of things) {
    const wanted = isThere(id) ? groups : NOTHING;
    if (thing.collisionGroups() !== wanted) thing.setCollisionGroups(wanted);
  }
}

/** Blood seek comes while the ghost sees somebody, and goes some time after it has lost them. */
function changeSeek(state: MoveState, dt: number, gait: Gait): void {
  const change = dt / (seekSteps(state.seek) === 0 ? SEEK.first : SEEK.next) / SEEK.steps;
  if (gait.seeks && state.sees) {
    state.seek = Math.min(1, state.seek + change);
    state.lingers = SEEK.lingers;
    return;
  }
  state.lingers = Math.max(0, state.lingers - dt);
  if (state.lingers === 0) state.seek = Math.max(0, state.seek - change);
}

/** Counts down what holds somebody back, changes their breath and blood seek, and says how fast they may go. */
function chooseSpeed(state: MoveState, command: MoveCommand, wants: boolean, dt: number, gait: Gait): number {
  state.slow = Math.max(0, state.slow - dt);
  state.stun = Math.max(0, state.stun - dt);
  state.haste = Math.max(0, state.haste - dt);
  const runs = (command.run || gait.alwaysRuns) && !state.crouched && wants && state.slow === 0 && state.stun === 0;
  if (runs && gait.breath < Number.POSITIVE_INFINITY) {
    if (state.haste === 0) state.stamina = Math.max(0, state.stamina - dt / gait.breath);
    if (state.stamina === 0 && state.haste === 0) state.slow = BREATHLESS_SECONDS;
  } else state.stamina = Math.min(1, state.stamina + dt / (state.chased ? REST_SECONDS * CHASED_REST : REST_SECONDS));
  changeSeek(state, dt, gait);
  if (state.stun > 0) return 0;
  if (state.crouched) return CROUCH_SPEED;
  return (runs ? gait.run * (state.haste > 0 ? HASTE : 1) : gait.walk) + seekSpeed(state.seek);
}

/**
 * Stops a player from walking into others and returns how far to move them out of an overlap.
 * Each player only moves themselves, by half, so two of them share the work.
 */
function collideWithPlayers(
  state: MoveState,
  others: readonly Vec3[],
  dt: number,
): { x: number; z: number } {
  const push = { x: 0, z: 0 };
  for (const other of others) {
    const x = state.x - other.x;
    const z = state.z - other.z;
    const distance = Math.sqrt(x * x + z * z);
    if (distance >= BODY_DISTANCE || distance === 0) continue;
    if (Math.abs(state.y - other.y) >= PLAYER_HEIGHT) continue;

    const awayX = x / distance;
    const awayZ = z / distance;
    const approach = state.vx * awayX + state.vz * awayZ;
    if (approach < 0) {
      state.vx -= approach * awayX;
      state.vz -= approach * awayZ;
    }
    const amount = Math.min((BODY_DISTANCE - distance) / 2, MAX_PUSH_SPEED * dt);
    push.x += awayX * amount;
    push.z += awayZ * amount;
  }
  return push;
}

/** The same for walls of fire. They are thicker than anybody can go in one step. */
function stopAtFires(state: MoveState, fires: Iterable<Fire>, dt: number, push: { x: number; z: number }): void {
  for (const { x, y, z, alongX, alongZ, half } of fires) {
    const [fromX, fromZ] = [state.x - x, state.z - z];
    if (Math.abs(state.y - y) >= PLAYER_HEIGHT || Math.abs(fromX * alongX + fromZ * alongZ) > half + PLAYER_RADIUS) continue;
    const across = fromZ * alongX - fromX * alongZ;
    const inside = PLAYER_RADIUS + FIREWALL.thick / 2 - Math.abs(across);
    if (inside <= 0) continue;
    const side = across < 0 ? -1 : 1;
    const [awayX, awayZ] = [-alongZ * side, alongX * side];
    const approach = state.vx * awayX + state.vz * awayZ;
    if (approach < 0) {
      state.vx -= approach * awayX;
      state.vz -= approach * awayZ;
    }
    const amount = Math.min(inside, MAX_PUSH_SPEED * dt);
    push.x += awayX * amount;
    push.z += awayZ * amount;
  }
}

/** How much of a wanted movement along one axis really happened, from 0 to 1. */
function keptShare(moved: number, wanted: number): number {
  if (Math.abs(wanted) < 1e-6) return 1;
  return Math.max(0, Math.min(1, moved / wanted));
}
