// Simulates whole online games: an in-memory Firestore stands in for the real one,
// 4–7 players pick cards and guess, and the host logic referees.
import { describe, it, expect, vi, beforeEach } from "vitest";

const store = new Map<string, Record<string, unknown>>();
const ts = (ms: number) => ({ __testMillis: ms, toMillis: () => ms });
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x), (_k, v) => v && typeof v === "object" && "__testMillis" in v ? ts(v.__testMillis) : v);

function applyPatch(obj: Record<string, unknown>, patch: Record<string, unknown>) {
  for (const [k, v] of Object.entries(patch)) {
    const parts = k.split(".");
    let o = obj as Record<string, unknown>;
    for (const p of parts.slice(0, -1)) { o[p] = (o[p] as Record<string, unknown>) ?? {}; o = o[p] as Record<string, unknown>; }
    o[parts[parts.length - 1]] = clone(v);
  }
}

vi.mock("firebase/firestore", () => {
  const ref = (_db: unknown, ...segs: string[]) => ({ path: segs.join("/") });
  const snap = (path: string) => ({ exists: () => store.has(path), data: () => (store.has(path) ? clone(store.get(path)) : undefined) });
  const set = (r: { path: string }, data: Record<string, unknown>) => store.set(r.path, clone(data));
  const update = (r: { path: string }, patch: Record<string, unknown>) => {
    const cur = store.get(r.path); if (!cur) throw new Error("no doc " + r.path);
    applyPatch(cur, patch);
  };
  return {
    doc: ref,
    serverTimestamp: () => ts(Date.now()),
    getDoc: async (r: { path: string }) => snap(r.path),
    setDoc: async (r: { path: string }, d: Record<string, unknown>) => set(r, d),
    updateDoc: async (r: { path: string }, p: Record<string, unknown>) => update(r, p),
    writeBatch: () => {
      const ops: (() => void)[] = [];
      return { set: (r: { path: string }, d: Record<string, unknown>) => ops.push(() => set(r, d)), update: (r: { path: string }, p: Record<string, unknown>) => ops.push(() => update(r, p)), commit: async () => ops.forEach((o) => o()) };
    },
    runTransaction: async (_db: unknown, fn: (tx: unknown) => Promise<unknown>) => fn({
      get: async (r: { path: string }) => snap(r.path), update: (r: { path: string }, p: Record<string, unknown>) => update(r, p),
      set: (r: { path: string }, d: Record<string, unknown>) => set(r, d), delete: (r: { path: string }) => store.delete(r.path),
    }),
  };
});
vi.mock("../src/online/fb", () => ({
  db: {}, serverNow: () => Date.now(), PICK_MS: 15000, ANNOUNCE_MS: 5500, FLASH_MS: 2600, NEXT_MS: 4000,
}));

import { hostTick, startGame, backToLobby, advance } from "../src/online/host";
import { pointsPerRound, rolesFor, type RoleId } from "@rrm/engine";
import type { Room } from "../src/online/fb";

const rnd = (n: number) => Math.floor(Math.random() * n);
const getRoom = () => clone(store.get("rooms/ABCDEF")) as unknown as Room;

function makeRoom(n: number, rounds: number): Room {
  const players = Array.from({ length: n }, (_, i) => ({ uid: `u${i}`, name: `P${i}`, photo: "", color: "#000" }));
  return {
    code: "ABCDEF", hostUid: "u0", status: "lobby", players, playerUids: players.map((p) => p.uid),
    createdAt: ts(Date.now()), lobbyOpenedAt: ts(Date.now()),
    settings: { rounds, guessSeconds: 20 }, round: 0, phase: "lobby", picks: {}, deadline: 0, revealed: {},
    finder: null, target: null, guessNo: 0, guessReq: null, events: [], totals: {}, history: [],
  };
}

async function playGame(n: number, rounds: number, opts: { lazyPicker?: boolean; timeoutEvery?: number } = {}) {
  store.clear();
  let clock = 1_000_000;
  vi.setSystemTime(clock);
  store.set("rooms/ABCDEF", clone(makeRoom(n, rounds)) as unknown as Record<string, unknown>);
  await startGame(getRoom());
  let guard = 0, guessCount = 0, timeouts = 0;
  const announced: number[] = [];
  while (getRoom().status !== "finished") {
    if (++guard > 20000) throw new Error("stuck in " + getRoom().phase);
    const r = getRoom();
    if (r.phase === "pick") {
      // everyone except (optionally) the last player picks a free card; that player gets auto-assigned
      for (const u of r.playerUids) {
        if (opts.lazyPicker && u === r.playerUids[n - 1]) continue;
        const cur = getRoom();
        if (Object.values(cur.picks).includes(u)) continue;
        const free = Array.from({ length: n }, (_, i) => i).filter((i) => cur.picks[i] === undefined);
        store.get("rooms/ABCDEF")!.picks = { ...cur.picks, [free[rnd(free.length)]]: u };
      }
      if (opts.lazyPicker) { clock += 16000; vi.setSystemTime(clock); }
    } else if (r.phase === "chain" && !r.guessReq) {
      guessCount++;
      if (opts.timeoutEvery && guessCount % opts.timeoutEvery === 0) { timeouts++; clock += 21000; vi.setSystemTime(clock); }
      else {
        const hidden = r.playerUids.filter((u) => r.revealed[u] === undefined); // public info only
        store.get("rooms/ABCDEF")!.guessReq = { by: r.finder, accused: hidden[rnd(hidden.length)], guessNo: r.guessNo };
      }
    } else if (r.phase === "donga") {
      announced.push(r.round);
      const rec = r.history[r.history.length - 1];
      expect(rec.round).toBe(r.round);
      expect(Object.values(r.revealed).filter(role => role === "donga")).toHaveLength(1);
      expect(r.revealed).toEqual(rec.final);
      expect(r.deadline - clock).toBe(2200);
      await advance(r); // cannot skip the Donga announcement
      await hostTick(r);
      expect(getRoom().phase).toBe("donga");
      clock = r.deadline - 1; vi.setSystemTime(clock);
      await hostTick(getRoom());
      expect(getRoom().phase).toBe("donga");
      clock++; vi.setSystemTime(clock);
    } else if (["announce", "flash", "roundEnd"].includes(r.phase)) {
      clock += 6000; vi.setSystemTime(clock);
    }
    await hostTick(getRoom());
    await hostTick(getRoom()); // running twice must be harmless
    const after = getRoom();
    if (after.phase === "roundEnd") {
      if (r.phase === "donga") expect(after.deadline - clock).toBe(4000);
      // each player's private hand doc must match the final cards
      const rec = after.history[after.history.length - 1];
      for (const u of after.playerUids) expect((store.get(`rooms/ABCDEF/hands/${u}`) as { role: RoleId }).role).toBe(rec.final[u]);
    }
  }
  expect(announced).toEqual(Array.from({ length: rounds }, (_, i) => i + 1));
  return { room: getRoom(), timeouts };
}

beforeEach(() => { vi.useFakeTimers(); });

describe("online host", () => {
  for (const n of [4, 5, 6, 7]) {
    it(`${n} players, 5 rounds: game finishes with exact totals`, async () => {
      const { room } = await playGame(n, 5);
      expect(room.history.length).toBe(5);
      expect(room.history.map((h) => h.round)).toEqual([1, 2, 3, 4, 5]);
      const sum = Object.values(room.totals).reduce((a, b) => a + b, 0);
      expect(sum).toBe(pointsPerRound(n) * 5);
      for (const h of room.history) {
        expect(Object.values(h.final).sort()).toEqual([...rolesFor(n)].sort());
        expect(h.final[h.king]).toBe("raju");
      }
      const top = Math.max(...Object.values(room.totals));
      expect(room.winners).toEqual(room.playerUids.filter((u) => room.totals[u] === top));
    });
  }
  it("a player who doesn't pick gets a card automatically", async () => {
    const { room } = await playGame(5, 3, { lazyPicker: true });
    expect(room.history.length).toBe(3);
  });
  it("a finder who doesn't guess in time gets a random guess and the game goes on", async () => {
    const { room, timeouts } = await playGame(6, 3, { timeoutEvery: 3 });
    expect(timeouts).toBeGreaterThan(0);
    expect(room.history.length).toBe(3);
    expect(Object.values(room.totals).reduce((a, b) => a + b, 0)).toBe(pointsPerRound(6) * 3);
  });
  it("blocks an expired lobby, including stale start requests", async () => {
    store.clear(); vi.setSystemTime(1_000_000);
    store.set("rooms/ABCDEF", clone(makeRoom(4, 5)) as unknown as Record<string, unknown>);
    const stale = getRoom(); vi.setSystemTime(1_300_000);
    expect(await startGame(stale)).toBe("expired");
    expect(getRoom().status).toBe("lobby");
    expect(store.has("rooms/ABCDEF/private/deal")).toBe(false);
  });
  it("starts just before the limit and ignores lobby expiration during play", async () => {
    store.clear(); vi.setSystemTime(1_000_000);
    store.set("rooms/ABCDEF", clone(makeRoom(4, 5)) as unknown as Record<string, unknown>);
    vi.setSystemTime(1_299_999);
    expect(await startGame(getRoom())).toBe("started");
    expect(getRoom().phase).toBe("pick");
    vi.setSystemTime(1_320_000);
    await hostTick(getRoom());
    expect(getRoom().phase).toBe("announce");
    expect(getRoom().status).toBe("playing");
    expect(await startGame(getRoom())).toBe("changed");
  });
  it("opens a fresh five-minute lobby for a rematch", async () => {
    store.clear(); vi.setSystemTime(1_000_000);
    const room = makeRoom(4, 5); room.status = "finished"; room.phase = "done";
    store.set("rooms/ABCDEF", clone(room) as unknown as Record<string, unknown>);
    vi.setSystemTime(2_000_000);
    await backToLobby("ABCDEF");
    expect(getRoom().status).toBe("lobby");
    expect(getRoom().lobbyOpenedAt?.toMillis()).toBe(2_000_000);
    expect(getRoom().createdAt?.toMillis()).toBe(1_000_000);
    vi.setSystemTime(2_299_999);
    expect(await startGame(getRoom())).toBe("started");
  });
  it("a guess from someone who is not the finder is ignored", async () => {
    store.clear(); vi.setSystemTime(5_000_000);
    store.set("rooms/ABCDEF", clone(makeRoom(4, 1)) as unknown as Record<string, unknown>);
    await startGame(getRoom());
    const r0 = getRoom();
    store.get("rooms/ABCDEF")!.picks = { 0: "u0", 1: "u1", 2: "u2", 3: "u3" };
    await hostTick(getRoom());
    vi.setSystemTime(5_000_000 + 6000); await hostTick(getRoom());
    const r = getRoom();
    expect(r.phase).toBe("chain");
    const notFinder = r.playerUids.find((u) => u !== r.finder && r.revealed[u] === undefined)!;
    store.get("rooms/ABCDEF")!.guessReq = { by: notFinder, accused: notFinder, guessNo: r.guessNo };
    await hostTick(getRoom());
    expect(getRoom().phase).toBe("chain");
    expect(getRoom().guessNo).toBe(0);
    expect(r0.round).toBe(1);
  });
});
