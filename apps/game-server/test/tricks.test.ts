import { CABLES, DOING_MS, LIFT, SCREEN_RISES_MS, SCREEN_WARNS_MS, SLOW_AFTER_SCREEN, TRICK_LASTS_MS, TRICK_PAUSE_MS } from "@night-shift/shared";
import { doorsOf, IT_BUILDING, SCREENS } from "@night-shift/shared/map";
import { type CableThrow, isBusy, MatchState, PlayerState, type TrickPause } from "@night-shift/shared/net";
import { beforeEach, describe, expect, test } from "vitest";
import { Doings } from "../src/rooms/doings";
import { Tricks } from "../src/rooms/tricks";

const door = doorsOf(IT_BUILDING.data).find(({ id }) => id === "207-north")!;
/** In front of the doors of the left lift, on floors 2 and 3, and of the right one, on floors 1 and 2. */
const [higher, top, below, above] = IT_BUILDING.data.lifts.flatMap(({ stops }) => stops.map(({ at: [x, y, z] }) => ({ x, y, z }))) as [Place, Place, Place, Place];
type Place = { x: number; y: number; z: number };

let state: MatchState;
let tricks: Tricks;
let doings: Doings;
let told: TrickPause[];
let shown: CableThrow[];
/** Whom the cables hit. */
let hit: { id: string; at: Place } | undefined;
let now: number;
let hits: string[];
let isOpen: boolean;
let ghost: PlayerState;
let survivor: PlayerState;

function add(id: string, change: Partial<PlayerState>): PlayerState {
  state.players.set(id, Object.assign(new PlayerState(), change));
  return state.players.get(id)!;
}
function pass(ms: number): void {
  now += ms;
  tricks.update(now);
  doings.update(now);
}
const lifts = () => [...state.lifts.values()].map(({ does }) => does);
const use = (trick: string, more: object = {}) => tricks.use("ghost", { trick, ...more }, now);

beforeEach(() => {
  state = new MatchState();
  state.phase = "playing";
  [told, shown, hit, now, isOpen, hits] = [[], [], undefined, 1000, true, []];
  tricks = new Tricks(state, {
    tell: (_, pause) => told.push(pause),
    catch: () => hit,
    show: (flight) => shown.push(flight),
    isClear: () => true,
    isOpen: () => isOpen,
    begin: (id, what, at) => doings.begin(id, what, at),
    stop: (id) => doings.stop(id),
    hits: (deed) => hits.push(deed),
  });
  doings = new Doings(state, () => {});
  // In lab 207, which has its door to the east.
  ghost = add("ghost", { role: "ghost", x: 6, y: 4.8, z: door.box.center.z });
  survivor = add("survivor", { ...below });
});

describe("the tricks of the ghost", () => {
  test("have to wait until its blade is clean, and are over when it is beaten", () => {
    ghost.wipes = true;
    use("power");
    Object.assign(ghost, { wipes: false, health: 0 });
    use("power");
    expect([state.darkRoom, told]).toEqual(["", []]);
    ghost.health = 300;
    use("power");
    expect(state.darkRoom).toBe("207");
  });

  test("the power of its room goes out for a while, and it has to wait before it can do it again", () => {
    use("power");
    expect([state.darkRoom, ...lifts()]).toEqual(["207", "dead", "dead"]);
    expect(told.at(-1)).toEqual({ trick: "power", left: TRICK_PAUSE_MS.power });
    pass(TRICK_LASTS_MS.power - 1);
    expect(state.darkRoom).toBe("207");
    pass(1);
    expect([state.darkRoom, ...lifts()]).toEqual(["", "waits", "waits"]);
    use("power");
    expect(state.darkRoom).toBe("");
    expect(told.at(-1)!.left).toBe(TRICK_PAUSE_MS.power - TRICK_LASTS_MS.power);
    pass(TRICK_PAUSE_MS.power - TRICK_LASTS_MS.power);
    use("power");
    expect(state.darkRoom).toBe("207");
  });

  test("none of them work after it was hit with keycaps, or while it kills somebody", () => {
    for (const held of [{ blocked: true }, { blocked: false, victim: "survivor" }]) {
      Object.assign(ghost, held);
      use("power");
      use("cables", { yaw: 0 });
      use("screen", { screen: "lobby" });
      expect([state.darkRoom, state.screen, shown, told]).toEqual(["", "", [], []]);
    }
    ghost.victim = "";
    use("power");
    expect(state.darkRoom).toBe("207");
  });

  test("outside there is no power to cut, and trying costs nothing", () => {
    ghost.x = -60;
    use("power");
    expect([state.darkRoom, ...lifts()]).toEqual(["", "waits", "waits"]);
    expect(told.at(-1)).toEqual({ trick: "power", left: 0, failed: true });
  });

  test("its cables catch somebody, and leave the doors alone", () => {
    hit = { id: "survivor", at: { x: 9, y: 4.8, z: 3 } };
    use("cables", { yaw: -Math.PI / 2 });
    expect(shown).toEqual([{ x: 9, y: 4.8 + 1.1, z: 3, caught: "survivor" }]);
    expect(state.lockedDoor).toBe("");
    expect(ghost.slow).toBe(CABLES.slowsGhost);
    expect(told.at(-1)).toEqual({ trick: "cables", left: TRICK_PAUSE_MS.cables });
  });

  test("its cables close the door that it looks at if they hit nobody, and the door opens again", () => {
    use("cables", { yaw: -Math.PI / 2 });
    expect(state.lockedDoor).toBe(door.id);
    expect(shown).toEqual([{ ...door.box.center, caught: "" }]);
    expect(told.at(-1)!.left).toBe(TRICK_PAUSE_MS.cables);
    pass(TRICK_LASTS_MS.door);
    expect(state.lockedDoor).toBe("");
  });

  test("no door is closed behind a wall or while somebody stands in it, and the next throw comes sooner", () => {
    isOpen = false;
    use("cables", { yaw: -Math.PI / 2 });
    expect([state.lockedDoor, told.at(-1)!.left]).toEqual(["", CABLES.missPause]);
    isOpen = true;
    pass(CABLES.missPause);
    Object.assign(survivor, { x: door.box.center.x, y: 4.8, z: door.box.center.z });
    use("cables", { yaw: -Math.PI / 2 });
    expect(state.lockedDoor).not.toBe(door.id);
    tricks.reset();
    // Nothing but the wall with the windows.
    use("cables", { yaw: Math.PI / 2 });
    expect(state.lockedDoor).toBe("");
    expect(shown.at(-1)!.x).toBeCloseTo(ghost.x - CABLES.reach);
  });

  test("a screen flickers first, then the ghost comes out of the floor in front of it, and then it is free", () => {
    const { id, place } = SCREENS[0]!;
    use("screen", { screen: id });
    expect([state.screen, state.emerges]).toEqual([id, false]);
    pass(SCREEN_WARNS_MS - SCREEN_RISES_MS - 1);
    expect(ghost.x).toBe(6);
    pass(1);
    expect(ghost).toMatchObject(place);
    expect([state.screen, state.emerges]).toEqual([id, true]);
    // It is busy until it stands there.
    use("power");
    expect(state.darkRoom).toBe("");
    pass(SCREEN_RISES_MS);
    expect([state.screen, state.emerges]).toEqual(["", false]);
    expect(ghost.slow).toBeGreaterThan(SLOW_AFTER_SCREEN);
  });

  test("they only count as hits when somebody has to do with them", () => {
    const { id, place } = SCREENS[0]!;
    /** One of each, and then enough time for all of them. */
    const all = () => {
      [hits, hit] = [[], survivor.life === "up" ? { id: "survivor", at: place } : undefined];
      use("power");
      Object.assign(ghost, { x: 6, y: 4.8 });
      use("cables", { yaw: -Math.PI / 2 });
      use("screen", { screen: id });
      pass(SCREEN_WARNS_MS - SCREEN_RISES_MS);
      pass(SCREEN_RISES_MS);
      pass(Math.max(...Object.values(TRICK_PAUSE_MS)));
      Object.assign(ghost, { x: 6, y: 4.8, z: door.box.center.z });
      return hits;
    };
    Object.assign(survivor, { x: ghost.x, y: ghost.y, z: ghost.z });
    expect(all()).toEqual(["darkens", "catches"]);
    Object.assign(survivor, { ...place, x: place.x + 2 });
    expect(all()).toEqual(["catches", "dives"]);
    survivor.life = "dead";
    expect(all()).toEqual([]);
  });

  test("survivors cannot do any of it, nor the ghost before the match or with nonsense", () => {
    tricks.use("survivor", { trick: "power" }, now);
    for (const wish of [null, undefined, 3, {}, { trick: "fire" }, { trick: "cables" }, { trick: "cables", yaw: "0" }, { trick: "screen", screen: "toilet" }]) {
      tricks.use("ghost", wish, now);
    }
    state.phase = "waiting";
    use("power");
    expect([state.darkRoom, state.lockedDoor, state.screen, ...lifts()]).toEqual(["", "", "", "waits", "waits"]);
    expect(shown).toEqual([]);
  });
});

describe("the lifts", () => {
  const [left, right] = [() => state.lifts.get("left")!, () => state.lifts.get("right")!];
  const floorOf = ({ y }: PlayerState) => Math.round(y * 10) / 10;

  test("take everybody along who stands in front of their door", () => {
    const beside = add("beside", { ...below, x: below.x + 1 });
    const away = add("away", { ...below, x: below.x + 3 });
    tricks.useLift("survivor", now);
    expect(right().does).toBe("leaves");
    pass(LIFT.leaves - 1);
    expect(survivor.y).toBe(0);
    pass(1);
    expect([floorOf(survivor), floorOf(beside), away.y]).toEqual([4.8, 4.8, 0]);
    expect(beside.x).toBeCloseTo(above.x + 1);
    expect([right().at, right().does]).toEqual([1, "waits"]);
  });

  test("each go to one other floor only, from their own door, and do not wait for each other", () => {
    Object.assign(survivor, above);
    const other = add("other", { ...higher });
    // Between both doors, but nearer to the one on the left.
    const between = add("between", { ...higher, x: 14.4 });
    left().at = 0;
    right().at = 1;
    tricks.useLift("survivor", now);
    pass(1000);
    tricks.useLift("other", now);
    expect([left().does, right().does]).toEqual(["leaves", "leaves"]);
    pass(LIFT.leaves - 1000);
    expect([survivor, other, between].map(floorOf)).toEqual([0, 4.8, 4.8]);
    pass(1000);
    expect([survivor, other, between].map(floorOf)).toEqual([0, 8.7, 8.7]);
    expect([left().at, right().at]).toEqual([1, 0]);
    // And back again.
    pass(DOING_MS.alights);
    tricks.useLift("other", now);
    pass(LIFT.leaves);
    expect(floorOf(other)).toBe(4.8);
  });

  test("have no door that opens on the left of floor 1 and on the right of floor 3", () => {
    Object.assign(survivor, { ...below, x: higher.x });
    tricks.useLift("survivor", now);
    Object.assign(survivor, { ...top, x: above.x });
    tricks.useLift("survivor", now);
    expect([left().does, right().does]).toEqual(["waits", "waits"]);
  });

  test("have to come first when they are at their other door", () => {
    right().at = 1;
    tricks.useLift("survivor", now);
    expect(right().does).toBe("comes");
    pass(LIFT.comes);
    expect([right().at, right().does, survivor.y, survivor.doing]).toEqual([0, "waits", 0, ""]);
    tricks.useLift("survivor", now);
    expect(right().does).toBe("leaves");
  });

  test("let everybody walk away until they get in, and take a second to get out", () => {
    const late = add("late", { ...below, x: below.x + 3 });
    tricks.useLift("survivor", now);
    pass(LIFT.leaves - DOING_MS.boards - 1);
    expect(isBusy(survivor)).toBe(false);
    pass(1);
    expect([survivor.doing, isBusy(survivor)]).toEqual(["boards", true]);
    // The others have got in already.
    Object.assign(late, below);
    pass(DOING_MS.boards);
    expect([survivor.doing, floorOf(survivor), late.doing, late.y]).toEqual(["alights", 4.8, "", 0]);
    pass(DOING_MS.alights - 1);
    expect(survivor.doing).toBe("alights");
    pass(1);
    expect(isBusy(survivor)).toBe(false);
  });

  test("give everybody a place of their own, on the side on which they stand", () => {
    const others = [0.4, -0.8, -0.3].map((aside, i) => add(`${i}`, { ...below, x: below.x + aside }));
    Object.assign(ghost, below, { x: below.x + 0.9 });
    tricks.useLift("ghost", now);
    pass(LIFT.leaves - DOING_MS.boards);
    expect([ghost, survivor, ...others].map(({ place }) => place)).toEqual([2, 0, 4, 1, 3]);
  });

  test("leave without whoever does not want to come or was hit meanwhile", () => {
    const stays = add("stays", { ...below });
    tricks.useLift("survivor", now);
    pass(LIFT.leaves - DOING_MS.boards);
    doings.stop("stays");
    pass(DOING_MS.boards);
    expect([floorOf(survivor), stays.y]).toEqual([4.8, 0]);
  });

  test("leave without whoever is in a closet, on the floor, stunned or busy with something else", () => {
    const others = ([{ hidden: true }, { life: "dead" }, { stun: 1 }, { searching: "lifts" }, { doing: "eats" }] satisfies Partial<PlayerState>[])
      .map((change, i) => add(`other ${i}`, { ...below, ...change }));
    tricks.useLift("survivor", now);
    pass(LIFT.leaves);
    expect(floorOf(survivor)).toBe(4.8);
    expect(others.map(({ y }) => y)).toEqual([0, 0, 0, 0, 0]);
    expect(others.at(-1)!.doing).toBe("eats");
  });

  test("also carry a ghost that wipes its blade", () => {
    Object.assign(ghost, below, { wipes: true });
    Object.assign(survivor, top);
    tricks.useLift("ghost", now);
    pass(LIFT.leaves);
    expect(floorOf(ghost)).toBe(4.8);
  });

  test("do nothing for somebody who is not there, or has something else to do", () => {
    survivor.x += 5;
    tricks.useLift("survivor", now);
    Object.assign(survivor, below, { searching: "lifts" });
    tricks.useLift("survivor", now);
    expect(right().does).toBe("waits");
  });

  test("stay where they are with everybody in front of them as long as the power is cut", () => {
    tricks.useLift("survivor", now);
    pass(LIFT.leaves - 500);
    expect(survivor.doing).toBe("boards");
    use("power");
    expect([left().does, right().does, survivor.doing]).toEqual(["dead", "dead", ""]);
    pass(500);
    expect(survivor.y).toBe(0);
    tricks.useLift("survivor", now);
    expect(right().does).toBe("dead");
    pass(TRICK_LASTS_MS.power);
    expect([right().does, right().at, survivor.y]).toEqual(["waits", 0, 0]);
    tricks.useLift("survivor", now);
    expect(right().does).toBe("leaves");
  });
});
