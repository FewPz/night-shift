import type { MatchRecord } from "@night-shift/shared";
import { and, count, desc, eq, inArray, lte, isNotNull, ne, or, type SQL, sql } from "drizzle-orm";
import type { Database } from "../db/client";
import { matches, matchPlayers, players } from "../db/schema";

/** How many matches of a history come at a time. */
const HISTORY_PAGE = 20;
/** How many places the leaderboard has. */
const PLACES = 50;

const isItsMatch = eq(matches.id, matchPlayers.matchId);
/** Matches that were cancelled stay in the history, and count nowhere. */
const isCounted = ne(matches.end, "ghost-left");
/** Matches from before there were four kinds of score have another scale, so only newer ones count where scores are compared or added up. */
const hasParts = isNotNull(matchPlayers.part1);
/** What a kill was worth in those matches, when nothing else told how many there were. */
const KILL_BEFORE = 300;

type Cast = MatchRecord["players"][number];
/** What comes from the game-server. One from before sends no parts and no kills for the minute in which everything is replaced. */
export type SavedMatch = Omit<MatchRecord, "players"> & { players: readonly (Omit<Cast, "parts"> & Partial<Pick<Cast, "parts">>)[] };

/** Does nothing if the match is there already. Returns false, and keeps nothing, if somebody in it is unknown or in it twice. */
export async function saveMatch(
  db: Database,
  { matchId, end, beganAt, endedAt, players: cast }: SavedMatch,
): Promise<boolean> {
  const known = await db.$count(players, inArray(players.id, cast.map(({ playerId }) => playerId)));
  if (known < cast.length) return false;
  await db.transaction(async (tx) => {
    const [saved] = await tx
      .insert(matches)
      .values({ id: matchId, end, beganAt: new Date(beganAt), endedAt: new Date(endedAt) })
      .onConflictDoNothing()
      .returning({ id: matches.id });
    if (!saved) return;
    await tx.insert(matchPlayers).values(
      cast.map(({ parts, ...player }) => ({ ...player, matchId, part1: parts?.[0], part2: parts?.[1], part3: parts?.[2], part4: parts?.[3] })),
    );
  });
  return true;
}

/** What somebody has done in all of their matches, and what they have earned in those with parts. */
export async function statisticsOf(db: Database, playerId: string) {
  const [asSurvivor, asGhost] = [eq(matchPlayers.role, "survivor"), eq(matchPlayers.role, "ghost")];
  const matchesWhere = (...conditions: SQL[]) =>
    sql`count(*) filter (where ${and(...conditions)})`.mapWith(Number);
  const [statistics] = await db
    .select({
      matches: count(),
      score: sql`coalesce(sum(${matchPlayers.score}) filter (where ${hasParts}), 0)`.mapWith(Number),
      best: sql`coalesce(max(${matchPlayers.score}) filter (where ${hasParts}), 0)`.mapWith(Number),
      asSurvivor: {
        matches: matchesWhere(asSurvivor),
        escaped: matchesWhere(asSurvivor, eq(matchPlayers.life, "escaped")),
        died: matchesWhere(asSurvivor, eq(matchPlayers.life, "dead")),
        // Whoever fled or died before had no part in it. Nobody lies on the floor any more, but matches from before tell it.
        beatGhost: matchesWhere(asSurvivor, eq(matches.end, "ghost-beaten"), inArray(matchPlayers.life, ["up", "down"])),
      },
      asGhost: {
        matches: matchesWhere(asGhost),
        // Whoever was brought back lives at the end, but is one of them. An api from before keeps no kills.
        victims: sql`coalesce(sum(coalesce(${matchPlayers.kills}, ${matchPlayers.score} / ${KILL_BEFORE})) filter (where ${asGhost}), 0)`.mapWith(Number),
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

/** Everybody who has a match with parts, by their total score, down to the last place, and the rank of whoever asks, even if it is below that. */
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
    .where(and(isCounted, hasParts))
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
