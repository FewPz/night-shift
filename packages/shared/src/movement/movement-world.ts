import RAPIER from "@dimforge/rapier3d-compat";
import type { RoomLayout, Vec3 } from "./layout";

export const PLAYER_RADIUS = 0.35;
export const PLAYER_HEIGHT = 1.75;
export const WALK_SPEED = 2.6;
export const RUN_SPEED = 4.6;

/** Move axes travel as int8, so a full-speed axis is this value on the wire. */
export const MOVE_AXIS_SCALE = 127;

const GRAVITY = 20;
const MAX_FALL_SPEED = 30;
const CONTACT_OFFSET = 0.02;
const STEP_HEIGHT = 0.35;
const STEP_MIN_WIDTH = 0.2;
const SNAP_DISTANCE = 0.3;
const GROUND_TOLERANCE = 0.05;

const DOWN: Vec3 = { x: 0, y: -1, z: 0 };

/** Distance from the feet, which is what `MoveState` stores, to the capsule centre. */
const CENTER_HEIGHT = PLAYER_HEIGHT / 2 + CONTACT_OFFSET;

export interface MoveState {
  x: number;
  y: number;
  z: number;
  vy: number;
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
 * the same commands gives the same result on both sides. Avoid Math.sin and friends here:
 * their last digits differ between JavaScript engines.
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
    this.capsule = this.world.createCollider(
      RAPIER.ColliderDesc.capsule(PLAYER_HEIGHT / 2 - PLAYER_RADIUS, PLAYER_RADIUS),
    );
    this.controller.enableAutostep(STEP_HEIGHT, STEP_MIN_WIDTH, false);
    this.controller.enableSnapToGround(SNAP_DISTANCE);
    // Builds the query structures. The layout never moves, so once is enough.
    this.world.step();
  }

  step(state: MoveState, command: MoveCommand, dt: number): void {
    let directionX = command.moveX / MOVE_AXIS_SCALE;
    let directionZ = command.moveZ / MOVE_AXIS_SCALE;
    const length = Math.sqrt(directionX * directionX + directionZ * directionZ);
    if (length > 1) {
      directionX /= length;
      directionZ /= length;
    }
    const distance = (command.run ? RUN_SPEED : WALK_SPEED) * dt;

    // Snap-to-ground alone keeps a walking player on the floor. Also pushing down makes the
    // controller drop the horizontal movement of some steps.
    state.vy = state.grounded ? 0 : Math.max(state.vy - GRAVITY * dt, -MAX_FALL_SPEED);

    this.capsule.setTranslation({ x: state.x, y: state.y + CENTER_HEIGHT, z: state.z });
    this.controller.computeColliderMovement(this.capsule, {
      x: directionX * distance,
      y: state.vy * dt,
      z: directionZ * distance,
    });
    const movement = this.controller.computedMovement();
    state.x += movement.x;
    state.y += movement.y;
    state.z += movement.z;
    state.grounded = this.controller.computedGrounded();
    this.correctGround(state);
    if (state.grounded) state.vy = 0;
  }

  /**
   * Rapier 0.21 sometimes misses the floor when the capsule is closer to it than the contact
   * offset: the player slowly sinks or counts as airborne for a step. A ray under the feet
   * settles both.
   */
  private correctGround(state: MoveState): void {
    const origin = { x: state.x, y: state.y + STEP_HEIGHT, z: state.z };
    const reach = STEP_HEIGHT + GROUND_TOLERANCE;
    const distance = this.raycast(origin, DOWN, reach);
    if (distance < reach) state.grounded = true;
    if (distance < STEP_HEIGHT) state.y = origin.y - distance;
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

  dispose(): void {
    this.world.free();
  }
}
