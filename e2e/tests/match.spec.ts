import { expect, test } from "@playwright/test";
import { Player } from "./player";

// Whoever stays would keep on drawing the building, and slow down the next test.
test.afterEach(({ browser }) => Promise.all(browser.contexts().map((context) => context.close())));

test("the ghost comes out of a screen and kills somebody, a friend brings them back at a screen, and it kills them for good", async ({ browser }) => {
  test.setTimeout(300_000);
  // The friend has a slow connection.
  const [ghost, friend, victim] = await Promise.all([Player.open(browser, "ก้อง"), Player.open(browser, "เพื่อน", { latency: 200 }), Player.open(browser, "เหยื่อ")]);
  const link = await ghost.createRoom();
  await Promise.all([friend, victim].map((player) => player.joinByLink(link)));
  await Promise.all([ghost, friend, victim].map((player) => player.waitUntilInside()));
  const [ghostId, victimId] = [await ghost.id(), await victim.id()];
  await ghost.page.getByRole("button", { name: /^เล่นเป็น/ }).click();
  await expect.poll(async () => (await friend.know(ghostId)).role).toBe("ghost");

  // A browser without a screen makes up movements of a caught mouse, which would turn them away. Only those of the tests count.
  for (const { page } of [ghost, friend, victim]) await page.evaluate(() => {
    for (const type of ["mousemove", "pointermove"]) window.addEventListener(type, (event) => event.isTrusted && event.stopImmediatePropagation(), { capture: true });
  });

  for (const player of [friend, victim, ghost]) await player.getReady();
  // A comic tells each side what they have to do, and covers how they are taken to where they start.
  await expect(ghost.page.getByText("เฝ้าเซิร์ฟเวอร์")).toBeVisible();
  await expect(ghost.page.getByText("กู้เซิร์ฟเวอร์ 3 เครื่อง")).toBeHidden();
  await expect(victim.page.getByText("กู้เซิร์ฟเวอร์ 3 เครื่อง")).toBeVisible();
  // Then they see where they are, and what it is called.
  await expect(victim.page.getByText("อาคารไอทียามวิกาล")).toBeInViewport({ timeout: 30_000 });
  await Promise.all([ghost, friend, victim].map((player) => player.waitUntilPlaying()));
  for (const { page } of [ghost, friend, victim]) await expect(page.getByRole("region", { name: "สิ่งที่ต้องทำ" })).toBeHidden();

  await expect(victim.page.getByRole("timer")).toHaveText(/^เหลือเวลา 11:\d\d$/);
  // Neither side gets to know who is on the other one.
  await expect(friend.page.getByText("เหยื่อ").first()).toBeVisible();
  await expect(friend.page.getByText("ก้อง")).toHaveCount(0);
  for (const name of ["เพื่อน", "เหยื่อ"]) await expect(ghost.page.getByText(name, { exact: true })).toHaveCount(0);
  // The friend is far away. On a busy computer the other one can seem to be for a moment as well.
  await expect(ghost.page.getByRole("img", { name: "สัญญาณ 1 จาก 3" }).first()).toBeVisible();

  await ghost.page.keyboard.press("KeyQ");
  await expect.poll(async () => (await friend.know(ghostId)).darkRoom).not.toBe("");

  // Everybody begins somewhere else, so those two have to meet first. They look to the north then.
  await Promise.all([friend.goTo({ x: 21, y: 0, z: 23.5 }), victim.goTo({ x: 23, y: 0, z: 23.5 })]);

  await ghost.page.keyboard.press("KeyR");
  await ghost.page.keyboard.press("Digit1");
  await expect.poll(async () => (await victim.know(ghostId)).screen).toBe("lobby");
  // It is there now, and free to walk.
  await expect.poll(async () => (await ghost.know(ghostId)).screen).toBe("");

  // It looks into the lobby, and the survivors stand a little to its right.
  await ghost.walkUpTo(victimId, "KeyW", "x", 0.9);
  await ghost.walkUpTo(victimId, "KeyD", "z", 0.6);
  await ghost.page.mouse.click(500, 300, { button: "right" });
  // The pause is only that long if the cables caught somebody.
  await expect(ghost.page.getByRole("listitem").filter({ hasText: "สายรัด" })).toContainText(/1\d|20/);
  const strike = async (healths: readonly number[]) => {
    for (const [i, health] of healths.entries()) {
      // It wipes its blade between two blows. After the last one there is no time to lose.
      if (i > 0) await ghost.page.waitForTimeout(2700);
      await ghost.page.mouse.down();
      await ghost.page.mouse.up();
      await expect.poll(async () => (await friend.know(victimId)).health).toBe(health);
    }
    await expect.poll(async () => (await friend.know(victimId)).life).toBe("dead");
  };
  // Nothing stops the last blow, and their card stays where they fell.
  await strike([75, 50, 25, 0]);
  await expect(victim.page.getByText("คุณตายแล้ว เพื่อนยังเก็บบัตรของคุณไปกู้คืนที่จอได้")).toBeVisible();
  const [hint, bar] = [friend.page.locator(".action-hint[data-shown]"), friend.page.locator(".opening[data-shown]")];
  await friend.goTo({ x: 22.5, y: 0, z: 23.5 });
  await expect(hint).toHaveText("Eเก็บบัตรของ เหยื่อ");
  await friend.page.keyboard.press("KeyE");
  await expect(victim.page.getByText("เพื่อน กำลังพาบัตรของคุณไปที่จอ")).toBeVisible();

  // The same screen that the ghost came out of.
  await friend.goTo({ x: 28, y: 0, z: 24.5 });
  await expect(hint).toHaveText("Eกู้คืน เหยื่อ");
  await friend.page.keyboard.press("KeyE");
  await expect(bar).toContainText("กำลังกู้คืนผู้ใช้");
  await expect(victim.page.getByText("เพื่อน กำลังกู้คืนคุณ")).toBeVisible();
  // Whoever walks away stops, and may begin again.
  await friend.page.waitForTimeout(700);
  await friend.walk("KeyS", 0.3);
  await expect(bar).toHaveCount(0);
  expect((await friend.know(victimId)).life).toBe("dead");
  await friend.goTo({ x: 28, y: 0, z: 24.5 });
  await expect(hint).toHaveText("Eกู้คืน เหยื่อ");
  await friend.page.keyboard.press("KeyE");
  await expect.poll(async () => (await victim.know(victimId)).life, { timeout: 25_000 }).toBe("up");
  expect((await victim.know(victimId)).health).toBe(50);

  // They come to the ghost by themselves. Nobody can be brought back twice, so the friend is the last one, and two ways out open.
  const at = (await ghost.see(ghostId))!;
  await victim.goTo({ x: Math.round(at.x * 4) / 4, y: at.y, z: Math.round(at.z * 4) / 4 - 1 });
  await ghost.goTo({ x: Math.round(at.x * 4) / 4, y: at.y, z: Math.round(at.z * 4) / 4 });
  await strike([25, 0]);
  await expect(friend.page.getByText("เหลือคุณคนเดียว ประตูหนีเปิดให้ 2 จุด")).toBeVisible();
  await expect(ghost.page.getByText("เหลือเหยื่อคนเดียว มีประตูหนีเปิดแล้ว")).toBeVisible();

  // Whoever leaves counts as dead as well, so the match ends with the friend, and the results cover the link of whoever is still there.
  // Everybody finds it in their files, also those who left.
  for (const { page } of [victim, friend]) {
    await page.evaluate(() => document.exitPointerLock());
    await page.getByRole("link", { name: "กลับหน้าแรก" }).click();
  }
  const sheet = ghost.page.getByRole("dialog", { name: "ไม่มีใครรอด เวรดึกชนะ" });
  await expect(sheet).toBeVisible();
  // Two kills, and the friend who has given up. How long it chased them is different every time.
  const row = sheet.getByRole("row", { name: /^ก้อง/ });
  await expect(row.getByRole("cell").nth(1)).toHaveText("75");
  const total = await row.getByRole("cell").last().innerText();
  expect(Number(total)).toBeGreaterThan(75 + 6 * 4);
  const opened = ghost.page.waitForEvent("popup");
  await sheet.getByRole("link", { name: "ประวัติของคุณ" }).click();
  const files = await opened;
  await expect(files.getByRole("row", { name: new RegExp(`เวรดึก ยังเข้าเวรอยู่ .* ${total}$`) })).toHaveCount(1);
  await files.getByRole("link", { name: "ตารางอันดับ" }).click();
  await expect(files.getByText(`คะแนนรวม ${total}`)).toBeVisible();
  await friend.page.getByRole("link", { name: "ประวัติของคุณ" }).click();
  await expect(friend.page.getByRole("row", { name: /ผู้รอดชีวิต ตาย .* \d+$/ })).toHaveCount(1);
});
