import { index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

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
