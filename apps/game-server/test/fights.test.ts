import { ATTACK, BLEED_OUT_MS, CABLES, FULL_HEALTH, MOST_ATTACK_DELAY_MS, REVIVE, SIGHT, STUN_REST_MS, WEAPONS } from "@night-shift/shared";
import { FireState, MatchState, PlayerState, RackState } from "@night-shift/shared/net";
import { beforeEach, describe, expect, test } from "vitest";
import { Fights } from "../src/rooms/fights";

let state: MatchState;
let fights: Fights;
let now: number;
let isOpen: boolean;
let isVisible: boolean;
let interrupted: string[];
let buried: string[];

function add(id: string, change: Partial<PlayerState>): PlayerState {
  const player = Object.assign(new PlayerState(), change);
  player.health = FULL_HEALTH[player.role];
  state.players.set(id, player);
  return state.players.get(id)!;
}

/** Lets time go by, tick by tick. `move` is called before each of them. */
function pass(ms: number, move: () => void = () => {}): void {
  for (const end = now + ms; now < end; ) {
    now += 33;
    move();
    fights.update(now);
  }
}

/** One blow from beginning to end, and the pause after it. */
function strike(): void {
  fights.attack("ghost", 0, now);
  pass(ATTACK.pause + 40);
}

/** Blows until somebody lies on the floor. */
function strikeDown(): void {
  for (let left = 4; left > 0; left--) strike();
}

let ghost: PlayerState;
let near: PlayerState;

beforeEach(() => {
  state = new MatchState();
  state.phase = "playing";
  [now, isOpen, isVisible, interrupted, buried] = [1000, true, true, [], []];
  fights = new Fights(state, { isOpen: () => isOpen, isVisible: () => isVisible, interrupt: (id) => interrupted.push(id), bury: (id) => buried.push(id) });
  ghost = add("ghost", { role: "ghost" });
  near = add("near", { z: -1.5 });
});

describe("the ghost sees somebody", () => {
  test("who is where it looks, and not behind a wall, too far away or on the floor", () => {
    Object.assign(near, { x: 0, z: -SIGHT.far + 1 });
    expect(fights.sees(ghost, 0)).toBe(true);
    // Its body may be turned to another side.
    expect(fights.sees(ghost, Math.PI / 2)).toBe(false);
    isVisible = false;
    expect(fights.sees(ghost, 0)).toBe(false);
    isVisible = true;
    near.z = -SIGHT.far - 1;
    expect(fights.sees(ghost, 0)).toBe(false);
    near.z = 1;
    expect(fights.sees(ghost, 0)).toBe(true);
    near.life = "down";
    expect(fights.sees(ghost, 0)).toBe(false);
  });

  test("but not on its way to a screen, or before the match", () => {
    state.screen = "lobby";
    expect(fights.sees(ghost, 0)).toBe(false);
    state.screen = "";
    state.phase = "waiting";
    expect(fights.sees(ghost, 0)).toBe(false);
  });
});

describe("a blow", () => {
  test("hurts whoever is in front of the ghost, at the moment when the blade is down", () => {
    fights.attack("ghost", 0, now);
    expect(ghost.blows).toBe(1);
    pass(ATTACK.hits - 60);
    expect(near.health).toBe(100);
    pass(100);
    expect(near.health).toBe(100 - ATTACK.damage);
    expect(interrupted).toEqual(["near"]);
    expect(ghost.slow).toBe(ATTACK.slowAfterHit);
  });

  test("only hurts the nearest one, and nobody behind a wall", () => {
    const nearer = add("nearer", { z: -1 });
    strike();
    expect([near.health, nearer.health]).toEqual([100, 75]);
    isOpen = false;
    strike();
    expect([near.health, nearer.health]).toEqual([100, 75]);
    expect(ghost.slow).toBe(ATTACK.slowAfterMiss);
  });

  test("has a pause, however often the key is pressed", () => {
    pass(ATTACK.pause * 0.9, () => fights.attack("ghost", 0, now));
    expect(near.health).toBe(75);
    expect(ghost.blows).toBe(1);
  });

  test("comes from the ghost only, and only during a match", () => {
    fights.attack("near", 0, now);
    state.phase = "waiting";
    fights.attack("ghost", 0, now);
    pass(1000);
    expect([ghost.health, near.health, ghost.blows, near.blows]).toEqual([300, 100, 0, 0]);
  });

  test("is judged by where the victim was on the late screen of the ghost, up to a limit", () => {
    // Runs away at 5 m/s, and is out of reach 0.1 s before the blade is down.
    const flee = (delay: unknown) => {
      Object.assign(near, { z: -1.5, health: 100, life: "up" });
      fights = new Fights(state, { isOpen: () => true, isVisible: () => true, interrupt: () => {}, bury: () => {} });
      pass(400);
      const begin = now;
      fights.attack("ghost", delay, now);
      pass(ATTACK.hits + 40, () => (near.z = Math.min(-1.5, -2 - ((now - begin - ATTACK.hits + 100) / 1000) * 5)));
      return near.health;
    };
    expect(flee(0)).toBe(100);
    expect(flee(200)).toBe(75);
    for (const nonsense of ["200", Number.NaN, -500, null, undefined]) expect(flee(nonsense)).toBe(100);
    // Whoever left long ago is not hit, whatever a page says.
    fights = new Fights(state, { isOpen: () => true, isVisible: () => true, interrupt: () => {}, bury: () => {} });
    Object.assign(near, { z: -1.5, health: 100 });
    pass(200);
    near.z = -9;
    pass(MOST_ATTACK_DELAY_MS);
    fights.attack("ghost", 60_000, now);
    pass(600);
    expect(near.health).toBe(100);
  });
});

describe("the cables", () => {
  const throwAt = (delay: unknown = 0) => fights.catch(ghost, 0, delay, now)?.id;

  test("pull the first one on their way to the ghost, who then lets go of everything", () => {
    Object.assign(near, { x: 0.3, z: -8 });
    const nearer = add("nearer", { z: -6 });
    pass(100);
    expect(fights.catch(ghost, 0, 0, now)).toEqual({ id: "nearer", at: { x: 0, y: 0, z: -6 } });
    expect(nearer.vz).toBeGreaterThan(5);
    expect(nearer.vx).toBeCloseTo(0);
    expect([nearer.stun, nearer.slow]).toEqual([CABLES.holds, CABLES.holds + CABLES.slow]);
    expect(interrupted).toEqual(["nearer"]);
    expect([near.vz, near.stun, nearer.health]).toEqual([0, 0, 100]);
  });

  test("hold somebody who is close without pulling them any closer", () => {
    pass(100);
    expect(throwAt()).toBe("near");
    expect([near.vx, near.vz].map(Math.abs)).toEqual([0, 0]);
    expect(near.stun).toBe(CABLES.holds);
  });

  test("miss whoever is behind a wall, on the floor or out of reach", () => {
    // Nothing is known about anybody before the first tick.
    expect(throwAt()).toBeUndefined();
    pass(100);
    isOpen = false;
    expect(throwAt()).toBeUndefined();
    isOpen = true;
    near.life = "down";
    expect(throwAt()).toBeUndefined();
    Object.assign(near, { life: "up", z: -CABLES.reach - 1 });
    pass(400);
    expect(throwAt()).toBeUndefined();
  });

  test("are judged by what the late screen of the ghost has shown", () => {
    pass(400);
    near.x = 3;
    pass(100);
    expect(throwAt(0)).toBeUndefined();
    expect(throwAt("late")).toBeUndefined();
    expect(throwAt(150)).toBe("near");
  });
});

describe("a survivor who strikes at the ghost", () => {
  const { keyboard, mouse } = WEAPONS;
  /** Straight ahead, which is towards -z. The ghost is behind `near`, so it has to go to the other side. */
  const throwAt = (weapon = mouse, delay: unknown = 0) => fights.strike("near", weapon, 0, delay, now);
  const run = (count: number) => {
    for (let i = 0; i < count; i++) state.racks.set(`rack ${i}`, Object.assign(new RackState(), { needs: "nothing" }));
  };
  beforeEach(() => {
    ghost.z = near.z - 1.5;
    pass(100);
  });

  test("hurts it more, the more servers run", () => {
    const lost = [0, 1, 1, 1, 1].map((more) => {
      run(state.racks.size + more);
      const { health } = ghost;
      expect(throwAt()).toBe(true);
      return health - ghost.health;
    });
    expect(lost).toEqual([1, 4, 20, 40, 40]);
    expect(near.health).toBe(FULL_HEALTH.survivor);
  });

  test("holds it with a keyboard, however few servers run, but not again at once", () => {
    throwAt(keyboard);
    expect([ghost.stun, ghost.health]).toEqual([keyboard.stuns, 299]);
    ghost.stun = 0;
    throwAt(keyboard);
    expect([ghost.stun, ghost.health]).toEqual([0, 298]);
  });

  test("misses behind a wall, when it is out of reach, on its way to a screen, or before the match", () => {
    isOpen = false;
    expect(throwAt()).toBe(false);
    isOpen = true;
    state.screen = "lobby";
    expect(throwAt()).toBe(false);
    state.screen = "";
    state.phase = "waiting";
    expect(throwAt()).toBe(false);
    state.phase = "playing";
    ghost.z = near.z - mouse.reach - 0.5;
    pass(500);
    expect(throwAt()).toBe(false);
    expect(fights.strike("stranger", mouse, 0, 0, now)).toBe(false);
    expect(ghost.health).toBe(FULL_HEALTH.ghost);
  });

  test("is judged by where the ghost was on their late screen", () => {
    pass(400);
    ghost.x = 5;
    pass(100);
    expect(throwAt(mouse, 0)).toBe(false);
    expect(throwAt(mouse, 150)).toBe(true);
  });

  test("never brings its health below nothing", () => {
    ghost.health = 1;
    run(4);
    throwAt();
    expect(ghost.health).toBe(0);
  });
});

test("the ghost reaches nobody behind a fire, and survivors reach through it", () => {
  state.fires.set("fire", Object.assign(new FireState(), { z: -0.7, half: 2 }));
  strike();
  expect(near.health).toBe(100);
  expect(fights.catch(ghost, 0, 0, now)).toBeUndefined();
  expect(fights.strike("near", WEAPONS.mouse, Math.PI, 0, now)).toBe(true);
  state.fires.clear();
  strike();
  expect(near.health).toBe(75);
});

describe("somebody without health", () => {
  test("goes down after four blows, is not hit any more, and dies when nobody helps", () => {
    for (const health of [75, 50, 25]) {
      strike();
      expect([near.health, near.life]).toEqual([health, "up"]);
    }
    strike();
    expect([near.health, near.life]).toEqual([0, "down"]);
    strike();
    expect([near.life, buried]).toEqual(["down", []]);
    pass(BLEED_OUT_MS);
    expect([near.life, buried]).toEqual(["dead", ["near"]]);
  });

  test("gets up again when somebody helps for long enough", () => {
    const helper = add("helper", { x: 1, z: -1.5 });
    strikeDown();
    fights.help("helper", "near");
    expect(helper.helping).toBe("near");
    pass(REVIVE.ms / 2);
    expect(near.helped).toBeGreaterThan(45);
    expect(near.life).toBe("down");
    pass(REVIVE.ms / 2 + 40);
    expect([near.life, near.health, near.helped, helper.helping]).toEqual(["up", REVIVE.health, 0, ""]);
  });

  test("does not bleed while somebody helps, and goes on when they stop", () => {
    add("helper", { x: 1, z: -1.5 });
    strikeDown();
    pass(BLEED_OUT_MS - 3000);
    fights.help("helper", "near");
    pass(4000);
    expect(near.life).toBe("down");
    fights.stopHelp("helper");
    expect(near.helped).toBe(0);
    pass(4000);
    expect(near.life).toBe("dead");
    fights.help("helper", "near");
    expect(state.players.get("helper")!.helping).toBe("");
  });

  test("is only helped by one survivor who is near and on their feet", () => {
    const [far, helper] = [add("far", { x: 5 }), add("helper", { x: 1, z: -1.5 })];
    fights.help("helper", "near");
    expect(helper.helping).toBe("");
    strikeDown();
    for (const id of ["far", "ghost", "near"]) fights.help(id, "near");
    for (const nonsense of [undefined, 7, {}, "nobody"]) fights.help("helper", nonsense);
    expect([far, ghost, near, helper].map(({ helping }) => helping)).toEqual(["", "", "", ""]);
    fights.help("helper", "near");
    far.x = 0.5;
    far.z = -1.5;
    fights.help("far", "near");
    expect([far.helping, helper.helping]).toEqual(["", "near"]);
  });

  test("is let go when the helper is hit", () => {
    const helper = add("helper", { x: 0.4, z: -1.2 });
    near.health = ATTACK.damage;
    helper.x = 3;
    strike();
    helper.x = 0.4;
    fights.help("helper", "near");
    expect(helper.helping).toBe("near");
    strike();
    expect([helper.health, helper.helping, near.helped]).toEqual([75, "", 0]);
  });
});

test("the ghost cannot be stunned again until it had time to recover", () => {
  expect(fights.stun("near", 2, now)).toBe(false);
  expect(fights.stun("ghost", 2, now)).toBe(true);
  expect(ghost.stun).toBe(2);
  fights.attack("ghost", 0, now);
  expect(ghost.blows).toBe(0);
  expect(fights.stun("ghost", 2, now + 2000 + STUN_REST_MS - 1)).toBe(false);
  expect(fights.stun("ghost", 2, now + 2000 + STUN_REST_MS)).toBe(true);
});

test("a stun stops a blow that is on its way", () => {
  fights.attack("ghost", 0, now);
  fights.stun("ghost", 1, now + 100);
  pass(1000);
  expect(near.health).toBe(100);
});
