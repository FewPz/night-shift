import { EXITS_PER_MATCH } from "@night-shift/shared";
import { type Exit, IT_BUILDING } from "@night-shift/shared/map";

/** The ids of the ways out that can be opened in a match. No two of them lead to the same stairs, so that nobody knows one from another. */
export function drawWaysOut(random: () => number = Math.random): string[] {
  const draw = <T>(from: T[]): T => from.splice(Math.floor(random() * from.length), 1)[0]!;
  const places = new Map<string, Exit[]>();
  for (const exit of IT_BUILDING.data.exits) {
    const place = exit.stair ?? exit.id;
    places.set(place, [...(places.get(place) ?? []), exit]);
  }
  const left = [...places.values()];
  return Array.from({ length: EXITS_PER_MATCH }, () => draw(draw(left)).id);
}
