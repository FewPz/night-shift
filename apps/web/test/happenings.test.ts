import { describe, expect, test } from "bun:test";
import { IT_BUILDING, SCREENS } from "@night-shift/shared/map";
import type { Phase } from "@night-shift/shared/net";
import { Vector3 } from "three";
import type { RosterEntry } from "../src/game/match/match-session";
import { Happenings } from "../src/game/sound/happenings";
import { fearOf, Fright, Heart, Startle } from "../src/game/sound/heart";
import { Surroundings } from "../src/game/sound/surroundings";
import type { Sound } from "../src/game/sound/table";

const FINE = { life: "up", health: 100, stamina: 1, crouched: false, perk: "", doing: "", stun: 0 };
const PLACE = { x: 20, y: 0, z: 20 };

/** A match with a ghost and two others, without a server. */
function newMatch(self = "one") {
  const bodies: Record<string, typeof FINE> = { ghost: { ...FINE, health: 300 }, one: { ...FINE }, two: { ...FINE } };
  const session = {
    bodyOf: (id: string) => bodies[id],
    readPose: (_: string, pose: object) => Boolean(Object.assign(pose, PLACE)),
    breath: { stamina: 1, breathless: false },
    haunting: { darkRoom: "", lockedDoor: "", screen: "", emerges: false },
    lifts: new Map([["left", { at: 0, does: "waits" }], ["right", { at: 0, does: "waits" }]]),
    things: new Map<string, typeof PLACE>(),
    set: { traps: new Map<string, typeof PLACE>(), fires: new Map<string, typeof PLACE>() },
    racks: new Map([[IT_BUILDING.data.racks[0]!.id, { needs: "repair" }]]),
    waysOut: new Set<string>(),
    finale: false,
    victim: "",
  };
  const roster = [["ghost", "ghost"], ["one", "survivor"], ["two", "survivor"]].map(([id, role]) => ({ id, role, look: id === "two" ? "skirt" : "trousers", health: 100, isSelf: id === self })) as unknown as RosterEntry[];
  const pushed = new Set<string>();
  const happenings = new Happenings(session as never, (rack) => pushed.has(rack));
  let heard: Sound[] = [];
  const mixer = { play: (sound: Sound) => void heard.push(sound), hold: (_: string, sound: Sound) => void heard.push(sound) };
  let now = 100;
  const tell = (what: () => void) => {
    heard = [];
    what();
    // The ghost breathes whenever it wants.
    return heard.filter((sound) => sound !== "breath-ghost").sort();
  };
  return {
    bodies, session, pushed,
    /** What is heard in the next picture. */
    next: (phase: Phase = "playing", pause = 0.02) => tell(() => happenings.hear(mixer, roster, phase, (now += pause), now)),
    end: (life: string, end = "all-dead") => tell(() => happenings.end(mixer, roster, { end, players: [{ id: "one", life }] } as never)),
  };
}

describe("what has happened", () => {
  test("a blow and a death are heard once", () => {
    const { bodies, next } = newMatch();
    expect(next()).toEqual([]);
    bodies.two!.health = 50;
    expect(next()).toEqual(["hit", "hurt-woman"]);
    expect(next()).toEqual([]);
    Object.assign(bodies.two!, { health: 0, life: "dead" });
    expect(next()).toEqual(["dies-woman", "fall", "hit"]);
    expect(next()).toEqual([]);
    bodies.ghost!.health = 200;
    expect(next()).toEqual(["shock"]);
  });

  test("the last hit on the ghost is heard when it falls, and not once more when the match ends", () => {
    const { bodies, next, end } = newMatch();
    next();
    bodies.ghost!.health = 0;
    expect(next()).toEqual(["shock"]);
    expect(end("up", "ghost-beaten")).toEqual([]);
  });

  test("the ghost cries out when it sees somebody, and sings only while it does not", () => {
    const { bodies, next } = newMatch();
    const hear = (seconds: number) => Array.from({ length: seconds * 10 }, () => next("playing", 0.1)).flat();
    const ghost = bodies.ghost as typeof FINE & { sees?: boolean };
    ghost.sees = false;
    const sung = hear(120).filter((sound) => sound === "hums" || sound === "moans");
    expect(sung.length).toBeGreaterThan(2);
    expect(sung.length).toBeLessThan(8);
    ghost.sees = true;
    expect(next()).toContain("shrieks");
    // It does not cry out again at every corner.
    ghost.sees = false;
    next();
    ghost.sees = true;
    expect(hear(10)).toEqual([]);
  });

  test("only the last seconds of a match are heard", () => {
    const { session, next } = newMatch();
    const at = (left: number) => {
      Object.assign(session, { secondsLeft: left });
      return next();
    };
    expect([at(40), at(39), at(30), at(30), at(1), at(0)]).toEqual([[], [], ["hurries"], [], ["hurries"], []]);
  });

  test("a door creaks as often as somebody leans against it", () => {
    const { bodies, next } = newMatch();
    const hear = (seconds: number) => Array.from({ length: seconds * 50 }, () => next()).flat();
    expect(hear(3)).toEqual([]);
    bodies.one!.doing = "escapes";
    expect(hear(6)).toEqual(["strain", "strain", "strain", "strain"]);
    bodies.one!.doing = "";
    expect(hear(3)).toEqual([]);
  });

  test("a screen hums for as long as somebody brings a friend back there, and whoever comes out of it is heard once", () => {
    const { bodies, session, next } = newMatch();
    const screen = SCREENS[1]!;
    Object.assign(session, { readPose: (id: string, pose: object) => Boolean(Object.assign(pose, id === "ghost" ? PLACE : id === "one" ? screen.aid : screen.place)) });
    next();
    Object.assign(bodies.two!, { health: 0, life: "dead" });
    next();
    bodies.one!.doing = "recovers";
    expect([next(), next()]).toEqual([["recovers"], ["recovers"]]);
    // They have walked away, and try it again.
    bodies.one!.doing = "";
    expect(next()).toEqual([]);
    bodies.one!.doing = "recovers";
    expect(next()).toEqual(["recovers"]);
    bodies.one!.doing = "";
    Object.assign(bodies.two!, { health: 50, life: "up", doing: "returns" });
    expect(next()).toEqual(["effort-woman", "fall", "returns"]);
    expect(next()).toEqual([]);
    bodies.two!.doing = "";
    expect(next()).toEqual([]);
  });

  test("whoever is held and killed is heard once, and their body tells of the stabs", () => {
    const { bodies, session, next, end } = newMatch();
    next();
    Object.assign(bodies.one!, { health: 0, life: "dead" });
    session.victim = "one";
    expect(next()).toEqual(["dies-man", "fall", "groan-man", "hit", "laughs"]);
    expect(next()).toEqual([]);
    session.victim = "";
    expect([next(), end("dead")]).toEqual([[], []]);
  });

  test("the last breath is heard, and nothing when everybody is put back after it", () => {
    const { bodies, session, next, end } = newMatch();
    bodies.one!.health = 10;
    session.things.set("usb 1", PLACE);
    session.haunting.darkRoom = "207";
    next();
    expect(end("dead")).toEqual(["dies-man", "fall"]);
    expect(next()).toEqual([]);
    bodies.one!.health = 100;
    session.things.clear();
    session.haunting.darkRoom = "";
    expect(next("waiting")).toEqual([]);
  });

  test("whoever has just come in, or was away, hears nothing of what was before", () => {
    const { bodies, session, next } = newMatch();
    session.haunting.darkRoom = "207";
    session.set.traps.set("1", PLACE);
    expect(next()).toEqual([]);
    session.haunting.darkRoom = "";
    session.set.traps.clear();
    bodies.one!.health = 10;
    expect(next("playing", 30)).toEqual([]);
  });

  test("things tell where they are laid and taken, but not what lies in a box that opens", () => {
    const { session, next } = newMatch();
    next();
    session.things.set(IT_BUILDING.data.boxes[0]!.id, PLACE);
    expect(next()).toEqual([]);
    session.things.clear();
    expect(next()).toEqual(["take"]);
    session.things.set("usb 1", PLACE);
    expect(next()).toEqual(["drop"]);
    session.set.traps.set("1", PLACE);
    expect(next()).toEqual([]);
    session.set.traps.clear();
    expect(next()).toEqual(["snare"]);
    // The ghost is somewhere else: the time of this one is over.
    session.set.traps.set("2", { ...PLACE, x: PLACE.x + 5 });
    next();
    session.set.traps.clear();
    expect(next()).toEqual([]);
  });

  test("a part goes in once, whether the picture or the server is the first to know", () => {
    const { session, pushed, next } = newMatch();
    const { id } = IT_BUILDING.data.racks[0]!;
    const needs = (part: string) => void session.racks.set(id, { needs: part });
    needs("usb");
    expect(next()).toEqual([]);
    pushed.add(id);
    expect(next()).toEqual(["part-in"]);
    needs("lan");
    expect(next()).toEqual([]);
    pushed.clear();
    expect(next()).toEqual([]);
    needs("repair");
    expect(next()).toEqual(["part-in"]);
    expect(next()).toEqual([]);
    // It is put back when a match is over.
    needs("usb");
    expect(next("waiting")).toEqual([]);
  });

  test("the lifts, a door, a server and the finale", () => {
    const { session, next } = newMatch();
    next();
    const [left, right] = [session.lifts.get("left")!, session.lifts.get("right")!];
    left.does = "comes";
    expect(next()).toEqual(["lift-moves"]);
    Object.assign(left, { does: "waits", at: 1 });
    expect(next()).toEqual(["lift-rings"]);
    // It stands still as long as people can get in.
    right.does = "leaves";
    expect(next()).toEqual([]);
    for (let i = 0; i < 3; i++) next("playing", 0.9);
    expect(next()).toEqual(["lift-moves"]);
    Object.assign(right, { does: "waits", at: 1 });
    expect(next()).toEqual(["lift-rings"]);
    session.haunting.lockedDoor = IT_BUILDING.layout.doors![0]!.id;
    expect(next()).toEqual(["cables-grow", "door-shuts"]);
    session.racks.set(IT_BUILDING.data.racks[0]!.id, { needs: "nothing" });
    expect(next()).toEqual(["progress", "server-starts"]);
    for (let i = 0; i < 3; i++) next("playing", 0.9);
    expect(next()).toEqual(["server-runs"]);
    for (const { id } of IT_BUILDING.data.exits.slice(1, 4)) session.waysOut.add(id);
    expect(next()).toEqual(["chain-falls", "chain-falls", "chain-falls", "exit-opens", "exit-opens", "exit-opens", "server-runs"]);
  });

  test("only survivors hear where a way out opens for the last one of them", () => {
    const [one, ghost] = [newMatch(), newMatch("ghost")];
    for (const { session, next } of [one, ghost]) {
      next();
      session.waysOut.add(IT_BUILDING.data.exits[1]!.id);
    }
    expect([one.next(), ghost.next()]).toEqual([["chain-falls", "exit-opens"], []]);
    // In the finale everybody hears it.
    Object.assign(ghost.session, { finale: true }).waysOut.add(IT_BUILDING.data.exits[2]!.id);
    expect(ghost.next()).toEqual(["chain-falls", "exit-opens"]);
  });
});

test("the heart comes quickly, goes slowly, and beats as often as the edges of the screen", () => {
  const heart = new Heart();
  const beats = (fear: number, from: number, seconds: number) =>
    Array.from({ length: seconds * 60 }, (_, i) => heart.beat(fear, from + i / 60, 1 / 60)).filter((loud) => loud > 0);
  expect(beats(0, 0, 5)).toEqual([]);
  expect(beats(1, 5, 10).length).toBe(13);
  const last = beats(0, 15, 10);
  expect(last.length).toBeLessThanOrEqual(4);
  expect(last).toEqual([...last].sort((a, b) => b - a));
});

describe("a survivor", () => {
  const FAR = Number.POSITIVE_INFINITY;

  test("is afraid of a ghost that sees them, wherever they look, and more so the nearer it is", () => {
    expect(fearOf(FAR, FAR)).toBe(0);
    const chased = [19, 10, 2].map((metres) => fearOf(FAR, metres));
    expect(chased[0]).toBeGreaterThan(0.5);
    expect(chased).toEqual([...chased].sort((a, b) => a - b));
    // One that has not seen them yet has to be close.
    expect([fearOf(10, FAR), fearOf(5, FAR) > 0]).toEqual([0, true]);
  });

  test("has a heart that begins at once, races, and calms down slowly", () => {
    const fright = new Fright();
    const beats = (fear: number, seconds: number) => Array.from({ length: seconds * 60 }, () => fright.beat(fear, 1 / 60)).filter((beat) => beat !== undefined);
    expect(beats(0, 5)).toEqual([]);
    expect(fright.beat(1, 1 / 60)).toBeDefined();
    const chased = beats(1, 10);
    expect(chased.length).toBeGreaterThanOrEqual(22);
    expect(chased.at(-1)!.strength).toBe(1);
    // Behind the next corner it still pounds.
    expect(beats(0, 1).length).toBeGreaterThanOrEqual(2);
    const calms = beats(0, 5).map(({ strength }) => strength);
    expect(calms).toEqual([...calms].sort((a, b) => b - a));
    expect(beats(0, 5)).toEqual([]);
  });

  test("is startled by the ghost once, and again only after a while without it", () => {
    const startle = new Startle();
    expect([startle.meets(FAR, 0), startle.meets(18, 1), startle.meets(9, 2)]).toEqual([false, false, true]);
    for (let now = 3; now < 40; now++) expect(startle.meets(9, now)).toBe(false);
    expect([startle.meets(FAR, 45), startle.meets(5, 50)]).toEqual([false, false]);
    expect(startle.meets(5, 70)).toBe(true);
  });
});

test("the building sounds where people are", () => {
  const flickers = IT_BUILDING.data.rooms.find(({ light }) => light.flicker)!;
  const ears = new Vector3((flickers.x[0] + flickers.x[1]) / 2, flickers.y + 1.6, (flickers.z[0] + flickers.z[1]) / 2);
  const around = new Surroundings();
  let held: { key: string; sound: Sound; strength?: number }[] = [];
  const mixer = { play: () => {}, hold: (key: string, sound: Sound, how?: { strength?: number }) => void held.push({ key, sound, strength: how?.strength }) };
  const at = (now: number, darkRoom = "", finale = false) => {
    held = [];
    around.hear(mixer, ears, { now, clock: now, darkRoom, finale });
    return held;
  };
  const kinds = (all: typeof held) => new Set(all.map(({ sound }) => sound));
  expect(kinds(at(1))).toEqual(new Set(["room", "wind", "lamp"]));
  expect(new Set(at(2).map(({ key }) => key)).size).toBe(held.length);
  expect(kinds(at(3, flickers.id))).toEqual(new Set(["room", "wind"]));
  const alarm = (now: number) => at(now, "", true).find(({ sound }) => sound === "alarm")!.strength!;
  expect(alarm(4)).toBe(1);
  expect(alarm(60)).toBeLessThan(0.5);
  expect(kinds(at(61)).has("alarm")).toBe(false);
});
