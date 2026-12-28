import { COFFEE, DOING_MS, FIREWALL, FULL_HEALTH, type Item, ITEMS, TRAP, type Weapon, WEAPONS } from "@night-shift/shared";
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
/** Metres that are free ahead of somebody, and then to their right and left. After that, there is room enough. */
let room: number[];
/** Metres down to the floor from the height of the chest. */
let floor: number;
let done: string[];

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
const use = (item: Item, yaw = 0) => {
  self.item = item;
  items.use("self", { yaw, delay: 120 }, now);
};

let self: PlayerState;
let ghost: PlayerState;

beforeEach(() => {
  state = new MatchState();
  state.phase = "playing";
  [now, shown, strikes, hits, hurt, room, floor, done] = [1000, [], [], true, [], [], 1, []];
  items = new Items(state, {
    show: (one) => shown.push(one),
    strike: (by, weapon, yaw, delay, at) => {
      strikes.push({ by, weapon, yaw, delay, at });
      return hits;
    },
    hurt: (damage, stuns) => hurt.push([damage, stuns]),
    eat: (sessionId, at) => doings.begin(sessionId, "eats", at),
    reach: (_from, way, most) => Math.min(most, way.y < 0 ? floor : (room.shift() ?? most)),
  });
  doings = new Doings(state, (sessionId, what) => {
    done.push(what);
    if (what === "eats") items.feed(sessionId);
  });
  self = add("self", {});
  ghost = add("ghost", { role: "ghost", x: 20 });
});

test("everybody sees somebody use an item, and it is gone", () => {
  for (const item of ITEMS) {
    self.health = 50;
    use(item, 0.5);
    expect(shown.at(-1)).toEqual({ by: "self", item, yaw: 0.5 });
    pass(DOING_MS.eats + 50);
    expect(self.item).toBe("");
  }
  // There is nothing left to use.
  items.use("self", { yaw: 0 }, now);
  expect(shown.length).toBe(ITEMS.length);
});

test("nobody uses anything who has nothing, is not there, cannot move or has their hands full", () => {
  const refused = {
    empty: {},
    down: { item: "mouse", life: "down" },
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
    self.life = "down";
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

describe("a trap", () => {
  beforeEach(() => {
    Object.assign(self, { x: 3, y: 1.2, z: 5 });
    use("trap");
  });

  test("catches the ghost once, but not in the first moment", () => {
    expect([...state.traps.values()].map(({ x, z }) => [x, z])).toEqual([[3, 4.5]]);
    Object.assign(ghost, { x: 3.4, y: 1.2, z: 4.5 });
    pass(TRAP.arms - 40);
    expect(hurt).toEqual([]);
    pass(80);
    expect(hurt).toEqual([[TRAP.damage, TRAP.stuns]]);
    expect([state.traps.size, ghost.exposed]).toEqual([0, true]);
    pass(TRAP.shows * 1000 - 100);
    expect(ghost.exposed).toBe(true);
    pass(100);
    expect([hurt.length, ghost.exposed]).toEqual([1, false]);
  });

  test("waits for as long as the ghost is not on it, and lets survivors pass", () => {
    pass(TRAP.arms + 40);
    for (const change of [{ x: 3 + TRAP.reach + 0.1, y: 1.2, z: 4.5 }, { x: 3, y: 6, z: 4.5 }]) {
      Object.assign(ghost, change);
      pass(200);
    }
    // It is under the floor.
    Object.assign(ghost, { x: 3, y: 1.2, z: 5 });
    state.screen = "lobby";
    pass(200);
    expect([hurt, state.traps.size]).toEqual([[], 1]);
    state.screen = "";
    pass(40);
    expect([hurt.length, state.traps.size]).toEqual([1, 0]);
  });

  test("lies on the next step of a flight of stairs, and never behind a wall", () => {
    // They look towards -x, where a wall is a quarter of a metre away and the floor is lower.
    [room, floor] = [[0.25], 1.3];
    use("trap", Math.PI / 2);
    const { x, y, z } = [...state.traps.values()].at(-1)!;
    expect(x).toBeCloseTo(3 - 0.1);
    expect(y).toBeCloseTo(0.9);
    expect(z).toBeCloseTo(5);
  });
});

describe("a wall of fire", () => {
  test("stands across the way that somebody looks, for two seconds", () => {
    Object.assign(self, { x: 3, y: 1.2, z: 5 });
    use("firewall");
    const [fire] = [...state.fires.values()];
    expect([fire!.x, fire!.z, fire!.half, Math.abs(fire!.alongX), Math.abs(fire!.alongZ)]).toEqual([3, 4.5, FIREWALL.half, 1, 0]);
    expect(fire!.y).toBeCloseTo(1.2);
    pass(FIREWALL.lasts - 50);
    expect(state.fires.size).toBe(1);
    pass(50);
    expect(state.fires.size).toBe(0);
  });

  test("reaches from wall to wall in a corridor", () => {
    // One metre to the right, and half a metre to the left.
    room = [9, 1, 0.5];
    use("firewall", 0);
    const [fire] = [...state.fires.values()];
    expect([fire!.x, fire!.z, fire!.half]).toEqual([0.25, -0.5, 0.75]);
    // A quarter turn to the left looks towards -x, and has -z on its right.
    room = [9, 1, 0.5];
    use("firewall", Math.PI / 2);
    const turned = [...state.fires.values()].at(-1)!;
    expect(turned.x).toBeCloseTo(-0.5);
    expect(turned.z).toBeCloseTo(-0.25);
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
  use("trap");
  use("firewall");
  use("mouse");
  items.reset();
  expect([state.traps.size, state.fires.size, ghost.blurred]).toEqual([0, 0, false]);
  strikes = [];
  pass(1000);
  expect([strikes, ghost.blurred]).toEqual([[], false]);
});
