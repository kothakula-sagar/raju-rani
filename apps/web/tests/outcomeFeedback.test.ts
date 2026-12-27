import { describe, expect, it } from "vitest";
import { guessSoundForPlayer, victorySoundForPlayer } from "../src/game/outcomeFeedback";
import type { ChainEvent } from "../src/game/Table";
const seats = ["A", "S", "D", "F"];
describe("personal guess audio", () => {
  it("plays correct audio exclusively for the finder", () => {
    const e: ChainEvent = { kind: "found", finder: "A", accused: "S", role: "rani" };
    expect(seats.map(p => guessSoundForPlayer(e, p))).toEqual(["success", null, null, null]);
  });
  it("plays wrong audio only for the original finder, not the new holder after a swap", () => {
    const e: ChainEvent = { kind: "swap", finder: "A", accused: "S", finderNewRole: "donga", accusedNewRole: "raju" };
    expect(seats.map(p => guessSoundForPlayer(e, p))).toEqual(["fail", null, null, null]);
    const next: ChainEvent = { kind: "found", finder: "S", accused: "D", role: "rani" };
    expect(seats.map(p => guessSoundForPlayer(next, p))).toEqual([null, "success", null, null]);
  });
  it("does not sound an automatic final reveal or missing event", () => {
    expect(guessSoundForPlayer({ kind: "last", player: "F", role: "donga" }, "F")).toBeNull();
    expect(guessSoundForPlayer(undefined, "A")).toBeNull();
  });
  it("accepts the original finder on automated timeout and shared-device play", () => {
    const e: ChainEvent = { kind: "found", finder: "D", accused: "F", role: "rani", random: true };
    expect(guessSoundForPlayer(e, "D")).toBe("success");
    expect(guessSoundForPlayer(e, "F")).toBeNull();
    expect(guessSoundForPlayer(e, null)).toBe("success");
  });
  it("celebrates only the winners, including ties, or one shared-device result", () => {
    expect(seats.map(p => victorySoundForPlayer(["S"], p))).toEqual([false, true, false, false]);
    expect(seats.map(p => victorySoundForPlayer(["A", "D"], p))).toEqual([true, false, true, false]);
    expect(victorySoundForPlayer(["A"], null)).toBe(true);
  });
});
