/** Along the floor, in metres a second. */
export interface Flow {
  x: number;
  z: number;
}

/** How fast the body turns, in shares a second: while it goes somewhere, and on the spot. */
const [GOING, STANDING] = [13, 7.5];
/** Slower than this nobody goes anywhere, and whoever has let go of the keys comes to a stand below the second one. */
const [STANDS, STOPS] = [0.35, 1.7];
/** How much the way that they want to go counts, next to the one that they still go. */
const WISH = 0.6;
/** Somebody who stands turns their body once they look so far to the side, until so little is left. */
const [TURNS, TURNED] = [1.05, 0.05];

/**
 * Which way the body of a player faces: where they go, and where they look when they stand. It turns with some weight,
 * and never jumps. For looks only.
 */
export class Facing {
  /** In radians. 0 looks towards -z. */
  yaw = 0;
  private rate = 0;
  private wanted = 0;
  private turnsToView = false;

  /** `goes` is how they move, `wishes` how they want to, and `view` the direction in which they look. */
  update(goes: Flow, wishes: Flow, view: number, delta: number): void {
    const wants = wishes.x !== 0 || wishes.z !== 0;
    const stands = !wants && Math.hypot(goes.x, goes.z) < STOPS;
    if (!stands) {
      // Whoever turns back has to stop first, and turns around while they do.
      const [x, z] = [goes.x + wishes.x * WISH, goes.z + wishes.z * WISH];
      if (Math.hypot(x, z) > STANDS) this.wanted = Math.atan2(-x, -z);
      this.turnsToView = false;
    } else {
      // After a small step they do not turn to the side any further, only to turn back again.
      const aside = Math.max(Math.abs(wrapAngle(view - this.yaw)), Math.abs(wrapAngle(view - this.wanted)));
      this.turnsToView = aside > (this.turnsToView ? TURNED : TURNS);
      if (this.turnsToView) this.wanted = view;
    }
    this.turn(this.wanted, stands ? STANDING : GOING, delta);
  }

  /** Turns on the spot, to something that they came for. */
  turnTo(yaw: number, delta: number): void {
    this.wanted = yaw;
    this.turnsToView = false;
    this.turn(yaw, GOING, delta);
  }

  /** A spring that does not swing past its end, however long the last picture took. */
  private turn(to: number, speed: number, delta: number): void {
    const off = wrapAngle(this.yaw - to);
    const pull = this.rate + speed * off;
    const left = Math.exp(-speed * delta);
    this.yaw = wrapAngle(to + (off + pull * delta) * left);
    this.rate = (this.rate - pull * speed * delta) * left;
  }
}

export function wrapAngle(angle: number): number {
  return angle - Math.PI * 2 * Math.round(angle / (Math.PI * 2));
}
