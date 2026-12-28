import { expect, test } from "@playwright/test";
import { Player } from "./player";

// Whoever stays would keep on drawing the building, and slow down the next test.
test.afterEach(({ browser }) => Promise.all(browser.contexts().map((context) => context.close())));

test("the ghost comes out of a screen and strikes somebody down, and a friend helps them up", async ({ browser }) => {
  test.setTimeout(240_000);
  // The friend has a slow connection.
  const [ghost, friend, victim] = await Promise.all([Player.open(browser, "ก้อง"), Player.open(browser, "เพื่อน", { latency: 200 }), Player.open(browser, "เหยื่อ")]);
  const link = await ghost.createRoom();
  // One after the other, because that decides where they start.
  await friend.joinByLink(link);
  await friend.waitUntilJoined();
  await victim.joinByLink(link);
  await Promise.all([ghost, friend, victim].map((player) => player.waitUntilInside()));
  const [ghostId, friendId, victimId] = [await ghost.id(), await friend.id(), await victim.id()];
  await ghost.page.getByRole("button", { name: "สลับบท" }).click();
  await expect.poll(async () => (await friend.know(ghostId)).role).toBe("ghost");

  // A browser without a screen makes up movements of a caught mouse, which would turn the ghost away.
  await ghost.page.evaluate(() => {
    for (const type of ["mousemove", "pointermove"]) window.addEventListener(type, (event) => event.stopImmediatePropagation(), { capture: true });
  });

  // Whoever begins the match is in the building at once, with the mouse caught.
  await ghost.page.getByRole("button", { name: "เริ่มเกม" }).click();
  // A comic tells each side what they have to do, and covers how they are taken to where they start.
  await expect(ghost.page.getByText("เฝ้าเซิร์ฟเวอร์")).toBeVisible();
  await expect(ghost.page.getByText("กู้เซิร์ฟเวอร์ 3 เครื่อง")).toBeHidden();
  await expect(victim.page.getByText("กู้เซิร์ฟเวอร์ 3 เครื่อง")).toBeVisible();
  for (const player of [ghost, friend, victim]) await expect.poll(async () => (await player.know(ghostId)).phase).toBe("playing");
  await expect.poll(async () => (await victim.see(ghostId))?.y).toBeGreaterThan(4);
  for (const { page } of [ghost, friend, victim]) await expect(page.getByRole("region", { name: "สิ่งที่ต้องทำ" })).toBeHidden();

  await expect(victim.page.getByRole("timer")).toHaveText(/^เหลือเวลา 14:\d\d$/);
  // Neither side gets to know who is on the other one.
  await expect(friend.page.getByText("เหยื่อ").first()).toBeVisible();
  await expect(friend.page.getByText("ก้อง")).toHaveCount(0);
  for (const name of ["เพื่อน", "เหยื่อ"]) await expect(ghost.page.getByText(name, { exact: true })).toHaveCount(0);
  await expect(ghost.page.getByRole("img", { name: "สัญญาณ 1 จาก 3" })).toBeVisible();

  await ghost.page.keyboard.press("KeyQ");
  await expect.poll(async () => (await friend.know(ghostId)).darkRoom).toBe("207");

  await ghost.page.keyboard.press("KeyR");
  await ghost.page.keyboard.press("Digit1");
  await expect.poll(async () => (await victim.know(ghostId)).screen).toBe("lobby");
  await expect.poll(async () => (await victim.see(ghostId))?.y).toBeLessThan(1);

  // It looks into the lobby, and the survivors stand a little to its right.
  await ghost.walkUpTo(victimId, "KeyW", "x", 0.9);
  await ghost.walkUpTo(victimId, "KeyD", "z", 0.6);
  await ghost.page.mouse.click(500, 300, { button: "right" });
  // The pause is only that long if the cables caught somebody.
  await expect(ghost.page.getByRole("listitem").filter({ hasText: "สายรัด" })).toContainText(/1\d|20/);
  for (const health of [75, 50, 25, 0]) {
    await ghost.page.mouse.down();
    await ghost.page.mouse.up();
    await expect.poll(async () => (await friend.know(victimId)).health).toBe(health);
    await ghost.page.waitForTimeout(1500);
  }
  await expect.poll(async () => (await friend.know(victimId)).life).toBe("down");
  await expect(victim.page.getByText("คุณล้มแล้ว")).toBeVisible();

  await friend.walkUpTo(victimId, "KeyD", "x", 1.1);
  await expect(friend.page.getByText("ช่วย เหยื่อ")).toBeVisible();
  await friend.page.keyboard.press("KeyE");
  await friend.page.waitForTimeout(1500);
  await expect.poll(async () => (await victim.know(victimId)).life).toBe("up");
  expect((await victim.know(victimId)).health).toBe(50);
  expect((await victim.know(friendId)).life).toBe("up");

  // Whoever leaves counts as dead, so that ends the match. Everybody finds it in their files, also those who left.
  for (const { page } of [friend, victim]) await page.getByRole("link", { name: "กลับหน้าแรก" }).click();
  const sheet = ghost.page.getByRole("dialog", { name: "ไม่มีใครรอด เวรดึกชนะ" });
  await expect(sheet).toBeVisible();
  const opened = ghost.page.waitForEvent("popup");
  await sheet.getByRole("link", { name: "ประวัติของคุณ" }).click();
  const files = await opened;
  await expect(files.getByRole("row", { name: /เวรดึก ยังเข้าเวรอยู่ .* 600$/ })).toHaveCount(1);
  await files.getByRole("link", { name: "ตารางอันดับ" }).click();
  await expect(files.getByText("คะแนนรวม 600")).toBeVisible();
  await friend.page.getByRole("link", { name: "ประวัติของคุณ" }).click();
  await expect(friend.page.getByRole("row", { name: /ผู้รอดชีวิต ตาย .* 0$/ })).toHaveCount(1);
});
