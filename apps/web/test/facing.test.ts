import { expect, test } from "bun:test";
import { Facing, type Flow, wrapAngle } from "../src/game/match/facing";

const STILL: Flow = { x: 0, z: 0 };
/** Walks that way. 0 is towards -z, like the yaw of a body. */
const walk = (yaw: number, speed = 2.3): Flow => ({ x: -Math.sin(yaw) * speed, z: -Math.cos(yaw) * speed });

/** Goes on for so many seconds, and returns every yaw on the way. */
function go(facing: Facing, seconds: number, now: { goes: Flow; wishes?: Flow; view?: number; pictures?: number }) {
  const { goes, wishes = goes, view = 0, pictures = 60 } = now;
  const track: number[] = [];
  for (let i = 0; i < Math.round(seconds * pictures); i++) {
    facing.update(goes, wishes, view, 1 / pictures);
    track.push(facing.yaw);
  }
  return track;
}

test("the body faces the way that it goes within 0.4 seconds, even after half a turn", () => {
  for (const yaw of [0.5, -1.5, 2.5, Math.PI]) {
    const facing = new Facing();
    go(facing, 0.4, { goes: walk(yaw) });
    expect(Math.abs(wrapAngle(facing.yaw - yaw))).toBeLessThan(0.12);
  }
});

test("it takes the short way over the seam at half a turn, and does not swing past the end", () => {
  const facing = new Facing();
  go(facing, 2, { goes: walk(3) });
  const track = go(facing, 1, { goes: walk(-3) });
  for (const yaw of track) expect(Math.abs(yaw)).toBeGreaterThan(2.99);
  expect(facing.yaw).toBeCloseTo(-3, 3);
});

test("whoever turns back turns around while they still slow down", () => {
  const facing = new Facing();
  go(facing, 1, { goes: walk(0) });
  // The body still goes on at a third of its speed, and the keys already say the other way.
  go(facing, 0.25, { goes: walk(0, 0.8), wishes: walk(Math.PI) });
  expect(Math.abs(facing.yaw)).toBeGreaterThan(1.5);
});

test("somebody who stands only turns when they look far to the side, and then all the way", () => {
  const facing = new Facing();
  go(facing, 1, { goes: STILL, view: 0.9 });
  expect(facing.yaw).toBe(0);
  go(facing, 2, { goes: STILL, view: 1.3 });
  expect(Math.abs(facing.yaw - 1.3)).toBeLessThan(0.06);
});

test("a small step to the side or back hardly turns them, and they face the view again after it", () => {
  for (const [yaw, most] of [[-Math.PI / 2, 0.8], [Math.PI, 1.55]] as const) {
    const facing = new Facing();
    let [speed, furthest] = [0, 0];
    for (let ms = 0; ms < 2000; ms += 10) {
      const held = ms < 80;
      speed = held ? Math.min(2.3, speed + 0.15) : Math.max(0, speed - 0.2);
      facing.update(walk(yaw, speed), held ? walk(yaw) : STILL, 0, 0.01);
      furthest = Math.max(furthest, Math.abs(facing.yaw));
    }
    expect(furthest).toBeLessThan(most);
    expect(Math.abs(facing.yaw)).toBeLessThan(0.06);
  }
});

test("it turns the same at 20 and at 240 pictures a second", () => {
  const ends = [20, 60, 240].map((pictures) => {
    const facing = new Facing();
    go(facing, 0.2, { goes: walk(2), pictures });
    return facing.yaw;
  });
  for (const end of ends) expect(end).toBeCloseTo(ends[1]!, 5);
});

test("a long pause and a wall do no harm", () => {
  const facing = new Facing();
  facing.update(walk(2), walk(2), 0, 8);
  expect(facing.yaw).toBeCloseTo(2, 3);
  // Against a wall nobody moves, but they still face it.
  go(facing, 1, { goes: STILL, wishes: walk(-1) });
  expect(facing.yaw).toBeCloseTo(-1, 3);
});
