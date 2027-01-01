import type { Perk } from "@night-shift/shared";
import "../../styles/perks.css";

/** One stroke of a thick pen after the other, in a square of 48. */
const STROKES: Readonly<Record<Perk, readonly string[]>> = {
  // An open hand that has just been somewhere else.
  hands: ["M19 40 C15 34 12 29 10 25 C12 22 15 24 18 28 L16 12 C17 9 20 9 21 12 L23 23 L24 8 C25 5 28 5 28 9 L29 23 L32 11 C33 8 36 9 35 13 L34 26 L38 19 C40 17 42 19 41 22 C39 30 37 36 33 41 Z", "M4 15 L10 16", "M3 32 L9 32", "M6 41 L12 39"],
  lungs: ["M24 6 L24 20 M24 19 L18 25 M24 19 L30 25", "M18 14 C10 17 6 27 6 38 C6 43 11 43 15 40 C19 37 20 34 20 29 Z", "M30 14 C38 17 42 27 42 38 C42 43 37 43 33 40 C29 37 28 34 28 29 Z"],
  // A bag with a cross on it.
  aid: ["M6 16 L42 15 L43 41 L5 42 Z", "M17 15 C17 7 31 7 31 15", "M24 21 L24 36 M16 29 L32 28"],
  // A prompt that waits for a command.
  admin: ["M4 8 L44 7 L43 41 L5 42 Z", "M12 18 L20 25 L12 32", "M24 33 L35 33"],
};

/** What a perk looks like, drawn by hand. Its name has to stand beside it, or be told to whoever cannot see it. */
export function PerkIcon({ perk }: { perk: Perk }) {
  return (
    <svg className="perk-icon" viewBox="0 0 48 48" aria-hidden="true">
      {STROKES[perk].map((way) => <path key={way} d={way} />)}
    </svg>
  );
}
