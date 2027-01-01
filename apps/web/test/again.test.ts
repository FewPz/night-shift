import { expect, test } from "bun:test";
import { again } from "../src/lib/again";

/** Fails so many times, and then there is a file. */
function flaky(fails: number) {
  const tries = { count: 0 };
  const load = async () => {
    if (++tries.count <= fails) throw new Error(`failed ${tries.count}`);
    return "file";
  };
  return { tries, load };
}

test("a file that fails to load is tried again, until it is there", async () => {
  const { tries, load } = flaky(3);
  expect(await again(load, [0, 0, 0])).toBe("file");
  expect(tries.count).toBe(4);
});

test("a file that is there is loaded once", async () => {
  const { tries, load } = flaky(0);
  expect(await again(load, [0, 0, 0])).toBe("file");
  expect(tries.count).toBe(1);
});

test("a file that never comes is an error, which the page tells about", async () => {
  const { tries, load } = flaky(9);
  expect(again(load, [0, 0, 0])).rejects.toThrow("failed 4");
  await Bun.sleep(20);
  expect(tries.count).toBe(4);
});
