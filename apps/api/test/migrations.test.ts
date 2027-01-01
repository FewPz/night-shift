import { expect, test } from "bun:test";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { readMigrationFiles } from "drizzle-orm/migrator";

const MIGRATIONS = readMigrationFiles({ migrationsFolder: join(import.meta.dir, "../drizzle") });

test("the kills of matches from before are worked out from what they were worth, and an api from before still works", async () => {
  const db = new PGlite();
  const apply = async (from: number, to?: number) => {
    for (const statement of MIGRATIONS.slice(from, to).flatMap(({ sql }) => sql)) await db.exec(statement);
  };
  await apply(0, 2);
  const [ghost, one, two] = Array.from({ length: 3 }, () => crypto.randomUUID()) as [string, string, string];
  for (const id of [ghost, one, two]) await db.query("insert into players (id, name) values ($1, 'x')", [id]);
  const addMatch = async (...cast: [id: string, role: string, score: number][]) => {
    const match = crypto.randomUUID();
    await db.query(`insert into matches (id, "end", began_at, ended_at) values ($1, 'escaped', now(), now())`, [match]);
    for (const [id, role, score] of cast) {
      await db.query("insert into match_players (match_id, player_id, role, life, score) values ($1, $2, $3, 'up', $4)", [match, id, role, score]);
    }
  };
  await addMatch([ghost, "ghost", 600], [one, "survivor", 1000], [two, "survivor", 200]);
  await addMatch([two, "ghost", 0], [one, "survivor", 200]);
  await apply(2, 3);
  await addMatch([one, "ghost", 300], [two, "survivor", 0]);
  const { rows } = await db.query("select role, score, kills, num_nonnulls(part1, part2, part3, part4) as parts from match_players order by role, score, kills");
  expect(rows).toEqual([
    { role: "ghost", score: 0, kills: 0, parts: 0 },
    // That one came after the migration, so `statisticsOf` has to work it out.
    { role: "ghost", score: 300, kills: null, parts: 0 },
    { role: "ghost", score: 600, kills: 2, parts: 0 },
    ...[0, 200, 200, 1000].map((score) => ({ role: "survivor", score, kills: null, parts: 0 })),
  ]);
  await db.close();
});

test("the accounts take nothing away, and an api from before still works with them", async () => {
  const db = new PGlite();
  const apply = async (from: number, to?: number) => {
    for (const statement of MIGRATIONS.slice(from, to).flatMap(({ sql }) => sql)) await db.exec(statement);
  };
  const tables = ["players", "sessions", "rooms", "matches", "match_players"];
  const all = () => Promise.all(tables.map(async (table) => (await db.query(`select * from ${table} order by 1, 2`)).rows));
  /** What an api from before writes. */
  const play = async (code: string) => {
    const [player, match] = [crypto.randomUUID(), crypto.randomUUID()];
    await db.query("insert into players (id, name) values ($1, 'x')", [player]);
    await db.query("insert into sessions (token_hash, player_id, expires_at) values ($1, $2, now())", [`hash of ${code}`, player]);
    await db.query("insert into rooms (code, game_room_id, created_by) values ($1, $1, $2)", [code, player]);
    await db.query(`insert into matches (id, "end", began_at, ended_at) values ($1, 'escaped', now(), now())`, [match]);
    await db.query("insert into match_players (match_id, player_id, role, life, score, part1, kills) values ($1, $2, 'ghost', 'up', 25, 25, 1)", [match, player]);
  };
  await apply(0, 3);
  await play("AAAAAA");
  const before = await all();
  await apply(3, 4);
  const [players, ...others] = await all();
  expect([players!.map(({ user_id, ...player }: any) => ({ ...player, isGuest: user_id === null })), ...others]).toEqual([
    before[0]!.map((player: any) => ({ ...player, isGuest: true })),
    ...before.slice(1),
  ]);
  await play("BBBBBB");
  expect((await all()).map(({ length }) => length)).toEqual([2, 2, 2, 2, 2]);
  await db.close();
});
