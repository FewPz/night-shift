import { type Deed, GUARDS_MS, MOST_OF_A_KIND, NO_PARTS, REPAIR_MS, SCORES, TOGETHER_MS } from "@night-shift/shared";
import { MatchState, PlayerState, RackState } from "@night-shift/shared/net";
import { beforeEach, describe, expect, test } from "vitest";
import { Scores } from "../src/rooms/scores";

let state: MatchState;
let scores: Scores;
let now: number;
let ghost: PlayerState;
let near: PlayerState;
let far: PlayerState;

function add(id: string, change: Partial<PlayerState>): PlayerState {
  state.players.set(id, Object.assign(new PlayerState(), change));
  return state.players.get(id)!;
}
/** Lets time go by, tick by tick, while the ghost sees these people. */
function pass(ms: number, ...seen: PlayerState[]): void {
  for (const end = now + ms; now < end; ) {
    now = Math.min(end, now + 50);
    scores.update(seen, now);
  }
}
const partsOf = (id: string) => scores.partsOf(id, state.players.get(id)!);

beforeEach(() => {
  state = new MatchState();
  state.phase = "playing";
  now = 1000;
  scores = new Scores(state);
  scores.update([], now);
  ghost = add("ghost", { role: "ghost" });
  near = add("near", { x: 5 });
  far = add("far", { x: 9 });
});

describe("whoever the ghost chases", () => {
  test("is the nearest of those whom it sees, and both get something for every second", () => {
    pass(30_000, far, near);
    expect([partsOf("near"), partsOf("far"), partsOf("ghost")]).toEqual([[0, 30, 0, 0], NO_PARTS, [5, 0, 0, 0]]);
    near.x = 20;
    pass(12_000, far, near);
    expect([partsOf("near")[1], partsOf("far")[1], partsOf("ghost")[0]]).toEqual([30, 12, 7]);
    // Nobody is chased whom it does not see.
    pass(60_000);
    expect(partsOf("far")[1]).toBe(12);
    pass(200_000, near);
    expect(partsOf("near")[1]).toBe(MOST_OF_A_KIND);
  });

  test("is nobody while it kills somebody, once it falls, or before the match", () => {
    for (const change of [{ victim: "near" }, { victim: "", health: 0 }]) {
      Object.assign(ghost, change);
      pass(10_000, near);
    }
    ghost.health = 300;
    state.phase = "waiting";
    pass(10_000, near);
    expect([partsOf("near"), partsOf("ghost")]).toEqual([NO_PARTS, NO_PARTS]);
  });

  test("is helped by a friend who hits the ghost, also a moment later, but not by themselves", () => {
    const { points } = SCORES.guards;
    scores.struck("far", now);
    expect(partsOf("far")[3]).toBe(0);
    pass(1000, near);
    scores.struck("near", now);
    expect(partsOf("near")[3]).toBe(0);
    scores.struck("far", now);
    expect(partsOf("far")[3]).toBe(points);
    pass(GUARDS_MS);
    scores.struck("far", now);
    expect(partsOf("far")[3]).toBe(2 * points);
    pass(100);
    scores.struck("far", now);
    expect(partsOf("far")).toEqual([0, 0, 4 * SCORES.strikes.points, 2 * points]);
  });
});

describe("a repair", () => {
  test("is worth the share that somebody has done, and never more than one whole for a rack", () => {
    scores.worked("near", "a", REPAIR_MS / 2);
    scores.worked("far", "a", REPAIR_MS / 4);
    expect([partsOf("near")[0], partsOf("far")[0]]).toEqual([20, 10]);
    // A missed command takes some of it back, but not more than they had of that rack.
    scores.worked("near", "a", -REPAIR_MS / 10);
    scores.worked("near", "b", -REPAIR_MS / 10);
    expect(partsOf("near")[0]).toBe(16);
    // The ghost undoes it again and again.
    for (let i = 0; i < 9; i++) scores.worked("near", "a", REPAIR_MS / 2);
    expect(partsOf("near")[0]).toBe(SCORES.repairs.points);
  });

  test("counts as done together after some seconds side by side, once for every rack", () => {
    for (const id of ["a", "b"]) state.racks.set(id, Object.assign(new RackState(), { needs: "repair" }));
    near.repairing = "a";
    pass(TOGETHER_MS * 2);
    far.repairing = "b";
    pass(TOGETHER_MS * 2);
    expect([partsOf("near"), partsOf("far")]).toEqual([NO_PARTS, NO_PARTS]);
    far.repairing = "a";
    pass(TOGETHER_MS - 100);
    // Going away and coming back does not begin it again.
    far.repairing = "";
    pass(1000);
    expect(partsOf("near")[3]).toBe(0);
    far.repairing = "a";
    pass(TOGETHER_MS * 4);
    expect([partsOf("near")[3], partsOf("far")[3]]).toEqual([SCORES.together.points, SCORES.together.points]);
    far.repairing = near.repairing = "b";
    // Plugging something in is no repair.
    state.racks.get("b")!.needs = "lan";
    pass(TOGETHER_MS * 2);
    expect(partsOf("near")[3]).toBe(SCORES.together.points);
    state.racks.get("b")!.needs = "repair";
    pass(TOGETHER_MS);
    expect(partsOf("near")[3]).toBe(2 * SCORES.together.points);
  });
});

test("only the ghost gets what its tricks earn, its kills are counted, and nothing stays for the next match", () => {
  for (const deed of ["kills", "kills", "catches"] satisfies Deed[]) scores.ghostEarns(deed);
  expect([partsOf("ghost"), partsOf("near"), scores.killsOf("ghost")]).toEqual([[0, 50, 12, 0], NO_PARTS, 2]);
  scores.worked("near", "a", REPAIR_MS);
  scores.reset();
  expect([partsOf("ghost"), partsOf("near"), scores.killsOf("ghost")]).toEqual([NO_PARTS, NO_PARTS, 0]);
  scores.worked("near", "a", REPAIR_MS);
  expect(partsOf("near")[0]).toBe(SCORES.repairs.points);
});
