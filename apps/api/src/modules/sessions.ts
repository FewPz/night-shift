import { and, eq, gt, isNull } from "drizzle-orm";
import type { Database } from "../db/client";
import { players, sessions } from "../db/schema";

/** The name is its own, because a browser keeps the cookies of every project on localhost together, whatever their ports. */
export const GUEST_COOKIE = "nightShiftSession";
export const SESSION_LIFETIME_SECONDS = 30 * 24 * 60 * 60;
const RENEWED_AFTER_SECONDS = 24 * 60 * 60;

export interface Player {
  id: string;
  name: string;
}

export const playerColumns = { id: players.id, name: players.name };

/** Finds the session of a guest. Somebody who belongs to an account can only be reached with that. */
export const isGuestWith = (token: string) =>
  and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, new Date()), isNull(players.userId));

const hashToken = (token: string) => new Bun.CryptoHasher("sha256").update(token).digest("hex");
const nextExpiry = () => new Date(Date.now() + SESSION_LIFETIME_SECONDS * 1000);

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
      expiresAt: nextExpiry(),
    });
    return created;
  });
  return { player, sessionToken };
}

/**
 * The guest behind a session. It gets its full time again when they come back, or everything that they have done would be
 * lost with it. That is a write, so it only happens once a day. `renewed` says that the cookie needs more time as well.
 */
export async function findPlayerBySession(
  db: Database,
  sessionToken: string,
): Promise<{ player: Player; renewed: boolean } | null> {
  const [found] = await db
    .select({ player: playerColumns, expiresAt: sessions.expiresAt })
    .from(sessions)
    .innerJoin(players, eq(players.id, sessions.playerId))
    .where(isGuestWith(sessionToken));
  if (!found) return null;
  const expiresAt = nextExpiry();
  const renewed = expiresAt.getTime() - found.expiresAt.getTime() > RENEWED_AFTER_SECONDS * 1000;
  if (renewed) await db.update(sessions).set({ expiresAt }).where(eq(sessions.tokenHash, hashToken(sessionToken)));
  return { player: found.player, renewed };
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
