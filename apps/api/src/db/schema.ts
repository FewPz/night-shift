import { KEPT_LIVES, MATCH_ENDS, ROLES } from "@night-shift/shared";
import { boolean, index, integer, pgTable, primaryKey, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";

const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();

export const players = pgTable("players", {
  id: uuid().primaryKey().defaultRandom(),
  name: text().notNull(),
  createdAt: createdAt(),
  /** The account that they belong to. Guests have none. */
  userId: uuid()
    .unique()
    .references(() => users.id, { onDelete: "set null" }),
});

/** Guests. Whoever has logged in has one of the `userSessions` instead. */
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

/**
 * Guests whose history now belongs to the player of an account. They are no players any more, but a match that they were still in
 * comes later, and with their old id.
 */
export const joinedPlayers = pgTable(
  "joined_players",
  {
    /** What the guest was in `players`. */
    id: uuid().primaryKey(),
    playerId: uuid()
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (table) => [index().on(table.playerId)],
);

// The four tables of Better Auth. It asks for all of these columns, also for those that `modules/login.ts` keeps empty.

const updatedAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();

export const users = pgTable("users", {
  id: uuid().primaryKey().defaultRandom(),
  /** Always empty. The name that others see is that of the player. */
  name: text().notNull(),
  /** Not the address, but a code that is made from it and the secret, to know it again. */
  email: text().notNull().unique(),
  emailVerified: boolean().notNull().default(false),
  /** Always empty. */
  image: text(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const userSessions = pgTable(
  "user_sessions",
  {
    id: uuid().primaryKey().defaultRandom(),
    /** Of no use without `BETTER_AUTH_SECRET`, which signs it in the cookie. */
    token: text().notNull().unique(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    /** Always empty, like the next one. */
    ipAddress: text(),
    userAgent: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index().on(table.userId)],
);

/** With which accounts of other companies somebody logs in. */
export const userAccounts = pgTable(
  "user_accounts",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    providerId: text().notNull(),
    /** Who they are there. */
    accountId: text().notNull(),
    scope: text(),
    // Always empty: nothing is ever asked there after the login.
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    accessTokenExpiresAt: timestamp({ withTimezone: true }),
    refreshTokenExpiresAt: timestamp({ withTimezone: true }),
    password: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [unique().on(table.providerId, table.accountId), index().on(table.userId)],
);

/** Logins that have begun. They are of no use after ten minutes. */
export const verifications = pgTable(
  "verifications",
  {
    id: uuid().primaryKey().defaultRandom(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index().on(table.identifier)],
);
