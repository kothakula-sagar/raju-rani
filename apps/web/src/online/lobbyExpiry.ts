// The five-minute window starts at the server timestamp, not when a player joins.
export const LOBBY_MS = 5 * 60 * 1000;
type ClockStamp = { toMillis: () => number };
export type LobbyClock = { status: string; createdAt?: ClockStamp; lobbyOpenedAt?: ClockStamp };

export function lobbyDeadline(room: LobbyClock): number {
  return (room.lobbyOpenedAt?.toMillis() ?? room.createdAt?.toMillis() ?? 0) + LOBBY_MS;
}
export function lobbySeconds(room: LobbyClock, now: number): number {
  return Math.max(0, Math.min(300, Math.ceil((lobbyDeadline(room) - now) / 1000)));
}
export function lobbyExpired(room: LobbyClock, now: number): boolean {
  return room.status === "lobby" && lobbyDeadline(room) <= now;
}
export function formatLobbyTime(seconds: number): string {
  return String(Math.floor(seconds / 60)).padStart(2, "0") + ":" + String(seconds % 60).padStart(2, "0");
}
