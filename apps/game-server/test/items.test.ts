import { type Barrier, COFFEE, DOING_MS, FIRE_STOPS, FIREWALL, FULL_HEALTH, type Item, ITEMS, isBarrier, TRAP, usesOf, type Weapon, WEAPONS } from "@night-shift/shared";
import { type Gate, GATES } from "@night-shift/shared/map";
import { type ItemUse, MatchState, PlayerState } from "@night-shift/shared/net";
import { beforeEach, describe, expect, test } from "vitest";
import { Doings } from "../src/rooms/doings";
import { Items } from "../src/rooms/items";

let state: MatchState;
let items: Items;
let doings: Doings;
let now: number;
let shown: ItemUse[];
let strikes: { by: string; weapon: Weapon; yaw: number; delay: unknown; at: number }[];
let hits: boolean;
let hurt: [damage: number, stuns: number][];
let done: string[];
let earned: string[];

function add(id: string, change: Partial<PlayerState>): PlayerState {
  const player = Object.assign(new PlayerState(), change);
  player.health = change.health ?? FULL_HEALTH[player.role];
  state.players.set(id, player);
  return state.players.get(id)!;
}

/** Lets time go by, tick by tick. */
function pass(ms: number): void {
  for (const end = now + ms; now < end; ) {
    now = Math.min(end, now + 33);
    doings.update(now);
    items.update(now);
  }
}
/** Uses one that is fresh out of a box, after a good rest. */
const use = (item: Item, yaw = 0) => {
  Object.assign(self, { item, left: usesOf(item), rest: 0 });
  items.use("self", { yaw, delay: 120 }, now);
};

/** So many metres away from a gate, on one side of it, and as far along the doorway. */
const besides = ({ x, y, z, alongX }: Gate, off = 0.5, along = 0) => ({ x: x + (alongX ? along : off), y, z: z + (alongX ? off : along) });

let self: PlayerState;
let ghost: PlayerState;

beforeEach(() => {
  state = new MatchState();
  state.phase = "playing";
  [now, shown, strikes, hits, hurt, done, earned] = [1000, [], [], true, [], [], []];
  items = new Items(state, {
    show: (one) => shown.push(one),
    strike: (by, weapon, yaw, delay, at) => {
      strikes.push({ by, weapon, yaw, delay, at });
      return hits;
    },
    hurt: (damage, stuns) => hurt.push([damage, stuns]),
    begin: (sessionId, what, at) => doings.begin(sessionId, what, at),
    earn: (id, deed) => earned.push(`${id} ${deed}`),
  });
  doings = new Doings(state, (sessionId, what) => {
    done.push(what);
    if (what === "eats") items.feed(sessionId);
    if (what === "ties" || what === "lights") items.putUp(sessionId, what === "ties" ? "trap" : "firewall", now);
  });
  self = add("self", {});
  ghost = add("ghost", { role: "ghost", x: 20 });
});

test("everybody sees somebody use an item, and one use less is left of it", () => {
  for (const [i, item] of ITEMS.entries()) {
    Object.assign(self, { ...besides(GATES[i]!), health: 50 });
    use(item, 0.5);
    expect(shown.at(-1)).toEqual({ by: "self", item, yaw: 0.5 });
    pass(DOING_MS.eats + 50);
    expect([self.item, self.left]).toEqual(item in WEAPONS ? [item, 2] : ["", 0]);
  }
  // There is nothing left to use.
  self.rest = 0;
  items.use("self", { yaw: 0 }, now);
  expect(shown.length).toBe(ITEMS.length);
});

test("nobody uses anything who has nothing, is not there, cannot move or has their hands full", () => {
  const refused = {
    empty: {},
    dead: { item: "mouse", life: "dead" },
    away: { item: "mouse", life: "escaped" },
    held: { item: "mouse", stun: 0.5 },
    searching: { item: "mouse", searching: "common" },
    repairing: { item: "mouse", repairing: "m21" },
    eating: { item: "mouse", doing: "eats" },
    phantom: { item: "mouse", role: "ghost" },
    full: { item: "noodles" },
  } satisfies Record<string, Partial<PlayerState>>;
  for (const [id, change] of Object.entries(refused)) {
    const player = add(id, change);
    items.use(id, { yaw: 0, delay: 0 }, now);
    expect([id, player.item]).toEqual([id, (change as Partial<PlayerState>).item ?? ""]);
  }
  self.item = "mouse";
  for (const wish of [undefined, null, 3, "x", {}, { yaw: "0" }, { yaw: Number.NaN }, { yaw: Number.POSITIVE_INFINITY }]) items.use("self", wish, now);
  items.use("stranger", { yaw: 0 }, now);
  state.phase = "intro";
  items.use("self", { yaw: 0 }, now);
  expect([shown, self.item]).toEqual([[], "mouse"]);
});

/** Strikes with what they have as soon as they can, and waits until that has hit. */
function again(): void {
  pass(self.rest * 1000);
  items.use("self", { yaw: 0, delay: 0 }, now);
  pass(500);
}

describe("a weapon", () => {
  test("is gone after it was sprayed or thrown three times, whether that hits or not", () => {
    for (const item of ["duster", "keycaps"] as const) {
      hits = item === "keycaps";
      use(item);
      expect([self.item, self.left]).toEqual([item, 2]);
      pass(500);
      again();
      expect([self.item, self.left]).toEqual([item, 1]);
      again();
      expect([self.item, self.left]).toEqual(["", 0]);
      // The last one hits as well.
      pass(13_000);
    }
    expect(strikes.length).toBe(6);
  });

  test("that is swung only wears when it hits the ghost, and not before that", () => {
    for (const item of ["keyboard", "mouse"] as const) {
      hits = false;
      use(item);
      pass(500);
      for (let i = 0; i < 4; i++) again();
      expect([self.item, self.left]).toEqual([item, 3]);
      hits = true;
      pass(self.rest * 1000);
      items.use("self", { yaw: 0, delay: 0 }, now);
      expect(self.left).toBe(3);
      pass(500);
      expect(self.left).toBe(2);
      again();
      again();
      expect([self.item, self.left]).toEqual(["", 0]);
    }
  });

  test("does not hit, and does not wear, if they lay it down in the middle of a blow", () => {
    use("keyboard");
    Object.assign(self, { item: "mouse", left: 3 });
    pass(500);
    expect([strikes, self.left]).toEqual([[], 3]);
  });

  test("makes the arm rest, whatever they carry by then, but not from anything else", () => {
    for (const [item, { rests }] of Object.entries(WEAPONS)) {
      use(item as Item);
      expect(self.rest).toBe(rests);
      const before = shown.length;
      Object.assign(self, { item: "keyboard", left: 3 });
      pass(rests * 1000 - 40);
      items.use("self", { yaw: 0 }, now);
      expect([self.rest, shown.length]).toEqual([1, before]);
      Object.assign(self, { item: "coffee", left: 1 });
      items.use("self", { yaw: 0 }, now);
      expect([self.item, shown.length]).toEqual(["", before + 1]);
      Object.assign(self, { item: "keyboard", left: 3 });
      pass(40);
      expect(self.rest).toBe(0);
      items.use("self", { yaw: 0 }, now);
      expect(shown.length).toBe(before + 2);
      pass(9000);
    }
  });
});

describe("what hits the ghost", () => {
  test("does so a moment after the click, once, and with what the page said about it", () => {
    for (const [item, weapon] of Object.entries(WEAPONS)) {
      strikes = [];
      use(item as Item, 1.2);
      const since = now;
      pass(weapon.hits - 1);
      expect(strikes).toEqual([]);
      pass(500);
      expect(strikes).toMatchObject([{ by: "self", weapon, yaw: 1.2, delay: 120 }]);
      expect(strikes[0]!.at - since).toBeGreaterThanOrEqual(weapon.hits);
    }
  });

  test("does nothing if whoever used it was struck down in the meantime, or is gone", () => {
    use("mouse");
    self.life = "dead";
    pass(500);
    self.life = "up";
    use("mouse");
    state.players.delete("self");
    pass(500);
    expect(strikes).toEqual([]);
  });

  test("blurs its screen or takes its tricks for some seconds, but only if it hits", () => {
    hits = false;
    use("duster");
    use("keycaps");
    pass(500);
    expect([ghost.blurred, ghost.blocked]).toEqual([false, false]);
    hits = true;
    use("duster");
    pass(WEAPONS.duster.hits + 40);
    expect([ghost.blurred, ghost.blocked]).toEqual([true, false]);
    use("keycaps");
    pass(WEAPONS.keycaps.hits + 40);
    expect([ghost.blurred, ghost.blocked]).toEqual([true, true]);
    pass(WEAPONS.duster.blurs! * 1000);
    expect([ghost.blurred, ghost.blocked]).toEqual([false, true]);
    pass(WEAPONS.keycaps.blocks! * 1000);
    expect([ghost.blurred, ghost.blocked]).toEqual([false, false]);
    // Nobody but the ghost gets any of it.
    expect(self.blurred).toBe(false);
  });
});

describe("a gate", () => {
  const [gate, other] = [GATES[0]!, GATES[1]!];
  const DOES = { trap: "ties", firewall: "lights" } as const;
  const BARRIERS = ITEMS.filter(isBarrier);
  const isUp = ({ id }: Gate) => state.traps.has(id) || state.fires.has(id);
  /** Puts something up from start to end. */
  const putUp = (item: Barrier, at = gate) => {
    Object.assign(self, besides(at));
    use(item);
    pass(DOING_MS[DOES[item]] + 40);
  };

  test("is the only place where a cable or a fire goes up, and nobody loses theirs anywhere else", () => {
    for (const item of BARRIERS) {
      for (const change of [besides(gate, 2), { ...besides(gate), y: gate.y + 3.6 }]) {
        Object.assign(self, change);
        use(item);
        expect([self.doing, self.item, shown.length]).toEqual(["", item, 0]);
      }
    }
  });

  test("is closed after a while, by something that fills the doorway", () => {
    for (const [item, at] of [["trap", gate], ["firewall", other]] as const) {
      Object.assign(self, besides(at));
      use(item);
      expect([self.doing, self.item]).toEqual([DOES[item], item]);
      pass(DOING_MS[DOES[item]] - 40);
      expect(isUp(at)).toBe(false);
      pass(40);
      expect([isUp(at), self.doing, self.item]).toEqual([true, "", ""]);
    }
    const { x, y, z, half, alongX, alongZ } = state.fires.get(other.id)!;
    expect([x, y, z, half].map((n) => n.toFixed(3))).toEqual([other.x, other.y, other.z, other.half].map((n) => n.toFixed(3)));
    expect([alongX, alongZ]).toEqual(other.alongX ? [1, 0] : [0, 1]);
  });

  test("stays open, and the thing in the hand, if somebody lets go too early", () => {
    for (const item of BARRIERS) {
      Object.assign(self, besides(gate));
      use(item);
      pass(DOING_MS[DOES[item]] / 2);
      doings.stop("self");
      pass(DOING_MS[DOES[item]]);
      expect([isUp(gate), self.item]).toEqual([false, item]);
    }
  });

  test("only takes one at a time, also from two who begin at once", () => {
    const friend = add("friend", { ...besides(gate, -0.5), item: "firewall", left: 1 });
    Object.assign(self, besides(gate));
    use("trap");
    items.use("friend", { yaw: 0 }, now);
    expect(friend.doing).toBe("");
    pass(DOING_MS.ties + 40);
    items.use("friend", { yaw: 0 }, now);
    expect([friend.doing, friend.item, state.traps.size, state.fires.size]).toEqual(["", "firewall", 1, 0]);
    pass(TRAP.lasts);
    items.use("friend", { yaw: 0 }, now);
    expect(friend.doing).toBe("lights");
  });

  test("opens again when the time of its fire or its cable is over", () => {
    for (const [item, { lasts }] of [["trap", TRAP], ["firewall", FIREWALL]] as const) {
      putUp(item);
      pass(lasts - 100);
      expect(isUp(gate)).toBe(true);
      pass(100);
      expect([isUp(gate), hurt, earned]).toEqual([false, [], []]);
    }
  });

  test("hurts the ghost once that walks into the cable from either side, and shows where it is", () => {
    for (const side of [1, -1]) {
      [hurt, earned] = [[], []];
      putUp("trap");
      Object.assign(ghost, besides(gate, side * (TRAP.reach + 0.05)));
      pass(100);
      expect(hurt).toEqual([]);
      Object.assign(ghost, besides(gate, side * (TRAP.reach - 0.05), 0.3));
      pass(40);
      expect([hurt, isUp(gate), ghost.exposed, earned]).toEqual([[[TRAP.damage, TRAP.stuns]], false, true, ["self traps"]]);
      pass(TRAP.shows * 1000 - 100);
      expect(ghost.exposed).toBe(true);
      pass(100);
      expect([hurt.length, ghost.exposed]).toEqual([1, false]);
      Object.assign(ghost, { x: 90 });
    }
  });

  test("earns whoever has lit a fire there something, once, when the ghost stands before it", () => {
    putUp("firewall");
    Object.assign(ghost, besides(gate, FIRE_STOPS + 0.1));
    pass(200);
    expect(earned).toEqual([]);
    for (const off of [FIRE_STOPS - 0.1, 5, 0.1 - FIRE_STOPS]) {
      Object.assign(ghost, besides(gate, off));
      pass(200);
    }
    expect([earned, isUp(gate)]).toEqual([["self fires"], true]);
  });

  test("does nothing to a ghost behind the wall beside it, on another floor or under the floor, or to survivors", () => {
    putUp("trap");
    Object.assign(self, besides(gate, 0));
    for (const change of [besides(gate, 0, gate.half + 0.2), { ...besides(gate, 0), y: gate.y + 3.6 }]) {
      Object.assign(ghost, change);
      pass(100);
    }
    Object.assign(ghost, besides(gate, 0));
    state.screen = "lobby";
    pass(100);
    expect([hurt, isUp(gate)]).toEqual([[], true]);
    state.screen = "";
    pass(40);
    expect([hurt.length, isUp(gate)]).toEqual([1, false]);
  });
});

describe("something to eat or drink", () => {
  test("noodles need three seconds, heal half of all health, and are kept by whoever is disturbed", () => {
    self.health = 25;
    use("noodles");
    expect([self.doing, self.item]).toEqual(["eats", "noodles"]);
    pass(DOING_MS.eats - 40);
    doings.stop("self");
    pass(DOING_MS.eats);
    expect([self.doing, self.item, self.health, done]).toEqual(["", "noodles", 25, []]);
    use("noodles");
    pass(DOING_MS.eats);
    expect([self.doing, self.item, self.health]).toEqual(["", "", 75]);
    use("noodles");
    pass(DOING_MS.eats);
    expect(self.health).toBe(FULL_HEALTH.survivor);
  });

  test("coffee gives breath, makes somebody faster, and wakes up slow legs", () => {
    Object.assign(self, { stamina: 0.1, slow: 2 });
    use("coffee");
    expect(self.stamina).toBeCloseTo(0.1 + COFFEE.stamina);
    expect([self.haste, self.slow]).toEqual([COFFEE.hastens, 0]);
    self.stamina = 0.6;
    use("coffee");
    expect(self.stamina).toBe(1);
  });
});

test("nothing is left of it for the next match", () => {
  use("duster");
  pass(300);
  for (const [i, item] of (["trap", "firewall"] as const).entries()) {
    Object.assign(self, besides(GATES[i]!));
    use(item);
    pass(DOING_MS.ties + 40);
  }
  expect([state.traps.size, state.fires.size]).toEqual([1, 1]);
  use("mouse");
  items.reset();
  expect([state.traps.size, state.fires.size, ghost.blurred, self.rest]).toEqual([0, 0, false, 0]);
  strikes = [];
  pass(1000);
  expect([strikes, ghost.blurred, self.rest]).toEqual([[], false, 0]);
});
