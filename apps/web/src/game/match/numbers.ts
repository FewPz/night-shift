import { useState } from "react";
import type { RosterEntry } from "./match-session";

/** Gives everybody a number from 0 on, which they keep for as long as they stay. */
export function useNumbers(roster: readonly RosterEntry[]): ReadonlyMap<string, number> {
  const [numbers] = useState(() => new Map<string, number>());
  for (const id of numbers.keys()) if (!roster.some((player) => player.id === id)) numbers.delete(id);
  for (const { id } of roster) {
    if (numbers.has(id)) continue;
    const taken = new Set(numbers.values());
    let free = 0;
    while (taken.has(free)) free++;
    numbers.set(id, free);
  }
  return numbers;
}
