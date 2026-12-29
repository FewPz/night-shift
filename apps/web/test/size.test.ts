import { expect, test } from "bun:test";

test("everything that the game downloads stays below 30 MB", () => {
  const cwd = Bun.fileURLToPath(new URL("../src/assets", import.meta.url));
  const bytes = [...new Bun.Glob("**/*").scanSync({ cwd, absolute: true })].reduce((sum, file) => sum + Bun.file(file).size, 0);
  expect(bytes / 1e6).toBeLessThan(30);
});
