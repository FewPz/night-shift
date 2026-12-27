import { MOVE_AXIS_SCALE } from "@night-shift/shared/movement";
import type { MoveInput } from "@night-shift/shared/net";
import { catchMouse, MouseLook } from "../mouse-look";

const MIN_PITCH = -1.1;
const MAX_PITCH = 0.9;
/** Seconds for the character to close most of the gap to its new facing direction. */
const TURN_TIME = 0.08;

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

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && target.closest("input, textarea, dialog") !== null;

/**
 * Keyboard and mouse state, read once per frame. Keys are matched by `event.code`, so they
 * work with a Thai layout. Ctrl is never used: Ctrl+W would close the tab.
 */
export class Controls {
  /** Camera angles in radians. Yaw 0 looks towards -z. */
  yaw = 0;
  pitch = -0.15;
  /** Direction the character faces. */
  facing = 0;
  /** As long as there is one, keys do not move the character. */
  guide: Guide | undefined;

  private readonly pressed = new Set<string>();
  private readonly mouse = new MouseLook();
  private readonly listeners = new AbortController();

  constructor(private readonly surface: HTMLElement) {
    const { signal } = this.listeners;
    window.addEventListener("keydown", this.onKeyDown, { signal });
    window.addEventListener("keyup", (event) => this.pressed.delete(event.code), { signal });
    window.addEventListener("blur", () => this.pressed.clear(), { signal });
    window.addEventListener("pointermove", this.onPointerMove, { signal });
    surface.addEventListener("click", () => void catchMouse(surface).catch(() => {}), { signal });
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
  };

  private readonly onPointerMove = (event: PointerEvent) => {
    const locked = document.pointerLockElement === this.surface;
    const dragging = event.target === this.surface && event.buttons !== 0;
    if (!locked && !dragging) return;
    const [right, down] = this.mouse.read(event);
    this.yaw = wrapAngle(this.yaw - right);
    this.pitch = clamp(this.pitch - down, MIN_PITCH, MAX_PITCH);
  };

  /** Fills in the input for one fixed step of `dt` seconds. */
  write(input: MoveInput, dt: number): void {
    if (this.guide) return this.follow(this.guide, input, dt);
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

    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const x = right * cos - forward * sin;
    const z = -right * sin - forward * cos;
    const length = Math.hypot(x, z);

    if (length > 0) this.turn(Math.atan2(-x, -z), dt);
    const scale = length > 0 ? MOVE_AXIS_SCALE / length : 0;
    input.moveX = Math.round(x * scale);
    input.moveZ = Math.round(z * scale);
    input.run = this.pressed.has("ShiftLeft") || this.pressed.has("ShiftRight");
    input.yaw = this.facing;
  }

  private follow({ x, z, facing }: Guide, input: MoveInput, dt: number): void {
    const left = Math.hypot(x, z);
    this.turn(left > NEAR ? Math.atan2(-x, -z) : facing, dt);
    const scale = left > 0.01 ? (MOVE_AXIS_SCALE * Math.min(1, left / NEAR)) / left : 0;
    input.moveX = Math.round(x * scale);
    input.moveZ = Math.round(z * scale);
    input.run = false;
    input.yaw = this.facing;
  }

  private turn(to: number, dt: number): void {
    this.facing = wrapAngle(this.facing + wrapAngle(to - this.facing) * (1 - Math.exp(-dt / TURN_TIME)));
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function wrapAngle(angle: number): number {
  return angle - Math.PI * 2 * Math.round(angle / (Math.PI * 2));
}
