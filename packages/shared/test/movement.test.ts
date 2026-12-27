import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { SERVER_TICK_RATE } from "../src";
import {
  EMPTY_ROOM,
  type MoveCommand,
  type MoveState,
  MovementWorld,
  PLAYER_RADIUS,
  RUN_SPEED,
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
  const state = { x: 0, y: 0, z: 0, vy: 0, grounded: false, ...from };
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
  ])("moves at the configured speed when run is %p", (run, speed) => {
    expect(simulate({ moveX: 127, moveZ: 0, run }, 1).x).toBeCloseTo(speed, 1);
  });

  test("diagonal movement is not faster", () => {
    const state = simulate({ moveX: 127, moveZ: 127, run: false }, 1);
    expect(Math.hypot(state.x, state.z)).toBeCloseTo(WALK_SPEED, 1);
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
    const state: MoveState = { x: 0, y: 0, z: 0, vy: 0, grounded: true };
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
      world.step(state, command, dt);
      const nearWall = Math.max(Math.abs(before.x), Math.abs(before.z)) > 11;
      const moved = Math.hypot(state.x - before.x, state.z - before.z);
      if (!nearWall && moved < RUN_SPEED * dt * 0.9) slowSteps++;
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
    const a = { x: 0, y: 0, z: 0, vy: 0, grounded: false };
    const b = { x: 0.1, y: 0, z: 0.1, vy: 0, grounded: false };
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
});
