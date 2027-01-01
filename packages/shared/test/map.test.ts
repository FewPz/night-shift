import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { EXITS_PER_MATCH, MATCH_PLAYER_COUNT, PARTS, RACKS_PER_MATCH, SERVER_TICK_RATE } from "../src";
import {
  type Door, doorsOf, screenAt, SCREENS, BOX_SIZES, CLOSET_SIZE, compileMap, FIXTURES, hasRoom, IT_BUILDING, isDoor, type MapRoom, placeAtBox, placeAtCloset, placesAtRack, type Point3, RACK_GAP, RACK_SIZE, type RackSpot, roomAt,
  type SearchSpot, type Standing, storeyOf, STOREYS, toVec3, TURNS,
} from "../src/map";
import { GHOST_GAIT, type MoveState, MovementWorld, PLAYER_RADIUS, RESTED, RUN_SPEED, SURVIVOR_GAIT, type Vec3 } from "../src/movement";

const { data, layout } = IT_BUILDING;
const doors = data.walls.flatMap((wall) =>
  (wall.open ?? []).filter(isDoor).map(({ id, at, w, up = 0 }) => {
    const alongX = wall.from[1] === wall.to[1];
    return { id, x: alongX ? at : wall.from[0], z: alongX ? wall.from[1] : at, y: wall.y + up, w };
  }),
);
/** The holes to crawl through, and the way through each of them. */
const holes = data.walls.flatMap(({ from, to, y, open = [] }) => open.filter(({ kind }) => kind === "crawl").map(({ at }) => (from[1] === to[1] ? { x: at, y, z: from[1], wayX: 0, wayZ: 1 } : { x: from[0], y, z: at, wayX: 1, wayZ: 0 })));
const dt = 1 / SERVER_TICK_RATE;
/** Distance between the points where the tests check if a player can stand. */
const GRID = 0.25;
const SEARCH_HEIGHT = 0.6;
/** A rack at every place where one can stand, or at none of them. */
const [ALL_RACKS, NO_RACKS] = [{ has: () => true }, { has: () => false }];
let world: MovementWorld;
/** The same building without the boxes that players search and the closets that they hide in. */
let cleared: MovementWorld;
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

/** A place measured from the middle of a box: along its front, up from its floor, and out to the side that it looks to. */
function beside({ at: [x, y, z], turn }: Standing, along: number, up: number, out: number): Vec3 {
  const [sin, cos] = [Math.sin((turn * Math.PI) / 180), Math.cos((turn * Math.PI) / 180)];
  return { x: x + along * cos + out * sin, y: y + up, z: z - along * sin + out * cos };
}

/** How far a ray gets from there in the direction that the box looks to or, with -1, in the other one. */
function freeFrom(spot: Standing, [along, up, out]: Point3, way: 1 | -1, far: number): number {
  const angle = (spot.turn * Math.PI) / 180;
  return cleared.raycast(beside(spot, along, up, out), { x: way * Math.sin(angle), y: 0, z: way * Math.cos(angle) }, far);
}

/** The ways around a box that are 1.2 metres wide, as sets of places that somebody can reach from each other. */
function wideWays(world: MovementWorld, { at: [x, y, z] }: Standing): Set<string>[] {
  const STEP = GRID / 2;
  const cells = Array.from({ length: 33 }, (_, i) => i - 16);
  const around = (far: number, place: string) => {
    const [i, j] = place.split(",").map(Number) as [number, number];
    const near = [-2, -1, 0, 1, 2];
    return near.flatMap((di) => near.filter((dj) => Math.hypot(di, dj) <= far).map((dj) => `${i + di},${j + dj}`));
  };
  const places = cells.flatMap((i) => cells.map((j) => [i, j] as const));
  const free = new Set(places.filter(([i, j]) => world.isClear({ x: x + i * STEP, y: y + 0.04, z: z + j * STEP })).map(([i, j]) => `${i},${j}`));
  // A player is 0.7 metres wide, and two of these steps to every side make that 1.2.
  const wide = new Set([...free].filter((place) => around(2.3, place).every((other) => free.has(other))));
  const ways: Set<string>[] = [];
  for (const start of wide) {
    if (ways.some((way) => way.has(start))) continue;
    const way = new Set([start]);
    for (const place of way) for (const next of around(1.5, place)) if (wide.has(next)) way.add(next);
    ways.push(way);
  }
  // A spot in a corner is no way.
  return ways.filter(({ size }) => size > 4);
}

/** Whether somebody could walk from one of these ways to another before something stood there, and cannot now. */
const cuts = (before: readonly Set<string>[], after: readonly Set<string>[]) =>
  before.some((way) => after.filter((left) => [...left].some((place) => way.has(place))).length > 1);

/** What everything has to keep away from, and by how many metres. */
const KEPT: readonly [Point3, number][] = [
  ...doors.map(({ x, y, z, w }): [Point3, number] => [[x, y, z], w / 2 + 0.3]),
  ...[...data.exits, ...data.lifts.flatMap(({ stops }) => stops)].map(({ at }): [Point3, number] => [at, 2]),
  ...data.spawns.map(({ at }): [Point3, number] => [at, 2]),
];
/** Whether something that is so wide and so deep comes too close to one of these places. */
const isInTheWay = (spot: Standing, [w, d]: readonly [number, number], kept = KEPT) =>
  kept.some(([[x, y, z], far]) => Math.abs(y - spot.at[1]) < 1 && spread(w / 2).some((along) => [-d / 2, d / 2].some((out) => {
    const edge = beside(spot, along, 0, out);
    return Math.hypot(edge.x - x, edge.z - z) < far;
  })));

/** From one end of a length to the other, in equal steps. */
const spread = (half: number, steps = 6) => Array.from({ length: steps + 1 }, (_, i) => half * ((2 * i) / steps - 1));

/** Runs towards each waypoint in turn, as a player would, and returns where they end up. */
function run(start: Point3, waypoints: readonly (readonly [number, number])[], seconds = 30) {
  const state: MoveState = { ...toVec3(start), vx: 0, vy: 0, vz: 0, grounded: true, ...RESTED };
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
  cleared = await MovementWorld.create(compileMap({ ...data, boxes: [], closets: [] }).layout);
  // More than there ever are, so that every one of them is looked at.
  for (const each of [world, cleared]) each.standOnly(ALL_RACKS);
  reachable = explore(toVec3(data.spawns[0]!.at));
});
afterAll(() => {
  world.dispose();
  cleared.dispose();
});

describe("the map file", () => {
  test("has what a match needs", () => {
    expect(data.racks).toHaveLength(16);
    expect(data.closets).toHaveLength(12);
    expect(data.boxes.filter(({ kind }) => kind === "general")).toHaveLength(22);
    // Every rack of a match can get its drive and its cable, and not all of the boxes have to be found for that.
    expect(data.boxes.filter(({ kind }) => kind === "equipment")).toHaveLength(12);
    expect(12).toBeGreaterThan(PARTS.length * RACKS_PER_MATCH);
  });

  test("has more ways out than a match opens, and each of them is a door in a wall of its own", () => {
    expect(data.exits).toHaveLength(7);
    expect(new Set(data.exits.map(({ id, stair }) => stair ?? id)).size).toBeGreaterThan(EXITS_PER_MATCH);
    for (const { id, at } of data.exits) {
      const door = doors.find((other) => other.id === id)!;
      expect(Math.hypot(door.x - at[0], door.z - at[2])).toBeLessThan(1.3);
      expect(Math.abs(door.y - at[1])).toBeLessThan(0.1);
      // It is shut, and nobody gets through before it is pushed open.
      expect(run(at, [[door.x * 2 - at[0], door.z * 2 - at[2]]], 1).time).toBeGreaterThanOrEqual(1);
    }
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

describe("the furniture", () => {
  test("lets people through between tables, chairs and what stands beside them", () => {
    const ways: Record<string, readonly [Point3, readonly (readonly [number, number])[]]> = {
      "lab 306, between desk and window": [[8.35, 8.7, 36.2], [[8, 37.4], [7.6, 38.3]]],
      "316, past the ends of the desks": [[3.2, 8.7, 5.95], [[4.25, 6.1], [5.5, 5.95]]],
      "pb1, past the box": [[29, 4.8, 36.7], [[30, 37.4], [31, 36.8]]],
      "pb4, around the corner of the table": [[32, 8.7, 14.9], [[33, 15.5], [33.4, 16.6]]],
      "m03, behind the desks": [[2.5, 1.2, 49.2], [[4.2, 49.2], [6, 49.2]]],
      "m22, past the box": [[32.2, 1.2, 47.7], [[32.9, 47.1], [33.4, 46.4]]],
      "inter, between table and shelf": [[0.6, 4.8, 11.9], [[1.5, 12.6], [3.9, 12.6]]],
      "atrium, between the tables": [[18, 1.2, 37.4], [[19.6, 37.4], [21.2, 37.4]]],
      "m04, behind the desk of the teacher": [[6.6, 1.2, 39.45], [[7.25, 39.6], [7.7, 40.3]]],
      "common room, between the counters": [[3.15, 0, 1.2], [[3.15, 2], [3.15, 3]]],
      "lobby, between the sofas": [[26.85, 0, 17.8], [[26.85, 18.6], [26.6, 19.4]]],
    };
    const slow = Object.entries(ways).filter(([, [from, to]]) => {
      const there = run(from, to, 4).time;
      const last = to.at(-1)!;
      const back = run([last[0], from[1], last[1]], [...to.slice(0, -1).reverse(), [from[0], from[2]]], 4).time;
      return Math.max(there, back) >= 4;
    });
    expect(slow.map(([name]) => name)).toEqual([]);
  });
});

describe("the boxes that players search", () => {
  /** The ids of the boxes for which something is not as it should be. */
  const boxesWhere = (wrong: (box: SearchSpot, size: readonly [w: number, h: number, d: number]) => boolean) =>
    data.boxes.filter((box) => wrong(box, BOX_SIZES[box.kind])).map(({ id }) => id);

  test("have their own ids, and those with equipment are spread over the whole building", () => {
    expect(new Set(data.boxes.map(({ id }) => id)).size).toBe(data.boxes.length);
    const rooms = data.boxes.filter(({ kind }) => kind === "equipment").map(({ at }) => roomAt(data, toVec3(at)));
    expect(new Set(rooms.map((room) => room?.id)).size).toBeGreaterThanOrEqual(10);
    expect(new Set(rooms.map((room) => storeyOf(room!.y))).size).toBe(STOREYS);
  });

  test("stand flat on a floor and stick in nothing", () => {
    expect(boxesWhere((box, [w, , d]) =>
      spread(w / 2).some((along) => spread(d / 2).some((out) => Math.abs(cleared.raycast(beside(box, along, 0.4, out), { x: 0, y: -1, z: 0 }, 1) - 0.4) > 0.005)),
    )).toEqual([]);
    expect(boxesWhere((box, [w, h, d]) =>
      spread(w / 2).some((along) => [0.02, h / 2, h].some((up) => freeFrom(box, [along, up, -d / 2], 1, d) < d)),
    )).toEqual([]);
  });

  test("have something at their backs, but not so close that the lid cannot swing up", () => {
    const LID = 0.15;
    expect(boxesWhere((box, [w, h, d]) => {
      const behind = spread(w / 2).flatMap((along) => [0.1, h, h + 0.3].map((up) => freeFrom(box, [along, up, -d / 2], -1, 1)));
      return Math.min(...behind) < LID || Math.min(...behind) > 0.35;
    })).toEqual([]);
  });

  test("leave room in front of them", () => {
    const WAY = 1.2;
    expect(boxesWhere((box, [w, h, d]) =>
      spread(w / 2).some((along) => [0.1, h, 1.2].some((up) => freeFrom(box, [along, up, d / 2], 1, WAY) < WAY)) || !hasRoom(world, placeAtBox(box)),
    )).toEqual([]);
  });

  test("narrow no way to less than 1.2 metres", () => {
    expect(boxesWhere((box) => cuts(wideWays(cleared, box), wideWays(world, box)))).toEqual([]);
  });

  test("keep away from doors, racks, exits, lifts and spawns", () => {
    const racks = data.racks.map(({ at }): [Point3, number] => [at, 1.4]);
    expect(boxesWhere((box, [w, , d]) => isInTheWay(box, [w, d], [...KEPT, ...racks]))).toEqual([]);
  });
});

describe("the racks", () => {
  const { width, height, depth } = RACK_SIZE;
  /** The ids of the racks for which something is not as it should be. */
  const racksWhere = (wrong: (rack: Standing) => boolean) => data.racks.filter(({ at, facing }) => wrong({ at, turn: TURNS[facing] })).map(({ id }) => id);

  test("have their own ids and rooms, and as many places on every storey", () => {
    for (const names of [data.racks.map(({ id }) => id), data.racks.map(({ at }) => roomAt(data, toVec3(at))?.id)]) expect(new Set(names).size).toBe(data.racks.length);
    const storeys = data.racks.map(({ at }) => storeyOf(at[1]));
    expect(Array.from({ length: STOREYS }, (_, storey) => storeys.filter((other) => other === storey).length)).toEqual([4, 4, 4, 4]);
  });

  test("have as many places for people as what stands beside them leaves", () => {
    const [all, left, right] = [[true, true, true], [true, true, false], [true, false, true]];
    expect(Object.fromEntries(data.racks.map((rack) => [rack.id, placesAtRack(rack).map((place) => hasRoom(world, place))]))).toEqual({
      auditorium: all, common: right, lobby: all, "room-111": left, m21: right, m03: all, m05: left, atrium: all, inter: left, "lab-203": left, "room-209": all, pb2: right,
      "lab-306": all, "lab-304": all, "room-322": all, pb4: all,
    });
  });

  test("stand flat on a floor and stick in nothing, with a wall right behind them", () => {
    cleared.standOnly(NO_RACKS);
    const [across, deep] = [spread(width / 2), spread(depth / 2)];
    expect(racksWhere((rack) => across.some((along) => deep.some((out) => Math.abs(cleared.raycast(beside(rack, along, 0.4, out), { x: 0, y: -1, z: 0 }, 1) - 0.4) > 0.005)))).toEqual([]);
    expect(racksWhere((rack) => across.some((along) => [0.02, height / 2, height].some((up) => freeFrom(rack, [along, up, -depth / 2], 1, depth) < depth)))).toEqual([]);
    // The page draws their shadow on it.
    expect(racksWhere((rack) => across.some((along) => [0.3, height].some((up) => Math.abs(freeFrom(rack, [along, up, -depth / 2], -1, 1) - RACK_GAP) > 0.01)))).toEqual([]);
    cleared.standOnly(ALL_RACKS);
  });

  test("narrow no way to less than 1.2 metres, and keep away from doors, exits, lifts and spawns", () => {
    expect(racksWhere((rack) => {
      const after = wideWays(cleared, rack);
      cleared.standOnly(NO_RACKS);
      const before = wideWays(cleared, rack);
      cleared.standOnly(ALL_RACKS);
      return cuts(before, after);
    })).toEqual([]);
    expect(racksWhere((rack) => isInTheWay(rack, [width, depth]))).toEqual([]);
  });

  test("are only in the way where they stand in this match, also for the ghost", () => {
    /** How far somebody gets who walks at a rack from in front of it, measured from its middle. */
    const left = ({ at, facing }: RackSpot, gait = SURVIVOR_GAIT) => {
      const rack = { at, turn: TURNS[facing] };
      const [from, to] = [beside(rack, 0, 0.02, 1.2), beside(rack, 0, 0, 0)];
      const state: MoveState = { ...from, vx: 0, vy: 0, vz: 0, grounded: true, ...RESTED };
      for (let i = 0; i < 40; i++) world.step(state, { moveX: (to.x - from.x) * 100, moveZ: (to.z - from.z) * 100, run: false }, dt, [], gait);
      return Math.hypot(state.x - to.x, state.z - to.z);
    };
    const [rack, other] = data.racks as readonly [RackSpot, RackSpot];
    world.standOnly(new Set([rack.id]));
    for (const gait of [SURVIVOR_GAIT, GHOST_GAIT]) {
      expect(left(rack, gait)).toBeGreaterThan(depth / 2 + PLAYER_RADIUS);
      expect(left(other, gait)).toBeLessThan(depth / 2);
    }
    world.standOnly(ALL_RACKS);
    expect(left(other)).toBeGreaterThan(depth / 2 + PLAYER_RADIUS);
  });

  test("have places far enough from each other that nobody is pushed out of theirs", () => {
    const [keys, left, right] = placesAtRack(data.racks[0]!);
    for (const [a, b] of [[keys, left], [keys, right], [left, right]] as const) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(2 * PLAYER_RADIUS);
  });
});

describe("the closets that players hide in", () => {
  const { width, height, depth } = CLOSET_SIZE;
  /** The ids of the closets for which something is not as it should be. */
  const closetsWhere = (wrong: (closet: Standing) => boolean) => data.closets.filter(wrong).map(({ id }) => id);

  test("have their own ids, and there are as many on every storey", () => {
    expect(new Set(data.closets.map(({ id }) => id)).size).toBe(data.closets.length);
    const storeys = data.closets.map(({ at }) => storeyOf(at[1]));
    expect(Array.from({ length: STOREYS }, (_, storey) => storeys.filter((other) => other === storey).length)).toEqual([3, 3, 3, 3]);
  });

  test("stand flat on a floor and stick in nothing, with a wall right behind them", () => {
    const [across, deep] = [spread(width / 2), spread(depth / 2)];
    expect(closetsWhere((closet) => across.some((along) => deep.some((out) => Math.abs(cleared.raycast(beside(closet, along, 0.4, out), { x: 0, y: -1, z: 0 }, 1) - 0.4) > 0.005)))).toEqual([]);
    expect(closetsWhere((closet) => across.some((along) => [0.02, height / 2, height].some((up) => freeFrom(closet, [along, up, -depth / 2], 1, depth) < depth)))).toEqual([]);
    expect(closetsWhere((closet) => across.some((along) => [0.1, height].some((up) => freeFrom(closet, [along, up, -depth / 2], -1, 1) > 0.05)))).toEqual([]);
  });

  test("leave room in front of them, narrow no way to less than 1.2 metres, and are in the way of nothing", () => {
    expect(closetsWhere((closet) => spread(width / 2).some((along) => [0.1, 1.2].some((up) => freeFrom(closet, [along, up, depth / 2], 1, 1.2) < 1.2)))).toEqual([]);
    expect(data.closets.filter((closet) => !hasRoom(world, placeAtCloset(closet))).map(({ id }) => id)).toEqual([]);
    expect(closetsWhere((closet) => cuts(wideWays(cleared, closet), wideWays(world, closet)))).toEqual([]);
    const others = [...data.racks.map(({ at }): [Point3, number] => [at, 1.4]), ...data.boxes.map(({ at }): [Point3, number] => [at, 1])];
    expect(closetsWhere((closet) => isInTheWay(closet, [width, depth], [...KEPT, ...others]))).toEqual([]);
  });
});

test("in the line-up everybody stands on the floor with room around them, and is seen in the light", () => {
  const { survivors, ghost, camera, lamp } = data.lineUp;
  // Without a ghost, all of them are survivors until the match begins.
  expect(survivors).toHaveLength(MATCH_PLAYER_COUNT);
  const people = [...survivors, ghost].map(({ at }) => toVec3(at));
  for (const [i, feet] of people.entries()) {
    expect(world.isClear({ ...feet, y: feet.y + 0.04 })).toBe(true);
    expect(world.raycast({ ...feet, y: feet.y + 0.5 }, { x: 0, y: -1, z: 0 }, 1)).toBeCloseTo(0.5, 2);
    for (const other of people.slice(i + 1)) expect(Math.hypot(feet.x - other.x, feet.z - other.z)).toBeGreaterThan(3 * PLAYER_RADIUS);
    // From the chest to the camera, and to the lamp of the side that sees them.
    for (const { at } of [camera, feet === people.at(-1) ? lamp.ghost : lamp.survivor]) {
      const way = { x: at[0] - feet.x, y: at[1] - feet.y - 1.3, z: at[2] - feet.z };
      const far = Math.hypot(way.x, way.y, way.z);
      expect(world.raycast({ ...feet, y: feet.y + 1.3 }, { x: way.x / far, y: way.y / far, z: way.z / far }, far)).toBeCloseTo(far, 3);
    }
  }
});

describe("the places at which a match begins", () => {
  /** Those for which something is not as it should be. */
  const spawnsWhere = (wrong: (spawn: Standing) => boolean) => data.spawns.filter(wrong).map(({ at }) => roomAt(data, toVec3(at))?.id);

  test("are in other rooms, on every storey", () => {
    const rooms = data.spawns.map(({ at }) => roomAt(data, toVec3(at)));
    expect(new Set(rooms.map((room) => room?.id)).size).toBe(data.spawns.length);
    expect(new Set(rooms.map((room) => storeyOf(room!.y))).size).toBe(STOREYS);
  });

  test("leave room for the camera to go around whoever is there", () => {
    // It is 1.6 metres away from them, and does not touch anything.
    expect(spawnsWhere(({ at: [x, y, z] }) => Array.from({ length: 64 }, (_, i) => (i / 32) * Math.PI).some((way) =>
      world.raycast({ x, y: y + 1.4, z }, { x: Math.sin(way), y: 0, z: Math.cos(way) }, 3) < 1.9))).toEqual([]);
  });

  test("have a free way ahead", () => {
    expect(spawnsWhere(({ at, turn }) => {
      const way = (turn * Math.PI) / 180;
      return run(at, [[at[0] + Math.sin(way) * 4, at[2] + Math.cos(way) * 4]], 1.5).time >= 1.5;
    })).toEqual([]);
  });
});

describe("the holes to crawl through", () => {
  /** How far somebody has come through a hole who goes straight at it from one side. */
  const through = ({ x, y, z, wayX, wayZ }: (typeof holes)[number], side: 1 | -1, crouch: boolean, gait = SURVIVOR_GAIT) => {
    const state: MoveState = { x: x - wayX * side * 0.8, y: y + 0.02, z: z - wayZ * side * 0.8, vx: 0, vy: 0, vz: 0, grounded: true, ...RESTED };
    for (let i = 0; i < 40; i++) world.step(state, { moveX: wayX * side * 127, moveZ: wayZ * side * 127, run: !crouch, crouch }, dt, [], gait);
    return ((state.x - x) * wayX + (state.z - z) * wayZ) * side;
  };

  test("let those through who crouch, from both sides, and nobody else", () => {
    expect(holes).toHaveLength(2);
    for (const hole of holes) for (const side of [1, -1] as const) {
      expect(through(hole, side, true)).toBeGreaterThan(0.6);
      expect(through(hole, side, false)).toBeLessThan(-0.3);
      expect(through(hole, side, true, GHOST_GAIT)).toBeLessThan(-0.3);
    }
  });

  test("keep whoever is in them low until they are out", () => {
    const [{ x, y, z, wayX, wayZ }] = holes as [(typeof holes)[number]];
    const state: MoveState = { x, y: y + 0.02, z, vx: 0, vy: 0, vz: 0, grounded: true, ...RESTED, crouched: true };
    world.step(state, { moveX: 0, moveZ: 0, run: false }, dt);
    expect(state.crouched).toBe(true);
    const out = { moveX: wayX * 127, moveZ: wayZ * 127, run: true };
    for (let i = 0; i < 4; i++) world.step(state, out, dt);
    expect(state.crouched).toBe(true);
    for (let i = 0; i < 20; i++) world.step(state, out, dt);
    expect(state.crouched).toBe(false);
    expect((state.x - x) * wayX + (state.z - z) * wayZ).toBeGreaterThan(0.6);
  });

  test("spare whoever crawls a long way that the ghost has to go", () => {
    for (const { x, y, z, wayX, wayZ } of holes) {
      const [from, to] = [-1, 1].map((side) => ({ x: Math.round((x + wayX * side * 0.6) / GRID) * GRID, y, z: Math.round((z + wayZ * side * 0.6) / GRID) * GRID })) as [Vec3, Vec3];
      const far = new Map([[keyOf(from), 0]]);
      const queue = [reachable.get(keyOf(from))!];
      for (const point of queue) for (const [dx, dz] of SIDES) for (const dy of [0, 0.5, -0.5]) {
        const next = reachable.get(keyOf({ x: point.x + dx, y: point.y + dy, z: point.z + dz }));
        if (!next || far.has(keyOf(next)) || Math.abs(next.y - point.y) > 0.32) continue;
        far.set(keyOf(next), far.get(keyOf(point))! + Math.hypot(dx, dz));
        queue.push(next);
      }
      expect(far.get(keyOf(to))).toBeGreaterThan(9);
    }
  });
});

describe("walking around", () => {
  test("every spawn, box, rack, exit and lift stop can be reached", () => {
    const inFront = ({ x, y, z }: Vec3): Point3 => [x, y, z];
    const targets: [string, Point3, number][] = [
      ...data.boxes.map((box): [string, Point3, number] => [`box ${box.id}`, inFront(placeAtBox(box)), 0.3]),
      ...data.closets.map((closet): [string, Point3, number] => [`closet ${closet.id}`, inFront(placeAtCloset(closet)), 0.3]),
      ...data.spawns.map(({ at }, i): [string, Point3, number] => [`spawn ${i}`, at, 0.3]),
      ...data.racks.flatMap((rack) => placesAtRack(rack).filter((place) => hasRoom(world, place)).map((place, i): [string, Point3, number] => [`rack ${rack.id} ${i}`, inFront(place), 0.3])),
      ...data.exits.map(({ id, at }): [string, Point3, number] => [id, at, 0.3]),
      ...data.lifts.flatMap(({ id, stops }) => stops.map(({ floor, at }): [string, Point3, number] => [`${id} lift ${floor}`, at, 0.3])),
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
    ["the stairs to the third floor", [16.3, 4.8, 32], [[16.3, 42]], 8.7],
    ["the upper fire stairs", [10.2, 4.8, 59.3], [[0, 59.3]], 8.7],
  ] as [string, Point3, [number, number][], number][])("a player can run up and down %s", (_, start, path, top) => {
    const up = run(start, path);
    expect(up.state.y).toBeCloseTo(top, 1);
    expect(up.slowest).toBeGreaterThan(RUN_SPEED * 0.6);
    const down = run([up.state.x, up.state.y, up.state.z], [[start[0], start[2]]]);
    expect(down.state.y).toBeCloseTo(start[1], 1);
    expect(down.slowest).toBeGreaterThan(RUN_SPEED * 0.6);
    expect(down.state.grounded).toBe(true);
  });

  test("nobody walks through the bookcase that has fallen over in the lobby", () => {
    const { at: [x, z], y } = data.fixtures.find(({ kind }) => kind === "fallenShelf")!;
    // From the reception to the shelf that still stands.
    for (const far of [-0.7, 0, 0.7]) expect(world.isClear({ x, y: y + 0.04, z: z + far })).toBe(false);
  });

  test("falling into the atrium lands on the mezzanine", () => {
    const state: MoveState = { x: 17.8, y: 4.8, z: 37, vx: 0, vy: 0, vz: 0, grounded: false, ...RESTED };
    for (let i = 0; i < 90; i++) world.step(state, { moveX: 0, moveZ: 0, run: false }, dt);
    expect(state.y).toBeCloseTo(1.2, 1);
  });

  test("the ghost has room to step out of every screen, and can go on from there", () => {
    expect(SCREENS.length).toBeLessThanOrEqual(9);
    const bad = SCREENS.filter(({ id, place }) =>
      !world.isClear({ ...place, y: place.y + 0.04 }) || nearestReachable([place.x, place.y, place.z]) > 0.3 || roomAt(data, place)?.id !== id);
    expect(bad.map(({ id }) => id)).toEqual([]);
  });

  test("whoever brings a friend back at a screen has room there, sees it, and is not in their way", () => {
    const bad = SCREENS.filter((screen) => {
      const { id, place, aid, middle, turn } = screen;
      const front = { x: middle.x + Math.sin((turn * Math.PI) / 180) * 0.3, y: middle.y, z: middle.z + Math.cos((turn * Math.PI) / 180) * 0.3 };
      const up = (at: typeof aid, by: number) => ({ ...at, y: at.y + by });
      return !world.isClear(up(aid, 0.04)) || nearestReachable([aid.x, aid.y, aid.z]) > 0.4 || roomAt(data, aid)?.id !== id ||
        !world.isOpen(up(aid, 1), up(place, 1)) || !world.isOpen(up(aid, 1.5), front) ||
        Math.hypot(aid.x - place.x, aid.z - place.z) < 0.75 || screenAt(SCREENS, aid) !== screen || screenAt(SCREENS, place) !== screen;
    });
    expect(bad.map(({ id }) => id)).toEqual([]);
  });

  test("the camera of the ghost has room behind it when it comes out of a screen, or its player would not see it", () => {
    const EYES = 1.55;
    const near = SCREENS.filter(({ place, turn }) => {
      const way = (turn * Math.PI) / 180;
      return world.raycast({ ...place, y: place.y + EYES }, { x: -Math.sin(way), y: 0, z: -Math.cos(way) }, 3) < 1.9;
    });
    expect(near.map(({ id }) => id)).toEqual([]);
  });

  test("a locked door stops survivors on both sides, but not the ghost, and opens again", () => {
    const passes = (door: Door, side: 1 | -1, gait = SURVIVOR_GAIT) => {
      const { center, size } = door.box;
      const [x, z] = door.alongX ? [0, side] : [side, 0];
      const y = center.y - size.y / 2;
      const state: MoveState = { x: center.x - x * 0.9, y: y + 0.02, z: center.z - z * 0.9, vx: 0, vy: 0, vz: 0, grounded: true, ...RESTED };
      for (let i = 0; i < 40; i++) world.step(state, { moveX: x * 127, moveZ: z * 127, run: false }, dt, [], gait);
      return (state.x - center.x) * x + (state.z - center.z) * z > 0.3;
    };
    const locks = doorsOf(data);
    expect(locks.length).toBeGreaterThan(45);
    const wrong: string[] = [];
    for (const door of locks) {
      for (const side of [1, -1] as const) {
        world.lockOnly("");
        // Beside some doors there is a desk, which is in the way with or without a lock.
        if (!passes(door, side)) continue;
        world.lockOnly(door.id);
        if (passes(door, side)) wrong.push(`${door.id} lets survivors through`);
        if (!passes(door, side, GHOST_GAIT)) wrong.push(`${door.id} stops the ghost`);
      }
    }
    world.lockOnly("");
    expect(wrong).toEqual([]);
    expect(locks.filter((door) => !passes(door, 1) && !passes(door, -1)).map(({ id }) => id)).toEqual([]);
  });
});
