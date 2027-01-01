import { MARK_HALF, OPENING_MS, PERK, type SearchCheck, WAIT_MS } from "@night-shift/shared";
import { IT_BUILDING, placeAtBox, type SearchSpot } from "@night-shift/shared/map";
import { MatchState, PlayerState } from "@night-shift/shared/net";
import { beforeEach, describe, expect, test } from "vitest";
import { Searches } from "../src/rooms/searches";

const boxOf = (kind: SearchSpot["kind"]) => IT_BUILDING.data.boxes.find((box) => box.kind === kind)!;
const [red, blue] = [boxOf("general"), boxOf("equipment")];

let state: MatchState;
let searches: Searches;
let checks: SearchCheck[];
let slams: string[];
/** Which boxes were opened, and who has seen what is in them. */
let opened: string[];
let openers: string[];
let found: string[];
let now: number;
/** When the last check was sent. */
let sent: number;

function addPlayer(id: string, spot: SearchSpot, change: Partial<PlayerState> = {}): PlayerState {
  const player = new PlayerState();
  Object.assign(player, placeAtBox(spot), change);
  state.players.set(id, player);
  return state.players.get(id)!;
}

/** Lets time go by, tick by tick, until something is true or the time is over. */
function pass(ms: number, until: () => boolean = () => false): void {
  const end = now + ms;
  while (now < end && !until()) {
    now += 33;
    searches.update(now);
  }
}

/** Milliseconds from the start of the last check to the middle of the mark for E or for Q. */
const middleOf = (i: number) => WAIT_MS + checks.at(-1)!.marks[i]! * checks.at(-1)!.ring;

/** Works on the box until it jams for the next time. */
function untilJammed(): void {
  const before = checks.length;
  pass(20_000, () => checks.length > before);
  expect(checks).toHaveLength(before + 1);
}

/** Presses the key for a mark exactly in time. The message arrives after `delay`. */
function hit(i: number, delay = 60): void {
  now = sent + middleOf(i) + delay;
  searches.press("a", { key: i === 0 ? "E" : "Q", at: middleOf(i) }, now);
}

function passCheck(): void {
  untilJammed();
  hit(0);
  hit(1);
}

beforeEach(() => {
  state = new MatchState();
  state.phase = "playing";
  [checks, slams, opened, openers, found] = [[], [], [], [], []];
  now = sent = 1000;
  const voice = {
    check: (_: string, check: SearchCheck) => {
      checks.push(check);
      sent = now;
    },
    slam: (id: string) => slams.push(id),
    open: (id: string, by: string) => (opened.push(id), openers.push(by)),
    found: (player: string, id: string) => found.push(`${player} ${id}`),
  };
  searches = new Searches(state, voice);
});

describe("whoever has quick hands", () => {
  /** How long a box takes that is searched until it is open, in milliseconds. */
  const long = (spot: SearchSpot, perk: PlayerState["perk"]) => {
    addPlayer("a", spot, { perk });
    const start = now;
    searches.begin("a", spot.id, now);
    for (let i = 0; i < 4 && opened.length === 0; i++) {
      const before = checks.length;
      pass(20_000, () => checks.length > before || opened.length > 0);
      if (checks.length === before) continue;
      hit(0);
      hit(1);
    }
    expect(opened).toEqual([spot.id]);
    return now - start;
  };

  test("opens a red box in less time", () => {
    expect(Math.abs(long(red, "hands") - OPENING_MS.general / PERK.hands.searches)).toBeLessThan(80);
  });

  test("opens a blue box in less time, with as many checks", () => {
    const time = long(blue, "hands");
    expect(checks).toHaveLength(3);
    expect(time).toBeGreaterThan(OPENING_MS.equipment / PERK.hands.searches - 80);
    expect(time).toBeLessThan(OPENING_MS.equipment);
  });

  test("is no faster with another perk", () => {
    expect(long(red, "admin")).toBeGreaterThan(OPENING_MS.general - 40);
  });
});

describe("a red box", () => {
  test("opens after a while, without any check, and then lets the player stand up", () => {
    const player = addPlayer("a", red);
    searches.begin("a", red.id, now);
    expect(player.searching).toBe(red.id);
    pass(OPENING_MS.general / 2);
    expect(state.boxes.get(red.id)).toBeGreaterThan(45);
    expect(state.boxes.get(red.id)).toBeLessThan(55);
    pass(OPENING_MS.general / 2 + 40);
    expect(state.boxes.get(red.id)).toBe(100);
    expect(checks).toEqual([]);
    // They look into it for a moment.
    expect([player.searching, opened, found]).toEqual([red.id, [red.id], []]);
    pass(1200);
    expect([player.searching, opened, found]).toEqual(["", [red.id], [`a ${red.id}`]]);
    // Nobody can open it again.
    searches.begin("a", red.id, now);
    expect(player.searching).toBe("");
  });

  test("gives what is in it to whoever opened it, also if they are in a hurry, but not if they are hit", () => {
    for (const [leave, finds] of [[() => searches.quit("a", false, now), [`a ${red.id}`]], [() => searches.stop("a"), []]] as const) {
      searches.reset();
      found = [];
      const player = addPlayer("a", red);
      searches.begin("a", red.id, now);
      pass(OPENING_MS.general + 40);
      leave();
      pass(1200);
      expect([player.searching, found]).toEqual(["", finds]);
    }
  });

  test("keeps what was done when somebody goes away, also for others", () => {
    const [player, other] = [addPlayer("a", red), addPlayer("b", red)];
    searches.begin("a", red.id, now);
    pass(3000);
    searches.quit("a", false, now);
    expect([player.searching, slams]).toEqual(["", []]);
    const share = state.boxes.get(red.id)!;
    pass(5000);
    expect(state.boxes.get(red.id)).toBe(share);
    searches.begin("b", red.id, now);
    pass(OPENING_MS.general - 3000 + 100);
    expect(state.boxes.get(red.id)).toBe(100);
    expect([other.searching, openers]).toEqual([red.id, ["b"]]);
  });
});

describe("a blue box", () => {
  test("jams three times, for E and then Q, and opens after that", () => {
    const player = addPlayer("a", blue);
    searches.begin("a", blue.id, now);
    const start = now;
    for (let i = 0; i < 3; i++) {
      passCheck();
      expect(checks.at(-1)!.index).toBe(i);
      expect(state.boxes.get(blue.id)).toBeLessThan(100);
    }
    pass(20_000, () => state.boxes.get(blue.id) === 100);
    // The checks run while the work goes on, so they cost no time.
    expect(now - start).toBeLessThan(OPENING_MS.equipment + 100);
    expect([checks.length, slams]).toEqual([3, []]);
    pass(1200);
    expect(player.searching).toBe("");
  });

  test("makes whoever misses get up at once, and everybody hears it", () => {
    const player = addPlayer("a", blue);
    searches.begin("a", blue.id, now);
    passCheck();
    untilJammed();
    now = sent + middleOf(0);
    searches.press("a", { key: "Q", at: middleOf(0) }, now);
    expect([player.searching, slams]).toEqual(["", [blue.id]]);
    // Nothing goes on without them.
    const share = state.boxes.get(blue.id)!;
    expect(share).toBeGreaterThan(5);
    pass(9000);
    expect([state.boxes.get(blue.id), checks.length]).toEqual([share, 2]);
    // The check that they missed has to be passed when they come back, and the one before it does not.
    searches.begin("a", blue.id, now);
    expect(player.searching).toBe(blue.id);
    passCheck();
    expect(checks.at(-1)!.index).toBe(1);
    passCheck();
    expect(checks.at(-1)!.index).toBe(2);
    pass(20_000, () => state.boxes.get(blue.id) === 100);
    expect([state.boxes.get(blue.id), slams.length]).toEqual([100, 1]);
  });

  test("still jams when somebody missed the last check just before the end", () => {
    addPlayer("a", blue);
    searches.begin("a", blue.id, now);
    passCheck();
    passCheck();
    for (let i = 0; i < 8; i++) {
      untilJammed();
      pass(5000);
      searches.begin("a", blue.id, now);
    }
    expect(slams).toHaveLength(8);
    expect(state.boxes.get(blue.id)).toBeLessThan(100);
    passCheck();
    pass(20_000, () => state.boxes.get(blue.id) === 100);
    expect(state.boxes.get(blue.id)).toBe(100);
  });

  test("counts a mark that nobody pressed as a miss, but waits for slow connections", () => {
    const player = addPlayer("a", blue);
    searches.begin("a", blue.id, now);
    untilJammed();
    const end = sent + middleOf(0) + MARK_HALF * checks[0]!.ring;
    searches.update(end + 300);
    expect([player.searching, slams]).toEqual([blue.id, []]);
    searches.update(end + 400);
    expect([player.searching, slams]).toEqual(["", [blue.id]]);
  });

  test("nobody gets out of a check by going away", () => {
    const player = addPlayer("a", blue);
    searches.begin("a", blue.id, now);
    searches.quit("a", false, now);
    expect([player.searching, slams]).toEqual(["", []]);
    searches.begin("a", blue.id, now);
    untilJammed();
    searches.quit("a", true, now);
    expect([player.searching, slams]).toEqual(["", [blue.id]]);
  });

  test("whoever goes away before they can have seen a check has not missed it", () => {
    const player = addPlayer("a", blue);
    for (const [delay, heard] of [[100, 0], [300, 0], [500, 1]] as const) {
      searches.begin("a", blue.id, now);
      untilJammed();
      now = sent + delay;
      searches.quit("a", false, now);
      expect([delay, player.searching, slams.length]).toEqual([delay, "", heard]);
    }
  });

  test("does not believe any time that the player claims", () => {
    addPlayer("a", blue);
    // The light is not there yet, or was there a long time ago.
    for (const wrong of [-300, 700]) {
      searches.begin("a", blue.id, now);
      untilJammed();
      const before = slams.length;
      now = sent + middleOf(0) + wrong;
      searches.press("a", { key: "E", at: middleOf(0) }, now);
      expect(slams).toHaveLength(before + 1);
    }
  });
});

test("only a survivor in front of a closed box that nobody else searches can begin", () => {
  const { x, y, z } = placeAtBox(red);
  const turn = (red.turn * Math.PI) / 180;
  const refused = {
    ghost: { role: "ghost" as const },
    far: { x: x + Math.sin(turn) * 2, z: z + Math.cos(turn) * 2 },
    behind: { x: 2 * red.at[0] - x, z: 2 * red.at[2] - z },
    storey: { y: y + 4.8 },
  };
  for (const [id, change] of Object.entries(refused)) {
    const player = addPlayer(id, red, change);
    searches.begin(id, red.id, now);
    expect([id, player.searching]).toEqual([id, ""]);
  }
  const [first, second] = [addPlayer("first", red), addPlayer("second", red)];
  searches.begin("first", red.id, now);
  searches.begin("second", red.id, now);
  searches.begin("first", blue.id, now);
  expect([first.searching, second.searching]).toEqual([red.id, ""]);
  searches.stop("first");
  searches.begin("second", red.id, now);
  expect(second.searching).toBe(red.id);
});

test("nonsense is ignored", () => {
  const player = addPlayer("a", blue);
  for (const id of [undefined, null, 7, {}, "", "nowhere", "__proto__"]) searches.begin("a", id, now);
  expect(player.searching).toBe("");
  searches.press("a", { key: "E", at: 0 }, now);
  searches.quit("a", true, now);
  searches.begin("a", blue.id, now);
  // No check runs yet.
  searches.press("a", { key: "E", at: 0 }, now);
  untilJammed();
  now = sent + middleOf(0);
  for (const press of [undefined, null, 3, "E", {}, { key: "W", at: 9 }, { key: "E" }, { key: "E", at: Number.NaN }, { key: "E", at: "9" }]) {
    searches.press("a", press, now);
  }
  expect([player.searching, slams]).toEqual([blue.id, []]);
  searches.begin("stranger", blue.id, now);
  searches.quit("stranger", true, now);
  searches.stop("stranger");
});
