import { type Exit, IT_BUILDING } from "@night-shift/shared/map";

/** The ids of so many more ways out that can be opened now. No two of a match lead to the same stairs, so that nobody knows one from another. `open` are those that are open already. */
export function drawWaysOut(count: number, open: readonly string[] = [], random: () => number = Math.random): string[] {
  const draw = <T>(from: T[]): T => from.splice(Math.floor(random() * from.length), 1)[0]!;
  const places = new Map<string, Exit[]>();
  for (const exit of IT_BUILDING.data.exits) {
    const place = exit.stair ?? exit.id;
    places.set(place, [...(places.get(place) ?? []), exit]);
  }
  const left = [...places.values()].filter((exits) => !exits.some(({ id }) => open.includes(id)));
  return Array.from({ length: count }, () => draw(draw(left)).id);
}
