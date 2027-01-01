import { type Browser, expect, type Page } from "@playwright/test";

export interface Pose {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

type Place = Omit<Pose, "yaw">;

/** The part of the web app's `MatchSession` that the tests use. */
interface TestSession {
  selfId: string;
  /** Where the player looks, in radians. */
  view: number;
  world: { raycast(from: Place, way: Place, most: number): number; isClear(feet: Place): boolean };
  readPose(id: string, pose: Pose): boolean;
  getSnapshot(): { phase: string; roster: readonly { id: string; role: string; life: string; health: number }[] };
  haunting: { darkRoom: string; lockedDoor: string; screen: string };
}

declare global {
  interface Window {
    __matchSession?: TestSession;
  }
}

/** One person with their own browser profile, so their own guest account. */
export class Player {
  static async open(browser: Browser, name: string, { latency = 0 } = {}): Promise<Player> {
    const context = await browser.newContext();
    await context.addInitScript(leaveTheMouse);
    const page = await context.newPage();
    if (latency > 0) await delayWebSockets(page, latency / 2);
    return new Player(name, page);
  }

  /** The same person in another tab. */
  static of(name: string, page: Page): Player {
    return new Player(name, page);
  }

  private constructor(
    readonly name: string,
    readonly page: Page,
  ) {}

  /** Creates a room from the menu and returns its link. */
  async createRoom(): Promise<string> {
    await this.page.goto("/");
    // A click before the page has come alive does nothing, so it is repeated until it does.
    const nameField = this.page.getByRole("textbox");
    await expect(async () => {
      if (!(await nameField.isVisible())) {
        await this.page.getByRole("button", { name: "สร้างห้อง" }).click({ timeout: 2000 });
      }
      await expect(nameField).toBeVisible({ timeout: 2000 });
    }).toPass();
    await this.enterName();
    await this.waitUntilJoined();
    return this.page.url();
  }

  async joinByLink(link: string): Promise<void> {
    await this.page.goto(link);
    await this.enterName();
  }

  async enterName(): Promise<void> {
    await this.page.getByRole("textbox").fill(this.name);
    await this.page.getByRole("button", { name: "ตกลง" }).click();
  }

  async waitUntilJoined(): Promise<string> {
    await this.page.waitForFunction(() => window.__matchSession !== undefined);
    return this.id();
  }

  /** The building is loaded and drawn: with everybody in the line-up, or during a match, in which keys move the player. */
  async waitUntilInside(timeout = 120_000): Promise<void> {
    await expect(this.page.getByRole("button", { name: /^(พร้อม|เข้าไปในตึก)$/ })).toBeVisible({ timeout });
  }

  /** The match begins a moment after the last one has done this. */
  async getReady(): Promise<void> {
    await this.page.getByRole("button", { name: "พร้อม", exact: true }).click();
  }

  /** Everybody has seen the comic and the place where the match begins, and can move. */
  async waitUntilPlaying(): Promise<void> {
    await this.page.waitForFunction(() => window.__matchSession?.getSnapshot().phase === "playing", undefined, { timeout: 60_000 });
  }

  id(): Promise<string> {
    return this.page.evaluate(() => window.__matchSession?.selfId ?? "");
  }

  /** Where this browser draws a player. */
  see(id: string): Promise<Pose | null> {
    return this.page.evaluate((playerId) => {
      const pose = { x: 0, y: 0, z: 0, yaw: 0 };
      return window.__matchSession?.readPose(playerId, pose) ? pose : null;
    }, id);
  }

  /** What this browser knows about a player and the match. */
  know(id: string) {
    return this.page.evaluate((playerId) => {
      const { getSnapshot, haunting } = window.__matchSession!;
      const { phase, roster } = getSnapshot();
      const { darkRoom, lockedDoor, screen } = haunting;
      const { role, life, health } = roster.find((player) => player.id === playerId) ?? {};
      return { phase, role, life, health, darkRoom, lockedDoor, screen };
    }, id);
  }

  /** Walks to a place, wherever in the building that is, and looks to the north there. */
  async goTo(goal: Place): Promise<void> {
    const id = await this.id();
    const way = await this.page.evaluate(findWay, [id, goal] as const);
    await this.holdUntil("KeyW", follow, [id, way] as const, 90_000);
    const { x, y, z } = (await this.see(id))!;
    await this.page.waitForFunction(follow, [id, [{ x, y, z: z - 1000 }]] as const, { polling: "raf" });
  }

  /** Walks with one key until another player is closer than `gap` along one axis of the map. */
  async walkUpTo(id: string, key: string, axis: "x" | "z", gap: number): Promise<void> {
    await this.holdUntil(
      key,
      ([self, other, along, least]) => {
        const [from, to] = [self, other].map((player) => {
          const pose = { x: 0, y: 0, z: 0, yaw: 0 };
          window.__matchSession!.readPose(player, pose);
          return pose[along];
        });
        return Math.abs(from! - to!) < least;
      },
      [await this.id(), id, axis, gap] as const,
    );
  }

  /** Walks with one key until they are more than so many metres away from where they were. How long that takes depends on the computer. */
  async walk(key: string, metres: number): Promise<void> {
    const id = await this.id();
    await this.holdUntil(
      key,
      ([self, from, least]) => {
        const pose = { x: 0, y: 0, z: 0, yaw: 0 };
        window.__matchSession!.readPose(self, pose);
        return Math.hypot(pose.x - from.x, pose.z - from.z) > least;
      },
      [id, (await this.see(id))!, metres] as const,
    );
  }

  /**
   * Asks inside the page, and lets go of the key there as well: the ghost runs a metre while a message comes here and goes back.
   * It watches before the key is pressed, so that nobody can run past their goal meanwhile.
   */
  private async holdUntil<T>(key: string, isDone: (about: T) => boolean, about: T, timeout = 15_000): Promise<void> {
    const goal = await this.page.evaluateHandle<{ isDone: (about: unknown) => boolean }>(`({ isDone: ${isDone} })`);
    const arrives = this.page.waitForFunction(({ goal, about, key }) => {
      if (!goal.isDone(about)) return false;
      window.dispatchEvent(new KeyboardEvent("keyup", { code: key }));
      return true;
    }, { goal, about: about as unknown, key }, { polling: "raf", timeout });
    try {
      await Promise.all([arrives, this.page.keyboard.down(key)]);
    } finally {
      await this.page.keyboard.up(key);
    }
  }

  async hold(keys: string[], milliseconds: number): Promise<void> {
    for (const key of keys) await this.page.keyboard.down(key);
    await this.page.waitForTimeout(milliseconds);
    for (const key of keys) await this.page.keyboard.up(key);
  }
}

/** In the page: says that the mouse is caught, without catching it. A browser without a window would keep the real one of whoever works at this computer. */
function leaveTheMouse(): void {
  let holder: Element | null = null;
  const give = (to: Element | null) => {
    holder = to;
    document.dispatchEvent(new Event("pointerlockchange"));
  };
  Object.defineProperty(Document.prototype, "pointerLockElement", { configurable: true, get: () => holder });
  Element.prototype.requestPointerLock = async function () {
    give(this);
  };
  Document.prototype.exitPointerLock = () => give(null);
}

/** In the page: the shortest way from a player to a place over everything that they can stand on, a quarter of a metre at a time. */
function findWay([id, goal]: readonly [string, Place]): Place[] {
  const { world, readPose } = window.__matchSession!;
  const GRID = 0.25;
  const snap = (value: number) => Math.round(value / GRID) * GRID;
  const keyOf = ({ x, y, z }: Place) => [x / GRID, y * 2, z / GRID].map(Math.round).join();
  const stand = (x: number, y: number, z: number): Place | undefined => {
    const floor = y + 0.6 - world.raycast({ x, y: y + 0.6, z }, { x: 0, y: -1, z: 0 }, 1.2);
    return floor > y - 0.6 && floor < y + 0.6 && world.isClear({ x, y: floor + 0.04, z }) ? { x, y: floor, z } : undefined;
  };
  const pose = { x: 0, y: 0, z: 0, yaw: 0 };
  readPose.call(window.__matchSession, id, pose);
  const first = stand(snap(pose.x), pose.y, snap(pose.z))!;
  const before = new Map<Place, Place | undefined>([[first, undefined]]);
  const seen = new Set([keyOf(first)]);
  // It gets longer while it is read.
  for (const point of before.keys()) {
    if (Math.hypot(point.x - goal.x, point.y - goal.y, point.z - goal.z) < GRID) {
      const way: Place[] = [];
      for (let place: Place | undefined = point; place; place = before.get(place)) way.unshift(place);
      return way;
    }
    // Two steps as well, because nobody can stand right in front of a stair.
    for (const far of [GRID, GRID * 2]) for (const [dx, dz] of [[far, 0], [-far, 0], [0, far], [0, -far]] as const) {
      const next = stand(point.x + dx, point.y, point.z + dz);
      if (!next || Math.abs(next.y - point.y) > 0.32 || seen.has(keyOf(next))) continue;
      seen.add(keyOf(next));
      before.set(next, point);
    }
  }
  throw new Error(`Nobody can walk from ${JSON.stringify(first)} to ${JSON.stringify(goal)}`);
}

/** In the page: looks along a way, as with a mouse, and says whether its end is reached. If that is all there is of it, whether they look there. */
function follow([id, way]: readonly [string, readonly Place[]]): boolean {
  const session = window.__matchSession!;
  const pose = { x: 0, y: 0, z: 0, yaw: 0 };
  session.readPose(id, pose);
  const far = ({ x, y, z }: Place) => Math.hypot(x - pose.x, y - pose.y, z - pose.z);
  const nearest = way.reduce((best, place, i) => (far(place) < far(way[best]!) ? i : best), 0);
  const next = way[Math.min(nearest + 3, way.length - 1)]!;
  const turn = Math.atan2(pose.x - next.x, pose.z - next.z) - session.view;
  // In pixels, and not too many at once, because the page takes a jump for an error.
  let left = -Math.atan2(Math.sin(turn), Math.cos(turn)) / 0.0022;
  const isThere = way.length > 1 ? far(way.at(-1)!) < 0.3 : Math.abs(left) < 5;
  for (; Math.abs(left) > 1; left -= Math.sign(left) * Math.min(Math.abs(left), 100)) {
    const movementX = Math.sign(left) * Math.min(Math.abs(left), 100);
    document.querySelector("canvas")!.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, buttons: 1, movementX }));
  }
  return isThere;
}

export function distance(a: Pose | null, b: Pose | null): number {
  if (!a || !b) return Infinity;
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

/** Holds back every message in both directions, in order. */
async function delayWebSockets(page: Page, milliseconds: number): Promise<void> {
  await page.routeWebSocket(/.*/, (socket) => {
    const server = socket.connectToServer();
    // Vite's own socket for hot reloading does not matter here.
    socket.onMessage((message) => void setTimeout(() => server.send(message), milliseconds));
    server.onMessage((message) => void setTimeout(() => socket.send(message), milliseconds));
  });
}
