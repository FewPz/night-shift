import type { MatchRecord } from "@night-shift/shared";
import { and, count, desc, eq, inArray, lte, ne, or, type SQL, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Database } from "../db/client";
import { matches, matchPlayers, players } from "../db/schema";

/** How many matches of a history come at a time. */
const HISTORY_PAGE = 20;
/** How many places the leaderboard has. */
const PLACES = 50;

const isItsMatch = eq(matches.id, matchPlayers.matchId);
/** Matches that were cancelled stay in the history, and count nowhere. */
const isCounted = ne(matches.end, "ghost-left");

/** Does nothing if the match is there already. Returns false, and keeps nothing, if somebody in it is unknown or in it twice. */
export async function saveMatch(
  db: Database,
  { matchId, end, beganAt, endedAt, players: cast }: MatchRecord,
): Promise<boolean> {
  const known = await db.$count(players, inArray(players.id, cast.map(({ playerId }) => playerId)));
  if (known < cast.length) return false;
  await db.transaction(async (tx) => {
    const [saved] = await tx
      .insert(matches)
      .values({ id: matchId, end, beganAt: new Date(beganAt), endedAt: new Date(endedAt) })
      .onConflictDoNothing()
      .returning({ id: matches.id });
    if (saved) await tx.insert(matchPlayers).values(cast.map((player) => ({ ...player, matchId })));
  });
  return true;
}

/** What somebody has done in all of their matches. */
export async function statisticsOf(db: Database, playerId: string) {
  const [asSurvivor, asGhost] = [eq(matchPlayers.role, "survivor"), eq(matchPlayers.role, "ghost")];
  const matchesWhere = (...conditions: SQL[]) =>
    sql`count(*) filter (where ${and(...conditions)})`.mapWith(Number);
  const victim = alias(matchPlayers, "victim");
  const victims = db
    .select({ count: count() })
    .from(victim)
    .where(and(eq(victim.matchId, matchPlayers.matchId), eq(victim.role, "survivor"), eq(victim.life, "dead")));

  const [statistics] = await db
    .select({
      matches: count(),
      score: sql`coalesce(sum(${matchPlayers.score}), 0)`.mapWith(Number),
      best: sql`coalesce(max(${matchPlayers.score}), 0)`.mapWith(Number),
      asSurvivor: {
        matches: matchesWhere(asSurvivor),
        escaped: matchesWhere(asSurvivor, eq(matchPlayers.life, "escaped")),
        died: matchesWhere(asSurvivor, eq(matchPlayers.life, "dead")),
        // Whoever fled or died before had no part in it, as in `scoreOf`.
        beatGhost: matchesWhere(asSurvivor, eq(matches.end, "ghost-beaten"), inArray(matchPlayers.life, ["up", "down"])),
      },
      asGhost: {
        matches: matchesWhere(asGhost),
        victims: sql`coalesce(sum((${victims})) filter (where ${asGhost}), 0)`.mapWith(Number),
      },
    })
    .from(matchPlayers)
    .innerJoin(matches, isItsMatch)
    .where(and(eq(matchPlayers.playerId, playerId), isCounted));
  // Without any match there is still a row, full of zeros.
  return statistics!;
}

/** The matches of somebody, newest first: the first page, or the one after the match with the id `before`. */
export async function historyOf(db: Database, playerId: string, before?: string) {
  const last = (id: string) =>
    db.select({ endedAt: matches.endedAt, id: matches.id }).from(matches).where(eq(matches.id, id));
  const found = await db
    .select({
      matchId: matches.id,
      end: matches.end,
      endedAt: matches.endedAt,
      role: matchPlayers.role,
      life: matchPlayers.life,
      score: matchPlayers.score,
    })
    .from(matchPlayers)
    .innerJoin(matches, isItsMatch)
    .where(
      and(
        eq(matchPlayers.playerId, playerId),
        before ? sql`(${matches.endedAt}, ${matches.id}) < (${last(before)})` : undefined,
      ),
    )
    .orderBy(desc(matches.endedAt), desc(matches.id))
    .limit(HISTORY_PAGE + 1);
  return {
    matches: found
      .slice(0, HISTORY_PAGE)
      .map(({ endedAt, ...match }) => ({ ...match, endedAt: endedAt.getTime() })),
    hasMore: found.length > HISTORY_PAGE,
  };
}

/** Everybody by their total score, down to the last place, and the rank of whoever asks, even if it is below that. */
export async function leaderboardFor(db: Database, playerId?: string) {
  const total = sql`sum(${matchPlayers.score})`;
  // shortcut: adds up all matches of everybody for every visitor. That takes 0.2 s for 250,000 matches. Keep the totals in a
  // table of their own when there are more.
  const ranked = db
    .select({
      id: players.id,
      name: players.name,
      score: total.mapWith(Number).as("total"),
      rank: sql`rank() over (order by ${total} desc)`.mapWith(Number).as("rank"),
      place: sql`row_number() over (order by ${total} desc, ${players.name}, ${players.id})`
        .mapWith(Number)
        .as("place"),
    })
    .from(matchPlayers)
    .innerJoin(matches, isItsMatch)
    .innerJoin(players, eq(players.id, matchPlayers.playerId))
    .where(isCounted)
    .groupBy(players.id)
    .as("ranked");
  const found = await db
    .select()
    .from(ranked)
    .where(or(lte(ranked.place, PLACES), playerId ? eq(ranked.id, playerId) : undefined))
    .orderBy(ranked.place);
  const self = found.find(({ id }) => id === playerId);
  return {
    top: found
      .filter(({ place }) => place <= PLACES)
      .map(({ id, name, score, rank }) => ({ rank, name, score, isSelf: id === playerId })),
    self: self ? { rank: self.rank, score: self.score } : null,
  };
}
