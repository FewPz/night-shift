import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from "@night-shift/shared";
import { eq } from "drizzle-orm";
import type { Database } from "../db/client";
import { rooms } from "../db/schema";

const MAX_CODE_ATTEMPTS = 5;

export function generateRoomCode(): string {
  // Bytes past the last full multiple of the alphabet would favour its first letters.
  const limit = 256 - (256 % ROOM_CODE_ALPHABET.length);
  let code = "";
  while (code.length < ROOM_CODE_LENGTH) {
    for (const byte of crypto.getRandomValues(new Uint8Array(ROOM_CODE_LENGTH))) {
      if (byte < limit && code.length < ROOM_CODE_LENGTH) {
        code += ROOM_CODE_ALPHABET[byte % ROOM_CODE_ALPHABET.length];
      }
    }
  }
  return code;
}

/** The code of a room. A public room is saved by everybody who is sent there, and the first code stays. */
export async function saveRoom(
  db: Database,
  room: { gameRoomId: string; createdBy: string },
  nextCode: () => string = generateRoomCode,
): Promise<string> {
  for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt++) {
    const [saved] = await db
      .insert(rooms)
      .values({ code: nextCode(), ...room })
      .onConflictDoNothing()
      .returning({ code: rooms.code });
    if (saved) return saved.code;
    const [known] = await db
      .select({ code: rooms.code })
      .from(rooms)
      .where(eq(rooms.gameRoomId, room.gameRoomId));
    if (known) return known.code;
  }
  throw new Error("Could not find an unused room code");
}

export async function findGameRoomId(db: Database, code: string): Promise<string | null> {
  const [room] = await db
    .select({ gameRoomId: rooms.gameRoomId })
    .from(rooms)
    .where(eq(rooms.code, code));
  return room?.gameRoomId ?? null;
}
