import { MOVE_AXIS_SCALE, RUN_SPEED, WALK_SPEED } from "@night-shift/shared/movement";
import type { MoveInput } from "@night-shift/shared/net";
import { catchMouse, MouseLook } from "../mouse-look";
import { Facing, type Flow, wrapAngle } from "./facing";

/** How far down and up somebody can look, in radians. */
const [MIN_PITCH, MAX_PITCH] = [-Math.PI / 6, (Math.PI * 2) / 9];
/** A little down from above somebody, so that they and what is ahead of them can be seen. */
const LEVEL = -0.15;
/** How fast the view turns by itself, in shares a second. */
const SWINGS = 5;

/** Somebody who is led somewhere slows down for the last so many metres, and turns to what they came for. */
const NEAR = 0.3;

/** Leads the character somewhere instead of the keys. */
export interface Guide {
  /** The way that is left, in metres. */
  x: number;
  z: number;
  /** Direction to face at the end. */
  facing: number;
}

const MOVE_KEYS: Record<string, readonly [right: number, forward: number]> = {
  KeyW: [0, 1],
  KeyS: [0, -1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
};

/** Whether somebody writes something, and does not play. */
export const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && target.closest("input, textarea, dialog") !== null;

/**
 * Keyboard and mouse state, read once per frame. Keys are matched by `event.code`, so they
 * work with a Thai layout. Ctrl is never used: Ctrl+W would close the tab.
 */
export class Controls {
  /** Camera angles in radians. Yaw 0 looks towards -z. */
  yaw = 0;
  pitch = LEVEL;
  /** Which way the body of the player is turned. */
  readonly facing = new Facing();
  /** As long as there is one, keys do not move the character. A new one of them says that the player wants to leave, see `takeLeave`. */
  guide: Guide | undefined;
  /** Whoever looks out of a closet cannot turn any further away from its front than this, in radians. */
  fence: { yaw: number; wide: number; down: number; up: number } | undefined;
  /** Where the view turns by itself, until the mouse moves. */
  private swing: { yaw: number; pitch: number } | undefined;

  /** Where to go, with a length of 1 at full speed. */
  private readonly way: Flow = { x: 0, z: 0 };
  private runs = false;
  /** Metres a second of somebody who always runs, and does not choose. */
  pace: number | undefined;
  /** Only survivors can. */
  mayCrouch = false;
  crouches = false;
  /** Over which shoulder the camera looks: 1 is the right one, and -1 the left one. */
  shoulder: 1 | -1 = 1;
  /** Until when the body turns to where the player looks, to hit something there. */
  aimsUntil = 0;
  private strikes = false;
  private leaves = false;
  private readonly pressed = new Set<string>();
  private readonly mouse = new MouseLook();
  private readonly listeners = new AbortController();

  constructor(private readonly surface: HTMLElement) {
    const { signal } = this.listeners;
    window.addEventListener("keydown", this.onKeyDown, { signal });
    window.addEventListener("keyup", (event) => this.pressed.delete(event.code), { signal });
    window.addEventListener("blur", () => this.pressed.clear(), { signal });
    window.addEventListener("pointermove", this.onPointerMove, { signal });
    // Unlike "pointerdown", this also comes while the other button is held.
    surface.addEventListener("mousedown", (event) => {
      // The click that catches the mouse is no blow.
      if (event.button === 0 && document.pointerLockElement === surface) this.strikes = true;
    }, { signal });
    surface.addEventListener("click", () => void catchMouse(surface).catch(() => {}), { signal });
    // The right button throws the cables of the ghost.
    surface.addEventListener("contextmenu", (event) => event.preventDefault(), { signal });
  }

  dispose(): void {
    this.listeners.abort();
    if (document.pointerLockElement === this.surface) document.exitPointerLock();
  }

  private readonly onKeyDown = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey || isTyping(event.target)) return;
    if (event.code in MOVE_KEYS) event.preventDefault();
    this.mouse.adjust(event.code);
    this.pressed.add(event.code);
    if (event.repeat) return;
    if (this.guide && event.code in MOVE_KEYS) this.leaves = true;
    if (event.code === "KeyC") this.crouches = !this.crouches;
    if (event.code === "KeyV") this.shoulder = this.shoulder === 1 ? -1 : 1;
    // Whoever wants to run gets up.
    if (event.code.startsWith("Shift")) this.crouches = false;
  };

  private readonly onPointerMove = (event: PointerEvent) => {
    const locked = document.pointerLockElement === this.surface;
    const dragging = event.target === this.surface && event.buttons !== 0;
    if (!locked && !dragging) return;
    const [right, down] = this.mouse.read(event);
    if (right !== 0 || down !== 0) this.swing = undefined;
    this.yaw = wrapAngle(this.yaw - right);
    this.pitch = clamp(this.pitch - down, MIN_PITCH, MAX_PITCH);
    const { fence } = this;
    if (!fence) return;
    this.yaw = wrapAngle(fence.yaw + clamp(wrapAngle(this.yaw - fence.yaw), -fence.wide, fence.wide));
    this.pitch = clamp(this.pitch, -fence.down, fence.up);
  };

  /** Whether the player wanted to strike since somebody last asked. */
  takeStrike(): boolean {
    const { strikes } = this;
    this.strikes = false;
    return strikes;
  }

  /** Whether the player wanted to walk away from what holds them since somebody last asked. */
  takeLeave(): boolean {
    const { leaves } = this;
    this.leaves = false;
    return leaves;
  }

  /** Turns view and body at once, for somebody who is suddenly somewhere else. */
  turnTo(yaw: number): void {
    this.swing = undefined;
    this.pitch = LEVEL;
    this.yaw = this.facing.yaw = wrapAngle(yaw);
  }

  /** Turns the view to something, softly. */
  lookTo(yaw: number, pitch: number): void {
    this.swing = { yaw, pitch };
  }

  /** Reads the keys and turns the body. Called in every frame. `goes` is how the player moves. */
  update(goes: Flow, delta: number): void {
    if (!this.mayCrouch || this.guide) this.crouches = false;
    // Whoever is not led any more looks where they want.
    if (!this.guide) {
      this.swing = undefined;
      this.leaves = false;
    }
    const { guide, way, facing, swing } = this;
    if (swing) {
      const share = 1 - Math.exp(-SWINGS * delta);
      const left = wrapAngle(swing.yaw - this.yaw);
      this.yaw = wrapAngle(this.yaw + left * share);
      this.pitch += (swing.pitch - this.pitch) * share;
      if (Math.abs(left) < 0.01) this.swing = undefined;
    }
    if (guide) {
      const left = Math.hypot(guide.x, guide.z);
      // Whoever always runs is led at a walk as well, or they would run past the place.
      const share = this.pace ? WALK_SPEED / this.pace : 1;
      const speed = left > 0.01 ? (share * Math.min(1, left / NEAR)) / left : 0;
      [way.x, way.z, this.runs] = [guide.x * speed, guide.z * speed, false];
      if (left < NEAR) return facing.turnTo(guide.facing, delta);
    } else {
      let right = 0;
      let forward = 0;
      for (const code of this.pressed) {
        const direction = MOVE_KEYS[code];
        if (!direction) continue;
        right += direction[0];
        forward += direction[1];
      }
      right = clamp(right, -1, 1);
      forward = clamp(forward, -1, 1);
      const [sin, cos] = [Math.sin(this.yaw), Math.cos(this.yaw)];
      const long = Math.hypot(right, forward) || 1;
      way.x = (right * cos - forward * sin) / long;
      way.z = (-right * sin - forward * cos) / long;
      this.runs = this.pace !== undefined || this.pressed.has("ShiftLeft") || this.pressed.has("ShiftRight");
    }
    if (performance.now() < this.aimsUntil) return facing.turnTo(this.yaw, delta);
    const speed = this.runs ? RUN_SPEED : WALK_SPEED;
    facing.update(goes, { x: way.x * speed, z: way.z * speed }, this.yaw, delta);
  }

  /** Fills in the input for one fixed step. */
  write(input: MoveInput): void {
    input.moveX = Math.round(this.way.x * MOVE_AXIS_SCALE);
    input.moveZ = Math.round(this.way.z * MOVE_AXIS_SCALE);
    input.run = this.runs;
    input.crouch = this.crouches;
    input.yaw = this.facing.yaw;
    input.view = this.yaw;
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
