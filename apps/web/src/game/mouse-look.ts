// Turning the view with the mouse, in a match and on the preview page of the building.

const STORE = "mouse-speed";
/** Radians for one pixel. */
const USUAL_SPEED = 0.0022;

/**
 * Catches the mouse. The browser is asked for its raw movement, because Windows speeds the
 * pointer up in fast gestures, and then the same gesture never turns the view by the same angle.
 */
export async function catchMouse(surface: HTMLElement): Promise<void> {
  try {
    await surface.requestPointerLock({ unadjustedMovement: true });
  } catch (error) {
    // Refused right after Esc. Some systems cannot give the raw movement, the usual one will do.
    if (error instanceof DOMException && error.name === "NotSupportedError") await surface.requestPointerLock();
  }
}

/** Turns what the mouse reports into angles. */
export class MouseLook {
  /** 1 is the usual speed. */
  speed = Number(localStorage.getItem(STORE)) || 1;
  private usual = 0;

  /** How far to turn right and down for this event, in radians. */
  read({ movementX, movementY }: MouseEvent): [right: number, down: number] {
    const size = Math.hypot(movementX, movementY);
    // Now and then Windows counts the hidden pointer being put back to the middle: one jump out of nowhere.
    const jump = size > 120 && size > this.usual * 8;
    this.usual = this.usual * 0.75 + Math.min(size, 200) * 0.25;
    if (jump) return [0, 0];
    return [movementX * USUAL_SPEED * this.speed, movementY * USUAL_SPEED * this.speed];
  }

  /** The keys - and = make it slower and faster. Says whether the key was one of them. */
  adjust(code: string): boolean {
    const step = { Minus: 1 / 1.15, NumpadSubtract: 1 / 1.15, Equal: 1.15, NumpadAdd: 1.15 }[code];
    if (!step) return false;
    this.speed = Math.max(0.1, Math.min(5, this.speed * step));
    localStorage.setItem(STORE, this.speed.toFixed(3));
    return true;
  }
}
