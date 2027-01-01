import { RACKS_PER_MATCH, type RepairCommand } from "@night-shift/shared";
import { IT_BUILDING, placeAtBox, placesAtRack } from "@night-shift/shared/map";
import { ClientMessage, type MatchState, MoveInput, type RackSpark, type RepairPress, ServerMessage } from "@night-shift/shared/net";
import { matchMaker } from "colyseus";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { gather, getReady, startGameServer } from "./setup";

// Everything takes a moment only.
vi.mock("@night-shift/shared", async (original) => ({
  ...(await original<object>()),
  OPENING_MS: { general: 300, equipment: 300 },
  RINGS_MS: { general: [], equipment: [] },
  PLUG_MS: { usb: 300, lan: 300 },
  REPAIR_MS: 4000,
  drawPause: () => 500,
  COUNTDOWN_MS: 0,
  INTRO_MS: 0,
}));

const box = IT_BUILDING.data.boxes.find(({ id }) => id === "lab-203")!;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let server: Awaited<ReturnType<typeof startGameServer>>;
beforeAll(async () => {
  server = await startGameServer();
});
afterAll(() => server.stop());

test("somebody finds a part, brings a rack back with commands that everybody can hear fail, and leaves what they carry behind", async () => {
  const { rooms, roomId } = await gather(server.url, 2);
  const [room, watcher] = [rooms[1]!, rooms[2]!];
  const [sparks, commands]: [string[], RepairCommand[]] = [[], []];
  room.onMessage(ServerMessage.RackSparked, () => {});
  watcher.onMessage(ServerMessage.RackSparked, ({ rack }: RackSpark) => sparks.push(rack));
  room.onMessage(ServerMessage.RepairCommand, (command: RepairCommand) => commands.push(command));
  getReady(rooms);
  await expect.poll(() => watcher.state.phase).toBe("playing");
  const player = (matchMaker.getLocalRoomById(roomId).state as MatchState).players.get(room.sessionId)!;
  const seen = () => watcher.state.players.get(room.sessionId)!;
  const racks = IT_BUILDING.data.racks.filter(({ id }) => watcher.state.racks.has(id));
  expect([racks.length, watcher.state.racks.size]).toEqual([RACKS_PER_MATCH, RACKS_PER_MATCH]);
  const rack = racks[0]!;
  const isDown = () => watcher.state.racks.get(rack.id)!;

  Object.assign(player, placeAtBox(box));
  room.send(ClientMessage.Search, box.id);
  await expect.poll(() => watcher.state.things.size).toBe(1);
  await expect.poll(() => Number(seen().usb) + Number(seen().lan), { timeout: 3000 }).toBe(1);
  expect(watcher.state.things.size).toBe(0);

  const [{ x, y, z }] = placesAtRack(rack);
  Object.assign(player, { usb: true, lan: true, x, y, z });
  const begin = () => room.send(ClientMessage.Repair, { rack: rack.id, place: 0, easy: false });
  const press = (key: string, at: number) => room.send(ClientMessage.RepairPress, { key, at } satisfies RepairPress);
  begin();
  await expect.poll(() => [seen().repairing, isDown().needs]).toEqual([rack.id, "repair"]);
  expect([seen().usb, seen().lan]).toEqual([false, false]);
  await expect.poll(() => commands.length, { timeout: 3000 }).toBe(1);
  await wait(400);
  press(commands[0]!.text[0] === "z" ? "y" : "z", 400);
  await expect.poll(() => sparks).toEqual([rack.id]);
  await expect.poll(() => seen().repairing).toBe("");

  begin();
  await expect.poll(() => seen().repairing).toBe(rack.id);
  room.send(ClientMessage.StopRepair, false);
  await expect.poll(() => seen().repairing).toBe("");
  begin();
  for (let typed = 1; isDown().needs !== "nothing" && typed < 12; ) {
    await wait(30);
    if (commands.length <= typed) continue;
    [...commands[typed++]!.text].forEach((key, i) => press(key, 50 + i));
  }
  expect([isDown().needs, isDown().done, sparks.length]).toEqual(["nothing", 100, 1]);

  player.usb = true;
  await room.leave();
  await expect.poll(() => [...watcher.state.things.values()].map(({ kind }) => kind)).toEqual(["usb"]);
  await watcher.leave();
}, 30_000);

test("a friend is helped up by whoever gets to them and begins at once, again and again, although their steps come late", async () => {
  const { rooms, roomId } = await gather(server.url, 2);
  const [ghost, room, lying] = rooms;
  getReady(rooms);
  await expect.poll(() => room!.state.phase).toBe("playing");
  const { players } = matchMaker.getLocalRoomById(roomId).state as MatchState;
  const [helper, friend] = [players.get(room!.sessionId)!, players.get(lying!.sessionId)!];
  // Nothing stands in the way there. At some of the places where a match begins it would.
  const [x, y, z] = IT_BUILDING.data.spawns[0]!.at;
  Object.assign(friend, { life: "down", health: 0, x, y, z });
  players.get(ghost!.sessionId)!.x += 1000;
  const input = room!.input({ type: MoveInput });
  let answered = 0;
  room!.onMessage(ServerMessage.Answer, (number: number) => void (answered = number));
  const isOn = () => room!.state.players.get(room!.sessionId)!.helping;
  const asks = async (number: number) => {
    room!.send(ClientMessage.Ask, number);
    await expect.poll(() => answered, { timeout: 3000, interval: 10 }).toBe(number);
  };
  const seen: string[] = [];
  for (let time = 1; time <= 6; time++) {
    Object.assign(helper, { x: friend.x - 2.4, y: friend.y, z: friend.z, vx: 0, vz: 0 });
    // The net held back a second of walking, and all of it comes together with what they do then.
    Object.assign(input.data, { moveX: 127 });
    for (let step = 0; step < 24; step++) input.send();
    Object.assign(input.data, { moveX: 0 });
    for (let step = 0; step < 6; step++) input.send();
    room!.send(ClientMessage.Help, lying!.sessionId);
    await asks(time * 2);
    seen.push(isOn());
    // The other way round, they are not held by what is over.
    room!.send(ClientMessage.StopHelp);
    await asks(time * 2 + 1);
    seen.push(isOn());
  }
  expect(seen).toEqual(Array.from({ length: 6 }, () => [lying!.sessionId, ""]).flat());
}, 30_000);
