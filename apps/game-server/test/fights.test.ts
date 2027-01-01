import { ATTACK, CABLES, FRIGHT, FULL_HEALTH, GHOST_FALLS_MS, KILL, MOST_ATTACK_DELAY_MS, SIGHT, STUN_REST_MS, WEAPONS } from "@night-shift/shared";
import { throwSpeed } from "@night-shift/shared/movement";
import { FireState, isBusy, MatchState, PlayerState, RackState } from "@night-shift/shared/net";
import { beforeEach, describe, expect, test } from "vitest";
import { Fights } from "../src/rooms/fights";

let state: MatchState;
let fights: Fights;
let now: number;
let isOpen: boolean;
let isVisible: boolean;
let interrupted: string[];
let buried: string[];
let earned: string[];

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

/** One blow from beginning to end, and the pause after it, until its blade is clean again. */
function strike(): void {
  fights.attack("ghost", 0, now);
  pass(ATTACK.pause + 40);
  while (ghost.wipes) pass(1);
}

/** The last blow, until it hits. */
function strikeDead(): void {
  near.health = ATTACK.damage;
  fights.attack("ghost", 0, now);
  while (near.life === "up") pass(1);
}

let ghost: PlayerState;
let near: PlayerState;

beforeEach(() => {
  state = new MatchState();
  state.phase = "playing";
  [now, isOpen, isVisible, interrupted, buried, earned] = [1000, true, true, [], [], []];
  fights = new Fights(state, { isOpen: () => isOpen, isVisible: () => isVisible, interrupt: (id) => interrupted.push(id), bury: (id) => buried.push(id), earn: (id, deed) => earned.push(`${id} ${deed}`) });
  ghost = add("ghost", { role: "ghost" });
  near = add("near", { z: -1.5 });
});

describe("somebody sees the ghost", () => {
  test("where it was on their screen, of which only a small delay is believed", () => {
    pass(1000, () => void (ghost.x += 0.1));
    const { x } = ghost;
    expect(fights.ghostSeen(0, now)!.x).toBeCloseTo(x);
    expect(fights.ghostSeen(99, now)!.x).toBeCloseTo(x - 0.3);
    for (const delay of [5000, Number.MAX_VALUE]) expect(fights.ghostSeen(delay, now)!.x).toBeCloseTo(x - (MOST_ATTACK_DELAY_MS / 33) * 0.1);
    for (const nonsense of [undefined, "99", Number.NaN, -400]) expect(fights.ghostSeen(nonsense, now)!.x).toBeCloseTo(x);
  });

  test("but not while it is under the floor, or once it is defeated", () => {
    pass(100);
    state.screen = "lobby";
    expect(fights.ghostSeen(0, now)).toBeUndefined();
    state.emerges = true;
    expect(fights.ghostSeen(0, now)).toBeDefined();
    ghost.health = 0;
    expect(fights.ghostSeen(0, now)).toBeUndefined();
  });
});

describe("the ghost sees somebody", () => {
  test("who is where it looks, and not behind a wall, too far away or dead", () => {
    Object.assign(near, { x: 0, z: -SIGHT.far + 1 });
    expect(fights.seenBy(ghost, 0)).toEqual([near]);
    // Its body may be turned to another side.
    expect(fights.seenBy(ghost, Math.PI / 2)).toEqual([]);
    isVisible = false;
    expect(fights.seenBy(ghost, 0)).toEqual([]);
    isVisible = true;
    near.z = -SIGHT.far - 1;
    expect(fights.seenBy(ghost, 0)).toEqual([]);
    near.z = 1;
    expect(fights.seenBy(ghost, 0)).toEqual([near]);
    near.life = "dead";
    expect(fights.seenBy(ghost, 0)).toEqual([]);
  });

  test("but not on its way to a screen, or before the match", () => {
    state.screen = "lobby";
    expect(fights.seenBy(ghost, 0)).toEqual([]);
    state.screen = "";
    state.phase = "waiting";
    expect(fights.seenBy(ghost, 0)).toEqual([]);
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

  test("gives whoever survives it breath and speed to get away, even if they had none left", () => {
    Object.assign(near, { stamina: 0, slow: 1.5 });
    fights.attack("ghost", 0, now);
    pass(ATTACK.hits + 40);
    expect([near.stamina, near.haste, near.slow]).toEqual([expect.closeTo(FRIGHT.stamina), FRIGHT.hastens, 0]);
    near.stamina = 0.9;
    pass(ATTACK.wipes + ATTACK.pause);
    fights.attack("ghost", 0, now);
    pass(ATTACK.hits + 40);
    expect(near.stamina).toBe(1);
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
      fights = new Fights(state, { isOpen: () => true, isVisible: () => true, interrupt: () => {}, bury: () => {}, earn: () => {} });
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
    fights = new Fights(state, { isOpen: () => true, isVisible: () => true, interrupt: () => {}, bury: () => {}, earn: () => {} });
    Object.assign(near, { z: -1.5, health: 100 });
    pass(200);
    near.z = -9;
    pass(MOST_ATTACK_DELAY_MS);
    fights.attack("ghost", 60_000, now);
    pass(600);
    expect(near.health).toBe(100);
  });
});

describe("the blade", () => {
  const isWiped = () => {
    let ms = 0;
    for (; ghost.wipes; ms += 33) pass(1);
    return ms;
  };

  test("is wiped after a blow that hits, and the ghost cannot strike meanwhile", () => {
    fights.attack("ghost", 0, now);
    pass(ATTACK.hits - 60);
    expect(ghost.wipes).toBe(false);
    pass(66);
    expect(ghost.wipes).toBe(true);
    pass(ATTACK.pause);
    fights.attack("ghost", 0, now);
    expect([ghost.blows, near.health]).toEqual([1, 75]);
    const left = isWiped();
    expect(ATTACK.pause + left).toBeGreaterThan(ATTACK.wipes - 70);
    expect(ATTACK.pause + left).toBeLessThan(ATTACK.wipes + 70);
    fights.attack("ghost", 0, now);
    expect(ghost.blows).toBe(2);
  });

  test("is not wiped after a miss, or when the ghost kills somebody", () => {
    near.z = -9;
    fights.attack("ghost", 0, now);
    pass(ATTACK.hits + 40);
    expect([ghost.slow, ghost.wipes]).toEqual([ATTACK.slowAfterMiss, false]);
    pass(ATTACK.pause);
    Object.assign(near, { z: -1.5, health: ATTACK.damage });
    pass(ATTACK.pause);
    fights.attack("ghost", 0, now);
    pass(ATTACK.hits + 40);
    expect([ghost.victim, ghost.wipes]).toEqual(["near", false]);
  });

  test("is let sink when the ghost is stunned, but not when it is only hurt", () => {
    fights.attack("ghost", 0, now);
    pass(ATTACK.hits + 40);
    fights.hurtGhost(40, 0, now);
    expect(ghost.wipes).toBe(true);
    fights.hurtGhost(40, 2, now);
    expect([ghost.stun, ghost.wipes]).toEqual([2, false]);
  });
});

describe("the ghost without health", () => {
  const beat = () => {
    ghost.health = 1;
    fights.hurtGhost(500, 3, now);
  };

  test("falls, and can do nothing any more, and nothing happens to it", () => {
    fights.attack("ghost", 0, now);
    pass(ATTACK.hits - 60);
    beat();
    expect([ghost.health, ghost.stun, ghost.life, fights.isBeaten, fights.hasFallen(now)]).toEqual([0, 0, "up", true, false]);
    // The blow that was on its way does not hit any more.
    pass(ATTACK.pause);
    fights.attack("ghost", 0, now);
    expect([near.health, ghost.blows, ghost.wipes]).toEqual([100, 1, false]);
    expect(fights.strike("near", WEAPONS.mouse, Math.PI, 0, now)).toBe(false);
    pass(GHOST_FALLS_MS - ATTACK.pause);
    expect(fights.hasFallen(now)).toBe(true);
    fights.reset();
    expect([fights.isBeaten, ghost.health]).toEqual([false, FULL_HEALTH.ghost]);
  });

  test("leaves whom it kills dead, with what they had, and nobody gets out of the building meanwhile", () => {
    const flees = add("flees", { x: 5, doing: "escapes" });
    strikeDead();
    pass(500);
    expect([ghost.victim, buried]).toEqual(["near", []]);
    beat();
    expect([ghost.victim, near.life, buried]).toEqual(["", "dead", ["near"]]);
    expect(interrupted).toContain("flees");
    expect(flees.life).toBe("up");
    pass(KILL.ms);
    expect(buried).toEqual(["near"]);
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

  test("miss whoever is behind a wall, dead or out of reach", () => {
    // Nothing is known about anybody before the first tick.
    expect(throwAt()).toBeUndefined();
    pass(100);
    isOpen = false;
    expect(throwAt()).toBeUndefined();
    isOpen = true;
    near.life = "dead";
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
    expect(lost).toEqual([1, 2, 10, 20, 20]);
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

describe("the last blow", () => {
  /** From the blow to the last stab. */
  const STABBED = KILL.takes + KILL.hits;

  test("is the fourth, and kills at once", () => {
    for (const health of [75, 50, 25]) {
      strike();
      expect([near.health, near.life, ghost.victim]).toEqual([health, "up", ""]);
    }
    fights.attack("ghost", 0, now);
    pass(ATTACK.hits + 40);
    expect([near.health, near.life, ghost.victim, ghost.wipes]).toEqual([0, "dead", "near", false]);
    expect(earned).toEqual([...Array(4).fill("ghost blows"), "ghost kills"]);
  });

  test("has them right in front of the ghost, which is busy until the end, and leaves everything there with the last stab", () => {
    strikeDead();
    // They look at each other, and one is pulled to the other.
    expect(Math.abs(near.yaw)).toBeCloseTo(Math.PI);
    expect(near.vz).toBeCloseTo(throwSpeed(1.5 - KILL.far));
    expect(isBusy(ghost)).toBe(true);
    near.z = -KILL.far;
    pass(STABBED - 60);
    fights.attack("ghost", 0, now);
    expect([buried, ghost.victim, ghost.blows]).toEqual([[], "near", 1]);
    pass(60);
    expect([buried, ghost.victim]).toEqual([["near"], "near"]);
    pass(KILL.ms - STABBED - 60);
    expect(ghost.victim).toBe("near");
    pass(60);
    expect([ghost.victim, buried, isBusy(ghost)]).toEqual(["", ["near"], false]);
    fights.attack("ghost", 0, now);
    expect(ghost.blows).toBe(2);
  });

  test("is not stopped by anything that stuns, which works again afterwards", () => {
    strikeDead();
    pass(300);
    fights.hurtGhost(40, 2, now);
    expect([ghost.stun, ghost.victim]).toEqual([0, "near"]);
    expect(ghost.health).toBeLessThan(FULL_HEALTH.ghost);
    pass(KILL.ms);
    expect(buried).toEqual(["near"]);
    fights.hurtGhost(40, 2, now);
    expect(ghost.stun).toBe(2);
  });

  test("steps back from somebody who is too close", () => {
    near.z = -0.2;
    strikeDead();
    expect(near.vz).toBeCloseTo(0);
    expect(Math.hypot(ghost.vx, ghost.vz)).toBeCloseTo(throwSpeed(KILL.far - 0.2));
  });

  test("gets them in front of the ghost even if they had run on, but not through a wall", () => {
    strikeDead();
    near.z = -2.6;
    pass(KILL.takes + 40);
    expect([near.x, near.z]).toEqual([expect.closeTo(0), expect.closeTo(-KILL.far)]);
    fights.reset();
    [near.z, ghost.z] = [-1.5, 0];
    pass(ATTACK.pause);
    strikeDead();
    near.z = -2.6;
    isOpen = false;
    pass(KILL.takes + 40);
    expect(near.z).toBe(-2.6);
    pass(KILL.ms);
    expect([buried, ghost.victim]).toEqual([["near"], ""]);
  });

  test("leaves everything at once when there is nothing to see, because the ghost is under the floor or gone", () => {
    near.health = ATTACK.damage;
    fights.attack("ghost", 0, now);
    state.screen = "lobby";
    pass(ATTACK.hits + 40);
    expect([near.life, ghost.victim, buried]).toEqual(["dead", "", ["near"]]);
    fights.reset();
    state.screen = "";
    pass(ATTACK.pause);
    strikeDead();
    fights.forget("ghost");
    expect([near.life, ghost.victim, buried]).toEqual(["dead", "", ["near", "near"]]);
  });

  test("lets go of what the ghost has begun since then", () => {
    near.health = ATTACK.damage;
    fights.attack("ghost", 0, now);
    ghost.doing = "opens";
    fights = Object.assign(fights, { around: { ...fights["around"], interrupt: (id: string) => id === "ghost" && (ghost.doing = "") } });
    pass(ATTACK.hits + 40);
    expect([ghost.doing, ghost.victim]).toEqual(["", "near"]);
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
