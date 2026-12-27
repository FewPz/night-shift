/** Longest step the spring takes at once, so that a slow frame cannot make it explode. */
const MAX_STEP = 1 / 30;

/**
 * A damped spring for things that hang or lean, such as hair, cables and the upper body. It
 * trails behind its target and swings past it on a sudden stop. For looks only.
 */
export class Sway {
  value = 0;
  private velocity = 0;

  constructor(
    private readonly stiffness: number,
    private readonly damping: number,
    private readonly min: number,
    private readonly max: number,
  ) {}

  update(target: number, delta: number): number {
    let left = Math.min(delta, 0.1);
    while (left > 0) {
      const dt = Math.min(left, MAX_STEP);
      left -= dt;
      this.velocity += ((target - this.value) * this.stiffness - this.velocity * this.damping) * dt;
      this.value += this.velocity * dt;
      if (this.value < this.min || this.value > this.max) {
        this.value = Math.max(this.min, Math.min(this.max, this.value));
        this.velocity = 0;
      }
    }
    return this.value;
  }
}
