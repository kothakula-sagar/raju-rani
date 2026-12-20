import { describe, expect, it } from "vitest";
import { lobbyDeadline, lobbyExpired, lobbySeconds, formatLobbyTime } from "../src/online/lobbyExpiry";
const stamp = (ms: number) => ({ toMillis: () => ms });
describe("five-minute lobby lifetime", () => {
  const lobby = { status: "lobby", createdAt: stamp(1_000_000), lobbyOpenedAt: stamp(1_000_000) };
  it("shows a full five minutes and counts down at the boundary", () => {
    expect(lobbySeconds(lobby, 1_000_000)).toBe(300);
    expect(lobbySeconds(lobby, 1_299_999)).toBe(1);
    expect(lobbySeconds(lobby, 1_300_000)).toBe(0);
    expect(lobbyExpired(lobby, 1_299_999)).toBe(false);
    expect(lobbyExpired(lobby, 1_300_000)).toBe(true);
    expect(formatLobbyTime(300)).toBe("05:00");
    expect(formatLobbyTime(1)).toBe("00:01");
  });
  it("does not expire playing or finished rooms", () => {
    for (const status of ["playing", "finished"]) expect(lobbyExpired({ ...lobby, status }, 9_000_000)).toBe(false);
  });
  it("resets for a rematch and uses createdAt for legacy rooms", () => {
    expect(lobbyDeadline({ ...lobby, lobbyOpenedAt: stamp(2_000_000) })).toBe(2_300_000);
    expect(lobbyDeadline({ status: "lobby", createdAt: stamp(1_000_000) })).toBe(1_300_000);
  });
});
