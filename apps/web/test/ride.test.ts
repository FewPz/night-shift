import { expect, test } from "bun:test";
import { CLOSET, EXITS_FOR_THE_LAST, EXITS_PER_MATCH, FRIGHT, PARTS, RECOVERY, SPOIL_LOSS } from "@night-shift/shared";
import { IT_BUILDING, placesAtRack } from "@night-shift/shared/map";
import { further, RIDE_STEPS, shuffled, stopOf, STOREYS, TIPS, wayOf } from "../src/components/ride";
import { counted, filesLoaded, onFileLoaded } from "../src/lib/files-loaded";

const NONE = { begun: 0, ready: 0 };

test("the lift only goes up, one step after the other, and is there at the end", () => {
  const storeys = RIDE_STEPS.map((step) => STOREYS.indexOf(stopOf(step).storey));
  expect(storeys).toEqual([...storeys].sort());
  const ways = RIDE_STEPS.map((step) => wayOf(step, NONE, NONE));
  expect(ways).toEqual([...ways].sort());
  expect(ways.at(-1)).toBe(1);
  expect(further("files", "room")).toBe("files");
  expect(further("files", "graphics")).toBe("graphics");
});

test("files move it on between two steps, and those of an earlier page do not count", () => {
  const before = { begun: 40, ready: 40 };
  const at = (begun: number, ready: number) => wayOf("files", { begun, ready }, before);
  expect(at(40, 40)).toBe(stopOf("files").from);
  expect(at(60, 50)).toBeGreaterThan(at(60, 45));
  expect(at(60, 60)).toBeCloseTo(stopOf("graphics").from);
});

test("a file counts as soon as it begins and when it is there, also if it fails", async () => {
  const { begun, ready } = filesLoaded();
  let told = 0;
  const stop = onFileLoaded(() => told++);
  const [good, bad] = [counted(Promise.resolve("file")), counted(Promise.reject(new Error("404")))];
  expect(filesLoaded()).toEqual({ begun: begun + 2, ready });
  expect(await good).toBe("file");
  await expect(bad).rejects.toThrow("404");
  expect(filesLoaded()).toEqual({ begun: begun + 2, ready: ready + 2 });
  stop();
  expect(told).toBe(4);
});

test("the tips tell what is true", () => {
  const { exits, lifts } = IT_BUILDING.data;
  const text = TIPS.join("\n");
  expect(text).toContain(`ตู้เกิน ${CLOSET.creaks / 1000} วินาที`);
  expect(text).toContain(`${exits.length} จุด แต่ละเกมสุ่มเปิดแค่ ${EXITS_PER_MATCH} จุด`);
  expect(text).toContain(`เปิดเอง ${EXITS_FOR_THE_LAST} จุด`);
  expect(text).toContain(`เสียทีละ ${100 * SPOIL_LOSS}%`);
  expect(text).toContain(`วิ่งเร็วขึ้น ${FRIGHT.hastens} วินาที`);
  expect(text).toContain(`บัตรนักศึกษาไว้ ${RECOVERY.lasts / 1000} วินาที`);
  // Drives come before cables, and up to three people work on one server.
  expect(PARTS).toEqual(["usb", "lan"]);
  expect(Math.max(...IT_BUILDING.data.racks.map((rack) => placesAtRack(rack).length))).toBe(3);
  // Who stands in front of the lifts and looks at their doors has the one between floors 2 and 3 on the left.
  const [low, high] = [lifts.find(({ stops }) => stops[0].floor === "1")!, lifts.find(({ stops }) => stops[1].floor === "3")!];
  expect([low.stops[1].floor, high.stops[0].floor]).toEqual(["2", "2"]);
  expect(low).not.toBe(high);
});

test("every tip comes once, in any order", () => {
  expect(new Set(TIPS).size).toBe(TIPS.length);
  expect(shuffled(TIPS, () => 0.99).sort()).toEqual([...TIPS].sort());
  expect(shuffled([1, 2, 3], () => 0)).toEqual([1, 2, 3]);
});
