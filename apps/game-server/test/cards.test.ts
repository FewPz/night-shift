import { DOING_MS, FULL_HEALTH, PERK, RECOVERY } from "@night-shift/shared";
import { SCREENS } from "@night-shift/shared/map";
import { canUse, MatchState, PlayerState } from "@night-shift/shared/net";
import { beforeEach, expect, test } from "vitest";
import { Cards } from "../src/rooms/cards";
import { Doings } from "../src/rooms/doings";

let state: MatchState;
let cards: Cards;
let doings: Doings;
let now: number;
let heard: string[];
let earned: string[];
let isOpen: boolean;
const [screen, another] = SCREENS as [(typeof SCREENS)[number], (typeof SCREENS)[number]];

function add(id: string, change: Partial<PlayerState> = {}): PlayerState {
  const player = Object.assign(new PlayerState(), change);
  player.health = change.health ?? FULL_HEALTH[player.role];
  state.players.set(id, player);
  return state.players.get(id)!;
}
/** Lets time go by, tick by tick. */
function pass(ms: number): void {
  for (const end = now + ms; now < end; ) {
    now = Math.min(end, now + 33);
    cards.update(now);
    doings.update(now);
  }
}
/** Somebody dies there. */
function die(id: string, at: { x: number; y: number; z: number }): PlayerState {
  const player = state.players.get(id)!;
  Object.assign(player, { life: "dead", health: 0, x: at.x, y: at.y, z: at.z });
  cards.leave(id);
  return player;
}

let carrier: PlayerState;
let dead: PlayerState;

beforeEach(() => {
  state = new MatchState();
  state.phase = "playing";
  [now, heard, earned, isOpen] = [1000, [], [], true];
  cards = new Cards(state, { begin: (id, what, at, ms) => doings.begin(id, what, at, ms), tell: (id) => heard.push(id), isOpen: () => isOpen, earn: (id, deed) => earned.push(`${id} ${deed}`) });
  doings = new Doings(state, (id, what) => what === "recovers" && cards.recovered(id, now));
  cards.update(now);
  add("ghost", { role: "ghost" });
  carrier = add("carrier", { x: 10, z: 10 });
  add("dead");
  dead = die("dead", { x: 10, y: 0, z: 10.8 });
});

test("a card is left where somebody has died, goes with whoever takes it, and lies where they lay it down or fall", () => {
  expect(state.cards.get("dead")).toMatchObject({ x: 10, y: 0, left: RECOVERY.lasts / 1000 });
  carrier.x = 14;
  cards.take("carrier", "dead");
  expect(carrier.card).toBe("");
  carrier.x = 10;
  for (const nonsense of [undefined, 7, "nobody", {}]) cards.take("carrier", nonsense);
  cards.take("ghost", "dead");
  cards.take("carrier", "dead");
  expect(carrier.card).toBe("dead");
  // Nobody can take it out of their hand, and they cannot hold another one.
  add("thief", { x: 10, z: 10.5 });
  cards.take("thief", "dead");
  add("other", { x: 10, z: 10.5 });
  die("other", { x: 10, y: 0, z: 10.5 });
  cards.take("carrier", "other");
  expect([state.players.get("thief")!.card, carrier.card]).toEqual(["", "dead"]);

  Object.assign(carrier, { x: 20, z: 20, yaw: 0 });
  expect([cards.layDown("carrier"), cards.layDown("carrier"), carrier.card]).toEqual([true, false, ""]);
  expect(state.cards.get("dead")!.x).toBe(20);
  expect(state.cards.get("dead")!.z).toBeCloseTo(19.7);
  cards.take("carrier", "dead");
  Object.assign(carrier, { x: 22, life: "dead", health: 0 });
  cards.drop("carrier");
  expect([carrier.card, state.cards.get("dead")!.x]).toEqual(["", 22]);
});

test("nobody can strike with a card in their hand", () => {
  Object.assign(carrier, { item: "keyboard", left: 3 });
  expect(canUse(state, carrier)).toBe(true);
  cards.take("carrier", "dead");
  expect(canUse(state, carrier)).toBe(false);
});

test("a friend comes back at a screen after eight seconds, with half of their health, and only once", () => {
  Object.assign(dead, { stun: 1, crouched: true });
  cards.take("carrier", "dead");
  cards.recover("carrier", now);
  expect([carrier.doing, heard]).toEqual(["", []]);
  Object.assign(carrier, screen.aid);
  isOpen = false;
  cards.recover("carrier", now);
  expect(carrier.doing).toBe("");
  isOpen = true;
  cards.recover("carrier", now);
  expect([carrier.doing, heard]).toEqual(["recovers", [screen.id]]);
  pass(DOING_MS.recovers - 100);
  expect([dead.life, dead.health]).toEqual(["dead", 0]);
  pass(140);
  expect([dead.life, dead.health, dead.stun, dead.crouched, dead.doing]).toEqual(["up", RECOVERY.health, 0, false, "returns"]);
  expect(Math.hypot(dead.x - screen.place.x, dead.z - screen.place.z)).toBeLessThan(0.001);
  expect([carrier.card, carrier.doing, state.cards.size, earned]).toEqual(["", "", 0, ["carrier cards", "carrier recovers"]]);
  pass(DOING_MS.returns + 40);
  expect(dead.doing).toBe("");
  // The second time is for good.
  die("dead", { x: 10, y: 0, z: 10 });
  expect([state.cards.size, dead.life]).toEqual([0, "dead"]);
  // Another match is another life.
  cards.reset();
  cards.leave("dead");
  expect(state.cards.size).toBe(1);
});

test("whoever knows first aid brings a friend back sooner, and with more health", () => {
  carrier.perk = "aid";
  // What the friend is good at does not matter.
  dead.perk = "admin";
  cards.take("carrier", "dead");
  Object.assign(carrier, screen.aid);
  cards.recover("carrier", now);
  pass(PERK.aid.ms - 100);
  expect(dead.life).toBe("dead");
  pass(140);
  expect([dead.life, dead.health]).toEqual(["up", PERK.aid.health]);
});

test("whoever is hit or walks away has to begin again, and their friend is not nearer to coming back", () => {
  cards.take("carrier", "dead");
  Object.assign(carrier, screen.aid);
  cards.recover("carrier", now);
  pass(7000);
  doings.stop("carrier");
  expect([carrier.card, dead.life]).toEqual(["dead", "dead"]);
  cards.recover("carrier", now);
  pass(7000);
  expect(dead.life).toBe("dead");
  pass(1100);
  expect(dead.life).toBe("up");
  expect(heard).toEqual([screen.id, screen.id]);
});

test("only one friend comes back at a screen at a time, but another screen is free", () => {
  cards.take("carrier", "dead");
  Object.assign(carrier, screen.aid);
  const second = add("second", { ...screen.aid });
  add("late");
  die("late", screen.aid);
  cards.take("second", "late");
  cards.recover("carrier", now);
  cards.recover("second", now);
  expect(second.doing).toBe("");
  Object.assign(second, another.aid);
  cards.recover("second", now);
  expect(second.doing).toBe("recovers");
});

test("a card goes out after its time, also in somebody's hand, but not while somebody brings the friend back", () => {
  cards.take("carrier", "dead");
  pass(RECOVERY.lasts - 2000);
  expect(state.cards.get("dead")!.left).toBeLessThanOrEqual(2);
  Object.assign(carrier, screen.aid);
  cards.recover("carrier", now);
  pass(7000);
  expect(state.cards.size).toBe(1);
  doings.stop("carrier");
  pass(2100);
  expect([state.cards.size, carrier.card, dead.life]).toEqual([0, "", "dead"]);
  cards.recover("carrier", now);
  expect(carrier.doing).toBe("");
});

test("nobody can bring back whoever has left the room, and what they carried stays there", () => {
  cards.take("carrier", "dead");
  cards.forget("dead");
  expect([carrier.card, state.cards.size]).toEqual(["", 0]);
  add("other", { x: 11, z: 10 });
  die("other", { x: 11, y: 0, z: 10 });
  cards.take("carrier", "other");
  cards.forget("carrier");
  expect([state.cards.size, state.cards.get("other")!.x]).toEqual([1, 10]);
});
