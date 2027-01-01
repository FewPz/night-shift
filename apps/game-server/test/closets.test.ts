import { ATTACK, CLOSET, DOING_MS, FULL_HEALTH, KILL } from "@night-shift/shared";
import { IT_BUILDING, placeAtCloset } from "@night-shift/shared/map";
import { isBusy, isHeld, MatchState, PlayerState } from "@night-shift/shared/net";
import { beforeEach, describe, expect, test } from "vitest";
import { Closets } from "../src/rooms/closets";
import { Doings } from "../src/rooms/doings";
import { Fights } from "../src/rooms/fights";

const [closet, other] = IT_BUILDING.data.closets as [(typeof IT_BUILDING.data.closets)[number], (typeof IT_BUILDING.data.closets)[number]];

let state: MatchState;
let doings: Doings;
let closets: Closets;
let fights: Fights;
let creaked: string[];
let now: number;
let ghost: PlayerState;
let first: PlayerState;
let second: PlayerState;

function add(id: string, change: Partial<PlayerState>): PlayerState {
  const player = Object.assign(new PlayerState(), placeAtCloset(closet), change);
  player.health = FULL_HEALTH[player.role];
  state.players.set(id, player);
  return state.players.get(id)!;
}
function pass(ms: number): void {
  now += ms;
  doings.update(now);
  closets.update(now);
  fights.update(now);
}
const use = (id: string, which: unknown = closet.id) => closets.use(id, which, now);
/** Somebody goes in, and their door is shut. */
const hide = (id: string) => {
  use(id);
  pass(DOING_MS.hides);
};

beforeEach(() => {
  state = new MatchState();
  state.phase = "playing";
  [creaked, now] = [[], 1000];
  const interrupt = (id: string) => {
    doings.stop(id);
    closets.stop(id);
  };
  doings = new Doings(state, (id, what) => what !== "eats" && what !== "escapes" && closets.done(id, what, now));
  fights = new Fights(state, { isOpen: () => true, isVisible: () => true, interrupt, bury: () => {}, earn: () => {} });
  closets = new Closets(state, {
    begin: (id, what, at) => doings.begin(id, what, at),
    pullOut: (by, id, at) => fights.pullOut(by, id, at),
    creak: (id) => creaked.push(id),
  });
  ghost = add("ghost", { role: "ghost" });
  first = add("first", {});
  second = add("second", {});
});

describe("somebody who hides in a closet", () => {
  test("is busy until its door is shut, and then nobody sees or hits them", () => {
    use("first");
    expect([first.closet, first.doing, first.hidden, isBusy(first)]).toEqual([closet.id, "hides", false, true]);
    expect(fights.seenBy(ghost, 0)).toContain(first);
    pass(DOING_MS.hides - 1);
    expect(first.hidden).toBe(false);
    pass(1);
    expect([first.closet, first.doing, first.hidden, isHeld(state, first)]).toEqual([closet.id, "", true, true]);
    expect(fights.seenBy(ghost, 0)).toEqual([second]);
    second.life = "dead";
    pass(50);
    fights.attack("ghost", 0, now);
    pass(ATTACK.hits + 50);
    expect(first.health).toBe(FULL_HEALTH.survivor);
  });

  test("comes out again when they want, and can be seen from then on", () => {
    hide("first");
    expect(closets.leave("first", now)).toBe(true);
    expect([first.hidden, first.doing, first.closet, isBusy(first)]).toEqual([false, "leaves", closet.id, true]);
    expect(fights.seenBy(ghost, 0)).toContain(first);
    pass(DOING_MS.leaves);
    expect([first.doing, first.closet, isBusy(first)]).toEqual(["", "", false]);
    expect(closets.leave("first", now)).toBe(false);
  });

  test("has it for themself, and nobody gets into it right after them", () => {
    use("first");
    use("second");
    expect(second.closet).toBe("");
    pass(DOING_MS.hides);
    use("second");
    expect(second.closet).toBe("");
    closets.leave("first", now);
    pass(DOING_MS.leaves);
    use("second");
    pass(CLOSET.rests - 1);
    use("second");
    expect(second.closet).toBe("");
    pass(1);
    use("second");
    expect(second.closet).toBe(closet.id);
  });

  test("does not get in if something comes in between, and stays in if that comes later", () => {
    use("first");
    pass(DOING_MS.hides - 100);
    doings.stop("first");
    closets.stop("first");
    pass(200);
    expect([first.hidden, first.closet]).toEqual([false, ""]);
    hide("first");
    closets.stop("first");
    expect([first.hidden, first.closet]).toEqual([true, closet.id]);
  });

  test("has to stand in front of it, on their feet, and with their hands free", () => {
    for (const wrong of [undefined, null, 3, "nowhere", other.id]) closets.use("first", wrong, now);
    expect(first.closet).toBe("");
    for (const change of [{ stun: 1 }, { searching: "lobby" }, { life: "dead" }] as const) {
      const before = { stun: first.stun, searching: first.searching, life: first.life };
      Object.assign(first, change);
      use("first");
      expect(first.closet).toBe("");
      Object.assign(first, before);
    }
    use("first");
    expect(first.closet).toBe(closet.id);
  });

  test("is given away by its creaking once they have been in there for long, until they come out", () => {
    hide("first");
    pass(CLOSET.creaks - 1);
    expect(creaked).toEqual([]);
    pass(1);
    expect(creaked).toEqual([closet.id]);
    pass(CLOSET.again);
    expect(creaked).toEqual([closet.id, closet.id]);
    closets.leave("first", now);
    pass(CLOSET.again);
    expect(creaked).toHaveLength(2);
  });

  test("is outside again for the next match", () => {
    hide("first");
    closets.reset();
    expect([first.hidden, first.closet]).toEqual([false, ""]);
    second.closet = "";
    use("second");
    expect(second.closet).toBe(closet.id);
  });
});

describe("the ghost at a closet", () => {
  test("needs a moment to open it, and pulls out whoever is in there", () => {
    hide("first");
    // Nobody stands exactly where they should.
    ghost.x += 0.06;
    ghost.yaw = (closet.turn * Math.PI) / 180;
    use("ghost");
    expect([ghost.closet, ghost.doing]).toEqual([closet.id, "opens"]);
    pass(DOING_MS.opens - 1);
    expect([first.hidden, first.health]).toEqual([true, FULL_HEALTH.survivor]);
    pass(1);
    expect([first.hidden, first.closet, ghost.closet, ghost.doing]).toEqual([false, "", "", ""]);
    expect(first.health).toBe(FULL_HEALTH.survivor - CLOSET.damage);
    expect([first.stun, ghost.slow]).toEqual([expect.closeTo(CLOSET.stuns), expect.closeTo(ATTACK.slowAfterHit)]);
    // It steps straight back, because a wall is behind them, and it cannot strike at once.
    const steps = Math.hypot(ghost.vx, ghost.vz);
    expect(steps).toBeGreaterThan(0);
    expect((ghost.vx * Math.sin(ghost.yaw) + ghost.vz * Math.cos(ghost.yaw)) / steps).toBeCloseTo(1);
    fights.attack("ghost", 0, now);
    // There was no blow, and nothing to wipe off.
    expect([ghost.blows, ghost.wipes]).toEqual([0, false]);
    pass(ATTACK.pause);
    fights.attack("ghost", 0, now);
    expect(ghost.blows).toBe(1);
  });

  test("does not open it with a blade that it still wipes", () => {
    hide("first");
    ghost.wipes = true;
    use("ghost");
    expect([ghost.closet, ghost.doing]).toEqual(["", ""]);
  });

  test("kills whoever cannot take any more", () => {
    first.health = CLOSET.damage;
    hide("first");
    use("ghost");
    pass(DOING_MS.opens);
    expect([first.life, ghost.victim]).toEqual(["dead", "first"]);
    pass(KILL.ms + 50);
    expect(ghost.victim).toBe("");
  });

  test("finds nobody in an empty one, or in another one", () => {
    hide("first");
    Object.assign(ghost, placeAtCloset(other));
    use("ghost", other.id);
    pass(DOING_MS.opens);
    expect([first.hidden, ghost.closet, ghost.slow]).toEqual([true, "", 0]);
    // Nobody can get into one while the ghost stands at it.
    Object.assign(second, placeAtCloset(other));
    use("ghost", other.id);
    use("second", other.id);
    expect(second.closet).toBe("");
  });

  test("lets go of it when somebody stuns it", () => {
    hide("first");
    use("ghost");
    fights.stun("ghost", 1, now);
    pass(DOING_MS.opens);
    expect([first.hidden, ghost.closet, ghost.doing]).toEqual([true, "", ""]);
  });
});
