import { RACKS_PER_MATCH, type RepairCommand } from "@night-shift/shared";
import { IT_BUILDING, placeAtBox, placesAtRack } from "@night-shift/shared/map";
import type { Vec3 } from "@night-shift/shared/movement";
import { ClientMessage, type MatchState, type RackSpark, type RepairPress, ServerMessage } from "@night-shift/shared/net";
import { matchMaker } from "colyseus";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { join, openRoom, startGameServer } from "./setup";

// Everything takes a moment only.
vi.mock("@night-shift/shared", async (original) => ({
  ...(await original<object>()),
  OPENING_MS: { general: 300, equipment: 300 },
  RINGS_MS: { general: [], equipment: [] },
  PLUG_MS: { usb: 300, lan: 300 },
  REPAIR_MS: 4000,
  drawPause: () => 500,
}));

const box = IT_BUILDING.data.boxes.find(({ id }) => id === "lab-203")!;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let server: Awaited<ReturnType<typeof startGameServer>>;
beforeAll(async () => {
  // Whoever comes first stands in front of a box.
  (IT_BUILDING.layout.spawns as Vec3[])[0] = placeAtBox(box);
  server = await startGameServer();
});
afterAll(() => server.stop());

test("somebody finds a part, brings a rack back with commands that everybody can hear fail, and leaves what they carry behind", async () => {
  const roomId = await openRoom(server.url);
  const [room, watcher] = [await join(server.url, roomId), await join(server.url, roomId)];
  const [sparks, commands]: [string[], RepairCommand[]] = [[], []];
  room.onMessage(ServerMessage.RackSparked, () => {});
  watcher.onMessage(ServerMessage.RackSparked, ({ rack }: RackSpark) => sparks.push(rack));
  room.onMessage(ServerMessage.RepairCommand, (command: RepairCommand) => commands.push(command));
  await expect.poll(() => watcher.state.players?.size).toBe(2);
  const seen = () => watcher.state.players.get(room.sessionId)!;
  const racks = IT_BUILDING.data.racks.filter(({ id }) => watcher.state.racks.has(id));
  expect([racks.length, watcher.state.racks.size]).toEqual([RACKS_PER_MATCH, RACKS_PER_MATCH]);
  const rack = racks[0]!;
  const isDown = () => watcher.state.racks.get(rack.id)!;

  room.send(ClientMessage.Search, box.id);
  await expect.poll(() => watcher.state.things.size).toBe(1);
  await expect.poll(() => Number(seen().usb) + Number(seen().lan), { timeout: 3000 }).toBe(1);
  expect(watcher.state.things.size).toBe(0);

  const [{ x, y, z }] = placesAtRack(rack);
  Object.assign((matchMaker.getLocalRoomById(roomId).state as MatchState).players.get(room.sessionId)!, { usb: true, lan: true, x, y, z });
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

  Object.assign((matchMaker.getLocalRoomById(roomId).state as MatchState).players.get(room.sessionId)!, { usb: true });
  await room.leave();
  await expect.poll(() => [...watcher.state.things.values()].map(({ kind }) => kind)).toEqual(["usb"]);
  await watcher.leave();
}, 30_000);
