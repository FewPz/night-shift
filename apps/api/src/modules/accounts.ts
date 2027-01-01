import { and, asc, count, eq, exists, inArray } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Database } from "../db/client";
import { joinedPlayers, matchPlayers, players, rooms, sessions, userAccounts, users } from "../db/schema";
import { isGuestWith, type Player, playerColumns } from "./sessions";

/** Has no matches and no session. Friends can still be on their way to a room when whoever has opened it deletes their account. */
const NOBODY = "00000000-0000-4000-8000-000000000000";

type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

/** The player of an account. Whoever is new has none until they have chosen a name. */
export async function playerOf(db: Database | Transaction, userId: string): Promise<Player | null> {
  const [player] = await db.select(playerColumns).from(players).where(eq(players.userId, userId));
  return player ?? null;
}

/** With which companies somebody can log in to their account. */
export async function providersOf(db: Database, userId: string): Promise<string[]> {
  const found = await db
    .select({ provider: userAccounts.providerId })
    .from(userAccounts)
    .where(eq(userAccounts.userId, userId))
    .orderBy(asc(userAccounts.createdAt));
  return found.map(({ provider }) => provider);
}

/** The guest of this browser, and how many matches they have. */
export async function guestWith(db: Database, sessionToken: string) {
  const [guest] = await db
    .select({ ...playerColumns, matches: count(matchPlayers.matchId) })
    .from(sessions)
    .innerJoin(players, eq(players.id, sessions.playerId))
    .leftJoin(matchPlayers, eq(matchPlayers.playerId, players.id))
    .where(isGuestWith(sessionToken))
    .groupBy(players.id);
  return guest ?? null;
}

/** One after the other for each account, whatever two tabs want from it. False if it was deleted meanwhile. */
async function holdAccount(tx: Transaction, userId: string): Promise<boolean> {
  const held = await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for("update");
  return held.length > 0;
}

/** Gives a name to somebody new who has logged in. If their account has a player by now, it stays as it is. */
export async function createPlayerFor(db: Database, userId: string, name: string): Promise<Player | null> {
  return db.transaction(async (tx) => {
    if (!(await holdAccount(tx, userId))) return null;
    const known = await playerOf(tx, userId);
    if (known) return known;
    const [created] = await tx.insert(players).values({ name, userId }).returning(playerColumns);
    return created ?? null;
  });
}

async function findGuest(tx: Transaction, sessionToken: string): Promise<string | undefined> {
  const [guest] = await tx
    .select({ id: players.id })
    .from(sessions)
    .innerJoin(players, eq(players.id, sessions.playerId))
    .where(isGuestWith(sessionToken))
    // Nobody else can take the same guest meanwhile.
    .for("no key update", { of: players });
  return guest?.id;
}

/** From now on only the account leads to this player: the cookie that the browser still has is worth nothing. */
async function giveTo(tx: Transaction, userId: string, guestId: string) {
  await tx.update(players).set({ userId }).where(eq(players.id, guestId));
  await tx.delete(sessions).where(eq(sessions.playerId, guestId));
}

/** The guest becomes the player of an account that has none yet, and stays who they are. Does nothing if it has one. */
export async function bindGuest(db: Database, userId: string, sessionToken: string): Promise<void> {
  await db.transaction(async (tx) => {
    if (!(await holdAccount(tx, userId)) || (await playerOf(tx, userId))) return;
    const guestId = await findGuest(tx, sessionToken);
    if (guestId) await giveTo(tx, userId, guestId);
  });
}

/**
 * Everything that the guest of this browser has done belongs to the player of the account from now on. If both were in the same
 * match, what the account has of it stays, because nobody gets the points of two.
 */
export async function joinGuest(db: Database, userId: string, sessionToken: string): Promise<void> {
  await db.transaction(async (tx) => {
    if (!(await holdAccount(tx, userId))) return;
    const guestId = await findGuest(tx, sessionToken);
    if (!guestId) return;
    const own = await playerOf(tx, userId);
    if (!own) return giveTo(tx, userId, guestId);

    // A match that is saved in the same moment comes before this or after it, see `saveMatch`.
    await tx
      .select({ id: players.id })
      .from(players)
      .where(inArray(players.id, [guestId, own.id]))
      .orderBy(asc(players.id))
      .for("update");
    const ofAccount = alias(matchPlayers, "of_account");
    const wereBothThere = tx
      .select({ matchId: ofAccount.matchId })
      .from(ofAccount)
      .where(and(eq(ofAccount.matchId, matchPlayers.matchId), eq(ofAccount.playerId, own.id)));
    await tx.delete(matchPlayers).where(and(eq(matchPlayers.playerId, guestId), exists(wereBothThere)));
    await tx.update(matchPlayers).set({ playerId: own.id }).where(eq(matchPlayers.playerId, guestId));
    await tx.update(rooms).set({ createdBy: own.id }).where(eq(rooms.createdBy, guestId));
    await tx.insert(joinedPlayers).values({ id: guestId, playerId: own.id });
    await tx.delete(players).where(eq(players.id, guestId));
  });
}

/** Deletes everything about somebody: their account, their player with the name, and what became of them in every match. */
export async function deleteAccount(db: Database, userId: string): Promise<void> {
  await db.transaction(async (tx) => {
    if (!(await holdAccount(tx, userId))) return;
    const player = await playerOf(tx, userId);
    if (player) {
      const isTheirs = eq(rooms.createdBy, player.id);
      if ((await tx.$count(rooms, isTheirs)) > 0) {
        await tx.insert(players).values({ id: NOBODY, name: "-" }).onConflictDoNothing();
        await tx.update(rooms).set({ createdBy: NOBODY }).where(isTheirs);
      }
      await tx.delete(players).where(eq(players.id, player.id));
    }
    await tx.delete(users).where(eq(users.id, userId));
  });
}
