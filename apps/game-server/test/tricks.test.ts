import { CABLES, LIFT, SCREEN_RISES_MS, SCREEN_WARNS_MS, SLOW_AFTER_SCREEN, TRICK_LASTS_MS, TRICK_PAUSE_MS } from "@night-shift/shared";
import { doorsOf, IT_BUILDING, SCREENS } from "@night-shift/shared/map";
import { type CableThrow, MatchState, PlayerState, type TrickPause } from "@night-shift/shared/net";
import { beforeEach, describe, expect, test } from "vitest";
import { Tricks } from "../src/rooms/tricks";

const door = doorsOf(IT_BUILDING.data).find(({ id }) => id === "207-north")!;
const [below, above, top] = IT_BUILDING.data.elevator.stops.map(({ at: [x, y, z] }) => ({ x, y, z })) as [Place, Place, Place];
type Place = { x: number; y: number; z: number };

let state: MatchState;
let tricks: Tricks;
let told: TrickPause[];
let shown: CableThrow[];
/** Whom the cables hit. */
let hit: { id: string; at: Place } | undefined;
let now: number;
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
}
const use = (trick: string, more: object = {}) => tricks.use("ghost", { trick, ...more }, now);

beforeEach(() => {
  state = new MatchState();
  state.phase = "playing";
  [told, shown, hit, now, isOpen] = [[], [], undefined, 1000, true];
  tricks = new Tricks(state, {
    tell: (_, pause) => told.push(pause),
    catch: () => hit,
    show: (flight) => shown.push(flight),
    isClear: () => true,
    isOpen: () => isOpen,
  });
  // In lab 207, which has its door to the east.
  ghost = add("ghost", { role: "ghost", x: 6, y: 4.8, z: door.box.center.z });
  survivor = add("survivor", { ...below });
});

describe("the tricks of the ghost", () => {
  test("the power of its room goes out for a while, and it has to wait before it can do it again", () => {
    use("power");
    expect([state.darkRoom, state.lift]).toEqual(["207", "dead"]);
    expect(told.at(-1)).toEqual({ trick: "power", left: TRICK_PAUSE_MS.power });
    pass(TRICK_LASTS_MS.power - 1);
    expect(state.darkRoom).toBe("207");
    pass(1);
    expect([state.darkRoom, state.lift]).toEqual(["", "waits"]);
    use("power");
    expect(state.darkRoom).toBe("");
    expect(told.at(-1)!.left).toBe(TRICK_PAUSE_MS.power - TRICK_LASTS_MS.power);
    pass(TRICK_PAUSE_MS.power - TRICK_LASTS_MS.power);
    use("power");
    expect(state.darkRoom).toBe("207");
  });

  test("none of them work after it was hit with keycaps, or while it kills somebody", () => {
    for (const held of [{ blocked: true }, { blocked: false, helping: "survivor" }]) {
      Object.assign(ghost, held);
      use("power");
      use("cables", { yaw: 0 });
      use("screen", { screen: "lobby" });
      expect([state.darkRoom, state.screen, shown, told]).toEqual(["", "", [], []]);
    }
    ghost.helping = "";
    use("power");
    expect(state.darkRoom).toBe("207");
  });

  test("outside there is no power to cut, and trying costs nothing", () => {
    ghost.x = -60;
    use("power");
    expect([state.darkRoom, state.lift]).toEqual(["", "waits"]);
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

  test("survivors cannot do any of it, nor the ghost before the match or with nonsense", () => {
    tricks.use("survivor", { trick: "power" }, now);
    for (const wish of [null, undefined, 3, {}, { trick: "fire" }, { trick: "cables" }, { trick: "cables", yaw: "0" }, { trick: "screen", screen: "toilet" }]) {
      tricks.use("ghost", wish, now);
    }
    state.phase = "waiting";
    use("power");
    expect([state.darkRoom, state.lockedDoor, state.screen, state.lift]).toEqual(["", "", "", "waits"]);
    expect(shown).toEqual([]);
  });
});

describe("the lift", () => {
  test("takes everybody along who stands in front of it", () => {
    const beside = add("beside", { ...below, x: below.x + 1 });
    const away = add("away", { ...below, x: below.x + 3 });
    tricks.useLift("survivor", 1, now);
    expect(state.lift).toBe("leaves");
    pass(LIFT.leaves - 1);
    expect(survivor.y).toBe(0);
    pass(1);
    expect([survivor.y, beside.y].map((y) => Math.round(y * 10) / 10)).toEqual([4.8, 4.8]);
    expect(beside.x).toBeCloseTo(above.x + 1);
    expect(away.y).toBe(0);
    expect([state.liftAt, state.lift]).toEqual([1, "waits"]);
  });

  test("goes to the floor that somebody chooses, and from there to every other one", () => {
    const hides = add("hides", { ...below, hidden: true });
    tricks.useLift("survivor", 2, now);
    expect([state.lift, state.liftTo]).toEqual(["leaves", 2]);
    pass(LIFT.leaves);
    expect([state.liftAt, survivor.y]).toEqual([2, expect.closeTo(top.y + 0.02)]);
    // Whoever is in a closet next to it does not come along.
    expect(hides.y).toBe(0);
    for (const nowhere of [2, 3, -1, 0.5, "1", undefined, null]) tricks.useLift("survivor", nowhere, now);
    expect(state.lift).toBe("waits");
    tricks.useLift("survivor", 0, now);
    pass(LIFT.leaves);
    expect([state.liftAt, survivor.y]).toEqual([0, expect.closeTo(0.02)]);
  });

  test("has to come first when it is on another floor", () => {
    state.liftAt = 2;
    tricks.useLift("survivor", 1, now);
    expect([state.lift, state.liftTo]).toEqual(["comes", 0]);
    pass(LIFT.comes);
    expect([state.liftAt, survivor.y]).toEqual([0, 0]);
    tricks.useLift("survivor", 1, now);
    expect(state.lift).toBe("leaves");
  });

  test("does nothing for somebody who is not there", () => {
    survivor.x += 5;
    tricks.useLift("survivor", 1, now);
    expect(state.lift).toBe("waits");
  });

  test("stays where it is with everybody in front of it as long as the power is cut", () => {
    tricks.useLift("survivor", 1, now);
    pass(LIFT.leaves - 500);
    use("power");
    pass(500);
    expect([state.lift, survivor.y]).toEqual(["dead", 0]);
    tricks.useLift("survivor", 1, now);
    expect(state.lift).toBe("dead");
    pass(TRICK_LASTS_MS.power);
    expect([state.lift, state.liftAt, survivor.y]).toEqual(["waits", 0, 0]);
    tricks.useLift("survivor", 1, now);
    expect(state.lift).toBe("leaves");
  });
});
