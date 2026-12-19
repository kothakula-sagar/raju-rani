import { describe, it, expect } from "vitest";
import { orderedPair, signalMatches, isVoiceActive, VOICE_STALE_MS } from "../src/online/voiceMesh";
describe("voice room protocol", () => {
  it("chooses exactly one caller for each pair", () => {
    const users = ["a", "B", "c", "Z", "p", "q", "r"];
    const pairs = new Set<string>();
    for (const a of users) for (const b of users) if (a !== b) {
      expect(orderedPair(a,b)).toEqual(orderedPair(b,a));
      pairs.add(orderedPair(a,b).join(":"));
    }
    expect(pairs.size).toBe(21);
  });
  it("ignores old session SDP on a reconnect", () => {
    const s = { aSession: "a-new", bSession: "b-old", offer: "offer", answer: "" };
    expect(signalMatches(s,"a-new","b-old")).toBe(true);
    expect(signalMatches(s,"a-new","b-new")).toBe(false);
    expect(signalMatches(s,"a-old","b-old")).toBe(false);
  });
  it("expires abandoned call presence", () => {
    const now = 100_000;
    const m = { uid: "abc", session: "s", muted: true, seen: now };
    expect(isVoiceActive(m,now)).toBe(true);
    expect(isVoiceActive(m,now + VOICE_STALE_MS)).toBe(false);
  });
});
