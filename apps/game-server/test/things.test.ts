import { ITEMS, type Part, REFILL_MS, WEAPONS } from "@night-shift/shared";
import { IT_BUILDING, placeAtBox } from "@night-shift/shared/map";
import { MatchState, PlayerState } from "@night-shift/shared/net";
import { beforeEach, expect, test } from "vitest";
import { Things } from "../src/rooms/things";

const BOXES = IT_BUILDING.data.boxes.filter(({ kind }) => kind === "equipment");
const [box, other] = BOXES as [(typeof BOXES)[0], (typeof BOXES)[0]];
const RED = IT_BUILDING.data.boxes.filter(({ kind }) => kind === "general");
const red = RED[0]!;

let state: MatchState;
let things: Things;
let shut: string[];

function addPlayer(id: string, change: Partial<PlayerState> = {}): PlayerState {
  const player = Object.assign(new PlayerState(), placeAtBox(box), change);
  state.players.set(id, player);
  return state.players.get(id)!;
}
const kinds = () => [...state.things.values()].map(({ kind }) => kind).sort();
const carries = ({ usb, lan }: PlayerState) => [usb, lan];

beforeEach(() => {
  state = new MatchState();
  state.phase = "playing";
  shut = [];
  things = new Things(state, (boxId) => shut.push(boxId));
});

test("six boxes have a drive and six a cable, in another order every time, and nobody knows before", () => {
  const orders = new Set<string>();
  for (let match = 0; match < 20; match++) {
    things.reset();
    expect(state.things.size).toBe(0);
    for (const { id } of BOXES) things.show(id);
    expect(kinds()).toEqual([...Array(6).fill("lan"), ...Array(6).fill("usb")]);
    orders.add(BOXES.map(({ id }) => state.things.get(id)!.kind).join());
  }
  expect(orders.size).toBeGreaterThan(5);
  // What was taken out does not come back.
  state.things.clear();
  things.show(box.id);
  things.show("nowhere");
  expect(state.things.size).toBe(0);
});

test("the red boxes have every item before one comes again, and nothing else", () => {
  for (const { id } of RED) things.show(id);
  const found = kinds();
  expect(new Set(found)).toEqual(new Set(ITEMS));
  for (const item of ITEMS) expect(found.filter((kind) => kind === item).length).toBeLessThanOrEqual(Math.ceil(RED.length / ITEMS.length));
});

test("somebody carries one item, apart from the parts", () => {
  things.show(red.id);
  const { kind } = state.things.get(red.id)!;
  const player = addPlayer("a", { ...placeAtBox(red), item: "mouse", usb: true, lan: true });
  things.take("a", red.id, 0);
  expect([player.item, state.things.has(red.id)]).toEqual(["mouse", true]);
  player.item = "";
  things.take("a", red.id, 0);
  expect([player.item, state.things.has(red.id), player.usb]).toEqual([kind, false, true]);
});

test("a weapon keeps what is left of it, wherever it goes, and whoever has struck still has to rest", () => {
  const player = addPlayer("a", { x: 3, y: 1.2, z: 5, item: "mouse", left: 2, rest: 4 });
  const friend = addPlayer("b", { x: 3.2, y: 1.2, z: 5, item: "keyboard", left: 1 });
  things.layDown("a");
  things.layDown("b");
  expect([player.left, friend.left, ...[...state.things.values()].map(({ kind, left }) => `${kind} ${left}`)]).toEqual([0, 0, "mouse 2", "keyboard 1"]);
  const [mouse, keyboard] = [...state.things.keys()] as [string, string];
  things.take("a", keyboard, 0);
  things.take("b", mouse, 0);
  expect([player, friend].map(({ item, left, rest }) => [item, left, rest])).toEqual([["keyboard", 1, 4], ["mouse", 2, 0]]);
  // It is the same for whoever is gone.
  things.drop("b");
  expect([...state.things.values()].map(({ kind, left }) => [kind, left])).toEqual([["mouse", 2]]);
});

test("a weapon out of a box is good for three uses, and everything else for one", () => {
  for (const { id } of [...RED, ...BOXES]) things.show(id);
  for (const { kind, left } of state.things.values()) expect([kind, left]).toEqual([kind, kind in WEAPONS ? 3 : 1]);
  const weapon = RED.find(({ id }) => state.things.get(id)!.kind in WEAPONS)!;
  const player = addPlayer("a", placeAtBox(weapon));
  things.take("a", weapon.id, 0);
  expect(player.left).toBe(3);
});

test("a red box that somebody has emptied is shut again after a while, with something new in it", () => {
  const player = addPlayer("a", placeAtBox(red));
  things.show(red.id);
  // As long as something lies in it, it stays open.
  things.update(REFILL_MS * 2);
  things.take("a", red.id, 1000);
  things.update(1000 + REFILL_MS - 1);
  expect(shut).toEqual([]);
  things.update(1000 + REFILL_MS);
  things.update(1000 + REFILL_MS * 3);
  expect(shut).toEqual([red.id]);
  player.item = "";
  things.show(red.id);
  things.take("a", red.id, 0);
  expect(ITEMS).toContain(player.item);
  // The parts do not come again. There are enough of them.
  Object.assign(player, placeAtBox(box));
  things.show(box.id);
  things.take("a", box.id, 0);
  things.update(REFILL_MS * 9);
  expect(shut).toEqual([red.id, red.id]);
});

test("somebody lays down their item first and then the parts, in front of their feet", () => {
  const player = addPlayer("a", { x: 3, y: 1.2, z: 5, yaw: Math.PI / 2, item: "coffee", usb: true, lan: true });
  const laid = () => [...state.things.values()].map(({ kind }) => kind);
  things.layDown("a");
  expect([laid(), player.item, player.usb]).toEqual([["coffee"], "", true]);
  // A quarter turn to the left looks towards -x.
  const [coffee] = [...state.things.values()];
  expect([coffee!.x, coffee!.y, coffee!.z].map((value) => Number(value.toFixed(2)))).toEqual([2.7, 1.2, 5]);
  things.layDown("a");
  things.layDown("a");
  things.layDown("a");
  expect([laid(), player.usb, player.lan]).toEqual([["coffee", "usb", "lan"], false, false]);
  // Everybody can take it, and also whoever has laid it down.
  things.take("a", [...state.things.keys()][0], 0);
  expect(player.item).toBe("coffee");
});

test("nobody lays anything down who cannot move", () => {
  const refused = { down: { life: "down" as const }, dead: { life: "dead" as const }, eating: { doing: "eats" as const }, searching: { searching: box.id } };
  for (const [id, change] of Object.entries(refused)) {
    const player = addPlayer(id, { item: "noodles", usb: true, ...change });
    things.layDown(id);
    expect([id, player.item, player.usb]).toEqual([id, "noodles", true]);
  }
  things.layDown("stranger");
  expect(state.things.size).toBe(0);
});

test("somebody takes what they stand in front of, but only one of each kind", () => {
  things.show(box.id);
  const kind = state.things.get(box.id)!.kind as Part;
  const player = addPlayer("a", { [kind]: true });
  things.take("a", box.id, 0);
  expect(state.things.has(box.id)).toBe(true);
  player[kind] = false;
  things.take("a", box.id, 0);
  expect([player[kind], state.things.has(box.id)]).toEqual([true, false]);
  // It is gone for everybody else.
  const late = addPlayer("b");
  things.take("b", box.id, 0);
  expect(carries(late)).toEqual([false, false]);
});

test("nobody takes anything from far away, or when they cannot move", () => {
  things.show(box.id);
  const { x, y, z } = placeAtBox(box);
  const refused = {
    ghost: { role: "ghost" as const },
    far: { x: x + 2, z: z + 2 },
    storey: { y: y + 4.8 },
    down: { life: "down" as const },
    dead: { life: "dead" as const },
    searching: { searching: other.id },
    repairing: { repairing: "m21" },
  };
  for (const [id, change] of Object.entries(refused)) {
    const player = addPlayer(id, change);
    things.take(id, box.id, 0);
    expect([id, carries(player)]).toEqual([id, [false, false]]);
  }
  addPlayer("a");
  for (const id of [undefined, null, 3, {}, "", "nowhere", other.id, "__proto__"]) things.take("a", id, 0);
  things.take("stranger", box.id, 0);
  expect(state.things.has(box.id)).toBe(true);
});

test("what somebody carried lies where they were when they are gone, and others can take it", () => {
  const gone = addPlayer("a", { x: 3, y: 1.2, z: 5, usb: true, lan: true, item: "trap" });
  things.drop("a");
  expect([carries(gone), gone.item]).toEqual([[false, false], ""]);
  expect(kinds()).toEqual(["lan", "trap", "usb"]);
  for (const { x, y, z } of state.things.values()) {
    expect([x, z]).toEqual([3, 5]);
    expect(y).toBeCloseTo(1.2);
  }
  const friend = addPlayer("b", { x: 3.5, y: 1.2, z: 5 });
  for (const id of [...state.things.keys()]) things.take("b", id, 0);
  expect([carries(friend), friend.item, state.things.size]).toEqual([[true, true], "trap", 0]);
  // Whoever carries nothing leaves nothing behind.
  things.drop("a");
  things.drop("stranger");
  expect(state.things.size).toBe(0);
});
