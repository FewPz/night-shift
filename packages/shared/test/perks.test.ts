import { describe, expect, test } from "bun:test";
import { COMMAND_LOSS, DOING_MS, isPerk, lossOf, msOf, PERK, PERKS, RECOVERY, recoveryOf, repairPace, searchPace } from "../src";
import { FINALE_GAIT, GHOST_GAIT, LUNGS_GAIT, SURVIVOR_GAIT } from "../src/movement";
import { gaitOf, MatchState, PlayerState } from "../src/net";

describe("what survivors are good at", () => {
  test("only these can be chosen", () => {
    expect(PERKS.every(isPerk)).toBe(true);
    for (const other of ["", "flying", 3, null, undefined, ["hands"]]) expect(isPerk(other)).toBe(false);
  });

  test("each helps with one thing, and with nothing else", () => {
    const does = (perk: (typeof PERKS)[number] | "") => [searchPace(perk), repairPace(perk), lossOf(perk), recoveryOf(perk).ms, recoveryOf(perk).health];
    const usual = [1, 1, COMMAND_LOSS, DOING_MS.recovers, RECOVERY.health];
    expect(does("")).toEqual(usual);
    expect(does("lungs")).toEqual(usual);
    expect(does("hands")).toEqual([1.2, ...usual.slice(1)]);
    expect(does("aid")).toEqual([...usual.slice(0, 3), 6000, 65]);
    expect(does("admin")).toEqual([1, 1.15, COMMAND_LOSS / 2, ...usual.slice(3)]);
  });

  test("first aid only makes one thing quicker that somebody stands still for", () => {
    expect([msOf("recovers", "aid"), msOf("recovers", "hands"), msOf("escapes", "aid")]).toEqual([PERK.aid.ms, DOING_MS.recovers, DOING_MS.escapes]);
  });

  test("lungs only change the breath of survivors", () => {
    const state = new MatchState();
    const gait = (change: Partial<PlayerState>) => gaitOf(state, Object.assign(new PlayerState(), change));
    expect(LUNGS_GAIT).toEqual({ ...SURVIVOR_GAIT, breath: PERK.lungs.runs });
    expect(gait({ perk: "lungs" })).toBe(LUNGS_GAIT);
    for (const perk of ["", "hands", "aid", "admin"] as const) expect(gait({ perk })).toBe(SURVIVOR_GAIT);
    expect(gait({ role: "ghost", perk: "lungs" })).toBe(GHOST_GAIT);
    expect(GHOST_GAIT.breath).toBe(FINALE_GAIT.breath);
  });
});
