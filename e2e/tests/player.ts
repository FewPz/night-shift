import { type Browser, expect, type Page } from "@playwright/test";

export interface Pose {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

/** The part of the web app's `MatchSession` that the tests use. */
interface TestSession {
  selfId: string;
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
    const page = await context.newPage();
    if (latency > 0) await delayWebSockets(page, latency / 2);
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

  /** The building is loaded and drawn, and keys move the player. */
  async waitUntilInside(): Promise<void> {
    await expect(this.page.getByRole("button", { name: "เข้าไปในตึก" })).toBeVisible({ timeout: 120_000 });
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

  /** Asks inside the page, because every question from here takes longer on a slow computer. */
  private async holdUntil<T>(key: string, isDone: (about: T) => boolean, about: T): Promise<void> {
    await this.page.keyboard.down(key);
    try {
      await this.page.waitForFunction(isDone as (about: unknown) => boolean, about, { polling: "raf", timeout: 15_000 });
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
