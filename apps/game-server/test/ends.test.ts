import { DOING_MS, EXITS_FOR_THE_LAST, EXITS_PER_MATCH, ATTACK, GHOST_FALLS_MS, KILL, RACKS_NEEDED, SCORES } from "@night-shift/shared";
import { IT_BUILDING } from "@night-shift/shared/map";
import { CardState, ClientMessage, type MatchResult, type MatchState, type PlayerState, ServerMessage } from "@night-shift/shared/net";
import { matchMaker } from "colyseus";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { gather, getReady, startGameServer } from "./setup";

vi.mock("@night-shift/shared", async (original) => ({
  ...(await original<object>()),
  COUNTDOWN_MS: 0,
  INTRO_MS: 100,
  DOING_MS: { eats: 600, escapes: 600 },
  GHOST_FALLS_MS: 500,
}));

let server: Awaited<ReturnType<typeof startGameServer>>;
beforeAll(async () => {
  server = await startGameServer();
});
afterAll(() => server.stop());

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A match that has begun, and its state on the server, where a test can change it. */
async function play(survivors: number) {
  const match = await gather(server.url, survivors);
  getReady(match.rooms);
  await expect.poll(() => match.rooms[0]!.state.phase).toBe("playing");
  const state = matchMaker.getLocalRoomById(match.roomId).state as MatchState;
  const everybody = match.rooms.map((room) => state.players.get(room.sessionId)!);
  return { ...match, state, ghost: everybody[0]!, people: everybody.slice(1) };
}
const repair = (state: MatchState, count: number) => [...state.racks.values()].forEach((rack, i) => (rack.needs = i < count ? "nothing" : "usb"));
/** The ways out of this match, once enough servers run, and the others. */
const waysOut = (state: MatchState) => {
  const open = IT_BUILDING.data.exits.filter(({ id }) => state.waysOut.has(id));
  return [open, IT_BUILDING.data.exits.filter((exit) => !open.includes(exit))] as const;
};
const goTo = (player: PlayerState, [x, y, z]: readonly [number, number, number]) => Object.assign(player, { x, y, z });
/** Everything that a page gets from now on, whatever it would do with it. */
function bytesTo({ connection: { events } }: Awaited<ReturnType<typeof play>>["rooms"][number]): string[] {
  const all: string[] = [];
  const plain = events.onmessage!;
  events.onmessage = (event: MessageEvent) => {
    all.push(Buffer.from(event.data as ArrayBuffer).toString("latin1"));
    plain(event);
  };
  return all;
}
/** What everybody has of the kind that the end decides about. They may also have been chased a little, depending on where chance has put them. */
const outcome = (results: MatchResult[]) => results.map(({ end, players }) => [end, players.map(({ life, role, parts }) => [life, parts[role === "ghost" ? 1 : 0]])]);

test("whoever stands at a way out for long enough is out, once enough servers run", async () => {
  const { rooms, results, state, people: [first, second] } = await play(2);
  goTo(first!, IT_BUILDING.data.exits[0]!.at);
  first!.item = "coffee";
  repair(state, RACKS_NEEDED - 1);
  rooms[1]!.send(ClientMessage.Escape);
  await wait(150);
  expect([first!.doing, state.waysOut.size]).toEqual(["", 0]);
  repair(state, RACKS_NEEDED);
  await expect.poll(() => rooms[1]!.state.waysOut.size).toBe(EXITS_PER_MATCH);
  const [[exit, other], [shut]] = waysOut(state);
  // Not at one of those that stay shut.
  goTo(first!, shut!.at);
  rooms[1]!.send(ClientMessage.Escape);
  await wait(150);
  expect(first!.doing).toBe("");
  goTo(first!, exit!.at);
  // Not from somewhere else, and only for as long as they stay.
  rooms[2]!.send(ClientMessage.Escape);
  rooms[1]!.send(ClientMessage.Escape);
  await expect.poll(() => first!.doing).toBe("escapes");
  expect(second!.doing).toBe("");
  rooms[1]!.send(ClientMessage.StopDoing);
  await expect.poll(() => first!.doing).toBe("");
  rooms[1]!.send(ClientMessage.Escape);
  await expect.poll(() => first!.life, { timeout: DOING_MS.escapes + 1000 }).toBe("escaped");
  // What they had is still there for the others.
  expect([...state.things.values()].map(({ kind }) => kind)).toEqual(["coffee"]);
  expect(state.phase).toBe("playing");

  goTo(second!, other!.at);
  second!.look = "skirt";
  rooms[2]!.send(ClientMessage.Escape);
  await expect.poll(() => outcome(results), { timeout: DOING_MS.escapes + 1000 }).toEqual([["escaped", [["up", 0], ["escaped", SCORES.escapes.points], ["escaped", SCORES.escapes.points]]]]);
  // The scene after the match shows whoever got out last.
  expect(results[0]!.last).toBe("skirt");
  await expect.poll(() => rooms[1]!.state.phase).toBe("waiting");
  expect(state.waysOut.size).toBe(0);
  expect(rooms[1]!.state.players.get(rooms[1]!.sessionId)!.life).toBe("up");
});

test("two ways out open for the last one of several as soon as nobody can be brought back, and a third one with the last server", async () => {
  const { rooms, results, state, ghost, people: [first, second] } = await play(2);
  const told = rooms.map((room) => {
    const all: string[][] = [];
    room.onMessage(ServerMessage.WaysOut, (ids: string[]) => void all.push(ids));
    return all;
  });
  const toGhost = bytesTo(rooms[0]!);
  repair(state, 1);
  await wait(150);
  expect(state.lastStand).toBe(false);
  // As long as the ghost is busy with somebody, and as long as their card is there, they can still come back.
  ghost.victim = rooms[2]!.sessionId;
  second!.life = "dead";
  await wait(150);
  expect(state.lastStand).toBe(false);
  state.cards.set(rooms[2]!.sessionId, new CardState());
  ghost.victim = "";
  await wait(150);
  expect(state.lastStand).toBe(false);
  state.cards.clear();
  await expect.poll(() => rooms[0]!.state.lastStand).toBe(true);
  await expect.poll(() => told[1]!.length).toBe(1);
  const early = IT_BUILDING.data.exits.filter(({ id }) => told[1]![0]!.includes(id));
  expect(early).toHaveLength(EXITS_FOR_THE_LAST);
  // Nothing that reaches the ghost says which ones they are.
  await wait(150);
  expect([told[0], rooms[0]!.state.waysOut.size]).toEqual([[], 0]);
  expect(toGhost.length).toBeGreaterThan(0);
  expect(toGhost.filter((bytes) => early.some(({ id }) => bytes.includes(id)))).toEqual([]);
  repair(state, RACKS_NEEDED);
  await expect.poll(() => state.waysOut.size).toBe(EXITS_PER_MATCH);
  const [open] = waysOut(state);
  expect(open).toEqual(expect.arrayContaining(early));
  expect(new Set(open.map(({ id, stair }) => stair ?? id)).size).toBe(EXITS_PER_MATCH);
  // They are enough to get out, whatever the servers do.
  repair(state, 1);
  await expect.poll(() => toGhost.some((bytes) => bytes.includes(early[0]!.id))).toBe(true);
  goTo(first!, early[0]!.at);
  rooms[1]!.send(ClientMessage.Escape);
  await expect.poll(() => outcome(results), { timeout: DOING_MS.escapes + 1000 }).toEqual([["escaped", [["up", 0], ["escaped", SCORES.escapes.points], ["dead", 0]]]]);
  await expect.poll(() => state.waysOut.size).toBe(0);
  await expect.poll(() => told[1]!.at(-1)).toEqual([]);
});

test("no way out opens by itself for somebody who was alone from the beginning", async () => {
  const { state } = await play(1);
  repair(state, RACKS_NEEDED - 1);
  await wait(300);
  expect(state.lastStand).toBe(false);
});

test("nobody waits for the dead when the others are out", async () => {
  const { rooms, results, state, people: [first, second, third] } = await play(3);
  repair(state, RACKS_NEEDED);
  second!.life = "dead";
  await rooms[3]!.leave();
  await expect.poll(() => third!.life).toBe("dead");
  await expect.poll(() => state.waysOut.size).toBe(EXITS_PER_MATCH);
  goTo(first!, waysOut(state)[0][0]!.at);
  rooms[1]!.send(ClientMessage.Escape);
  await expect.poll(() => outcome(results), { timeout: DOING_MS.escapes + 1000 }).toEqual([["escaped", [["up", SCORES.kills.points], ["escaped", SCORES.escapes.points], ["dead", 0], ["dead", 0]]]]);
});

test("the result tells what the last one wore whom the ghost has killed, and not who only left", async () => {
  const { rooms, results, ghost, people: [first] } = await play(2);
  goTo(ghost, [14, 0, 26]);
  goTo(first!, [14, 0, 26.75]);
  Object.assign(first!, { look: "skirt", health: ATTACK.damage });
  ghost.yaw = Math.PI;
  rooms[0]!.send(ClientMessage.Attack, { delay: 0 });
  await expect.poll(() => first!.life).toBe("dead");
  await rooms[2]!.leave();
  await expect.poll(() => results.map(({ end, last }) => [end, last]), { timeout: KILL.ms + 1000 }).toEqual([["all-dead", "skirt"]]);
}, 12_000);

test("nobody is shown if they all left", async () => {
  const { rooms, results } = await play(1);
  await rooms[1]!.leave();
  await expect.poll(() => results.map(({ end, last }) => [end, last])).toEqual([["all-dead", undefined]]);
});

test("only whom the ghost sees is chased", async () => {
  const { ghost, people: [first, second] } = await play(2);
  goTo(ghost, [14, 0, 28]);
  goTo(first!, [14, 0, 25]);
  goTo(second!, IT_BUILDING.data.exits[0]!.at);
  await expect.poll(() => [ghost.sees, first!.chased, second!.chased]).toEqual([true, true, false]);
  // Now it is behind the ghost.
  goTo(first!, [14, 0, 31]);
  await expect.poll(() => [ghost.sees, first!.chased, second!.chased]).toEqual([false, false, false]);
});

test("survivors who defeat the ghost with what they carry win the match", async () => {
  const { rooms, results, state, ghost, people } = await play(4);
  const second = people[1];
  repair(state, RACKS_NEEDED);
  goTo(ghost, [14, 0, 26]);
  // After a throw, an arm has to rest for longer than this takes.
  for (const [i, one] of [people[0]!, people[2]!, people[3]!].entries()) goTo(one, [13.6 + i * 0.4, 0, 28]);
  // It takes a moment until everybody has been seen there.
  await wait(500);
  const throwMouse = async (by: number) => {
    Object.assign(people[by]!, { item: "mouse", left: 1 });
    const { health } = ghost;
    rooms[by + 1]!.send(ClientMessage.Use, { yaw: 0, delay: 50 });
    await expect.poll(() => ghost.health).toBeLessThan(health);
    return health - ghost.health;
  };
  expect(await throwMouse(0)).toBe(20);
  repair(state, 1);
  expect(await throwMouse(2)).toBe(2);
  repair(state, RACKS_NEEDED);
  second!.life = "escaped";
  ghost.health = 20;
  // Nobody gets out any more once it falls.
  const [exit] = waysOut(state)[0];
  second!.life = "up";
  goTo(second!, exit!.at);
  rooms[2]!.send(ClientMessage.Escape);
  await expect.poll(() => second!.doing).toBe("escapes");
  await throwMouse(3);
  expect([ghost.health, results.length]).toEqual([0, 0]);
  expect(second!.doing).toBe("");
  rooms[2]!.send(ClientMessage.Escape);
  await wait(100);
  expect([second!.doing, state.phase]).toEqual(["", "playing"]);
  second!.life = "escaped";
  await expect.poll(() => outcome(results), { timeout: GHOST_FALLS_MS + 1000 }).toEqual([["ghost-beaten", [["up", 0], ["up", SCORES.wins.points], ["escaped", 0], ["up", SCORES.wins.points], ["up", SCORES.wins.points]]]]);
  expect(ghost.health).toBe(300);
});

test("a ghost that leaves while it falls is beaten all the same", async () => {
  const { rooms, state, ghost, people: [first] } = await play(1);
  const results: MatchResult[] = [];
  rooms[1]!.onMessage(ServerMessage.MatchOver, (result: MatchResult) => results.push(result));
  repair(state, RACKS_NEEDED);
  goTo(ghost, [14, 0, 26]);
  goTo(first!, [14, 0, 28]);
  await wait(500);
  ghost.health = 1;
  first!.item = "mouse";
  rooms[1]!.send(ClientMessage.Use, { yaw: 0, delay: 50 });
  await expect.poll(() => ghost.health).toBe(0);
  await rooms[0]!.leave();
  await expect.poll(() => outcome(results)).toEqual([["ghost-beaten", [["dead", 0], ["up", SCORES.wins.points]]]]);
});
