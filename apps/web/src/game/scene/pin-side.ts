import type { OnScreen } from "./on-screen";

/** On which side of the circle of a pin its words are. At the edge of the screen there are none. */
export type Side = "right" | "left" | "edge";

interface Spot {
  x: number;
  y: number;
}

/** From this share of the screen on, the words would not have room to the right of the circle. */
const RIGHT = 0.8;
/** The words begin so many pixels beside the middle of the circle, and take so many at most. They reach so far up and down. */
const WORDS = { from: 40, wide: 220, high: 46 };
/** The same for half of the name over the head of a friend. */
const NAME = { wide: 60, high: 20 };
/** Words that have made way only go back once they have so much more room, or they would jump to and fro. */
const MORE = 30;

/** `names` are where the names of the friends are on the screen, which nobody could read below the words of a pin. `was` is the side of the last picture. */
export function sideOf({ x, y, way, isInView }: OnScreen, names: readonly Spot[], width: number, was?: Side): Side {
  if (way !== undefined && !isInView) return "edge";
  const [first, other]: [Side, Side] = x > width * RIGHT ? ["left", "right"] : ["right", "left"];
  const isTaken = (side: Side, more: number) =>
    names.some((name) => {
      const beside = side === "right" ? name.x - x : x - name.x;
      return beside > WORDS.from - NAME.wide - more && beside < WORDS.from + WORDS.wide + NAME.wide + more && Math.abs(name.y - y) < WORDS.high + NAME.high + more;
    });
  return isTaken(first, was === other ? MORE : 0) && !isTaken(other, 0) ? other : first;
}
