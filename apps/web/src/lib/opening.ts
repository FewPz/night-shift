/** When the doors open, from `OPENS_AT`. Undefined if that is empty: the game is open then. */
export function openingTime(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const time = Date.parse(value);
  // A mistake in it must not open the game too early without anybody noticing.
  if (Number.isNaN(time)) throw new Error(`OPENS_AT is not a date: ${value}`);
  return time;
}

/** Whole seconds that are left. Zero comes at the moment of the opening, and not a second before. */
export const secondsUntil = (time: number, now: number) => Math.max(0, Math.ceil((time - now) / 1000));

/** What the four fields of the countdown show. */
export function fieldsOf(seconds: number) {
  const two = (value: number) => String(value).padStart(2, "0");
  return [
    { name: "วัน", digits: two(Math.floor(seconds / 86_400)) },
    { name: "ชั่วโมง", digits: two(Math.floor(seconds / 3600) % 24) },
    { name: "นาที", digits: two(Math.floor(seconds / 60) % 60) },
    { name: "วินาที", digits: two(seconds % 60) },
  ];
}
