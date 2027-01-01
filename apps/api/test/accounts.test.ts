import { afterAll, beforeAll, describe, expect, spyOn, test } from "bun:test";
import type { MatchRecord } from "@night-shift/shared";
import { eq } from "drizzle-orm";
import { joinedPlayers, matches, matchPlayers, players, rooms, sessions, userAccounts, users, userSessions, verifications } from "../src/db/schema";
import { readLogin } from "../src/env";
import type { LoginSettings } from "../src/modules/login";
import { KEYS, openCompanies, type Person, PRIVATE } from "./companies";
import { createTestApp, createTestDatabase, SERVER_SECRET, WEB_ORIGIN } from "./setup";

const LOGIN: LoginSettings = { secret: "test-login-secret-0123456789abcdef", origin: "http://localhost:3001", providers: KEYS, isBehindProxy: true, isRequired: false };
const LIVE: LoginSettings = { ...LOGIN, origin: "https://ns.example.test" };

let db: Awaited<ReturnType<typeof createTestDatabase>>["db"];
let { app, createBrowser, signIn } = {} as ReturnType<typeof createTestApp>;
let { agree, logIn, close } = {} as ReturnType<typeof openCompanies>;
beforeAll(async () => {
  ({ db } = await createTestDatabase());
  ({ app, createBrowser, signIn } = createTestApp(db, {}, LOGIN));
  ({ agree, logIn, close } = openCompanies());
});
afterAll(() => close());

let count = 0;
const somebody = (): Person => ({ id: `${1000 + ++count}`, email: `Somebody.${count}@Example.com` });

type Cast = MatchRecord["players"][number];
/** Everybody gets another score, so that it tells whose row it was. */
async function play(...cast: [id: string, score: number][]) {
  const matchId = crypto.randomUUID();
  const ends = Date.UTC(2026, 11, 1) + ++count * 60_000;
  const response = await app.handle(
    new Request("http://localhost/internal/matches", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${SERVER_SECRET}` },
      body: JSON.stringify({
        matchId,
        end: "escaped",
        beganAt: ends - 1000,
        endedAt: ends,
        players: cast.map(([playerId, score], i): Cast => ({ playerId, role: i ? "survivor" : "ghost", life: "up", score, parts: [score, 0, 0, 0], ...(!i && { kills: 0 }) })),
      }),
    }),
  );
  expect(response.status).toBe(200);
  return matchId;
}
const historyOf = async (send: ReturnType<typeof createBrowser>) =>
  (await send("GET", "/me/matches")).body.matches.map(({ matchId, score }: { matchId: string; score: number }) => [matchId, score]);
const everything = async () =>
  JSON.stringify(
    await Promise.all([players, sessions, rooms, matches, matchPlayers, joinedPlayers, users, userSessions, userAccounts, verifications].map((table) => db.select().from(table))),
  );

/** An account with a player, as somebody has it on their first computer. */
async function firstComputer(name = "เจ้าของ", person = somebody()) {
  const { send, player } = await signIn(name);
  expect(await logIn(send, "google", person)).toBe(`${WEB_ORIGIN}/`);
  return { send, player, person };
}

describe("the first login", () => {
  test("keeps the guest as they are, with their name, history and place", async () => {
    const [{ send, player }, other] = [await signIn("สมชาย"), await signIn()];
    const match = await play([player.id, 70], [other.player.id, 10]);
    const [history, statistics, board] = [await historyOf(send), (await send("GET", "/me/statistics")).body, (await send("GET", "/leaderboard")).body];
    expect(history).toEqual([[match, 70]]);

    expect(await logIn(send, "google", somebody(), "profile")).toBe(`${WEB_ORIGIN}/profile`);
    expect((await send("GET", "/account")).body).toEqual({ providers: ["google", "discord"], isRequired: false, loggedInWith: ["google"], guest: null });
    expect((await send("GET", "/me")).body).toEqual(player);
    expect([await historyOf(send), (await send("GET", "/me/statistics")).body, (await send("GET", "/leaderboard")).body]).toEqual([history, statistics, board]);
    expect((await send("PATCH", "/me", { name: "สมหญิง" })).body).toEqual({ id: player.id, name: "สมหญิง" });
    expect((await send("POST", "/rooms")).status).toBe(200);
  });

  test("lets somebody new choose a name like everybody else", async () => {
    const [send, person] = [createBrowser(), somebody()];
    await logIn(send, "discord", person);
    expect((await send("GET", "/account")).body).toEqual({ providers: ["google", "discord"], isRequired: false, loggedInWith: ["discord"], guest: null });
    expect((await send("GET", "/me")).status).toBe(401);
    const created = await send("POST", "/guests", { name: "ใหม่" });
    expect([created.status, created.body.name, [...send.cookies.keys()]]).toEqual([200, "ใหม่", ["night-shift.session_token"]]);
    // A second tab was asked for a name as well.
    expect((await send("POST", "/guests", { name: "ใหม่กว่า" })).body).toEqual(created.body);

    const second = createBrowser();
    await logIn(second, "discord", person);
    expect((await second("GET", "/me")).body).toEqual(created.body);
  });

  test("keeps no address, name, picture or token of the company, and tells nobody about them", async () => {
    const logs = (["error", "warn", "log"] as const).map((kind) => spyOn(console, kind).mockImplementation(() => {}));
    const person = { id: "77001", email: "Very.Private@Example.com" };
    const answers: unknown[] = [];
    for (const provider of ["google", "discord"] as const) {
      const { send } = await signIn();
      const { back } = await agree(send, provider, person);
      for (const path of [back, back, "/account", "/me"]) {
        const { headers, body } = await send("GET", path);
        answers.push(body, [...headers]);
      }
    }
    // The database is away while somebody comes back.
    const { send } = await signIn();
    const { back } = await agree(send, "google", { ...person, id: "77002" });
    await db.execute("alter table users rename to users_away");
    answers.push([...(await send("GET", back)).headers]);
    await db.execute("alter table users_away rename to users");

    const said = JSON.stringify(logs.flatMap((log) => log.mock.calls));
    expect(said).toContain("[api] login:");
    for (const log of logs) log.mockRestore();
    const places = (said + JSON.stringify(answers) + (await everything())).toLowerCase();
    for (const secret of ["very.private", ...Object.values(PRIVATE)]) expect(places).not.toContain(secret.toLowerCase());
    expect(await db.$count(userAccounts, eq(userAccounts.accountId, "77001"))).toBe(2);
  });

  test("with the other company leads to the same account only if both have checked the same address", async () => {
    const person = somebody();
    const { player } = await firstComputer("คนเดียวกัน", person);
    const whoIs = async (provider: "google" | "discord", at: Person) => {
      const send = createBrowser();
      await logIn(send, provider, at);
      return (await send("GET", "/me")).body.id;
    };
    const address = person.email!.toUpperCase();
    expect(await whoIs("discord", { id: "88001", email: address, isChecked: false })).toBeUndefined();
    expect(await whoIs("discord", { id: "88002", email: address })).toBe(player.id);
    // Discord does not always have an address.
    expect(await whoIs("discord", { id: "88003", email: null })).toBeUndefined();
    expect(await whoIs("discord", { id: "88004", email: null })).toBeUndefined();
    // Nobody gets in with an address that they have only claimed before its owner came.
    expect(await whoIs("discord", { id: "88005", email: "late@example.com", isChecked: false })).toBeUndefined();
    const [claimed] = await db.select().from(userAccounts).where(eq(userAccounts.accountId, "88005"));
    await logIn(createBrowser(), "google", { id: "88006", email: "late@example.com" });
    const [owner] = await db.select().from(userAccounts).where(eq(userAccounts.accountId, "88006"));
    expect(owner!.userId).not.toBe(claimed!.userId);
  });
});

describe("the second computer", () => {
  test("shows the player of the account, and offers to join the guest", async () => {
    const { send, player, person } = await firstComputer();
    const [guest, other] = [await signIn("แขก"), await signIn()];
    const [mine, both, theirs] = [
      await play([player.id, 10], [other.player.id, 1]),
      await play([player.id, 20], [guest.player.id, 90], [other.player.id, 2]),
      await play([guest.player.id, 30], [other.player.id, 3]),
    ];
    const { code } = (await guest.send("POST", "/rooms")).body;

    await logIn(guest.send, "google", person);
    expect((await guest.send("GET", "/me")).body).toEqual(player);
    expect((await guest.send("GET", "/account")).body.guest).toEqual({ ...guest.player, matches: 2 });
    // Nothing happens before they say so.
    expect(await historyOf(send)).toEqual([[both, 20], [mine, 10]]);

    expect((await guest.send("POST", "/account/join")).body).toEqual({ player });
    expect(await historyOf(send)).toEqual([[theirs, 30], [both, 20], [mine, 10]]);
    expect((await send("GET", "/me/statistics")).body).toMatchObject({ matches: 3, score: 60 });
    expect(await historyOf(other.send)).toEqual([[theirs, 3], [both, 2], [mine, 1]]);
    expect((await guest.send("GET", "/account")).body.guest).toBeNull();
    expect(await db.$count(players, eq(players.id, guest.player.id))).toBe(0);
    const [room] = await db.select().from(rooms).where(eq(rooms.code, code));
    expect(room!.createdBy).toBe(player.id);
    expect((await other.send("POST", `/rooms/${code}/join-token`)).status).toBe(200);
    // Once more does no harm.
    expect((await guest.send("POST", "/account/join")).body).toEqual({ player });
    expect((await send("GET", "/me/statistics")).body).toMatchObject({ matches: 3, score: 60 });
  });

  test("leaves the guest alone if they do not want that", async () => {
    const { player, person } = await firstComputer();
    const guest = await signIn("เจ้าของเครื่อง");
    await logIn(guest.send, "google", person);
    expect((await guest.send("GET", "/me")).body).toEqual(player);
    await guest.send("POST", "/account/logout");
    expect((await guest.send("GET", "/me")).body).toEqual(guest.player);
  });

  test("takes nobody who already belongs to an account, whatever cookie somebody has kept", async () => {
    const owner = await signIn("เป้าหมาย");
    const cookie = `nightShiftSession=${owner.send.cookies.get("nightShiftSession")}`;
    await logIn(owner.send, "google", somebody());
    const thief = createBrowser(cookie);
    expect((await thief("GET", "/me")).status).toBe(401);
    await logIn(thief, "google", somebody());
    expect((await thief("GET", "/account")).body.guest).toBeNull();
    await thief("POST", "/account/join");
    expect((await thief("GET", "/me")).status).toBe(401);
    expect((await owner.send("GET", "/me")).body).toEqual(owner.player);
  });

  test("joins the guest as well if the account has no player yet", async () => {
    const [guest, person] = [await signIn("มาทีหลัง"), somebody()];
    const elsewhere = createBrowser();
    await logIn(elsewhere, "google", person);
    const cookie = [...elsewhere.cookies].map((pair) => pair.join("=")).join("; ");
    const both = createBrowser(`${cookie}; nightShiftSession=${guest.send.cookies.get("nightShiftSession")}`);
    expect((await both("GET", "/me")).status).toBe(401);
    expect((await both("POST", "/account/join")).body).toEqual({ player: guest.player });
    expect((await both("GET", "/me")).body).toEqual(guest.player);
  });
});

describe("a match that was still running", () => {
  test("belongs to whoever has logged in, joined the guest or deleted the account meanwhile, and to all others", async () => {
    const warn = spyOn(console, "warn").mockImplementation(() => {});
    const other = await signIn();

    const fresh = await signIn();
    await logIn(fresh.send, "google", somebody());
    const first = await play([fresh.player.id, 11], [other.player.id, 1]);
    expect(await historyOf(fresh.send)).toEqual([[first, 11]]);

    const { send, player, person } = await firstComputer();
    const guest = await signIn();
    await logIn(guest.send, "google", person);
    await guest.send("POST", "/account/join");
    const second = await play([guest.player.id, 22], [other.player.id, 2]);
    expect(await historyOf(send)).toEqual([[second, 22]]);
    // Both were in there, in two browsers. The account comes first, in whatever order they are told.
    const third = await play([guest.player.id, 99], [player.id, 33], [other.player.id, 3]);
    expect(await historyOf(send)).toEqual([[third, 33], [second, 22]]);
    expect(warn).not.toHaveBeenCalled();

    expect((await send("DELETE", "/account")).status).toBe(200);
    const fourth = await play([player.id, 44], [guest.player.id, 55], [fresh.player.id, 12], [other.player.id, 4]);
    expect(await historyOf(other.send)).toEqual([[fourth, 4], [third, 3], [second, 2], [first, 1]]);
    expect(await historyOf(fresh.send)).toEqual([[fourth, 12], [first, 11]]);
    expect(await db.$count(matchPlayers, eq(matchPlayers.matchId, fourth))).toBe(2);
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});

describe("the logout", () => {
  test("leaves nobody behind in the browser, neither with the old cookie of the guest nor with that of the account", async () => {
    const { send, player } = await signIn();
    const guestCookie = `nightShiftSession=${send.cookies.get("nightShiftSession")}`;
    const person = somebody();
    await logIn(send, "google", person);
    const accountCookie = `night-shift.session_token=${send.cookies.get("night-shift.session_token")}`;
    expect((await createBrowser(accountCookie)("GET", "/me")).body).toEqual(player);

    expect((await send("POST", "/account/logout")).status).toBe(200);
    expect(send.cookies.has("night-shift.session_token")).toBe(false);
    for (const browser of [send, createBrowser(guestCookie), createBrowser(accountCookie)]) {
      expect((await browser("GET", "/me")).status).toBe(401);
      expect((await browser("GET", "/account")).body).toEqual({ providers: ["google", "discord"], isRequired: false, loggedInWith: null, guest: null });
    }
    // They can go on as somebody new, and get everything back with the account.
    const next = (await send("POST", "/guests", { name: "คนใหม่" })).body;
    expect(next.id).not.toBe(player.id);
    await logIn(send, "google", person);
    expect((await send("GET", "/me")).body).toEqual(player);
    expect((await send("GET", "/account")).body.guest).toEqual({ ...next, matches: 0 });
  });

  test("does nothing for a guest", async () => {
    const { send, player } = await signIn();
    expect((await send("POST", "/account/logout")).status).toBe(200);
    expect((await send("GET", "/me")).body).toEqual(player);
  });
});

test("a session of an account gets its full time again when somebody comes back, but not with every request", async () => {
  const { send, player } = await firstComputer();
  expect((await send("GET", "/me")).headers.getSetCookie()).toEqual([]);
  const [session] = await db.select().from(userSessions).where(eq(userSessions.token, decodeURIComponent(send.cookies.get("night-shift.session_token")!).split(".")[0]!));
  await db.update(userSessions).set({ expiresAt: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000) }).where(eq(userSessions.id, session!.id));
  const back = await send("GET", "/me");
  expect(back.body).toEqual(player);
  expect(back.headers.getSetCookie()).toEqual([expect.stringMatching(/^night-shift\.session_token=.*Max-Age=2592000;.*HttpOnly/)]);
  await db.update(userSessions).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(userSessions.id, session!.id));
  expect((await send("GET", "/me")).status).toBe(401);
});

describe("deleting the account", () => {
  test("takes everything about somebody away, and nothing from others", async () => {
    const { send, player, person } = await firstComputer("คนที่จะหายไป");
    const [second, guest, friend] = [createBrowser(), await signIn(), await signIn()];
    await logIn(second, "google", person);
    await logIn(guest.send, "google", person);
    await guest.send("POST", "/account/join");
    const match = await play([player.id, 50], [friend.player.id, 5]);
    const { code } = (await send("POST", "/rooms")).body;
    const before = await historyOf(friend.send);

    expect((await send("DELETE", "/account")).body).toEqual({ isLoggedIn: false });
    expect(send.cookies.has("night-shift.session_token")).toBe(false);
    for (const browser of [send, second, guest.send]) expect((await browser("GET", "/me")).status).toBe(401);
    const left = await everything();
    for (const trace of [player.id, guest.player.id, person.id, "คนที่จะหายไป"]) expect(left).not.toContain(trace);
    expect(await historyOf(friend.send)).toEqual(before);
    expect(before).toEqual([[match, 5]]);
    // A friend still gets into the room that they have opened.
    expect((await friend.send("POST", `/rooms/${code}/join-token`)).status).toBe(200);
    expect(JSON.stringify((await friend.send("GET", "/leaderboard")).body)).not.toContain('"name":"-"');

    // Whoever comes back is somebody new.
    await logIn(send, "google", person);
    expect((await send("GET", "/me")).status).toBe(401);
  });

  test("is refused to a guest, who has none", async () => {
    const { send, player } = await signIn();
    expect((await send("DELETE", "/account")).status).toBe(401);
    expect((await send("GET", "/me")).body).toEqual(player);
  });
});

describe("keys", () => {
  const place = { origin: "http://localhost:3001", isBehindProxy: false };
  const secret = "x".repeat(32);

  test("that are missing only take the button of that company away", async () => {
    const only = createTestApp(db, {}, { ...LOGIN, providers: { discord: KEYS.discord } }).createBrowser();
    expect((await only("GET", "/account")).body.providers).toEqual(["discord"]);
    expect((await only("POST", "/account/login", { provider: "google", page: "home" })).status).toBe(404);
    expect((await only("GET", "/api/auth/callback/google?code=1&state=1")).status).toBe(404);
    expect((await only("POST", "/account/login", { provider: "discord", page: "home" })).status).toBe(200);
  });

  test("of no company leave the game as it was", async () => {
    const without = createTestApp(db);
    const { send, player } = await without.signIn();
    expect((await send("GET", "/account")).body).toEqual({ providers: [], isRequired: false, loggedInWith: null, guest: null });
    expect((await send("POST", "/account/login", { provider: "google", page: "home" })).status).toBe(404);
    expect((await send("GET", "/api/auth/callback/google")).status).toBe(404);
    expect((await send("POST", "/account/logout")).status).toBe(200);
    expect((await send("DELETE", "/account")).status).toBe(401);
    expect((await send("GET", "/me")).body).toEqual(player);
  });

  test("are read without ever keeping the game from starting", () => {
    expect(readLogin({}, place)).toEqual({ problems: [] });
    // As the examples of both files have them.
    expect(readLogin({ GOOGLE_CLIENT_ID: "", GOOGLE_CLIENT_SECRET: "", DISCORD_CLIENT_ID: "", DISCORD_CLIENT_SECRET: "", BETTER_AUTH_SECRET: "" }, place)).toEqual({ problems: [] });
    const both = { GOOGLE_CLIENT_ID: "a", GOOGLE_CLIENT_SECRET: "b" };
    expect(readLogin({ ...both, BETTER_AUTH_SECRET: secret }, place)).toEqual({
      login: { ...place, secret, providers: { google: { clientId: "a", clientSecret: "b" } }, isRequired: true },
      problems: [],
    });
    expect(readLogin({ ...both, DISCORD_CLIENT_ID: "c", BETTER_AUTH_SECRET: secret }, place)).toMatchObject({
      login: { providers: { google: {} } },
      problems: [expect.stringContaining("DISCORD_CLIENT_SECRET")],
    });
    for (const BETTER_AUTH_SECRET of [undefined, "", "short"]) {
      const { login, problems } = readLogin({ ...both, BETTER_AUTH_SECRET }, place);
      expect([login, problems]).toEqual([undefined, [expect.stringContaining("BETTER_AUTH_SECRET")]]);
    }
  });

  test("make the login a must unless somebody says otherwise, but never without one that works", () => {
    const both = { GOOGLE_CLIENT_ID: "a", GOOGLE_CLIENT_SECRET: "b", BETTER_AUTH_SECRET: secret };
    for (const [LOGIN_REQUIRED, isRequired] of [["true", true], ["", true], [undefined, true], ["false", false], [" FALSE ", false]] as const) {
      expect(readLogin({ ...both, LOGIN_REQUIRED }, place)).toMatchObject({ login: { isRequired }, problems: [] });
    }
    for (const broken of [{}, { ...both, BETTER_AUTH_SECRET: "" }]) {
      const { login, problems } = readLogin({ ...broken, LOGIN_REQUIRED: "true" }, place);
      expect(login).toBeUndefined();
      expect(problems.at(-1)).toContain("LOGIN_REQUIRED is ignored");
    }
  });
});

describe("where nobody plays without a login", () => {
  const strict = () => createTestApp(db, {}, { ...LOGIN, isRequired: true });
  const WAYS = ["/rooms", "/quick-match"];

  test("a guest from before sees what is theirs, but gets into no room until they have logged in", async () => {
    const [{ send, player }, friend] = [await signIn("แขกเก่า"), await signIn()];
    const { code } = (await friend.send("POST", "/rooms")).body;
    await play([player.id, 70], [friend.player.id, 10]);
    const again = strict().createBrowser(`nightShiftSession=${send.cookies.get("nightShiftSession")}`);
    expect((await again("GET", "/account")).body).toMatchObject({ isRequired: true, loggedInWith: null });
    expect((await again("GET", "/me")).body).toEqual(player);
    for (const way of [...WAYS, `/rooms/${code}/join-token`]) {
      expect(await again("POST", way)).toMatchObject({ status: 401, body: { error: "login-required" } });
    }
    await logIn(again, "google", somebody());
    expect((await again("GET", "/me")).body).toEqual(player);
    expect((await again("GET", "/me/statistics")).body.matches).toBe(1);
    for (const way of [...WAYS, `/rooms/${code}/join-token`]) expect((await again("POST", way)).status).toBe(200);
  });

  test("nobody becomes a guest, and somebody new gets a name after the login", async () => {
    const send = strict().createBrowser();
    expect(await send("POST", "/guests", { name: "แขกใหม่" })).toMatchObject({ status: 401, body: { error: "login-required" } });
    expect(send.cookies.size).toBe(0);
    await logIn(send, "discord", somebody());
    expect((await send("POST", "/guests", { name: "คนใหม่" })).status).toBe(200);
    expect((await send("POST", "/rooms")).status).toBe(200);
  });

  test("the login leads back to the room of a link, and nowhere else", async () => {
    const send = strict().createBrowser();
    const { code } = (await (await signIn()).send("POST", "/rooms")).body;
    for (const room of ["x", "//evil.test", "../profile", "", code + "/"]) {
      const { status } = await send("POST", "/account/login", { provider: "google", page: "home", room });
      expect(room === "" ? status === 200 : status >= 400).toBe(true);
    }
    const begun = await send("POST", "/account/login", { provider: "google", page: "home", room: code.toLowerCase() });
    const state = new URL(begun.body.url).searchParams.get("state");
    const answer = await send("GET", `/api/auth/callback/google?error=access_denied&state=${state}`);
    expect(answer.headers.get("location")).toBe(`${WEB_ORIGIN}/play/${code}?login=failed&error=access_denied`);
  });
});

describe("somebody who means no good", () => {
  let error: ReturnType<typeof spyOn>;
  beforeAll(() => void (error = spyOn(console, "error").mockImplementation(() => {})));
  afterAll(() => error.mockRestore());

  test.each(["https://evil.example", "http://localhost:3002", "null"])("cannot do anything from a page of %s", async (origin) => {
    const { send, player } = await firstComputer();
    const cookie = [...send.cookies].map((pair) => pair.join("=")).join("; ");
    const foreign = createBrowser(cookie, { origin });
    for (const [method, path, body] of [
      ["POST", "/account/login", { provider: "google", page: "home" }],
      ["POST", "/account/logout", undefined],
      ["POST", "/account/join", undefined],
      ["DELETE", "/account", undefined],
      ["PATCH", "/me", { name: "x" }],
      ["POST", "/guests", { name: "x" }],
    ] as const) {
      const { status, headers } = await foreign(method, path, body);
      expect([path, status, headers.getSetCookie()]).toEqual([path, 403, []]);
    }
    expect((await foreign("GET", "/me")).headers.get("access-control-allow-origin")).not.toBe(origin);
    expect((await send("GET", "/me")).body).toEqual(player);
  });

  test("cannot make another browser finish a login, and so not take its guest", async () => {
    const [thief, victim] = [createBrowser(), await signIn("เหยื่อ")];
    const person = somebody();
    const { back } = await agree(thief, "google", person);
    expect((await victim.send("GET", back)).headers.get("location")).toStartWith(`${WEB_ORIGIN}/?login=failed`);
    expect((await victim.send("GET", "/account")).body.loggedInWith).toBeNull();
    // Not even if the victim has begun one as well.
    const begun = await agree(victim.send, "google", somebody());
    const { back: again } = await agree(thief, "google", person);
    expect((await victim.send("GET", again)).headers.get("location")).toContain("login=failed");
    expect((await victim.send("GET", "/account")).body.loggedInWith).toBeNull();
    await logIn(thief, "google", person);
    expect((await thief("GET", "/me")).status).toBe(401);
    // And their own login still works.
    expect((await victim.send("GET", begun.back)).headers.get("location")).toBe(`${WEB_ORIGIN}/`);
    expect((await victim.send("GET", "/me")).body).toEqual(victim.player);
  });

  test("cannot use a login twice, change it, or go on with one that was cancelled", async () => {
    const send = createBrowser();
    const { back, url } = await agree(send, "google", somebody());
    expect(url.origin + url.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      redirect_uri: "http://localhost:3001/api/auth/callback/google",
      scope: "openid email",
      code_challenge_method: "S256",
      code_challenge: expect.stringMatching(/^[\w-]{43}$/),
      state: expect.stringMatching(/^.{32}$/),
    });
    const failed = expect.stringContaining(`${WEB_ORIGIN}/?login=failed`);
    expect((await send("GET", "/api/auth/callback/google?code=1")).headers.get("location")).toEqual(failed);
    expect((await send("GET", `${back}x`)).headers.get("location")).toEqual(failed);
    expect((await send("GET", back)).headers.get("location")).toBe(`${WEB_ORIGIN}/`);
    send.cookies.delete("night-shift.session_token");
    expect((await send("GET", back)).headers.get("location")).toEqual(failed);
    expect((await send("GET", "/account")).body.loggedInWith).toBeNull();

    const cancelled = new URL((await send("POST", "/account/login", { provider: "discord", page: "profile" })).body.url);
    expect(cancelled.searchParams.get("redirect_uri")).toBe("http://localhost:3001/api/auth/callback/discord");
    expect(Object.fromEntries(cancelled.searchParams)).toMatchObject({
      scope: "identify email",
      code_challenge_method: "S256",
      code_challenge: expect.stringMatching(/^[\w-]{43}$/),
    });
    const answer = await send("GET", `/api/auth/callback/discord?error=access_denied&state=${cancelled.searchParams.get("state")}`);
    expect(answer.headers.get("location")).toBe(`${WEB_ORIGIN}/profile?login=failed&error=access_denied`);
  });

  test("cannot send anybody to another page", async () => {
    const send = createBrowser();
    for (const body of [
      { provider: "google", page: "https://evil.example" },
      { provider: "google", page: "//evil.example" },
      { provider: "facebook", page: "home" },
    ]) {
      expect((await send("POST", "/account/login", body)).status).toBe(422);
    }
    const more = { provider: "google", page: "home", callbackURL: "https://evil.example", errorCallbackURL: "https://evil.example", scopes: ["drive"] };
    const url = new URL((await send("POST", "/account/login", more)).body.url);
    expect([url.host, url.searchParams.get("scope"), url.href.includes("evil")]).toEqual(["accounts.google.com", "openid email", false]);
    expect((await send("GET", "/api/auth/callback/google?error=x&callbackURL=https://evil.example")).headers.get("location")).toStartWith(WEB_ORIGIN);
  });

  test("gets to know nothing when something breaks, and neither does the log", async () => {
    const { send } = await firstComputer();
    const { back } = await agree(send, "google", somebody());
    const token = decodeURIComponent(send.cookies.get("night-shift.session_token")!).split(".")[0]!;
    error.mockClear();
    await db.execute("alter table user_sessions rename to user_sessions_away");
    const answers = [await send("GET", back), await send("GET", "/me"), await send("GET", "/account")];
    await db.execute("alter table user_sessions_away rename to user_sessions");
    expect(answers.map(({ status }) => status)).toEqual([302, 500, 500]);
    const said = JSON.stringify([error.mock.calls, answers.map(({ body, headers }) => [body, [...headers]])]);
    expect(said).toContain("login:");
    for (const hidden of [token, "params", "@night-shift.invalid"]) expect(said).not.toContain(hidden);
  });

  test("finds nothing else of Better Auth", async () => {
    const { send } = await firstComputer();
    for (const [method, path] of [
      ["GET", "get-session"], ["GET", "list-sessions"], ["GET", "list-accounts"], ["GET", "error"], ["GET", "ok"], ["POST", "sign-in/social"],
      ["POST", "sign-up/email"], ["POST", "sign-in/email"], ["POST", "update-user"], ["POST", "delete-user"], ["POST", "link-social"], ["POST", "get-access-token"],
      ["POST", "callback/google"], ["GET", "callback/github"],
    ] as const) {
      expect([path, (await send(method, `/api/auth/${path}`, method === "POST" ? {} : undefined)).status]).toEqual([path, 404]);
    }
  });

  test("cannot log in with a token that is not signed, or with what is in the database", async () => {
    const { send } = await firstComputer();
    const [token = "", signature] = decodeURIComponent(send.cookies.get("night-shift.session_token")!).split(".");
    for (const value of [token, `${token}.`, `${token}.${"A".repeat(43)}=`, `${token.slice(1)}a.${signature}`]) {
      expect((await createBrowser(`night-shift.session_token=${encodeURIComponent(value)}`)("GET", "/me")).status).toBe(401);
    }
  });

  test("is counted by the address that Caddy has seen, whatever they send", async () => {
    const live = createTestApp(db, {}, LIVE);
    const from = (forwarded: string) => live.createBrowser("", { origin: LIVE.origin, "x-forwarded-for": forwarded, "x-night-shift-address": `${forwarded}1`, "x-real-ip": "9.9.9.9" });
    const ask = async (forwarded: string) => (await from(forwarded)("POST", "/account/login", { provider: "google", page: "home" })).status;
    const answers = [];
    for (let i = 0; i < 45; i++) answers.push(await ask(`10.0.0.${i}, 203.0.113.7`));
    expect(answers).toEqual([...Array(40).fill(200), ...Array(5).fill(429)]);
    expect(await ask("203.0.113.7, 203.0.113.8")).toBe(200);
  });

  test("is believed no address at all if there is no Caddy", async () => {
    const plain = createTestApp(db, {}, { ...LOGIN, isBehindProxy: false });
    const answers = [];
    for (let i = 0; i < 41; i++) answers.push((await plain.createBrowser()("POST", "/account/login", { provider: "google", page: "home" })).status);
    expect(answers.at(-1)).toBe(429);
  });
});

test("live every cookie is only for our own address, over HTTPS, and out of reach for a page", async () => {
  const live = createTestApp(db, {}, LIVE);
  const send = live.createBrowser("", { origin: LIVE.origin, "x-forwarded-for": "203.0.113.9" });
  const begun = await send("POST", "/account/login", { provider: "discord", page: "home" });
  expect(new URL(begun.body.url).searchParams.get("redirect_uri")).toBe("https://ns.example.test/api/auth/callback/discord");
  const { back } = await agree(send, "discord", somebody());
  const done = await send("GET", back);
  expect(done.headers.get("location")).toBe("https://ns.example.test/");
  const cookies = [...begun.headers.getSetCookie(), ...done.headers.getSetCookie()];
  expect(cookies.length).toBeGreaterThanOrEqual(2);
  for (const cookie of cookies) {
    expect(cookie).toMatch(/^__Secure-night-shift\.\w+=/);
    for (const part of [/; HttpOnly/i, /; Secure/i, /; SameSite=Lax/i, /; Path=\//i]) expect(cookie).toMatch(part);
    expect(cookie).not.toMatch(/Domain/i);
  }
  expect(done.headers.getSetCookie().join()).toMatch(/session_token=[^;]+; Max-Age=2592000/);
});
