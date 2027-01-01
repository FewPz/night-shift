import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { PERK, SERVER_TICK_RATE } from "../src";
import {
  EMPTY_ROOM,
  BREATHLESS_SECONDS,
  CHASED_REST,
  CROUCH_SPEED,
  FINALE_GAIT,
  type Gait,
  GHOST_GAIT,
  HASTE,
  LUNGS_GAIT,
  type MoveCommand,
  type MoveState,
  MovementWorld,
  PLAYER_RADIUS,
  REST_SECONDS,
  RESTED,
  RUN_SECONDS,
  RUN_SPEED,
  SEEK,
  SURVIVOR_GAIT,
  throwSpeed,
  WALK_SPEED,
} from "../src/movement";

const dt = 1 / SERVER_TICK_RATE;
const idle: MoveCommand = { moveX: 0, moveZ: 0, run: false };
let world: MovementWorld;

beforeAll(async () => {
  world = await MovementWorld.create(EMPTY_ROOM);
});
afterAll(() => world.dispose());

function simulate(command: MoveCommand, seconds: number, from: Partial<MoveState> = {}): MoveState {
  const state = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, grounded: false, ...RESTED, ...from };
  for (let i = 0; i < Math.round(seconds / dt); i++) world.step(state, command, dt);
  return state;
}

describe("MovementWorld", () => {
  test("stands still on the floor", () => {
    const state = simulate(idle, 2);
    expect(state.grounded).toBe(true);
    expect(state.y).toBeCloseTo(0, 1);
    expect(Math.hypot(state.x, state.z)).toBeLessThan(0.001);
  });

  test("falls and lands", () => {
    expect(simulate(idle, 0.2, { y: 3 }).grounded).toBe(false);
    const landed = simulate(idle, 2, { y: 3 });
    expect(landed.grounded).toBe(true);
    expect(landed.y).toBeCloseTo(0, 1);
  });

  test.each([
    [false, WALK_SPEED],
    [true, RUN_SPEED],
  ])("builds up to the configured speed when run is %p", (run, speed) => {
    const command = { moveX: 127, moveZ: 0, run };
    expect(simulate(command, 0.1).vx).toBeLessThan(speed * 0.7);
    const cruising = simulate(command, 1);
    expect(cruising.vx).toBeCloseTo(speed, 2);
    expect(simulate(command, 1, cruising).x - cruising.x).toBeCloseTo(speed, 1);
  });

  test("slides to a stop instead of freezing", () => {
    const running = simulate({ moveX: 127, moveZ: 0, run: true }, 1);
    const stopped = simulate(idle, 1, running);
    expect(stopped.vx).toBe(0);
    expect(stopped.x - running.x).toBeGreaterThan(0.2);
    expect(stopped.x - running.x).toBeLessThan(0.8);
  });

  test("running into a wall costs the speed towards it but not along it", () => {
    const state = simulate({ moveX: 127, moveZ: 40, run: true }, 3, { x: 9, z: -8 });
    expect(Math.abs(state.vx)).toBeLessThan(0.6);
    expect(state.vz).toBeGreaterThan(1);
  });

  test("players cannot walk through each other", () => {
    const standing = { x: 2, y: 0, z: 0 };
    const state = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, grounded: true, ...RESTED };
    for (let i = 0; i < 60; i++) world.step(state, { moveX: 127, moveZ: 0, run: true }, dt, [standing]);
    expect(state.x).toBeLessThan(2 - PLAYER_RADIUS * 2 + 0.15);
    expect(state.x).toBeGreaterThan(1);
  });

  test("overlapping players are pushed apart, but never into a wall", () => {
    const a = { x: 11.6, y: 0, z: 0, vx: 0, vy: 0, vz: 0, grounded: true, ...RESTED };
    const b = { x: 11.4, y: 0, z: 0, vx: 0, vy: 0, vz: 0, grounded: true, ...RESTED };
    for (let i = 0; i < 90; i++) {
      world.step(a, idle, dt, [b]);
      world.step(b, idle, dt, [a]);
    }
    expect(a.x - b.x).toBeGreaterThan(PLAYER_RADIUS * 2 - 0.02);
    expect(a.x).toBeLessThan(12 - PLAYER_RADIUS + 0.03);
  });

  test("diagonal movement is not faster", () => {
    const state = simulate({ moveX: 127, moveZ: 127, run: false }, 1);
    expect(Math.hypot(state.vx, state.vz)).toBeCloseTo(WALK_SPEED, 3);
  });

  test("cannot leave the room, even through a corner", () => {
    const state = simulate({ moveX: 127, moveZ: 127, run: true }, 10);
    expect(state.x).toBeLessThan(12 - PLAYER_RADIUS + 0.03);
    expect(state.z).toBeLessThan(12 - PLAYER_RADIUS + 0.03);
    expect(state.x).toBeGreaterThan(11);
  });

  test.each([7, 11, 99, 777, 12345])("a long random walk with seed %p stays valid", (start) => {
    let seed = start;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const state: MoveState = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, grounded: true, ...RESTED };
    let command = idle;
    let slowSteps = 0;
    let airborneSteps = 0;
    let lowest = Infinity;
    let highest = -Infinity;
    let farthest = 0;
    for (let i = 0; i < 20_000; i++) {
      if (i % 40 === 0) {
        const angle = random() * Math.PI * 2;
        command = {
          moveX: Math.round(Math.cos(angle) * 127),
          moveZ: Math.round(Math.sin(angle) * 127),
          run: true,
        };
      }
      const before = { ...state };
      world.step(state, command, dt, [], { ...SURVIVOR_GAIT, breath: Infinity });
      const nearWall = Math.max(Math.abs(before.x), Math.abs(before.z)) > 11;
      const moved = Math.hypot(state.x - before.x, state.z - before.z);
      // The first steps after a turn are spent changing direction.
      const settled = i % 40 >= 25;
      if (settled && !nearWall && moved < RUN_SPEED * dt * 0.9) slowSteps++;
      // Squeezing into a corner may pop the capsule up a few centimetres for a step.
      if (!nearWall && !state.grounded) airborneSteps++;
      lowest = Math.min(lowest, state.y);
      highest = Math.max(highest, state.y);
      farthest = Math.max(farthest, Math.abs(state.x), Math.abs(state.z));
    }
    expect(slowSteps).toBe(0);
    expect(airborneSteps).toBe(0);
    expect(lowest).toBeGreaterThan(-0.001);
    expect(highest).toBeLessThan(0.1);
    expect(farthest).toBeLessThan(12 - PLAYER_RADIUS + 0.03);
  });

  test("stepping one player does not disturb another", () => {
    const command: MoveCommand = { moveX: 90, moveZ: -127, run: true };
    const alone = simulate(command, 2);
    const a = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, grounded: false, ...RESTED };
    const b = { x: 0.1, y: 0, z: 0.1, vx: 0, vy: 0, vz: 0, grounded: false, ...RESTED };
    for (let i = 0; i < Math.round(2 / dt); i++) {
      world.step(a, command, dt);
      world.step(b, idle, dt);
    }
    expect(a).toEqual(alone);
  });

  test("raycast finds walls and ignores players", () => {
    const origin = { x: 0, y: 1, z: 0 };
    expect(world.raycast(origin, { x: 1, y: 0, z: 0 }, 50)).toBeCloseTo(12, 3);
    expect(world.raycast(origin, { x: 1, y: 0, z: 0 }, 5)).toBe(5);
  });

  test("somebody who runs gets tired, has to catch their breath, and can run again", () => {
    const run = { moveX: 0, moveZ: 127, run: true };
    // On the spot between two walls, as the room is too short to run for so long.
    const at = (seconds: number, from: MoveState) => {
      const state = { ...from };
      for (let i = 0; i < Math.round(seconds / dt); i++) {
        state.z = 0;
        world.step(state, run, dt);
      }
      return state;
    };
    const fresh = simulate(idle, 0.1);
    const late = at(RUN_SECONDS - 0.2, fresh);
    expect(late.vz).toBeCloseTo(RUN_SPEED, 2);
    const tired = at(0.8, late);
    expect(tired.vz).toBeCloseTo(WALK_SPEED, 2);
    expect(at(BREATHLESS_SECONDS, tired).vz).toBeGreaterThan(WALK_SPEED + 0.5);
    expect(simulate(idle, 10, tired).stamina).toBe(1);
  });

  test("whoever has lungs of iron runs for longer, and gets as tired in the end", () => {
    const seconds = (gait: Gait) => {
      const state = simulate(idle, 0.1);
      let steps = 0;
      for (; state.slow === 0 && steps < 60 / dt; steps++) {
        state.z = 0;
        world.step(state, { moveX: 0, moveZ: 127, run: true }, dt, [], gait);
      }
      expect([state.stamina, state.slow]).toEqual([0, BREATHLESS_SECONDS]);
      return steps * dt;
    };
    expect(seconds(SURVIVOR_GAIT)).toBeCloseTo(RUN_SECONDS, 0);
    expect(seconds(LUNGS_GAIT)).toBeCloseTo(PERK.lungs.runs, 0);
  });

  test("whoever crouches is slow, and does not run", () => {
    const state = simulate({ moveX: 127, moveZ: 0, run: true, crouch: true }, 1);
    expect(state.vx).toBeCloseTo(CROUCH_SPEED, 3);
    expect(state.stamina).toBe(1);
  });

  describe("blood seek", () => {
    let state: MoveState;
    const go = (seconds: number) => {
      for (let i = 0; i < Math.round(seconds / dt); i++) {
        state.x = 0;
        world.step(state, { moveX: 127, moveZ: 0, run: false }, dt, [], GHOST_GAIT);
      }
    };
    const FULL = SEEK.first + (SEEK.steps - 1) * SEEK.next;
    const faster = () => (state.vx - GHOST_GAIT.run) / SEEK.faster;
    beforeEach(() => {
      state = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, grounded: true, ...RESTED };
    });

    test("does not come from running, and the ghost never tires", () => {
      go(FULL);
      expect([state.seek, state.stamina]).toEqual([0, 1]);
      expect(state.vx).toBeCloseTo(GHOST_GAIT.run, 3);
    });

    test("makes the ghost faster step by step while it sees somebody", () => {
      state.sees = true;
      go(SEEK.first - 0.2);
      expect(faster()).toBeCloseTo(0, 2);
      go(0.4);
      for (let steps = 1; steps < SEEK.steps; steps++) {
        expect(faster()).toBeCloseTo(steps, 2);
        go(SEEK.next);
      }
      expect(faster()).toBeCloseTo(SEEK.steps, 2);
      go(FULL);
      expect(state.seek).toBe(1);
      expect(faster()).toBeCloseTo(SEEK.steps, 2);
    });

    test("only with all of it does the ghost catch up with somebody who runs", () => {
      const speed = (steps: number) => GHOST_GAIT.run + steps * SEEK.faster;
      expect(speed(0)).toBeGreaterThan(WALK_SPEED);
      expect(speed(SEEK.steps - 1)).toBeLessThan(RUN_SPEED + 1e-6);
      expect(speed(SEEK.steps)).toBeGreaterThan(RUN_SPEED);
    });

    test("stays for a while out of sight, and then goes step by step", () => {
      Object.assign(state, { sees: true, seek: 1 });
      go(1);
      state.sees = false;
      go(SEEK.lingers - 0.2);
      expect(state.seek).toBe(1);
      expect(faster()).toBeCloseTo(SEEK.steps, 2);
      go(0.4);
      for (let steps = SEEK.steps - 1; steps > 0; steps--) {
        expect(faster()).toBeCloseTo(steps, 2);
        go(SEEK.next);
      }
      expect(faster()).toBeCloseTo(0, 2);
      go(SEEK.first);
      expect(state.seek).toBe(0);
    });

    test("does not go when the ghost loses somebody for a moment only", () => {
      Object.assign(state, { sees: true, seek: 0.5 });
      go(dt);
      state.sees = false;
      go(SEEK.lingers - 1);
      state.sees = true;
      go(dt);
      state.sees = false;
      const { seek } = state;
      go(SEEK.lingers - 1);
      expect(state.seek).toBe(seek);
    });

    test("counts while something slows the ghost down as well", () => {
      Object.assign(state, { sees: true, seek: 1, slow: 1 });
      go(0.9);
      expect(state.vx).toBeCloseTo(GHOST_GAIT.walk + SEEK.steps * SEEK.faster, 3);
      go(0.5);
      expect(faster()).toBeCloseTo(SEEK.steps, 2);
    });
  });

  test("the ghost always runs, and survivors only when they want to", () => {
    const speed = (gait: Gait, run: boolean) => {
      const state: MoveState = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, grounded: true, ...RESTED };
      for (let i = 0; i < Math.round(1 / dt); i++) world.step(state, { moveX: 127, moveZ: 0, run }, dt, [], gait);
      return state.vx;
    };
    for (const gait of [GHOST_GAIT, FINALE_GAIT]) for (const run of [false, true]) expect(speed(gait, run)).toBeCloseTo(gait.run, 3);
    expect([false, true].map((run) => speed(SURVIVOR_GAIT, run))).toEqual([expect.closeTo(WALK_SPEED, 2), expect.closeTo(RUN_SPEED, 2)]);
  });

  test("survivors do not get any faster", () => {
    const state = simulate({ moveX: 0, moveZ: 127, run: true }, 2);
    expect(state.seek).toBe(0);
    expect(state.vz).toBeCloseTo(RUN_SPEED, 3);
  });

  test("coffee makes somebody faster, but only while they run and as long as it lasts", () => {
    const run = { moveX: 127, moveZ: 0, run: true };
    expect(simulate(run, 1, { haste: 2 }).vx).toBeCloseTo(RUN_SPEED * HASTE, 2);
    expect(simulate({ ...run, run: false }, 1, { haste: 2 }).vx).toBeCloseTo(WALK_SPEED, 2);
    const after = simulate(run, 2.5, { haste: 2, x: -5 });
    expect(after.haste).toBe(0);
    expect(after.vx).toBeCloseTo(RUN_SPEED, 3);
  });

  test("nobody gets tired while they are that fast, or out of breath, but they do afterwards", () => {
    const run = { moveX: 127, moveZ: 0, run: true };
    expect(simulate(run, 1.9, { haste: 2, stamina: 0.4, x: -5 }).stamina).toBe(0.4);
    const empty = simulate(run, 1.9, { haste: 2, stamina: 0, x: -5 });
    expect([empty.stamina, empty.slow]).toEqual([0, 0]);
    expect(empty.vx).toBeCloseTo(RUN_SPEED * HASTE, 2);
    expect(simulate(run, 3, { haste: 2, stamina: 0.4, x: -8 }).stamina).toBeCloseTo(0.4 - 1 / RUN_SECONDS, 1);
    // Whoever does not run gets their breath back as always.
    expect(simulate(idle, 1, { haste: 2, stamina: 0.4 }).stamina).toBeCloseTo(0.4 + 1 / REST_SECONDS, 1);
  });

  test("whom the ghost sees gets their breath back more slowly", () => {
    const rest = (chased: boolean) => simulate(idle, REST_SECONDS / 2, { stamina: 0, chased }).stamina;
    expect(rest(false)).toBeCloseTo(0.5, 1);
    expect(rest(true)).toBeCloseTo(0.5 / CHASED_REST, 1);
  });

  test("the ghost is ten percent faster in the finale", () => {
    expect(FINALE_GAIT.run).toBeCloseTo(GHOST_GAIT.run * 1.1, 5);
    expect(FINALE_GAIT.walk).toBeCloseTo(GHOST_GAIT.walk * 1.1, 5);
    expect(FINALE_GAIT.passesDoors).toBe(true);
  });

  test("a wall of fire stops somebody from both sides, but not beside it or on another floor", () => {
    const fire = { x: 0, y: 0, z: 0, alongX: 1, alongZ: 0, half: 1.5 };
    const goes = (from: Partial<MoveState>, moveZ: number, fires = [fire]) => {
      const state = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, grounded: true, ...RESTED, ...from };
      for (let i = 0; i < Math.round(1.5 / dt); i++) world.step(state, { moveX: 0, moveZ, run: true }, dt, [], FINALE_GAIT, fires);
      return state;
    };
    expect(goes({ z: -3 }, 127).z).toBeLessThan(-PLAYER_RADIUS);
    expect(goes({ z: 3 }, -127).z).toBeGreaterThan(PLAYER_RADIUS);
    expect(goes({ x: 2.5, z: -3 }, 127).z).toBeGreaterThan(2);
    expect(goes({ z: -3 }, 127, [{ ...fire, y: 4.8 }]).z).toBeGreaterThan(2);
    // Whoever stands in it when it starts is pushed out, to the side where they are.
    expect(goes({ z: 0.1 }, 0).z).toBeGreaterThan(PLAYER_RADIUS);
  });

  test("whoever is thrown slides as far as they should, whatever they press", () => {
    for (const command of [idle, { moveX: 0, moveZ: 127, run: true }]) {
      const state = simulate(command, 1, { vx: throwSpeed(3), stun: 1, grounded: true });
      expect(Math.abs(state.x - 3)).toBeLessThan(0.25);
      expect(Math.abs(state.z)).toBeLessThan(0.1);
    }
  });

  test("a stun holds somebody for as long as it lasts, and slowness only keeps them from running", () => {
    const run = { moveX: 127, moveZ: 0, run: true };
    expect(simulate(run, 0.9, { stun: 1 }).x).toBe(0);
    expect(simulate(run, 2, { stun: 1 }).x).toBeGreaterThan(2);
    expect(simulate(run, 0.9, { slow: 1 }).vx).toBeCloseTo(WALK_SPEED, 3);
    expect(simulate(run, 2, { slow: 1 }).vx).toBeCloseTo(RUN_SPEED, 3);
  });
});
