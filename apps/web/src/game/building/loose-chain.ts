import { type Box3, Matrix4, Vector3 } from "three";

const GRAVITY = 9.81;
/** The share of its height that is left of a chain on the floor. */
const FLAT = 0.09;
/** How many times as wide it is there along the door and away from it, how far in front of the door, in metres, and how much it turns, in radians. */
const [ALONG, AWAY, OFF, TURNS] = [1.25, 2.6, 0.17, 0.5];

/** Whether a chain that came off so many seconds ago still moves. */
export const stillFalls = (since: number): boolean => since < 1;

/**
 * Moves the corners of a chain to where they are so many seconds after it came off its door. It hung in that box, over a floor
 * at that height, and `inside` is somewhere in front of the door. First all of it falls, and then it piles up from below.
 */
export function fall(into: Matrix4, { min, max }: Box3, floor: number, inside: Vector3, since: number): Matrix4 {
  middle.set((min.x + max.x) / 2, min.y, (min.z + max.z) / 2);
  const high = min.y - floor;
  const lands = Math.sqrt((2 * high) / GRAVITY);
  const down = Math.min(high, (GRAVITY * since * since) / 2);
  const left = Math.max(FLAT, 1 - (Math.max(0, since - lands) * GRAVITY * lands) / (max.y - min.y));
  const lies = (1 - left) / (1 - FLAT);
  // Every door stands along one of the two axes of the map.
  const isAlongX = Math.abs(inside.x - middle.x) < Math.abs(inside.z - middle.z);
  const [along, away] = [1 + (ALONG - 1) * lies, 1 + (AWAY - 1) * lies];
  const off = OFF * (down / high);
  return into
    .makeTranslation(
      middle.x + (isAlongX ? 0 : Math.sign(inside.x - middle.x) * off),
      middle.y - down,
      middle.z + (isAlongX ? Math.sign(inside.z - middle.z) * off : 0),
    )
    .multiply(step.makeRotationY(TURNS * lies))
    .multiply(step.makeScale(isAlongX ? along : away, left, isAlongX ? away : along))
    .multiply(step.makeTranslation(-middle.x, -middle.y, -middle.z));
}

const [middle, step] = [new Vector3(), new Matrix4()];
