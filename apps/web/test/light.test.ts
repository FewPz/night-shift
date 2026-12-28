import { expect, test } from "bun:test";
import { IT_BUILDING } from "@night-shift/shared/map";
import { buildBuilding } from "../src/game/building/build";
import { fits, readLight } from "../src/game/building/prepare";

test("the stored light was worked out for the building as it is now", async () => {
  const file = Bun.file(new URL("../src/assets/light/light.bin", import.meta.url));
  const light = readLight(Bun.gunzipSync(await file.arrayBuffer()).buffer);
  // If this fails, run `bun run light`.
  expect(fits(buildBuilding(IT_BUILDING), light)).toBe(true);
}, 120_000);
