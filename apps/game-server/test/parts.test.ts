import { IT_BUILDING, placeAtBox } from "@night-shift/shared/map";
import { MatchState, PlayerState } from "@night-shift/shared/net";
import { beforeEach, expect, test } from "vitest";
import { Parts } from "../src/rooms/parts";

const BOXES = IT_BUILDING.data.boxes.filter(({ kind }) => kind === "equipment");
const [box, other] = BOXES as [(typeof BOXES)[0], (typeof BOXES)[0]];

let state: MatchState;
let parts: Parts;

function addPlayer(id: string, change: Partial<PlayerState> = {}): PlayerState {
  const player = Object.assign(new PlayerState(), placeAtBox(box), change);
  state.players.set(id, player);
  return state.players.get(id)!;
}
const kinds = () => [...state.parts.values()].map(({ kind }) => kind).sort();
const carries = ({ usb, lan }: PlayerState) => [usb, lan];

beforeEach(() => {
  state = new MatchState();
  parts = new Parts(state);
});

test("four boxes have a drive and four a cable, in another order every time, and nobody knows before", () => {
  const orders = new Set<string>();
  for (let match = 0; match < 20; match++) {
    parts.reset();
    expect(state.parts.size).toBe(0);
    for (const { id } of BOXES) parts.show(id);
    expect(kinds()).toEqual([...Array(4).fill("lan"), ...Array(4).fill("usb")]);
    orders.add(BOXES.map(({ id }) => state.parts.get(id)!.kind).join());
  }
  expect(orders.size).toBeGreaterThan(5);
  // What was taken out does not come back, and another kind of box has nothing.
  state.parts.clear();
  parts.show(box.id);
  parts.show(IT_BUILDING.data.boxes.find(({ kind }) => kind === "general")!.id);
  expect(state.parts.size).toBe(0);
});

test("somebody takes what they stand in front of, but only one of each kind", () => {
  parts.show(box.id);
  const { kind } = state.parts.get(box.id)!;
  const player = addPlayer("a", { [kind]: true });
  parts.take("a", box.id);
  expect(state.parts.has(box.id)).toBe(true);
  player[kind] = false;
  parts.take("a", box.id);
  expect([player[kind], state.parts.has(box.id)]).toEqual([true, false]);
  // It is gone for everybody else.
  const late = addPlayer("b");
  parts.take("b", box.id);
  expect(carries(late)).toEqual([false, false]);
});

test("nobody takes anything from far away, or when they cannot move", () => {
  parts.show(box.id);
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
    parts.take(id, box.id);
    expect([id, carries(player)]).toEqual([id, [false, false]]);
  }
  addPlayer("a");
  for (const id of [undefined, null, 3, {}, "", "nowhere", other.id, "__proto__"]) parts.take("a", id);
  parts.take("stranger", box.id);
  expect(state.parts.has(box.id)).toBe(true);
});

test("what somebody carried lies where they were when they are gone, and others can take it", () => {
  addPlayer("a", { x: 3, y: 1.2, z: 5, usb: true, lan: true });
  parts.drop("a");
  expect(carries(state.players.get("a")!)).toEqual([false, false]);
  expect(kinds()).toEqual(["lan", "usb"]);
  for (const { x, y, z } of state.parts.values()) {
    expect([x, z]).toEqual([3, 5]);
    expect(y).toBeCloseTo(1.2);
  }
  const friend = addPlayer("b", { x: 3.5, y: 1.2, z: 5 });
  for (const id of [...state.parts.keys()]) parts.take("b", id);
  expect([carries(friend), state.parts.size]).toEqual([[true, true], 0]);
  // Whoever carries nothing leaves nothing behind.
  parts.drop("a");
  parts.drop("stranger");
  expect(state.parts.size).toBe(0);
});
