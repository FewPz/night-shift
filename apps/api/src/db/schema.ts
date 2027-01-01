import { KEPT_LIVES, MATCH_ENDS, ROLES } from "@night-shift/shared";
import { index, integer, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";

const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();

export const players = pgTable("players", {
  id: uuid().primaryKey().defaultRandom(),
  name: text().notNull(),
  createdAt: createdAt(),
});

export const sessions = pgTable(
  "sessions",
  {
    /** SHA-256 of the cookie value, so a leaked table cannot be used to sign in. */
    tokenHash: text().primaryKey(),
    playerId: uuid()
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [index().on(table.playerId)],
);

export const rooms = pgTable("rooms", {
  /** What players type and what appears in the invite link. */
  code: text().primaryKey(),
  /** The Colyseus room this code points to. */
  gameRoomId: text().notNull().unique(),
  createdBy: uuid()
    .notNull()
    .references(() => players.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
});

/** Every match that is over, as the game server has sent it. Also those that were cancelled. */
export const matches = pgTable("matches", {
  /** Drawn by the game server. */
  id: uuid().primaryKey(),
  end: text({ enum: MATCH_ENDS }).notNull(),
  beganAt: timestamp({ withTimezone: true }).notNull(),
  endedAt: timestamp({ withTimezone: true }).notNull(),
});

/** What became of everybody in a match. Statistics are worked out from these rows, and kept nowhere. */
export const matchPlayers = pgTable(
  "match_players",
  {
    matchId: uuid()
      .notNull()
      .references(() => matches.id, { onDelete: "cascade" }),
    playerId: uuid()
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    role: text({ enum: ROLES }).notNull(),
    life: text({ enum: KEPT_LIVES }).notNull(),
    /** The sum of the parts. Matches from before there were any have another scale, so nothing may add both up. */
    score: integer().notNull(),
    // How much somebody has of each of the `KINDS` of their side, in that order. Matches from before have none.
    part1: integer(),
    part2: integer(),
    part3: integer(),
    part4: integer(),
    /** Only a ghost has them. */
    kills: integer(),
  },
  // The key finds everybody in a match, and the index all matches of somebody.
  (table) => [primaryKey({ columns: [table.matchId, table.playerId] }), index().on(table.playerId)],
);
