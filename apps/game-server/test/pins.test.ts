import { PIN, type Pin } from "@night-shift/shared";
import { BOX_SIZES, CLOSET_SIZE, IT_BUILDING, RACK_SIZE, SCREENS, TURNS } from "@night-shift/shared/map";
import { MovementWorld, type Vec3 } from "@night-shift/shared/movement";
import { CardState, MatchState, PlayerState, RackState, ThingState } from "@night-shift/shared/net";
import { beforeAll, beforeEach, describe, expect, test } from "vitest";
import { Pins } from "../src/rooms/pins";

const { data } = IT_BUILDING;
let [solid, sight]: MovementWorld[] = [];
let state: MatchState;
let pins: Pins;
let waysOut: Set<string>;
let now: number;
/** What survivors were told, each time. */
let told: (readonly Pin[])[];
/** Where the ghost is seen, if anybody can see it. */
let ghost: Vec3 | undefined;
let me: PlayerState;

beforeAll(async () => {
  [solid, sight] = await Promise.all([MovementWorld.create(IT_BUILDING.layout), MovementWorld.create(IT_BUILDING.opaque)]);
});

function add(id: string, change: Partial<PlayerState> = {}): PlayerState {
  state.players.set(id, Object.assign(new PlayerState(), change));
  return state.players.get(id)!;
}
const pinOf = (id = "me") => pins.all.find(({ by }) => by === id);

/** Somebody goes there and looks at a place. Their camera is at their head, or where they say. */
function pin(from: Vec3, at: Vec3, { id = "me", camera }: { id?: string; camera?: Vec3 } = {}): Pin | undefined {
  Object.assign(state.players.get(id)!, from);
  const eye = camera ?? { x: from.x, y: from.y + 1.45, z: from.z };
  const [x, y, z] = [at.x - eye.x, at.y - eye.y, at.z - eye.z];
  pins.press(id, { ...eye, yaw: Math.atan2(-x, -z), pitch: Math.atan2(y, Math.hypot(x, z)), delay: 0 }, now);
  return pinOf(id);
}
/** A place so many metres in front of something that is turned like that. */
const before = ({ x, y, z }: Vec3, turn: number, far: number): Vec3 => ({ x: x + Math.sin((turn * Math.PI) / 180) * far, y, z: z + Math.cos((turn * Math.PI) / 180) * far });
const toVec = ([x, y, z]: readonly [number, number, number]): Vec3 => ({ x, y, z });
function pass(ms: number): void {
  now += ms;
  pins.update(now);
}
/** One with a level floor all around it. */
const rack = data.racks.find(({ id }) => id === "pb4")!;
const rackAt = toVec(rack.at);
const atRack = () => before(rackAt, TURNS[rack.facing], 2.6);
const lookAtRack = () => pin(atRack(), { ...rackAt, y: rackAt.y + 1.1 });
const needs = (what: RackState["needs"]) => state.racks.set(rack.id, Object.assign(new RackState(), { needs: what }));

beforeEach(() => {
  state = new MatchState();
  state.phase = "playing";
  [now, told, ghost] = [50_000, [], undefined];
  waysOut = new Set();
  pins = new Pins(state, {
    tell: (all) => told.push(all),
    ghostSeen: () => ghost,
    waysOut: () => waysOut,
    solidIn: (from, way, far) => solid!.raycast(from, way, far),
    opaqueIn: (from, way, far) => sight!.raycast(from, way, far),
  });
  add("ghost", { role: "ghost", x: 100 });
  me = add("me");
  add("friend");
});

describe("what somebody looks at", () => {
  test("is pinned wherever it stands in the building", () => {
    const missed: string[] = [];
    const look = (name: string, at: Vec3, turn: number, high: number, far: number, kind: Pin["kind"]) => {
      pins.reset();
      if (pin(before(at, turn, far), { ...at, y: at.y + high })?.kind !== kind) missed.push(name);
    };
    for (const { id, at, facing } of data.racks) {
      solid!.standOnly(new Map([[id, true]]));
      state.racks.clear();
      state.racks.set(id, new RackState());
      look(`rack ${id}`, toVec(at), TURNS[facing], RACK_SIZE.height / 2, 2.2, "rack");
    }
    state.racks.clear();
    for (const { id, kind, at, turn } of data.boxes) look(`box ${id}`, toVec(at), turn, BOX_SIZES[kind][1] / 2, 2, "box");
    for (const { id, at, turn } of data.closets) look(`closet ${id}`, toVec(at), turn, CLOSET_SIZE.height / 2, 1.6, "closet");
    for (const { id, middle, turn, place } of SCREENS) {
      pins.reset();
      if (pin(before(place, turn, 0.4), middle)?.kind !== "screen") missed.push(`screen ${id}`);
    }
    expect(missed).toEqual([]);
  });

  test("is told with what has to be known about it, and its mark floats over it", () => {
    needs("usb");
    expect(lookAtRack()).toEqual({ kind: "rack", what: "usb", id: 1, by: "me", x: rackAt.x, y: expect.closeTo(rackAt.y + RACK_SIZE.height + 0.3), z: rackAt.z });
    expect(told).toEqual([pins.all]);
  });

  test("is the rack at which somebody stands, if their camera looks past it over their shoulder", () => {
    needs("usb");
    const turn = TURNS[rack.facing];
    const aside = ({ x, y, z }: Vec3, far: number): Vec3 => ({ x: x + Math.cos((turn * Math.PI) / 180) * far, y, z: z - Math.sin((turn * Math.PI) / 180) * far });
    const past = (stands: number, looks: number, shoulder = looks) => {
      pins.reset();
      const camera = aside(before({ ...rackAt, y: rackAt.y + 1.6 }, turn, stands + 1.9), shoulder);
      return pin(before(rackAt, turn, stands), { ...aside(rackAt, looks), y: rackAt.y + 1.3 }, { camera })?.kind;
    };
    expect([past(1, 0.62), past(1, -0.62)]).toEqual(["rack", "rack"]);
    // From further away, and far beside it, it is the floor.
    expect([past(2.6, 0.9), past(1, 2, 0.62)]).toEqual(["floor", "floor"]);
  });

  test("is a thing on the floor before the box or the floor behind it", () => {
    needs("usb");
    const at = before(rackAt, TURNS[rack.facing], 0.7);
    state.things.set("coffee 1", Object.assign(new ThingState(), { kind: "coffee", ...at }));
    expect(pin(atRack(), { ...at, y: at.y + 0.4 })).toMatchObject({ kind: "thing", what: "coffee" });
  });

  test("is the card of a friend, unless somebody carries it", () => {
    const at = before(rackAt, TURNS[rack.facing], 0.7);
    state.cards.set("friend", Object.assign(new CardState(), at));
    expect(pin(atRack(), { ...at, y: at.y + 0.5 })).toMatchObject({ kind: "card", what: "friend" });
    state.players.get("friend")!.card = "friend";
    pass(33);
    expect(pinOf()).toBeUndefined();
  });

  test("is the floor if there is nothing else, also in front of a wall", () => {
    const from = atRack();
    const at = before(from, TURNS[rack.facing], 0.8);
    expect(pin(from, at)).toMatchObject({ kind: "floor", y: expect.closeTo(at.y + 0.7) });
    pass(PIN.rests);
    // Straight ahead, with the wall of the room somewhere behind.
    const wall = pin(from, { x: from.x + Math.sin((TURNS[rack.facing] * Math.PI) / 180) * 5, y: from.y + 1.45, z: from.z + Math.cos((TURNS[rack.facing] * Math.PI) / 180) * 5 })!;
    expect(wall.kind).toBe("floor");
    expect(Math.abs(wall.y - from.y - 0.7)).toBeLessThan(0.05);
  });

  test("is not behind a wall, whatever the page says", () => {
    const back = before(rackAt, TURNS[rack.facing] + 180, 4);
    needs("usb");
    expect(pin(back, { ...rackAt, y: rackAt.y + 1.1 })?.kind).not.toBe("rack");
    // A page that says its camera is on the other side of it.
    pass(PIN.rests);
    expect(pin(back, { ...rackAt, y: rackAt.y + 1.1 }, { camera: { ...atRack(), y: rackAt.y + 1.45 } })?.kind).not.toBe("rack");
  });

  test("tells nothing about ways out until some are open", () => {
    const exit = data.exits.find(({ id }) => id === "exit-main")!;
    const look = () => pin({ x: exit.at[0], y: exit.at[1], z: exit.at[2] + 5 }, { ...toVec(exit.at), y: exit.at[1] + 1.2 });
    expect(look()).toMatchObject({ kind: "exit", what: "unknown" });
    waysOut.add("exit-pond");
    pass(33);
    expect(pinOf()).toMatchObject({ what: "shut" });
    waysOut.add(exit.id);
    pass(33);
    expect(pinOf()).toMatchObject({ what: "open" });
  });

  test("is nothing if the page sends nonsense", () => {
    needs("usb");
    Object.assign(me, atRack());
    for (const wish of [undefined, null, 7, "pin", {}, { x: 0, y: 0, z: 0, yaw: "0", pitch: 0 }, { x: Number.NaN, y: 0, z: 0, yaw: 0, pitch: 0 }, { x: 0, y: 0, z: 0, yaw: Number.POSITIVE_INFINITY, pitch: 0 }]) pins.press("me", wish, now);
    pins.press("nobody", { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 }, now);
    expect(told).toEqual([]);
  });
});

describe("the ghost", () => {
  const spot = () => before(rackAt, TURNS[rack.facing], 0.9);

  test("is pinned where it was seen, and the pin does not follow it", () => {
    ghost = spot();
    const seen = pin(atRack(), { ...ghost, y: ghost.y + 1.2 })!;
    expect(seen).toMatchObject({ kind: "ghost", x: ghost.x, z: ghost.z });
    Object.assign(state.players.get("ghost")!, { x: 3, z: 3 });
    pass(1000);
    expect(pinOf()).toEqual(seen);
    // Nothing in it says where the ghost is now, or who it is.
    expect(Object.keys(seen).sort()).toEqual(["by", "id", "kind", "x", "y", "z"]);
  });

  test("is not pinned if nobody can see it", () => {
    ghost = before(rackAt, TURNS[rack.facing] + 180, 2.5);
    expect(pin(atRack(), { ...ghost, y: ghost.y + 1.2 })?.kind).not.toBe("ghost");
    ghost = undefined;
    pass(PIN.rests);
    expect(pin(atRack(), { ...spot(), y: rackAt.y + 1.2 })?.kind).not.toBe("ghost");
  });

  test("is pinned again where it has gone, and not taken away", () => {
    ghost = spot();
    pin(atRack(), { ...ghost, y: ghost.y + 1.2 });
    pass(PIN.rests);
    ghost = before(atRack(), TURNS[rack.facing], 4);
    expect(pin(atRack(), { ...ghost, y: ghost.y + 1.2 })).toMatchObject({ kind: "ghost", x: ghost.x });
    pin(atRack(), { ...ghost, y: ghost.y + 1.2 });
    expect(pinOf()).toBeUndefined();
  });

  test("and everybody who is out of the match cannot pin anything", () => {
    needs("usb");
    for (const change of [{ role: "ghost" as const }, { life: "dead" as const }, { life: "escaped" as const }]) {
      Object.assign(me, { role: "survivor", life: "up" }, change);
      expect(lookAtRack()).toBeUndefined();
    }
    Object.assign(me, { role: "survivor", life: "up" });
    state.phase = "intro";
    expect(lookAtRack()).toBeUndefined();
    expect(told).toEqual([]);
  });
});

describe("a pin", () => {
  test("is the only one of whoever has set it, and the friends have theirs", () => {
    needs("usb");
    lookAtRack();
    pass(PIN.rests);
    const at = before(atRack(), TURNS[rack.facing], 1);
    expect(pin(atRack(), at)?.kind).toBe("floor");
    pin(atRack(), { ...rackAt, y: rackAt.y + 1.1 }, { id: "friend" });
    expect(pins.all.map(({ by, kind }) => [by, kind])).toEqual([["me", "floor"], ["friend", "rack"]]);
  });

  test("is taken away when the same thing or its mark is pressed again, without a pause", () => {
    needs("usb");
    lookAtRack();
    expect(lookAtRack()).toBeUndefined();
    expect(told.at(-1)).toEqual([]);
    pass(PIN.rests);
    const { x, y, z } = lookAtRack()!;
    expect(pin(atRack(), { x, y, z })).toBeUndefined();
  });

  test("comes at most once a second, and five times in ten seconds", () => {
    needs("usb");
    const at = before(atRack(), TURNS[rack.facing], 1);
    lookAtRack();
    now += PIN.rests - 1;
    expect(pin(atRack(), at)?.kind).toBe("rack");
    now += 1;
    expect(pin(atRack(), at)?.kind).toBe("floor");
    for (let i = 0; i < 3; i++) {
      now += PIN.rests;
      i % 2 ? pin(atRack(), at) : lookAtRack();
    }
    expect(pinOf()).toMatchObject({ id: 5, kind: "rack" });
    now += PIN.rests;
    pin(atRack(), at);
    expect(pinOf()).toMatchObject({ id: 5, kind: "rack" });
    // A friend is not held up by that.
    expect(pin(atRack(), at, { id: "friend" })?.id).toBe(6);
  });

  test("goes after six seconds", () => {
    needs("usb");
    lookAtRack();
    pass(PIN.lasts - 1);
    expect(pinOf()).toBeDefined();
    pass(1);
    expect([pinOf(), told.length]).toEqual([undefined, 2]);
  });

  test("on a rack tells the next step as soon as one is done, and goes when it runs", () => {
    needs("usb");
    const first = lookAtRack()!;
    for (const what of ["lan", "repair"] as const) {
      state.racks.get(rack.id)!.needs = what;
      pass(33);
      expect(pinOf()).toEqual({ ...first, what } as Pin);
    }
    pass(33);
    expect(told.length).toBe(3);
    state.racks.get(rack.id)!.needs = "nothing";
    pass(33);
    expect([pinOf(), told.at(-1)]).toEqual([undefined, []]);
  });

  test("goes with what it is on: a thing that somebody takes, a box that opens, a closet that somebody gets into", () => {
    state.things.set("usb 1", Object.assign(new ThingState(), { kind: "usb", ...rackAt }));
    pin(atRack(), { ...rackAt, y: rackAt.y + 0.4 });
    expect(pinOf()?.kind).toBe("thing");
    state.things.delete("usb 1");
    pass(33);
    expect(pinOf()).toBeUndefined();

    const box = data.boxes[0]!;
    pass(PIN.rests);
    expect(pin(before(toVec(box.at), box.turn, 2), { ...toVec(box.at), y: box.at[1] + 0.2 })?.kind).toBe("box");
    state.boxes.set(box.id, 60);
    pass(33);
    expect(pinOf()).toBeDefined();
    state.boxes.set(box.id, 100);
    pass(33);
    expect(pinOf()).toBeUndefined();

    const closet = data.closets[0]!;
    pass(PIN.rests);
    expect(pin(before(toVec(closet.at), closet.turn, 2), { ...toVec(closet.at), y: closet.at[1] + 1 })?.kind).toBe("closet");
    state.players.get("friend")!.closet = closet.id;
    pass(33);
    expect(pinOf()).toBeUndefined();
  });

  test("goes with whoever has set it, and with the match", () => {
    needs("usb");
    lookAtRack();
    me.life = "dead";
    pass(33);
    expect(pinOf()).toBeUndefined();
    me.life = "up";
    pass(PIN.rests);
    lookAtRack();
    pins.forget("me");
    expect([pinOf(), told.at(-1)]).toEqual([undefined, []]);
    lookAtRack();
    pins.reset();
    expect([pins.all, told.at(-1)]).toEqual([[], []]);
  });
});
