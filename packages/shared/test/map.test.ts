import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { SERVER_TICK_RATE } from "../src";
import { FIXTURES, IT_BUILDING, isDoor, type MapRoom, type Point3, roomAt, toVec3 } from "../src/map";
import { type MoveState, MovementWorld, RUN_SPEED, type Vec3 } from "../src/movement";

const { data, layout } = IT_BUILDING;
const doors = data.walls.flatMap((wall) =>
  (wall.open ?? []).filter(isDoor).map(({ id, at, w, up = 0 }) => {
    const alongX = wall.from[1] === wall.to[1];
    return { id, x: alongX ? at : wall.from[0], z: alongX ? wall.from[1] : at, y: wall.y + up, w };
  }),
);
const dt = 1 / SERVER_TICK_RATE;
/** Distance between the points where the tests check if a player can stand. */
const GRID = 0.25;
const SEARCH_HEIGHT = 0.6;
let world: MovementWorld;
/** Every place that can be walked to from the lobby, as "column,row,height". */
let reachable: Map<string, Vec3>;

const keyOf = ({ x, y, z }: Vec3) =>
  `${Math.round(x / GRID)},${Math.round(z / GRID)},${Math.round(y / 0.5)}`;

/** The nearest floor under a spot slightly above `y`, if a player fits there. */
function stand(x: number, y: number, z: number): Vec3 | null {
  const drop = world.raycast({ x, y: y + SEARCH_HEIGHT, z }, { x: 0, y: -1, z: 0 }, 1.2);
  if (drop >= 1.2 || drop === 0) return null;
  // Slightly raised, because on a slope the round foot stands above the point under its centre.
  const feet = { x, y: y + SEARCH_HEIGHT - drop, z };
  return world.isClear({ ...feet, y: feet.y + 0.04 }) ? feet : null;
}

/** One grid cell, or two: a player's round foot cannot rest right in front of a step. */
const SIDES = [GRID, GRID * 2].flatMap((d) => [[d, 0], [-d, 0], [0, d], [0, -d]] as const);

/** Walks the grid from a start point, never up a step that a player could not take. */
function explore(start: Vec3): Map<string, Vec3> {
  const first = stand(Math.round(start.x / GRID) * GRID, start.y, Math.round(start.z / GRID) * GRID);
  if (!first) throw new Error(`Nobody can stand at ${JSON.stringify(start)}`);
  const found = new Map([[keyOf(first), first]]);
  const queue = [first];
  for (let point = queue.pop(); point; point = queue.pop()) {
    for (const [dx, dz] of SIDES) {
      const next = stand(point.x + dx, point.y, point.z + dz);
      if (!next || Math.abs(next.y - point.y) > 0.32 || found.has(keyOf(next))) continue;
      found.set(keyOf(next), next);
      queue.push(next);
    }
  }
  return found;
}

/** Whether someone at `start` can leave a room over the grid that was already explored. */
function canLeave(room: MapRoom, start: Vec3, blocked: (point: Vec3) => boolean): boolean {
  const seen = new Set([keyOf(start)]);
  const queue = [start];
  for (let point = queue.pop(); point; point = queue.pop()) {
    if (roomAt(data, point) !== room) return true;
    for (const [dx, dz] of SIDES) {
      for (const dy of [0, 0.5, -0.5]) {
        const key = keyOf({ x: point.x + dx, y: point.y + dy, z: point.z + dz });
        const next = reachable.get(key);
        if (!next || Math.abs(next.y - point.y) > 0.32 || seen.has(key) || blocked(next)) continue;
        seen.add(key);
        queue.push(next);
      }
    }
  }
  return false;
}

function isInside(outline: readonly (readonly [number, number])[], x: number, z: number): boolean {
  let inside = false;
  outline.forEach(([ax, az], i) => {
    const [bx, bz] = outline.at(i - 1)!;
    if (az > z !== bz > z && x < ax + ((z - az) / (bz - az)) * (bx - ax)) inside = !inside;
  });
  return inside;
}

function nearestReachable([x, y, z]: Point3): number {
  let nearest = Infinity;
  for (const point of reachable.values()) {
    if (Math.abs(point.y - y) < 0.5) nearest = Math.min(nearest, Math.hypot(point.x - x, point.z - z));
  }
  return nearest;
}

/** Runs towards each waypoint in turn, as a player would, and returns where they end up. */
function run(start: Point3, waypoints: readonly (readonly [number, number])[], seconds = 30) {
  const state: MoveState = { ...toVec3(start), vx: 0, vy: 0, vz: 0, grounded: true };
  let time = 0;
  let slowest = Infinity;
  for (const [x, z] of waypoints) {
    while (Math.hypot(x - state.x, z - state.z) > 0.3 && time < seconds) {
      const distance = Math.hypot(x - state.x, z - state.z);
      const command = {
        moveX: Math.round(((x - state.x) / distance) * 127),
        moveZ: Math.round(((z - state.z) / distance) * 127),
        run: true,
      };
      const before = { ...state };
      world.step(state, command, dt);
      if (time > 1) slowest = Math.min(slowest, Math.hypot(state.x - before.x, state.z - before.z) / dt);
      time += dt;
    }
  }
  return { state, time, slowest };
}

beforeAll(async () => {
  world = await MovementWorld.create(layout);
  reachable = explore(toVec3(data.survivorSpawns[0]!));
});
afterAll(() => world.dispose());

describe("the map file", () => {
  test("has what a match needs", () => {
    expect(data.racks).toHaveLength(4);
    expect(data.itemSpawns).toHaveLength(20);
    expect(data.exits).toHaveLength(2);
    expect(data.survivorSpawns).toHaveLength(4);
  });

  test("gives every door its own id, and nothing a negative size", () => {
    const ids = doors.map(({ id }) => id);
    expect(ids).not.toContain(undefined);
    expect(new Set(ids).size).toBe(ids.length);
    for (const { size } of layout.solids) expect(Math.min(size.x, size.y, size.z)).toBeGreaterThan(0);
  });

  test("only uses furniture and lamps that lie inside a room, apart from the garden", () => {
    const outdoors = new Set(["tree", "streetLamp"]);
    const lost = data.fixtures.filter(
      ({ kind, at, y }) => !(kind in FIXTURES) || (!outdoors.has(kind) && !roomAt(data, { x: at[0], y, z: at[1] })),
    );
    expect(lost).toEqual([]);
  });
});

describe("walking around", () => {
  test("every spawn, item, rack, exit and lift stop can be reached", () => {
    const targets: [string, Point3, number][] = [
      ...data.itemSpawns.map((at, i): [string, Point3, number] => [`item ${i + 1}`, at, 0.3]),
      ...[...data.survivorSpawns, data.ghostSpawn].map((at, i): [string, Point3, number] => [`spawn ${i}`, at, 0.3]),
      ...data.racks.map(({ id, at }): [string, Point3, number] => [`rack ${id}`, at, 1.2]),
      ...data.exits.map(({ id, at }): [string, Point3, number] => [id, at, 0.3]),
      ...data.elevator.stops.map(({ floor, at }): [string, Point3, number] => [`lift ${floor}`, at, 0.3]),
    ];
    expect(targets.filter(([, at, reach]) => nearestReachable(at) > reach).map(([name]) => name)).toEqual([]);
  });

  test("every room can be entered, and nobody can get outside", () => {
    const visited = new Set([...reachable.values()].map((point) => roomAt(data, point)?.id));
    const outside = [...reachable.values()].filter((point) => !roomAt(data, point));
    expect(outside.slice(0, 5)).toEqual([]);
    // The lobby's curved glass runs inside the rectangle of its room.
    const glass = [...data.curtains.filter(({ y }) => y === 0).flatMap(({ points }) => points), [12, 30] as const];
    const throughGlass = [...reachable.values()].filter(
      ({ x, y, z }) => x > 12.4 && z < 29 && y < 1 && !isInside(glass, x, z),
    );
    expect(throughGlass.slice(0, 5)).toEqual([]);
    expect(data.rooms.filter(({ id }) => !visited.has(id)).map(({ id }) => id)).toEqual([]);
  });

  test("every large room still has a way out when any one of its doors is blocked", () => {
    const trapped: string[] = [];
    for (const room of data.rooms.filter(({ large }) => large)) {
      const own = doors.filter(
        ({ x, y, z }) =>
          Math.abs(y - room.y) < 0.7 &&
          x >= room.x[0] - 0.1 && x <= room.x[1] + 0.1 && z >= room.z[0] - 0.1 && z <= room.z[1] + 0.1,
      );
      const inside = [...reachable.values()].find(
        (point) =>
          roomAt(data, point) === room &&
          own.every((door) => Math.hypot(point.x - door.x, point.z - door.z) > 2.5),
      );
      if (!inside) throw new Error(`No open floor in ${room.id}`);
      for (const door of own) {
        const blocked = (point: Vec3) =>
          Math.abs(point.y - door.y) < 0.7 && Math.hypot(point.x - door.x, point.z - door.z) < door.w / 2 + 0.2;
        if (!canLeave(room, inside, blocked)) trapped.push(`${room.id} without ${door.id}`);
      }
    }
    expect(trapped).toEqual([]);
  });

  test.each([
    ["the lobby steps", [21.5, 0, 25], [[21.5, 32]], 1.2],
    ["the lobby ramp", [10.5, 0, 20.5], [[10.5, 32]], 1.2],
    ["the atrium stairs", [13.5, 1.2, 42], [[13.5, 31.5]], 4.8],
    ["the common room stairs", [8, 0, 13], [[8, 1.2]], 4.8],
    ["the foyer steps", [3, 0, 15.3], [[-1.8, 15.3]], 0.6],
    ["the auditorium", [-7, -0.4, 30.3], [[-7, 18.8]], 0.6],
    ["the stage steps", [-12.9, -0.4, 28.9], [[-12.9, 32.4]], 0.5],
    ["the fire stairs", [10.2, 1.2, 59.3], [[0, 59.3]], 4.8],
  ] as [string, Point3, [number, number][], number][])("a player can run up and down %s", (_, start, path, top) => {
    const up = run(start, path);
    expect(up.state.y).toBeCloseTo(top, 1);
    expect(up.slowest).toBeGreaterThan(RUN_SPEED * 0.6);
    const down = run([up.state.x, up.state.y, up.state.z], [[start[0], start[2]]]);
    expect(down.state.y).toBeCloseTo(start[1], 1);
    expect(down.slowest).toBeGreaterThan(RUN_SPEED * 0.6);
    expect(down.state.grounded).toBe(true);
  });

  test("falling into the atrium lands on the mezzanine", () => {
    const state: MoveState = { x: 17.8, y: 4.8, z: 37, vx: 0, vy: 0, vz: 0, grounded: false };
    for (let i = 0; i < 90; i++) world.step(state, { moveX: 0, moveZ: 0, run: false }, dt);
    expect(state.y).toBeCloseTo(1.2, 1);
  });
});
