import { expect, test } from "@playwright/test";
import { distance, Player, type Pose } from "./player";

// Whoever stays would keep on drawing the building, and slow down the next test.
test.afterEach(({ browser }) => Promise.all(browser.contexts().map((context) => context.close())));

test("five players join through a link, get ready and see each other move", async ({ browser }) => {
  // Five times the whole building, on one graphics card.
  test.setTimeout(480_000);
  const names = ["หนึ่ง", "สอง", "สาม", "สี่", "ห้า"];
  const players = await Promise.all(names.map((name) => Player.open(browser, name)));
  const [host, ...guests] = players as [Player, ...Player[]];

  const link = await host.createRoom();
  await Promise.all(guests.map((guest) => guest.joinByLink(link)));
  // Four of them load at the same time, next to one who draws already.
  await Promise.all(players.map((player) => player.waitUntilInside(300_000)));
  for (const player of players) {
    await expect(player.page.getByText("ผู้เล่น 5/5")).toBeVisible();
    for (const name of names) await expect(player.page.getByText(name).first()).toBeVisible();
  }

  // One ghost slot: once taken, nobody else is offered it.
  await host.page.getByRole("button", { name: /^เล่นเป็น/ }).click();
  await expect(guests[0]!.page.getByRole("button", { name: "มีคนเป็นเวรดึกแล้ว" })).toBeDisabled();

  const late = await Player.open(browser, "หก");
  await late.joinByLink(link);
  await expect(late.page.getByRole("alert")).toBeVisible();

  // Everybody sees who is ready, and nothing begins as long as one of them is not.
  for (const guest of guests) await guest.getReady();
  await expect(host.page.getByRole("img", { name: "พร้อมแล้ว" })).toHaveCount(4);
  await expect(host.page.getByRole("timer")).toHaveCount(0);
  await host.getReady();
  await expect(guests[0]!.page.getByRole("timer")).toHaveText(/^00:0[1-5]$/);
  await Promise.all(players.map((player) => player.waitUntilPlaying()));

  // Everyone takes a turn walking, and all five screens agree on where they end up.
  for (const walker of players) {
    const id = await walker.waitUntilJoined();
    const before = await walker.see(id);
    await walker.walk("KeyW", 0.6);
    await expect(async () => {
      const seen = await Promise.all(players.map((player) => player.see(id)));
      const detail = `${walker.name} from ${JSON.stringify(before)}, seen at ${JSON.stringify(seen)}`;
      expect(distance(seen[players.indexOf(walker)] ?? null, before), detail).toBeGreaterThan(0.5);
      for (const pose of seen) expect(distance(pose, seen[0] ?? null), detail).toBeLessThan(0.05);
    }).toPass({ timeout: 5000 });
  }

  // A refresh takes the same seat back.
  const returning = guests[1]!;
  const id = await returning.id();
  const place = await returning.see(id);
  await returning.page.reload();
  await returning.waitUntilInside();
  await expect(host.page.getByText("ผู้เล่น 5/5")).toBeVisible();
  await expect(returning.page.getByText("ผู้เล่น 5/5")).toBeVisible();
  expect(await returning.id()).toBe(id);
  await expect(async () => expect(distance(await returning.see(id), place)).toBeLessThan(0.05)).toPass({ timeout: 5000 });
});

test("opening the room in a second tab moves the player there", async ({ browser }) => {
  const player = await Player.open(browser, "สองแท็บ");
  const link = await player.createRoom();
  const id = await player.id();

  const secondTab = await player.page.context().newPage();
  await secondTab.goto(link);
  await secondTab.waitForFunction((expected) => window.__matchSession?.selfId === expected, id);
  await expect(player.page.getByRole("button", { name: "เล่นในแท็บนี้แทน" })).toBeVisible();
  // It has to load the building once more, which takes as long as for anybody else.
  await Player.of("สองแท็บ", secondTab).waitUntilInside();
  await expect(secondTab.getByText("ผู้เล่น 1/5")).toBeVisible();
});

test("moving feels immediate and smooth at 100 ms ping", async ({ browser }) => {
  test.setTimeout(150_000);
  const [walker, ghost] = await Promise.all([Player.open(browser, "ไกล", { latency: 100 }), Player.open(browser, "ก้อง")]);
  await ghost.joinByLink(await walker.createRoom());
  await Promise.all([walker, ghost].map((player) => player.waitUntilInside()));
  await ghost.page.getByRole("button", { name: /^เล่นเป็น/ }).click();
  for (const player of [walker, ghost]) await player.getReady();
  await walker.waitUntilPlaying();
  // The room keeps their place for 30 seconds, and nobody draws a second building while this one is measured.
  await ghost.page.goto("about:blank");
  const id = await walker.id();
  await walker.page.waitForTimeout(1500);

  // A busy page can take a key before it runs what was asked of it earlier, so the key waits until somebody listens.
  const samples = await walker.page.evaluateHandle((playerId) => {
    const sample = async () => {
      const track: { time: number; pose: Pose }[] = [];
      let pressedAt = Infinity;
      window.addEventListener("keydown", () => (pressedAt = performance.now()), { once: true });
      while (performance.now() < pressedAt + 1800) {
        await new Promise(requestAnimationFrame);
        const pose = { x: 0, y: 0, z: 0, yaw: 0 };
        window.__matchSession?.readPose(playerId, pose);
        track.push({ time: performance.now() - pressedAt, pose });
      }
      return track.filter(({ time }) => time >= 0);
    };
    return { track: sample() };
  }, id);
  await walker.hold(["KeyW", "ShiftLeft"], 1200);
  const track = await samples.evaluate(({ track }) => track);

  const start = track[0]!.pose;
  const reaction = track.find(({ pose }) => distance(pose, start) > 0.01)?.time ?? Infinity;
  let backwards = 0;
  for (let i = 1; i < track.length; i++) {
    backwards = Math.max(backwards, distance(track[i - 1]!.pose, start) - distance(track[i]!.pose, start));
  }
  const gaps = track.slice(1).map(({ time }, i) => time - track[i]!.time);
  console.log(
    `reaction ${reaction.toFixed(0)} ms, largest step back ${(backwards * 100).toFixed(1)} cm, ` +
      `average frame ${(gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length).toFixed(1)} ms`,
  );
  // Waiting for the server would take at least the 100 ms round trip.
  expect(reaction).toBeLessThan(95);
  expect(backwards).toBeLessThan(0.03);
  expect(distance(track.at(-1)!.pose, start)).toBeGreaterThan(3);
});
