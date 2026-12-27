export const PLAYER_NAME_MAX_LENGTH = 16;

const graphemes = new Intl.Segmenter("th", { granularity: "grapheme" });

/**
 * Cleans a display name, or returns null when nothing usable is left.
 * Length counts what a reader sees, so Thai vowels and tone marks are not charged extra.
 */
export function normalizePlayerName(input: string): string | null {
  const name = input
    .normalize("NFC")
    // Control, invisible formatting, private-use and unassigned characters.
    .replace(/\p{C}/gu, "")
    .replace(/\s+/gu, " ")
    .trim();
  if (!/[\p{L}\p{N}]/u.test(name)) return null;

  // The code point cap stops a single letter from carrying endless combining marks.
  const length = [...graphemes.segment(name)].length;
  if (length > PLAYER_NAME_MAX_LENGTH || [...name].length > PLAYER_NAME_MAX_LENGTH * 3) return null;
  return name;
}
