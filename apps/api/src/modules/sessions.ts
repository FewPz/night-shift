import { and, eq, gt } from "drizzle-orm";
import type { Database } from "../db/client";
import { players, sessions } from "../db/schema";

export const SESSION_LIFETIME_SECONDS = 30 * 24 * 60 * 60;

export interface Player {
  id: string;
  name: string;
}

const playerColumns = { id: players.id, name: players.name };

const hashToken = (token: string) => new Bun.CryptoHasher("sha256").update(token).digest("hex");

export async function createGuest(
  db: Database,
  name: string,
): Promise<{ player: Player; sessionToken: string }> {
  const sessionToken = crypto.getRandomValues(new Uint8Array(32)).toBase64({ alphabet: "base64url" });
  const player = await db.transaction(async (tx) => {
    const [created] = await tx.insert(players).values({ name }).returning(playerColumns);
    if (!created) throw new Error("Player insert returned no row");
    await tx.insert(sessions).values({
      tokenHash: hashToken(sessionToken),
      playerId: created.id,
      expiresAt: new Date(Date.now() + SESSION_LIFETIME_SECONDS * 1000),
    });
    return created;
  });
  return { player, sessionToken };
}

export async function findPlayerBySession(
  db: Database,
  sessionToken: string,
): Promise<Player | null> {
  const [player] = await db
    .select(playerColumns)
    .from(sessions)
    .innerJoin(players, eq(players.id, sessions.playerId))
    .where(and(eq(sessions.tokenHash, hashToken(sessionToken)), gt(sessions.expiresAt, new Date())));
  return player ?? null;
}

export async function renamePlayer(db: Database, id: string, name: string): Promise<Player> {
  const [player] = await db
    .update(players)
    .set({ name })
    .where(eq(players.id, id))
    .returning(playerColumns);
  if (!player) throw new Error("Renamed a player that does not exist");
  return player;
}
