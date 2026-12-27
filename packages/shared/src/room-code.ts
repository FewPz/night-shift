export const ROOM_CODE_LENGTH = 6;

/** No 0/O, 1/I/L: codes are read aloud and typed by hand. */
export const ROOM_CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

const ROOM_CODE_PATTERN = new RegExp(`^[${ROOM_CODE_ALPHABET}]{${ROOM_CODE_LENGTH}}$`);

/** Returns the canonical form of a typed code, or null when it cannot be a room code. */
export function parseRoomCode(input: string): string | null {
  const code = input.replace(/[\s-]/g, "").toUpperCase();
  return ROOM_CODE_PATTERN.test(code) ? code : null;
}
