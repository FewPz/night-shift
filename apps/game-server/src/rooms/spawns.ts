import { IT_BUILDING, type Standing } from "@night-shift/shared/map";

/** Nobody begins nearer to the ghost than this, in metres. */
export const APART = 20;

/** Where everybody is when a match begins: each of them somewhere else, and nobody near the ghost. */
export function drawSpawns(survivors: number, random: () => number = Math.random): [ghost: Standing, ...survivors: Standing[]] {
  const { spawns } = IT_BUILDING.data;
  const draw = (places: readonly Standing[]) => places[Math.floor(random() * places.length)]!;
  const ghost = draw(spawns);
  const far = spawns.filter(({ at: [x, y, z] }) => Math.hypot(x - ghost.at[0], y - ghost.at[1], z - ghost.at[2]) > APART);
  const drawn: Standing[] = [];
  while (drawn.length < survivors) drawn.push(draw(far.filter((spawn) => !drawn.includes(spawn))));
  return [ghost, ...drawn];
}
