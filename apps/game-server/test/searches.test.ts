import { MARK_HALF, ROUND_MS, SEARCH_HITS, type SearchCheck } from "@night-shift/shared";
import { IT_BUILDING, placeAtBox } from "@night-shift/shared/map";
import { MatchState, PlayerState } from "@night-shift/shared/net";
import { beforeEach, describe, expect, test } from "vitest";
import { Searches } from "../src/rooms/searches";

const [box, other] = IT_BUILDING.data.boxes as [(typeof IT_BUILDING.data.boxes)[number], (typeof IT_BUILDING.data.boxes)[number]];

let state: MatchState;
let searches: Searches;
let checks: SearchCheck[];
let slams: string[];
/** When the last check was sent. */
let sent: number;

function addPlayer(id: string, change: Partial<PlayerState> = {}): PlayerState {
  const player = new PlayerState();
  Object.assign(player, placeAtBox(box), change);
  state.players.set(id, player);
  return state.players.get(id)!;
}

/** Milliseconds from the start of the last check to the middle of one of its marks. */
function middleOf(i: number): number {
  const { round, wait, marks } = checks.at(-1)!;
  const at = round + (i >> 1);
  return wait + ROUND_MS.slice(round, at).reduce((sum, ms) => sum + ms, 0) + marks[i]! * ROUND_MS[at]!;
}

/** Presses the key for a mark exactly in time. The message arrives after `delay`. */
const hit = (i: number, delay = 60) =>
  searches.press("a", { key: i % 2 === 0 ? "E" : "Q", at: middleOf(i) }, sent + middleOf(i) + delay);

beforeEach(() => {
  state = new MatchState();
  [checks, slams] = [[], []];
  searches = new Searches(state, { check: (_, check) => checks.push(check), slam: (id) => slams.push(id) }, () => 0.5);
  sent = 1000;
});

describe("searching a box", () => {
  test("opens it after E and Q were hit in all three rounds, and then lets the player stand up", () => {
    const player = addPlayer("a");
    searches.begin("a", box.id, sent);
    expect(player.searching).toBe(box.id);
    for (let i = 0; i < SEARCH_HITS; i++) {
      expect(state.openBoxes.has(box.id)).toBe(false);
      expect(player.searchHits).toBe(i);
      hit(i);
    }
    expect(state.openBoxes.has(box.id)).toBe(true);
    const opened = sent + middleOf(SEARCH_HITS - 1);
    searches.update(opened + 300);
    expect(player.searching).toBe(box.id);
    searches.update(opened + 1500);
    expect(player.searching).toBe("");
    // Nobody can search it again.
    searches.begin("a", box.id, opened + 2000);
    expect(player.searching).toBe("");
  });

  test("starts a round again after a miss, and everybody hears it", () => {
    const player = addPlayer("a");
    searches.begin("a", box.id, sent);
    for (const i of [0, 1, 2]) hit(i);
    expect(player.searchHits).toBe(3);
    sent += middleOf(3) + 60;
    searches.press("a", { key: "E", at: middleOf(3) }, sent);
    expect(slams).toEqual([box.id]);
    expect(checks.at(-1)).toMatchObject({ round: 1, marks: { length: 4 } });
    expect(player.searchHits).toBe(2);
    for (const i of [0, 1, 2, 3]) hit(i);
    expect(state.openBoxes.has(box.id)).toBe(true);
  });

  test("counts a mark that nobody pressed as a miss, but waits for slow connections", () => {
    addPlayer("a");
    searches.begin("a", box.id, sent);
    const end = sent + middleOf(0) + MARK_HALF * ROUND_MS[0];
    searches.update(end + 300);
    expect(slams).toEqual([]);
    searches.update(end + 400);
    expect(slams).toEqual([box.id]);
    expect(checks).toHaveLength(2);
  });

  test("does not believe any time that the player claims", () => {
    addPlayer("a");
    searches.begin("a", box.id, sent);
    // The light is not there yet.
    searches.press("a", { key: "E", at: middleOf(0) }, sent + middleOf(0) - 500);
    expect(slams).toHaveLength(1);
    searches.stop("a");
    searches.begin("a", box.id, sent);
    // It was there a long time ago.
    searches.press("a", { key: "E", at: middleOf(0) }, sent + middleOf(0) + 700);
    expect(slams).toHaveLength(2);
    expect(state.players.get("a")!.searchHits).toBe(0);
  });

  test("only works for a survivor in front of a closed box that nobody else searches", () => {
    const { x, y, z } = placeAtBox(box);
    const turn = (box.turn * Math.PI) / 180;
    const refused = {
      ghost: { role: "ghost" as const },
      far: { x: x + Math.sin(turn) * 2, z: z + Math.cos(turn) * 2 },
      behind: { x: 2 * box.at[0] - x, z: 2 * box.at[2] - z },
      storey: { y: y + 4.8 },
    };
    for (const [id, change] of Object.entries(refused)) {
      const player = addPlayer(id, change);
      searches.begin(id, box.id, sent);
      expect([id, player.searching]).toEqual([id, ""]);
    }
    const [first, second] = [addPlayer("first"), addPlayer("second")];
    searches.begin("first", box.id, sent);
    searches.begin("second", box.id, sent);
    searches.begin("first", other.id, sent);
    expect([first.searching, second.searching]).toEqual([box.id, ""]);
    searches.stop("first");
    searches.begin("second", box.id, sent);
    expect(second.searching).toBe(box.id);
  });

  test("ignores nonsense", () => {
    const player = addPlayer("a");
    for (const id of [undefined, null, 7, {}, "", "nowhere", "__proto__"]) searches.begin("a", id, sent);
    expect(player.searching).toBe("");
    searches.press("a", { key: "E", at: 0 }, sent);
    searches.begin("a", box.id, sent);
    const now = sent + middleOf(0);
    for (const press of [undefined, null, 3, "E", {}, { key: "W", at: 9 }, { key: "E" }, { key: "E", at: Number.NaN }, { key: "E", at: "9" }]) {
      searches.press("a", press, now);
    }
    expect([player.searching, player.searchHits, slams]).toEqual([box.id, 0, []]);
    searches.begin("stranger", box.id, sent);
    searches.stop("stranger");
  });
});
