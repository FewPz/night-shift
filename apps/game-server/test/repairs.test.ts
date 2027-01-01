import { COMMAND_LOSS, COMMAND_MS, DOING_MS, PERK, PLUG_MS, RACKS_PER_MATCH, REPAIR_MS, type RepairCommand, SPOIL_LOSS } from "@night-shift/shared";
import { IT_BUILDING, placesAtRack, type RackSpot, storeyOf } from "@night-shift/shared/map";
import type { Vec3 } from "@night-shift/shared/movement";
import { MatchState, PlayerState, type RackSpark, type RackState } from "@night-shift/shared/net";
import { beforeEach, describe, expect, test } from "vitest";
import { Doings } from "../src/rooms/doings";
import { Repairs } from "../src/rooms/repairs";

/** The racks that stand. They are the same ones for every test. */
let first: RackSpot, second: RackSpot, third: RackSpot, fourth: RackSpot;
let state: MatchState;
let repairs: Repairs;
let doings: Doings;
let commands: RepairCommand[];
let sparks: string[];
let earned: string[];
/** How much everybody has done on each rack, in milliseconds. */
let worked: Map<string, number>;
let now: number;
/** When the last command was sent. */
let sent: number;
let chance: () => number;
/** Where nobody fits. */
let blocked: Vec3 | undefined;

function addPlayer(id: string, spot: RackSpot, { place = 0, ...change }: Partial<PlayerState> = {}): PlayerState {
  const player = new PlayerState();
  const { x, y, z } = placesAtRack(spot)[place]!;
  Object.assign(player, { x, y, z }, change);
  state.players.set(id, player);
  return state.players.get(id)!;
}
const rackOf = ({ id }: RackSpot): RackState => state.racks.get(id)!;
const standing = () => IT_BUILDING.data.racks.filter(({ id }) => state.racks.has(id));
const begin = (id: string, { id: rack }: RackSpot, easy = false, place = 0) => repairs.begin(id, { rack, place, easy }, now);

/** Lets time go by, tick by tick, until something is true or the time is over. */
function pass(ms: number, until: () => boolean = () => false): void {
  const end = now + ms;
  while (now < end && !until()) {
    now += 33;
    repairs.update(now);
    doings.update(now);
  }
}

/** Works until the next command appears, and returns after how many milliseconds that was. */
function untilCommand(): number {
  const [before, from] = [commands.length, now];
  pass(12_000, () => commands.length > before);
  expect(commands).toHaveLength(before + 1);
  return now - from;
}

/** Types the last command, with so many milliseconds between two keys. Each of them arrives after `delay`. */
function type(between = 250, delay = 60): void {
  [...commands.at(-1)!.text].forEach((key, i) => {
    pass(sent + 500 + i * between + delay - now);
    repairs.press("a", { key, at: now - sent - delay }, now);
  });
}

/** Repairs until a rack runs. */
function finish(spot: RackSpot): void {
  for (let i = 0; i < 40 && rackOf(spot).needs !== "nothing"; i++) {
    const before = commands.length;
    pass(12_000, () => commands.length > before || rackOf(spot).needs === "nothing");
    if (commands.length > before) type();
  }
  expect(rackOf(spot)).toMatchObject({ needs: "nothing", done: 100 });
}

/** A rack with both parts in it, and somebody who repairs it. */
function repairing(spot = first): PlayerState {
  const player = addPlayer("a", spot);
  rackOf(spot).needs = "repair";
  begin("a", spot);
  expect(player.repairing).toBe(spot.id);
  return player;
}

beforeEach(() => {
  state = new MatchState();
  state.phase = "playing";
  [commands, sparks, earned, worked] = [[], [], [], new Map()];
  now = sent = 1000;
  chance = () => 0;
  blocked = undefined;
  const around = {
    command: (_: string, command: RepairCommand) => {
      commands.push(command);
      sent = now;
    },
    spark: ({ rack }: RackSpark) => sparks.push(rack),
    isClear: ({ x, z }: Vec3) => x !== blocked?.x || z !== blocked.z,
    begin: (id: string, what: "spoils") => doings.begin(id, what, now),
    earn: (id: string, deed: string) => earned.push(`${id} ${deed}`),
    worked: (id: string, rackId: string, ms: number) => worked.set(`${id} ${rackId}`, (worked.get(`${id} ${rackId}`) ?? 0) + ms),
  };
  doings = new Doings(state, (id) => repairs.spoiled(id));
  repairs = new Repairs(state, around, () => chance());
  [first, second, third, fourth] = standing() as [RackSpot, RackSpot, RackSpot, RackSpot];
  chance = Math.random;
  repairs.reset();
});

describe("an administrator", () => {
  /** Milliseconds of work until so many percent are done. */
  const until = (percent: number) => {
    const from = now;
    while (rackOf(first).done < percent) {
      const before = commands.length;
      pass(12_000, () => commands.length > before || rackOf(first).done >= percent);
      // Slowly enough to win nothing with it.
      if (commands.length > before) type(450);
    }
    return now - from;
  };

  test("repairs faster, and plugs in as fast as everybody", () => {
    const player = addPlayer("a", first, { perk: "admin", usb: true, lan: true });
    begin("a", first);
    pass(PLUG_MS.usb - 40);
    expect(rackOf(first).needs).toBe("usb");
    pass(PLUG_MS.lan + 100);
    expect([rackOf(first).needs, player.repairing]).toEqual(["repair", first.id]);
    const { done } = rackOf(first);
    const passed = until(60);
    // Whole percents, over half a minute.
    expect(Math.abs(((rackOf(first).done - done) / 100) * REPAIR_MS / passed - PERK.admin.repairs)).toBeLessThan(0.04);
  });

  test("loses half as much with a missed command", () => {
    const player = repairing();
    player.perk = "admin";
    until(40);
    untilCommand();
    const { done } = rackOf(first);
    now = sent + 800;
    repairs.press("a", { key: commands.at(-1)!.text[0] === "z" ? "y" : "z", at: 760 }, now);
    expect([done - rackOf(first).done, player.repairing, sparks]).toEqual([100 * COMMAND_LOSS * PERK.admin.loses, "", [first.id]]);
  });
});

describe("the racks of a match", () => {
  test("are drawn from all places, one on every storey", () => {
    const times = new Map(IT_BUILDING.data.racks.map(({ id }) => [id, 0]));
    for (let i = 0; i < 600; i++) {
      repairs.place();
      const racks = standing();
      expect([racks.length, state.racks.size]).toEqual([RACKS_PER_MATCH, RACKS_PER_MATCH]);
      expect(racks.map(({ at }) => storeyOf(at[1])).sort()).toEqual([0, 1, 2, 3]);
      for (const { id } of racks) times.set(id, times.get(id)! + 1);
    }
    // No place is so rare that nobody has to look there. Each of them has one about 150 times.
    expect(Math.min(...times.values())).toBeGreaterThan(90);
  });

  test("are all down when they come to other places, and nobody works on them any more", () => {
    const player = repairing();
    pass(5000);
    rackOf(second).needs = "nothing";
    repairs.place();
    expect([player.repairing, [...state.racks.values()].map(({ needs, done }) => [needs, done])]).toEqual(["", standing().map(() => ["usb", 0])]);
  });

  test("stay where they are when a match is over", () => {
    const before = standing();
    repairs.reset();
    expect(standing()).toEqual(before);
  });

  test("are the only ones that somebody can work on", () => {
    const empty = IT_BUILDING.data.racks.find(({ id }) => !state.racks.has(id))!;
    const player = addPlayer("a", empty, { usb: true });
    begin("a", empty);
    expect(player.repairing).toBe("");
  });
});

describe("a rack", () => {
  test("needs a USB drive, then a LAN cable and then a repair, and runs after that", () => {
    const player = addPlayer("a", first, { usb: true, lan: true });
    begin("a", first);
    pass(PLUG_MS.usb - 100);
    expect([rackOf(first).needs, player.usb]).toEqual(["usb", true]);
    pass(200);
    expect([rackOf(first).needs, player.usb, player.lan]).toEqual(["lan", false, true]);
    pass(PLUG_MS.lan + 100);
    expect([rackOf(first).needs, player.lan, player.repairing]).toEqual(["repair", false, first.id]);
    pass(REPAIR_MS * 0.05);
    // The repair goes on by itself, without another moment to settle down.
    expect(rackOf(first).done).toBe(5);
    finish(first);
    expect(player.repairing).toBe("");
    // All of it was their work, also what fast commands have won.
    expect([earned, [...worked]]).toEqual([["a plugs", "a plugs"], [[`a ${first.id}`, expect.closeTo(REPAIR_MS)]]]);
    // Nothing is left to do.
    begin("a", first);
    expect(player.repairing).toBe("");
  });

  test("lets nobody begin without the part that is next", () => {
    const player = addPlayer("a", first, { lan: true });
    begin("a", first);
    expect(player.repairing).toBe("");
    player.usb = true;
    player.lan = false;
    begin("a", first);
    pass(PLUG_MS.usb + 200);
    // They let go, because they have no cable.
    expect([player.repairing, rackOf(first).needs]).toEqual(["", "lan"]);
    begin("a", first);
    expect(player.repairing).toBe("");
  });

  test("forgets half a plug, but keeps what was repaired, also for others", () => {
    const player = addPlayer("a", first, { usb: true });
    begin("a", first);
    pass(PLUG_MS.usb - 200);
    repairs.quit("a", false, now);
    begin("a", first);
    pass(400);
    expect([rackOf(first).needs, player.usb]).toEqual(["usb", true]);
    repairs.stop("a");

    rackOf(first).needs = "repair";
    begin("a", first);
    pass(4000);
    repairs.quit("a", false, now);
    const { done } = rackOf(first);
    expect(done).toBeGreaterThan(4);
    pass(9000);
    expect([rackOf(first).done, sparks]).toEqual([done, []]);
    const other = addPlayer("b", first);
    begin("b", first);
    pass(2000);
    expect([other.repairing, rackOf(first).done > done]).toEqual([first.id, true]);
  });
});

describe("a command", () => {
  test("comes every six to ten seconds of work, and nobody gets around it by going away before", () => {
    repairing();
    pass(1000);
    for (let i = 0; i < 3; i++) {
      const after = untilCommand();
      expect(after).toBeGreaterThanOrEqual(6000);
      expect(after).toBeLessThan(10_050);
      type(500);
    }
    const come = (stays: number) => {
      const [before, { done }] = [commands.length, rackOf(first)];
      for (let i = 0; i < 24 && commands.length === before; i++) {
        repairs.quit("a", false, now);
        begin("a", first);
        pass(stays);
      }
      return [commands.length - before, rackOf(first).done > done];
    };
    // Whoever is gone at once again has not done anything.
    expect(come(900)).toEqual([0, false]);
    expect(come(1500)).toEqual([1, true]);
  });

  test("brings five percent when it is typed very fast, and nothing otherwise", () => {
    for (const [between, gain] of [[120, 5], [600, 0]] as const) {
      repairing();
      untilCommand();
      const { done } = rackOf(first);
      const from = now;
      type(between);
      // The work goes on while they type.
      expect(Math.abs(rackOf(first).done - done - gain - ((now - from) / REPAIR_MS) * 100)).toBeLessThan(1.1);
      expect([between, sparks, state.players.get("a")!.repairing]).toEqual([between, [], first.id]);
      repairs.reset();
    }
  });

  test("throws the repair back when a key is wrong, everybody hears it, and they let go", () => {
    const player = repairing();
    untilCommand();
    type();
    untilCommand();
    const { done } = rackOf(first);
    now = sent + 800;
    repairs.press("a", { key: commands.at(-1)!.text[0] === "z" ? "y" : "z", at: 760 }, now);
    expect([done - rackOf(first).done, player.repairing, sparks]).toEqual([10, "", [first.id]]);
    // Later keys do not count twice.
    repairs.press("a", { key: "z", at: 900 }, now + 140);
    expect(sparks).toHaveLength(1);
  });

  test("never throws it back below nothing", () => {
    repairing();
    untilCommand();
    repairs.quit("a", true, now);
    begin("a", first);
    untilCommand();
    repairs.quit("a", true, now);
    expect(rackOf(first).done).toBeGreaterThanOrEqual(0);
    expect(sparks).toHaveLength(2);
  });

  test("is missed when nobody has finished it in time, but slow connections get a little longer", () => {
    const player = repairing();
    untilCommand();
    repairs.update(sent + COMMAND_MS + 300);
    expect([player.repairing, sparks]).toEqual([first.id, []]);
    repairs.update(sent + COMMAND_MS + 400);
    expect([player.repairing, sparks]).toEqual(["", [first.id]]);
  });

  test("cannot be avoided by going away, unless it was still on its way", () => {
    const player = repairing();
    for (const [delay, typing, heard] of [[100, false, 0], [300, false, 0], [100, true, 1], [500, false, 2]] as const) {
      if (!player.repairing) begin("a", first);
      untilCommand();
      now = sent + delay;
      repairs.quit("a", typing, now);
      expect([delay, player.repairing, sparks.length]).toEqual([delay, "", heard]);
    }
  });

  test("is no miss when somebody is torn away from it", () => {
    const player = repairing();
    untilCommand();
    repairs.stop("a");
    pass(5000);
    expect([player.repairing, sparks]).toEqual(["", []]);
  });

  test("has to be finished before the rack runs", () => {
    chance = () => 0;
    repairs.reset();
    const player = repairing();
    // Every one of them comes after 6 s, and takes 1.5 s, so the eighth one is on the screen when the minute is over.
    for (let i = 0; i < 7; i++) {
      untilCommand();
      type(470);
    }
    untilCommand();
    pass(2500);
    expect([rackOf(first).needs, rackOf(first).done]).toEqual(["repair", 99]);
    for (const key of commands.at(-1)!.text) repairs.press("a", { key, at: now - sent }, now);
    pass(40);
    expect([rackOf(first).needs, rackOf(first).done, player.repairing, sparks]).toEqual(["nothing", 100, "", []]);
  });
});

describe("commands get harder", () => {
  test("with every rack that runs, and nothing is left to repair after the third one", () => {
    const longest: number[] = [];
    for (const spot of [first, second, third]) {
      addPlayer("a", spot);
      rackOf(spot).needs = "repair";
      begin("a", spot);
      const from = commands.length;
      finish(spot);
      const own = commands.slice(from);
      longest.push(Math.max(...own.map(({ text }) => text.length)));
      expect(own.every(({ hidden }) => hidden.length === (spot === third ? 2 : 0))).toBe(true);
    }
    expect(longest[0]).toBeLessThanOrEqual(4);
    expect(longest[1]).toBeGreaterThanOrEqual(5);
    const player = addPlayer("a", fourth, { usb: true });
    begin("a", fourth);
    expect(player.repairing).toBe("");
  });

  test("and whoever works on the fourth one lets go when the third one runs", () => {
    rackOf(first).needs = rackOf(second).needs = "nothing";
    const player = addPlayer("a", fourth);
    rackOf(fourth).needs = "repair";
    begin("a", fourth);
    pass(1000);
    rackOf(third).needs = "nothing";
    pass(40);
    expect([player.repairing, rackOf(fourth).needs, sparks]).toEqual(["", "repair", []]);
  });

  test("and are arrows for whoever wants that", () => {
    addPlayer("a", first);
    rackOf(first).needs = "repair";
    begin("a", first, true);
    untilCommand();
    expect(commands[0]!.text).toMatch(/^[↑↓←→]{3,4}$/);
    type();
    expect(sparks).toEqual([]);
  });
});

test("only a survivor in front of a rack can begin, at a place that nobody else has", () => {
  const { x, y, z } = placesAtRack(first)[0];
  rackOf(first).needs = rackOf(second).needs = "repair";
  const refused = {
    ghost: { role: "ghost" as const },
    far: { z: z - 2 },
    behind: { z: 2 * first.at[2] - z },
    storey: { y: y + 4.8 },
    searching: { searching: "lobby" },
    killing: { victim: "far" },
  };
  for (const [id, change] of Object.entries(refused)) {
    const player = addPlayer(id, first, change);
    begin(id, first);
    expect([id, player.repairing]).toEqual([id, ""]);
  }
  const [one, two] = [addPlayer("one", first), addPlayer("two", first, { x: x + 0.7 })];
  begin("one", first);
  begin("two", first);
  begin("one", second);
  expect([one.repairing, two.repairing]).toEqual([first.id, ""]);
  repairs.stop("one");
  begin("two", first);
  expect(two.repairing).toBe(first.id);
});

describe("three people at one rack", () => {
  const all = ["a", "b", "c"] as const;
  /** All of them begin at the same time. */
  function together(): PlayerState[] {
    rackOf(first).needs = "repair";
    const players = all.map((id, place) => addPlayer(id, first, { place }));
    all.forEach((id, place) => begin(id, first, false, place));
    expect(players.map(({ repairing, place }) => [repairing, place])).toEqual([[first.id, 0], [first.id, 1], [first.id, 2]]);
    return players;
  }

  test("are three times as fast, and each of them gets commands of their own", () => {
    chance = () => 0;
    repairs.reset();
    const players = together();
    pass(6900);
    expect([rackOf(first).done, commands.length]).toEqual([29, 0]);
    pass(200);
    expect(commands).toHaveLength(3);
    // Whoever misses theirs lets go, and nobody else does.
    const before = rackOf(first).done;
    repairs.quit("b", true, now);
    expect([before - rackOf(first).done, players.map(({ repairing }) => repairing), sparks]).toEqual([10, [first.id, "", first.id], [first.id]]);
    const [key] = commands[0]!.text;
    now += 700;
    repairs.press("a", { key, at: 650 }, now);
    expect(players.map(({ repairing }) => repairing)).toEqual([first.id, "", first.id]);
  });

  test("all let go when it runs, whatever is on their screens", () => {
    const players = together();
    pass(12_000, () => commands.length > 0);
    pass(100);
    rackOf(first).needs = "nothing";
    pass(40);
    expect([players.map(({ repairing }) => repairing), sparks]).toEqual([["", "", ""], []]);
  });

  test("need three places, and a wall takes one away", () => {
    rackOf(first).needs = "repair";
    const [one, two, three] = all.map((id, place) => addPlayer(id, first, { place }));
    blocked = placesAtRack(first)[2];
    begin("a", first);
    begin("b", first);
    begin("c", first, false, 2);
    expect([one!.repairing, two!.repairing, three!.repairing]).toEqual([first.id, "", ""]);
    begin("b", first, false, 1);
    begin("c", first, false, 1);
    expect([two!.repairing, three!.repairing]).toEqual([first.id, ""]);
  });

  test("have to wait for the parts, which only go in from its keys", () => {
    const [one, two] = [addPlayer("a", first, { usb: true, lan: true }), addPlayer("b", first, { place: 1, usb: true, lan: true })];
    begin("b", first, false, 1);
    expect(two.repairing).toBe("");
    begin("a", first);
    begin("b", first, false, 1);
    pass(PLUG_MS.usb + PLUG_MS.lan + 200);
    expect([one.usb, one.lan, one.repairing, two.repairing]).toEqual([false, false, first.id, ""]);
    begin("b", first, false, 1);
    expect(two.repairing).toBe(first.id);
  });
});

describe("the ghost at a rack", () => {
  let ghost: PlayerState;
  const spoil = (rack: unknown = first.id) => {
    repairs.spoil("ghost", rack, now);
    return ghost.doing;
  };
  /** Somebody has repaired so many percent and is gone. */
  const leave = (percent: number) => {
    repairing();
    pass(1e6, () => {
      if (commands.length) type();
      commands = [];
      return rackOf(first).done >= percent;
    });
    repairs.stop("a");
    return rackOf(first).done;
  };
  beforeEach(() => void (ghost = addPlayer("ghost", first, { role: "ghost" })));

  test("undoes a share of the whole repair after two seconds, and everybody hears it", () => {
    const done = leave(30);
    sparks = [];
    expect(spoil()).toBe("spoils");
    pass(DOING_MS.spoils - 100);
    expect([rackOf(first).done, sparks]).toEqual([done, []]);
    pass(200);
    expect(ghost.doing).toBe("");
    expect(Math.abs(done - 100 * SPOIL_LOSS - rackOf(first).done)).toBeLessThanOrEqual(1);
    expect([rackOf(first).needs, rackOf(first).spoiled, sparks]).toEqual(["repair", true, [first.id]]);
    // That takes nothing from whoever has done it.
    expect([earned, Math.floor(worked.get(`a ${first.id}`)! / REPAIR_MS * 100)]).toEqual([["ghost spoils"], done]);
  });

  test("never undoes more than there is, and what is plugged in stays", () => {
    leave(3);
    spoil();
    pass(DOING_MS.spoils + 100);
    expect(rackOf(first)).toMatchObject({ needs: "repair", done: 0 });
  });

  test("can do that once, until somebody goes on there", () => {
    leave(40);
    spoil();
    pass(DOING_MS.spoils + 100);
    expect(spoil()).toBe("");
    // Whoever only touches it has not gone on.
    begin("a", first);
    pass(500);
    repairs.stop("a");
    expect(spoil()).toBe("");
    begin("a", first);
    pass(1500);
    repairs.stop("a");
    expect(spoil()).toBe("spoils");
  });

  test("does nothing while somebody works there, also if they came after it", () => {
    const done = leave(20);
    begin("a", first);
    expect(spoil()).toBe("");
    repairs.stop("a");
    sparks = [];
    expect(spoil()).toBe("spoils");
    pass(DOING_MS.spoils - 500);
    begin("a", first);
    pass(600);
    expect([ghost.doing, rackOf(first).done, sparks]).toEqual(["", done, []]);
  });

  test("does nothing at a rack that has no progress or runs, from far away, or when it is not able to", () => {
    expect(spoil()).toBe("");
    rackOf(first).needs = "repair";
    expect(spoil()).toBe("");
    Object.assign(rackOf(first), { needs: "nothing", done: 100 });
    expect(spoil()).toBe("");
    Object.assign(rackOf(first), { needs: "repair", done: 50 });
    for (const nonsense of [null, 3, "nowhere", { id: first.id }]) expect(spoil(nonsense)).toBe("");
    for (const change of [{ stun: 1 }, { wipes: true }, { victim: "a" }, { z: ghost.z - 3 }, { role: "survivor" as const }]) {
      const before = Object.fromEntries(Object.keys(change).map((key) => [key, ghost[key as keyof PlayerState]]));
      Object.assign(ghost, change);
      expect([change, spoil()]).toEqual([change, ""]);
      Object.assign(ghost, before);
    }
    expect(spoil()).toBe("spoils");
  });

  test("is stopped by whatever stuns it", () => {
    const done = leave(20);
    sparks = [];
    spoil();
    pass(DOING_MS.spoils / 2);
    doings.stop("ghost");
    pass(DOING_MS.spoils);
    expect([rackOf(first).done, rackOf(first).spoiled, sparks]).toEqual([done, false, []]);
  });
});

test("nobody can claim to have typed at another time than they did", () => {
  const player = repairing();
  untilCommand();
  const [key] = commands[0]!.text;
  // Far too late, whatever the page says.
  now = sent + COMMAND_MS + 380;
  repairs.press("a", { key, at: 500 }, now);
  expect([player.repairing, sparks]).toEqual(["", [first.id]]);

  // A slow one does not become a very fast one.
  begin("a", first);
  untilCommand();
  const { done } = rackOf(first);
  for (const [i, letter] of [...commands.at(-1)!.text].entries()) {
    now = sent + 1200 + i * 350;
    repairs.press("a", { key: letter, at: 0 }, now);
  }
  expect([rackOf(first).done, sparks.length]).toEqual([done, 1]);
});

test("nonsense is ignored", () => {
  const player = addPlayer("a", first);
  rackOf(first).needs = "repair";
  for (const wish of [undefined, null, 7, "", first.id, {}, { rack: 3, place: 0 }, { rack: "nowhere", place: 0 }, { rack: "__proto__", place: 0 }, [first.id], { rack: first.id }, ...["0", 3, -1, 0.5, Number.NaN, "length"].map((place) => ({ rack: first.id, place }))]) repairs.begin("a", wish, now);
  expect(player.repairing).toBe("");
  repairs.press("a", { key: "a", at: 0 }, now);
  repairs.quit("a", true, now);
  repairs.begin("a", { rack: first.id, place: 0, easy: "yes" }, now);
  // There is no command yet.
  repairs.press("a", { key: "a", at: 0 }, now);
  untilCommand();
  expect(commands[0]!.text).toMatch(/^[a-z]+$/);
  now = sent + 800;
  for (const press of [undefined, null, 3, "a", {}, { key: "ab", at: 9 }, { key: "A", at: 9 }, { key: "a" }, { key: "a", at: Number.NaN }, { key: "a", at: "9" }]) {
    repairs.press("a", press, now);
  }
  expect([player.repairing, sparks]).toEqual([first.id, []]);
  repairs.begin("stranger", { rack: second.id, place: 0, easy: false }, now);
  repairs.quit("stranger", true, now);
  repairs.stop("stranger");
});

test("a new match begins with all racks down", () => {
  const player = repairing();
  pass(5000);
  rackOf(first).spoiled = true;
  rackOf(second).needs = "nothing";
  repairs.reset();
  expect([...state.racks.values()].map(({ needs, done, spoiled }) => [needs, done, spoiled])).toEqual(Array(4).fill(["usb", 0, false]));
  expect(player.repairing).toBe("");
});
