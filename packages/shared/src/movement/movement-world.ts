import RAPIER from "@dimforge/rapier3d-compat";
import type { RoomLayout, Vec3 } from "./layout";

export const PLAYER_RADIUS = 0.35;
export const PLAYER_HEIGHT = 1.75;
export const WALK_SPEED = 2.3;
export const RUN_SPEED = 4.6;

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

/** Distance from the feet, which is what `MoveState` stores, to the capsule centre. */
const CENTER_HEIGHT = PLAYER_HEIGHT / 2 + CONTACT_OFFSET;

export interface MoveState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  grounded: boolean;
}

export interface MoveCommand {
  /** World-space direction, -127..127. The client has already applied the camera angle. */
  moveX: number;
  moveZ: number;
  run: boolean;
}

/**
 * The one movement simulation, run by the game-server as the authority and by the client
 * for prediction. A step depends only on its arguments and the static layout, so replaying
 * the same commands gives the same result on both sides. Other players are arguments too: the
 * client knows them slightly late, and the server corrects the small difference. Avoid
 * Math.sin and friends here: their last digits differ between JavaScript engines.
 */
export class MovementWorld {
  static async create(layout: RoomLayout): Promise<MovementWorld> {
    await RAPIER.init();
    return new MovementWorld(layout);
  }

  private readonly world = new RAPIER.World({ x: 0, y: 0, z: 0 });
  private readonly controller = this.world.createCharacterController(CONTACT_OFFSET);
  /** One capsule is enough: it is moved to whichever player is being stepped. */
  private readonly capsule: RAPIER.Collider;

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
    this.capsule = this.world.createCollider(
      RAPIER.ColliderDesc.capsule(PLAYER_HEIGHT / 2 - PLAYER_RADIUS, PLAYER_RADIUS),
    );
    this.controller.enableAutostep(STEP_HEIGHT, STEP_MIN_WIDTH, false);
    this.controller.enableSnapToGround(SNAP_DISTANCE);
    // Builds the query structures. The layout never moves, so once is enough.
    this.world.step();
  }

  step(state: MoveState, command: MoveCommand, dt: number, others: readonly Vec3[] = []): void {
    const wasGrounded = state.grounded;
    this.accelerate(state, command, dt);
    // Snap-to-ground alone keeps a walking player on the floor. Also pushing down makes the
    // controller drop the horizontal movement of some steps.
    state.vy = state.grounded ? 0 : Math.max(state.vy - GRAVITY * dt, -MAX_FALL_SPEED);

    const push = collideWithPlayers(state, others, dt);
    const wantedX = state.vx * dt + push.x;
    const wantedZ = state.vz * dt + push.z;

    this.capsule.setTranslation({ x: state.x, y: state.y + CENTER_HEIGHT, z: state.z });
    this.controller.computeColliderMovement(this.capsule, {
      x: wantedX,
      y: state.vy * dt,
      z: wantedZ,
    });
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
  private accelerate(state: MoveState, command: MoveCommand, dt: number): void {
    let directionX = command.moveX / MOVE_AXIS_SCALE;
    let directionZ = command.moveZ / MOVE_AXIS_SCALE;
    const length = Math.sqrt(directionX * directionX + directionZ * directionZ);
    if (length > 1) {
      directionX /= length;
      directionZ /= length;
    }
    const speed = command.run ? RUN_SPEED : WALK_SPEED;
    const changeX = directionX * speed - state.vx;
    const changeZ = directionZ * speed - state.vz;
    const change = Math.sqrt(changeX * changeX + changeZ * changeZ);
    const limit = (length > 0 ? ACCELERATION : DECELERATION) * dt;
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
      undefined,
      this.capsule,
    );
    return hit ? hit.timeOfImpact : maxDistance;
  }

  /** Whether a player fits with their feet at `feet`. */
  isClear(feet: Vec3): boolean {
    const center = { x: feet.x, y: feet.y + CENTER_HEIGHT, z: feet.z };
    const hit = this.world.intersectionWithShape(
      center,
      { x: 0, y: 0, z: 0, w: 1 },
      this.capsule.shape,
      undefined,
      undefined,
      this.capsule,
    );
    return hit === null;
  }

  dispose(): void {
    this.world.free();
  }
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

/** How much of a wanted movement along one axis really happened, from 0 to 1. */
function keptShare(moved: number, wanted: number): number {
  if (Math.abs(wanted) < 1e-6) return 1;
  return Math.max(0, Math.min(1, moved / wanted));
}
